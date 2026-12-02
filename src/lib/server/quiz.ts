/**
 * The coffee quiz on the public site: which quizzes are open, starting an attempt, marking it, and
 * the certificate and reward a pass earns. The dashboard's writes are in `#lib/server/quizAdmin.ts`.
 *
 * An attempt is reached only by its random token, so a visitor needs no account and fills in
 * nothing to start. Retries are counted per browser (a long-lived visitor cookie), as the quiz's
 * dashboard settings say (unlimited when left empty). A pass asks for the name and email the
 * certificate goes to; a fail never asks.
 */
import { randomBytes } from 'node:crypto';
import { and, asc, count, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { ORIGIN } from '$app/env/private';
import type { Writer } from '@nahu/admin-kit/server/db';
import { db } from '#lib/server/db/index.ts';
import {
	discountCode,
	quiz,
	quizAttempt,
	quizCertificate,
	quizLevel,
	quizOption,
	quizQuestion
} from '#lib/server/db/schema.ts';
import type { DrawnQuestion } from '#lib/server/db/quiz.schema.ts';
import type { Localized } from '#lib/server/db/fields.ts';
import { queueMessage } from '#lib/server/notify.ts';
import { newTicketCode, qrSvg } from '#lib/server/ticketQr.ts';
import { answersFromForm, markAttempt, type MarkedQuestion } from '#lib/server/quizGrade.ts';
import { siteHref } from '#lib/site/locale.ts';
import { tr } from '#lib/format.ts';
import { m } from '#lib/i18n.ts';
import { locales, type Locale } from '#lib/paraglide/runtime.js';

/** Answers sent this long after the clock ran out still count: a slow connection is not cheating. */
const GRACE_MS = 2 * 60_000;

export class QuizRefused extends Error {
	constructor(
		message: string,
		readonly field?: string
	) {
		super(message);
		this.name = 'QuizRefused';
	}
}

type Quiz = typeof quiz.$inferSelect;

const asLocale = (l: string | null | undefined): Locale =>
	(locales as readonly string[]).includes(l ?? '') ? (l as Locale) : 'en';
const absolute = (path: string) => `${ORIGIN.replace(/\/$/, '')}${path}`;
export const newToken = () => randomBytes(24).toString('base64url');
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** A question that can be asked: switched on, not deleted, of a quiz. */
const liveQuestion = (quizId: number) =>
	and(
		eq(quizQuestion.quizId, quizId),
		eq(quizQuestion.isActive, true),
		isNull(quizQuestion.deletedAt)
	);

/* ── Listing ─────────────────────────────────────────────────────────────────────────────── */

/** The open quizzes, grouped by level, easiest level first. A quiz with no questions is left out. */
export async function openQuizzes() {
	const asked = db
		.select({ quizId: quizQuestion.quizId, n: count().as('n') })
		.from(quizQuestion)
		.where(and(eq(quizQuestion.isActive, true), isNull(quizQuestion.deletedAt)))
		.groupBy(quizQuestion.quizId)
		.as('asked');
	const rows = await db
		.select({
			quiz,
			level: quizLevel,
			questions: asked.n
		})
		.from(quiz)
		.innerJoin(quizLevel, eq(quiz.levelId, quizLevel.id))
		.innerJoin(asked, eq(asked.quizId, quiz.id))
		.where(
			and(
				eq(quiz.isActive, true),
				isNull(quiz.deletedAt),
				eq(quizLevel.status, true),
				isNull(quizLevel.deletedAt)
			)
		)
		.orderBy(asc(quizLevel.sortOrder), asc(quizLevel.id), asc(quiz.sortOrder), asc(quiz.id));

	const levels: {
		id: number;
		name: Localized;
		description: Localized | null;
		quizzes: ReturnType<typeof quizCard>[];
	}[] = [];
	for (const r of rows) {
		let level = levels.find((l) => l.id === r.level.id);
		if (!level) {
			level = {
				id: r.level.id,
				name: r.level.name,
				description: r.level.description,
				quizzes: []
			};
			levels.push(level);
		}
		level.quizzes.push(quizCard(r.quiz, Number(r.questions)));
	}
	return levels;
}

/** Whether any quiz is open on the site: the menu and footer link to the quizzes only then. */
export async function hasOpenQuiz() {
	const [row] = await db
		.select({ id: quiz.id })
		.from(quiz)
		.innerJoin(quizLevel, eq(quiz.levelId, quizLevel.id))
		.innerJoin(quizQuestion, eq(quizQuestion.quizId, quiz.id))
		.where(
			and(
				eq(quizQuestion.isActive, true),
				isNull(quizQuestion.deletedAt),
				eq(quiz.isActive, true),
				isNull(quiz.deletedAt),
				eq(quizLevel.status, true),
				isNull(quizLevel.deletedAt)
			)
		)
		.limit(1);
	return Boolean(row);
}

/** What the site may show of a quiz: its settings, never its answers. */
function quizCard(q: Quiz, available: number) {
	return {
		id: q.id,
		slug: q.slug,
		title: q.title,
		intro: q.intro,
		image: q.image,
		passPercent: q.passPercent,
		questions: q.questionCount ? Math.min(q.questionCount, available) : available,
		timeLimitMinutes: q.timeLimitMinutes,
		maxAttempts: q.maxAttempts,
		retryWaitMinutes: q.retryWaitMinutes,
		hasReward: Boolean(q.rewardKind || q.cafeCode || tr(q.rewardText))
	};
}

/** An open quiz by its address, with its level and how many questions an attempt gets; or null. */
export async function openQuiz(slug: string) {
	const [row] = await db
		.select({ quiz, level: quizLevel })
		.from(quiz)
		.innerJoin(quizLevel, eq(quiz.levelId, quizLevel.id))
		.where(
			and(
				eq(quiz.slug, slug),
				eq(quiz.isActive, true),
				isNull(quiz.deletedAt),
				eq(quizLevel.status, true),
				isNull(quizLevel.deletedAt)
			)
		);
	if (!row) return null;
	const [{ n }] = await db
		.select({ n: count() })
		.from(quizQuestion)
		.where(liveQuestion(row.quiz.id));
	if (!n) return null;
	return { quiz: row.quiz, card: quizCard(row.quiz, n), level: row.level };
}

/* ── Starting ────────────────────────────────────────────────────────────────────────────── */

function shuffled<T>(items: readonly T[]): T[] {
	const out = [...items];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

/** The questions for a new attempt: drawn from those switched on, each with its answers' order. */
async function drawQuestions(q: Quiz): Promise<DrawnQuestion[]> {
	const questions = await db
		.select({ id: quizQuestion.id, type: quizQuestion.type })
		.from(quizQuestion)
		.where(liveQuestion(q.id))
		.orderBy(asc(quizQuestion.sortOrder), asc(quizQuestion.id));
	if (!questions.length) return [];
	const options = await db
		.select({ id: quizOption.id, questionId: quizOption.questionId, slot: quizOption.slot })
		.from(quizOption)
		.where(
			inArray(
				quizOption.questionId,
				questions.map((x) => x.id)
			)
		)
		.orderBy(asc(quizOption.slot));

	let picked = q.shuffle ? shuffled(questions) : questions;
	if (q.questionCount && q.questionCount < picked.length) {
		// A random handful, still asked in the written order unless the quiz shuffles.
		const chosen = new Set(
			shuffled(questions)
				.slice(0, q.questionCount)
				.map((x) => x.id)
		);
		picked = picked.filter((x) => chosen.has(x.id));
	}
	return picked.map((x) => {
		const ids = options.filter((o) => o.questionId === x.id).map((o) => o.id);
		// True stays before false.
		return { id: x.id, options: q.shuffle && x.type !== 'true_false' ? shuffled(ids) : ids };
	});
}

type RetryRules = Pick<Quiz, 'id' | 'maxAttempts' | 'retryWaitMinutes'>;

/** Attempts left to `visitor` (null: no limit) and the minutes to wait before the next one. */
async function retryState(tx: Writer, q: RetryRules, visitor: string) {
	const past = await tx
		.select({ passed: quizAttempt.passed, submittedAt: quizAttempt.submittedAt })
		.from(quizAttempt)
		.where(and(eq(quizAttempt.quizId, q.id), eq(quizAttempt.visitor, visitor)))
		.orderBy(desc(quizAttempt.id));
	const last = past[0];
	const wait =
		last?.passed === false && last.submittedAt && q.retryWaitMinutes
			? last.submittedAt.getTime() + q.retryWaitMinutes * 60_000 - Date.now()
			: 0;
	return {
		left: q.maxAttempts == null ? null : Math.max(0, q.maxAttempts - past.length),
		waitMinutes: wait > 0 ? Math.ceil(wait / 60_000) : 0
	};
}

/** Whether, and when, this visitor may try the quiz again: for a result page. */
export const retryFor = (q: RetryRules, visitor: string) => retryState(db, q, visitor);

/**
 * Opens an attempt for the browser `visitor`, or refuses it: attempts used up, or too soon after
 * the last fail. Every attempt opened counts, sent or not. The browser keeps the attempt's link
 * (see the quiz page's cookies) to come back to it.
 */
export async function startAttempt(q: Quiz, visitor: string, locale: string) {
	return db.transaction(async (tx) => {
		// Starts on one quiz take turns, so two tabs cannot both slip under the limit.
		await tx.select({ id: quiz.id }).from(quiz).where(eq(quiz.id, q.id)).for('update');
		const again = await retryState(tx, q, visitor);
		if (again.left === 0) throw new QuizRefused(m.quiz_err_used_up({ count: q.maxAttempts ?? 0 }));
		if (again.waitMinutes) throw new QuizRefused(m.quiz_err_wait({ minutes: again.waitMinutes }));

		const questions = await drawQuestions(q);
		if (!questions.length) throw new QuizRefused(m.quiz_err_closed());
		const token = newToken();
		await tx.insert(quizAttempt).values({
			token,
			quizId: q.id,
			visitor,
			locale,
			questions,
			deadline: q.timeLimitMinutes ? new Date(Date.now() + q.timeLimitMinutes * 60_000) : null
		});
		return token;
	});
}

/* ── Taking and marking ──────────────────────────────────────────────────────────────────── */

/** Whether an attempt can still be answered: not sent, and its clock (if any) not run out. */
export const isOpen = (a: Pick<Attempt, 'submittedAt' | 'deadline'>) =>
	!a.submittedAt && (!a.deadline || a.deadline.getTime() + GRACE_MS > Date.now());

/** An attempt by its token, with its quiz; or null. */
export async function attemptByToken(token: string) {
	if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
	const [row] = await db
		.select({ attempt: quizAttempt, quiz, level: quizLevel })
		.from(quizAttempt)
		.innerJoin(quiz, eq(quizAttempt.quizId, quiz.id))
		.innerJoin(quizLevel, eq(quiz.levelId, quizLevel.id))
		.where(eq(quizAttempt.token, token));
	return row ?? null;
}

/**
 * The attempt's questions as the visitor sees them, in its order. Which answers are right comes
 * along only when `reveal` (a pass, on a quiz that shows its answers).
 */
export async function attemptQuestions(drawn: DrawnQuestion[], reveal: boolean) {
	const ids = drawn.map((d) => d.id);
	if (!ids.length) return [];
	const [questions, options] = await Promise.all([
		db.select().from(quizQuestion).where(inArray(quizQuestion.id, ids)),
		db.select().from(quizOption).where(inArray(quizOption.questionId, ids))
	]);
	return drawn.flatMap((d) => {
		const q = questions.find((x) => x.id === d.id);
		if (!q) return [];
		return [
			{
				id: q.id,
				type: q.type,
				prompt: q.prompt,
				image: q.image,
				points: q.points,
				explanation: reveal ? q.explanation : null,
				options: d.options.flatMap((oid) => {
					const o = options.find((x) => x.id === oid);
					return o
						? [
								{
									id: o.id,
									slot: o.slot,
									text: o.text,
									isCorrect: reveal ? o.isCorrect : undefined
								}
							]
						: [];
				})
			}
		];
	});
}

/** The questions as the marker needs them: points, kind, and which answers are right now. */
async function markable(tx: Writer, drawn: DrawnQuestion[]): Promise<MarkedQuestion[]> {
	const ids = drawn.map((d) => d.id);
	if (!ids.length) return [];
	const [questions, options] = await Promise.all([
		tx.select().from(quizQuestion).where(inArray(quizQuestion.id, ids)),
		tx.select().from(quizOption).where(inArray(quizOption.questionId, ids))
	]);
	return drawn.flatMap((d) => {
		const q = questions.find((x) => x.id === d.id);
		if (!q) return [];
		return [
			{
				id: q.id,
				type: q.type,
				points: q.points,
				partialCredit: q.partialCredit,
				options: d.options,
				correct: options.filter((o) => o.questionId === q.id && o.isCorrect).map((o) => o.id)
			}
		];
	});
}

/**
 * Marks the attempt `token` from the posted answers, once: sending it again changes nothing.
 * Answers sent long after the clock ran out are not read: the attempt is marked as it stood. A pass
 * earns nothing yet: the certificate waits for a name and an email (`claimCertificate`).
 */
export async function submitAttempt(token: string, form: FormData) {
	return db.transaction(async (tx) => {
		const [a] = await tx
			.select()
			.from(quizAttempt)
			.where(eq(quizAttempt.token, token))
			.for('update');
		if (!a) throw new QuizRefused(m.quiz_err_not_found());
		if (a.submittedAt) return a;
		const [q] = await tx.select().from(quiz).where(eq(quiz.id, a.quizId));

		const late = a.deadline && Date.now() > a.deadline.getTime() + GRACE_MS;
		const answers = late ? {} : answersFromForm(form, a.questions);
		const marked = markAttempt(await markable(tx, a.questions), answers, q.passPercent);
		const values = {
			answers,
			earned: marked.earned,
			score: marked.score,
			maxScore: marked.maxScore,
			percent: marked.percent,
			passed: marked.passed,
			submittedAt: new Date()
		};
		await tx.update(quizAttempt).set(values).where(eq(quizAttempt.id, a.id));
		return { ...a, ...values };
	});
}

/* ── Certificates and rewards ────────────────────────────────────────────────────────────── */

type Attempt = typeof quizAttempt.$inferSelect;

/** `KQ-7XK4-9QMP`: printed, read out, typed into the check page. */
const certificateNumber = () => {
	const code = newTicketCode(8);
	return `KQ-${code.slice(0, 4)}-${code.slice(4)}`;
};

type Winner = { name: string; email: string };

/** A winner's own single-use code for this site, as the quiz's reward settings say. */
async function rewardCode(tx: Writer, q: Quiz, who: Winner) {
	if (!q.rewardKind || !q.rewardValue) return null;
	const expiresAt = q.rewardValidDays
		? new Date(Date.now() + q.rewardValidDays * 24 * 60 * 60_000)
		: null;
	for (let i = 0; i < 5; i++) {
		const code = `QZ-${newTicketCode(8)}`;
		const [res] = await tx
			.insert(discountCode)
			.values({
				code,
				description: `Quiz reward: ${tr(q.title)} — ${who.name}`.slice(0, 255),
				kind: q.rewardKind,
				value: q.rewardValue,
				minOrderAmount: q.rewardMinOrder ?? 0,
				maxDiscountAmount: q.rewardMaxAmount,
				appliesTo: q.rewardAppliesTo?.length ? q.rewardAppliesTo : null,
				expiresAt,
				usageLimit: 1,
				perCustomerLimit: 1
			})
			.onDuplicateKeyUpdate({ set: { code: sql`${discountCode.code}` } });
		if (res.affectedRows === 1) return { id: res.insertId, code, expiresAt };
	}
	throw new Error('Could not make a unique reward code');
}

/**
 * What happened when a passed attempt was given a name and an email: its certificate was issued,
 * or that address already held one for the quiz (sent to it again rather than shown here, so typing
 * someone else's address reveals nothing).
 */
export type Claim = 'issued' | 'held';

/**
 * Gives the passed attempt `token` the name and email its certificate goes to, once: the first
 * answer stands. Issues the certificate and its reward, and emails both, unless the address already
 * holds a certificate for the quiz: passing again earns no second reward.
 */
export async function claimCertificate(token: string, who: Winner): Promise<Claim> {
	const name = who.name.trim();
	const email = normalizeEmail(who.email);
	return db.transaction(async (tx) => {
		const [a] = await tx
			.select()
			.from(quizAttempt)
			.where(eq(quizAttempt.token, token))
			.for('update');
		if (!a?.passed) throw new QuizRefused(m.quiz_err_not_found());
		const [own] = await tx
			.select({ id: quizCertificate.id })
			.from(quizCertificate)
			.where(eq(quizCertificate.attemptId, a.id));
		if (own) return 'issued';
		if (a.email) return 'held';

		await tx.update(quizAttempt).set({ name, email }).where(eq(quizAttempt.id, a.id));
		const [q] = await tx.select().from(quiz).where(eq(quiz.id, a.quizId));
		const [held] = await tx
			.select({ certificate: quizCertificate, discount: discountCode })
			.from(quizCertificate)
			.leftJoin(discountCode, eq(quizCertificate.discountCodeId, discountCode.id))
			.where(and(eq(quizCertificate.quizId, q.id), eq(quizCertificate.email, email)))
			.for('update');
		if (held) {
			if (!held.certificate.revokedAt)
				await queueCertificateEmail(
					tx,
					held.certificate,
					held.discount,
					`quiz-certificate:${held.certificate.number}:attempt-${a.id}`
				);
			return 'held';
		}
		await issueCertificate(tx, { ...a, name, email }, q);
		return 'issued';
	});
}

/** The certificate for a passed attempt that has its winner's name and email, with its reward. */
async function issueCertificate(tx: Writer, a: Attempt & Winner, q: Quiz) {
	const [level] = await tx.select().from(quizLevel).where(eq(quizLevel.id, q.levelId));
	const reward = await rewardCode(tx, q, a);
	const token = newToken();

	let certificate: typeof quizCertificate.$inferSelect | null = null;
	for (let i = 0; i < 5 && !certificate; i++) {
		const values = {
			number: certificateNumber(),
			token,
			attemptId: a.id,
			quizId: q.id,
			name: a.name,
			email: a.email,
			locale: a.locale,
			quizTitle: q.title,
			levelName: level.name,
			percent: a.percent ?? 0,
			rewardText: q.rewardText,
			cafeCode: q.cafeCode,
			discountCodeId: reward?.id ?? null
		};
		const [res] = await tx
			.insert(quizCertificate)
			.values(values)
			.onDuplicateKeyUpdate({ set: { number: sql`${quizCertificate.number}` } });
		if (res.affectedRows === 1)
			certificate = {
				...values,
				id: res.insertId,
				issuedAt: new Date(),
				revokedAt: null,
				revokedReason: null,
				revokedBy: null
			};
	}
	if (!certificate) throw new Error('Could not number the certificate');
	await queueCertificateEmail(tx, certificate, reward, `quiz-certificate:${certificate.number}`);
}

/**
 * Queues the certificate email, worded as the certificate was issued, to the address it was earned
 * with. A `dedupe` key already queued sends nothing; without one it always sends.
 */
export async function queueCertificateEmail(
	tx: Writer,
	c: typeof quizCertificate.$inferSelect,
	discount: { code: string; expiresAt: Date | null } | null,
	dedupe?: string
) {
	const locale = asLocale(c.locale);
	return queueMessage(
		tx,
		'quiz.certificate',
		{ email: c.email, locale },
		{
			name: c.name,
			quiz_title: tr(c.quizTitle, locale),
			level: tr(c.levelName, locale),
			percent: String(Math.round(c.percent)),
			certificate_number: c.number,
			certificate_url: certificateUrl(c.token, locale),
			reward: rewardLines({ rewardText: c.rewardText, cafeCode: c.cafeCode, discount }, locale)
		},
		{ refType: 'quiz_certificate', refId: c.number, dedupe }
	);
}

/** The certificate's own page, as a full address: the link in the email and in its QR code. */
export const certificateUrl = (token: string, locale: string) =>
	absolute(siteHref(`/certificates/${token}`, asLocale(locale)));

/** The reward in words for the email, one line each, in the winner's language; empty when none. */
export function rewardLines(
	r: {
		rewardText: Localized | null;
		cafeCode: string | null;
		discount: { code: string; expiresAt: Date | null } | null;
	},
	locale: Locale
) {
	const o = { locale };
	const lines: string[] = [];
	const text = tr(r.rewardText, locale);
	if (text) lines.push(m.quiz_reward_line({ text }, o));
	if (r.cafeCode) lines.push(m.quiz_reward_cafe({ code: r.cafeCode }, o));
	if (r.discount) {
		lines.push(
			r.discount.expiresAt
				? m.quiz_reward_code_until(
						{ code: r.discount.code, date: longDate(r.discount.expiresAt, locale) },
						o
					)
				: m.quiz_reward_code({ code: r.discount.code }, o)
		);
	}
	return lines.join('\n\n');
}

export const longDate = (date: Date, locale: string) =>
	new Intl.DateTimeFormat(locale, {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'Africa/Addis_Ababa'
	}).format(date);

/** A certificate by its link token or its printed number, with what its page shows; or null. */
export async function findCertificate(by: { token: string } | { number: string }) {
	const where =
		'token' in by
			? eq(quizCertificate.token, by.token)
			: eq(quizCertificate.number, by.number.trim().toUpperCase());
	const [row] = await db
		.select({ certificate: quizCertificate, slug: quiz.slug, passPercent: quiz.passPercent })
		.from(quizCertificate)
		.innerJoin(quiz, eq(quizCertificate.quizId, quiz.id))
		.where(where);
	if (!row) return null;
	const c = row.certificate;
	return {
		number: c.number,
		token: c.token,
		name: c.name,
		quizTitle: c.quizTitle,
		levelName: c.levelName,
		percent: c.percent,
		issuedAt: c.issuedAt,
		revoked: Boolean(c.revokedAt),
		slug: row.slug,
		passPercent: row.passPercent
	};
}

/** The certificate's QR picture, pointing at its page. */
export const certificateQr = (token: string, locale: string) =>
	qrSvg(certificateUrl(token, locale));

/** The certificate and reward an attempt earned, for its result page; null when none. */
export async function attemptReward(attemptId: number) {
	const [row] = await db
		.select({
			certificate: quizCertificate,
			discount: { code: discountCode.code, expiresAt: discountCode.expiresAt }
		})
		.from(quizCertificate)
		.leftJoin(discountCode, eq(quizCertificate.discountCodeId, discountCode.id))
		.where(eq(quizCertificate.attemptId, attemptId));
	if (!row) return null;
	const c = row.certificate;
	return {
		token: c.token,
		number: c.number,
		revoked: Boolean(c.revokedAt),
		rewardText: c.rewardText,
		cafeCode: c.cafeCode,
		discount: row.discount?.code ? row.discount : null
	};
}
