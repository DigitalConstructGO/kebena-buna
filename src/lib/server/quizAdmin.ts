/**
 * The dashboard's quiz writes: quizzes with their settings, questions with their answers, and the
 * certificates staff revoke, restore or send again.
 */
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';
import { recordAudit } from '@nahu/admin-kit/server/audit';
import { storeFileFields } from '@nahu/admin-kit/server/files';
import { WriteRefused } from '@nahu/admin-kit/server/childCrud';
import { deletionStamp } from '@nahu/admin-kit/server/softDelete';
import { db } from '#lib/server/db/index.ts';
import {
	discountCode,
	quiz,
	quizAttempt,
	quizCertificate,
	quizOption,
	quizQuestion
} from '#lib/server/db/schema.ts';
import { flatLocalized, packLocalized, toLocalized } from '#lib/server/localized.ts';
import { queueCertificateEmail } from '#lib/server/quiz.ts';
import { tr } from '#lib/format.ts';
import { LANGS, LANG_SUFFIX } from '#lib/languages.ts';
import { QUIZ_OPTION_SLOTS, type OrderItemType, type QuizOptionSlot } from '#lib/constants.ts';
import { filledSlots, type QuestionForm, type QuizForm } from '#lib/schemas/quiz.ts';

const QUIZ_TEXT = ['title', 'intro', 'rewardText'];
const QUESTION_TEXT = ['prompt', 'explanation'];

/** Adds or edits a quiz. A taken address is refused under its field. */
export async function saveQuiz(event: RequestEvent, data: QuizForm, posted: FormData, id?: number) {
	const [taken] = await db.select({ id: quiz.id }).from(quiz).where(eq(quiz.slug, data.slug));
	if (taken && taken.id !== id) throw new WriteRefused('slug', 'This address is taken');

	const userId = event.locals.user?.id;
	const values: Record<string, unknown> = { ...data };
	delete values.id;
	delete values.unlimitedAttempts;
	values.maxAttempts = data.unlimitedAttempts ? null : data.maxAttempts;
	values.rewardAppliesTo = data.rewardAppliesTo.length ? data.rewardAppliesTo : null;
	if (!data.rewardKind) {
		Object.assign(values, {
			rewardKind: null,
			rewardValue: null,
			rewardMaxAmount: null,
			rewardMinOrder: null,
			rewardValidDays: null,
			rewardAppliesTo: null
		});
	}
	await storeFileFields(values, ['image'], posted);
	packLocalized(values, QUIZ_TEXT);
	const row = values as Partial<typeof quiz.$inferInsert>;

	return db.transaction(async (tx) => {
		if (id) {
			const [before] = await tx.select().from(quiz).where(eq(quiz.id, id)).for('update');
			await tx
				.update(quiz)
				.set({ ...row, updatedBy: userId })
				.where(eq(quiz.id, id));
			await recordAudit(tx, event, {
				table: 'quiz',
				recordId: id,
				action: 'update',
				before,
				after: row
			});
			return id;
		}
		const [res] = await tx
			.insert(quiz)
			.values({ ...(row as typeof quiz.$inferInsert), createdBy: userId });
		await recordAudit(tx, event, { table: 'quiz', recordId: res.insertId, action: 'create' });
		return res.insertId;
	});
}

/** A quiz's row spread out for its edit form. */
export function quizFormValues(q: typeof quiz.$inferSelect) {
	return {
		...q,
		...flatLocalized(q, QUIZ_TEXT),
		image: undefined,
		unlimitedAttempts: q.maxAttempts == null,
		rewardKind: q.rewardKind ?? '',
		rewardAppliesTo: (q.rewardAppliesTo ?? []) as OrderItemType[]
	};
}

/** Takes a quiz off the site (soft delete), freeing its address. Attempts and certificates stay. */
export async function deleteQuiz(event: RequestEvent, id: number) {
	await db.transaction(async (tx) => {
		await tx
			.update(quiz)
			.set({
				...deletionStamp(event.locals.user?.id),
				isActive: false,
				slug: sql`left(concat(${quiz.slug}, '-deleted-', ${quiz.id}), 80)`
			})
			.where(and(eq(quiz.id, id), isNull(quiz.deletedAt)));
		await recordAudit(tx, event, { table: 'quiz', recordId: id, action: 'delete' });
	});
}

/**
 * Adds or edits a question and its answers. Answers keep their slot (A–F) and id, so a past
 * attempt still points at the same answers; a slot emptied is removed.
 */
export async function saveQuestion(
	event: RequestEvent,
	data: QuestionForm,
	posted: FormData,
	id?: number
) {
	const userId = event.locals.user?.id;
	const slots = filledSlots(data) as readonly string[];
	const options = slots.map((slot) => ({
		slot,
		text:
			data.type === 'true_false'
				? null
				: toLocalized(data as unknown as Record<string, unknown>, `option${slot}`),
		isCorrect: (data.correct as string[]).includes(slot)
	}));

	const values: Record<string, unknown> = { ...data };
	for (const slot of QUIZ_OPTION_SLOTS)
		for (const lang of LANGS) delete values[`option${slot}${LANG_SUFFIX[lang]}`];
	delete values.id;
	delete values.correct;
	if (data.type !== 'multiple') values.partialCredit = false;
	await storeFileFields(values, ['image'], posted);
	packLocalized(values, QUESTION_TEXT);
	const row = values as Partial<typeof quizQuestion.$inferInsert>;

	return db.transaction(async (tx) => {
		let questionId = id;
		if (questionId) {
			const [before] = await tx
				.select()
				.from(quizQuestion)
				.where(and(eq(quizQuestion.id, questionId), eq(quizQuestion.quizId, data.quizId)))
				.for('update');
			if (!before) throw new WriteRefused(null, 'Question not found');
			await tx
				.update(quizQuestion)
				.set({ ...row, updatedBy: userId })
				.where(eq(quizQuestion.id, questionId));
			await recordAudit(tx, event, {
				table: 'quiz_question',
				recordId: questionId,
				action: 'update',
				before,
				after: { ...row, options }
			});
		} else {
			const [res] = await tx
				.insert(quizQuestion)
				.values({ ...(row as typeof quizQuestion.$inferInsert), createdBy: userId });
			questionId = res.insertId;
			await recordAudit(tx, event, {
				table: 'quiz_question',
				recordId: questionId,
				action: 'create'
			});
		}

		const existing = await tx
			.select({ id: quizOption.id, slot: quizOption.slot })
			.from(quizOption)
			.where(eq(quizOption.questionId, questionId));
		for (const o of options) {
			const had = existing.find((e) => e.slot === o.slot);
			if (had) await tx.update(quizOption).set(o).where(eq(quizOption.id, had.id));
			else await tx.insert(quizOption).values({ ...o, questionId });
		}
		const gone = existing.filter((e) => !slots.includes(e.slot)).map((e) => e.id);
		if (gone.length) await tx.delete(quizOption).where(inArray(quizOption.id, gone));
		return questionId;
	});
}

/** The quiz's questions with their answers, each spread out for its edit form. */
export async function questionsOf(quizId: number) {
	const questions = await db
		.select()
		.from(quizQuestion)
		.where(and(eq(quizQuestion.quizId, quizId), isNull(quizQuestion.deletedAt)))
		.orderBy(quizQuestion.sortOrder, quizQuestion.id);
	const options = questions.length
		? await db
				.select()
				.from(quizOption)
				.where(
					inArray(
						quizOption.questionId,
						questions.map((q) => q.id)
					)
				)
		: [];
	return questions.map((q) => {
		const own = options.filter((o) => o.questionId === q.id);
		const flat: Record<string, string> = {};
		for (const o of own) {
			for (const lang of LANGS) flat[`option${o.slot}${LANG_SUFFIX[lang]}`] = o.text?.[lang] ?? '';
		}
		return {
			...q,
			...flatLocalized(q, QUESTION_TEXT),
			...flat,
			image: undefined,
			imageFile: q.image,
			correct: own.filter((o) => o.isCorrect).map((o) => o.slot as QuizOptionSlot),
			answers: own.length,
			promptText: tr(q.prompt)
		};
	});
}

export async function deleteQuestion(event: RequestEvent, quizId: number, id: number) {
	await db.transaction(async (tx) => {
		await tx
			.update(quizQuestion)
			.set(deletionStamp(event.locals.user?.id))
			.where(and(eq(quizQuestion.id, id), eq(quizQuestion.quizId, quizId)));
		await recordAudit(tx, event, { table: 'quiz_question', recordId: id, action: 'delete' });
	});
}

/* ── Certificates ────────────────────────────────────────────────────────────────────────── */

/**
 * Revokes a certificate: its page and the check say so. Its reward code stops working too, unless
 * it was already used.
 */
export async function revokeCertificate(event: RequestEvent, id: number, reason: string) {
	await db.transaction(async (tx) => {
		const [c] = await tx
			.select()
			.from(quizCertificate)
			.where(eq(quizCertificate.id, id))
			.for('update');
		if (!c || c.revokedAt) return;
		await tx
			.update(quizCertificate)
			.set({ revokedAt: new Date(), revokedReason: reason, revokedBy: event.locals.user?.id })
			.where(eq(quizCertificate.id, id));
		if (c.discountCodeId)
			await tx
				.update(discountCode)
				.set({ isActive: false })
				.where(eq(discountCode.id, c.discountCodeId));
		await recordAudit(tx, event, {
			table: 'quiz_certificate',
			recordId: id,
			action: 'update',
			before: { revokedAt: null },
			after: { revokedAt: new Date(), revokedReason: reason }
		});
	});
}

export async function restoreCertificate(event: RequestEvent, id: number) {
	await db.transaction(async (tx) => {
		const [c] = await tx
			.select()
			.from(quizCertificate)
			.where(eq(quizCertificate.id, id))
			.for('update');
		if (!c?.revokedAt) return;
		await tx
			.update(quizCertificate)
			.set({ revokedAt: null, revokedReason: null, revokedBy: null })
			.where(eq(quizCertificate.id, id));
		if (c.discountCodeId)
			await tx
				.update(discountCode)
				.set({ isActive: true })
				.where(eq(discountCode.id, c.discountCodeId));
		await recordAudit(tx, event, {
			table: 'quiz_certificate',
			recordId: id,
			action: 'update',
			before: { revokedAt: c.revokedAt },
			after: { revokedAt: null }
		});
	});
}

/** Sends the certificate email again, as it was first worded, to the address it was earned with. */
export async function resendCertificate(id: number) {
	const [row] = await db
		.select({ c: quizCertificate, discount: discountCode })
		.from(quizCertificate)
		.leftJoin(discountCode, eq(quizCertificate.discountCodeId, discountCode.id))
		.where(eq(quizCertificate.id, id));
	if (!row || row.c.revokedAt) return 0;
	return db.transaction((tx) => queueCertificateEmail(tx, row.c, row.discount));
}

/** How a quiz has gone: attempts sent, passes, certificates. */
export async function quizStats(quizId: number) {
	const [[a], [c]] = await Promise.all([
		db
			.select({
				started: sql<number>`count(*)`.mapWith(Number),
				sent: sql<number>`count(${quizAttempt.submittedAt})`.mapWith(Number),
				passed: sql<number>`coalesce(sum(${quizAttempt.passed} = 1), 0)`.mapWith(Number),
				average: sql<number>`coalesce(avg(${quizAttempt.percent}), 0)`.mapWith(Number)
			})
			.from(quizAttempt)
			.where(eq(quizAttempt.quizId, quizId)),
		db
			.select({ n: sql<number>`count(*)`.mapWith(Number) })
			.from(quizCertificate)
			.where(eq(quizCertificate.quizId, quizId))
	]);
	return { ...a, certificates: c.n };
}
