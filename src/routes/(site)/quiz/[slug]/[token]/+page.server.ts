import { error, fail, redirect } from '@sveltejs/kit';
import { message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import {
	attemptByToken,
	attemptQuestions,
	attemptReward,
	claimCertificate,
	isOpen,
	QuizRefused,
	retryFor,
	submitAttempt
} from '#lib/server/quiz.ts';
import { floodRefused, isTrapped } from '#lib/server/site.ts';
import { quizClaimSchema } from '#lib/schemas/quiz.ts';
import { siteHref } from '#lib/site/locale.ts';
import { tr } from '#lib/format.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import type { Actions, PageServerLoad } from './$types';

async function found(slug: string, token: string) {
	const row = await attemptByToken(token);
	if (!row || row.quiz.slug !== slug) error(404, 'Attempt not found');
	return row;
}

/**
 * One attempt: its questions while it is open, its result once sent. An attempt whose clock ran out
 * unsent is marked as it stood. A pass asks for the name and email its certificate goes to.
 */
export const load: PageServerLoad = async ({ params }) => {
	const row = await found(params.slug, params.token);
	const { quiz: q, level } = row;
	let a = row.attempt;
	if (!a.submittedAt && !isOpen(a)) {
		a = await submitAttempt(a.token, new FormData());
	}
	const base = {
		quiz: {
			slug: q.slug,
			title: q.title,
			passPercent: q.passPercent,
			timeLimitMinutes: q.timeLimitMinutes,
			hasReward: Boolean(q.rewardKind || q.cafeCode || tr(q.rewardText))
		},
		level: level.name
	};
	if (!a.submittedAt) {
		return {
			...base,
			state: 'open' as const,
			deadline: a.deadline?.toISOString() ?? null,
			questions: await attemptQuestions(a.questions, false)
		};
	}
	const reveal = Boolean(a.passed && q.showAnswersOnPass);
	const [questions, reward, again] = await Promise.all([
		reveal ? attemptQuestions(a.questions, true) : Promise.resolve([]),
		a.passed ? attemptReward(a.id) : Promise.resolve(null),
		a.passed ? Promise.resolve(null) : retryFor(q, a.visitor)
	]);
	return {
		...base,
		state: 'done' as const,
		name: a.name,
		passed: Boolean(a.passed),
		/** A pass not yet given a name and email: the form to claim the certificate shows. */
		claim:
			a.passed && !a.email ? await superValidate(zod4(quizClaimSchema), { id: 'claim' }) : null,
		/** The address given already held this quiz's certificate; it was sent there again. */
		held: Boolean(a.passed && a.email && !reward),
		percent: Number(a.percent ?? 0),
		score: Number(a.score ?? 0),
		maxScore: Number(a.maxScore ?? 0),
		answers: a.answers ?? {},
		earned: a.earned ?? {},
		questions,
		reward,
		again
	};
};

export const actions: Actions = {
	submit: async ({ params, request }) => {
		const { attempt: a } = await found(params.slug, params.token);
		await submitAttempt(a.token, await request.formData());
		redirect(303, siteHref(`/quiz/${params.slug}/${params.token}`, getLocale()));
	},
	claim: async (event) => {
		const { attempt: a } = await found(event.params.slug, event.params.token);
		const form = await superValidate(event.request, zod4(quizClaimSchema), { id: 'claim' });
		if (!form.valid) return fail(400, { form });
		if (isTrapped(form.data)) return message(form, 'ok');
		if (floodRefused(event, 'quiz-claim', 6)) return message(form, 'flood', { status: 429 });
		try {
			await claimCertificate(a.token, form.data);
		} catch (err) {
			if (!(err instanceof QuizRefused)) throw err;
			return setError(form, 'email', err.message);
		}
		redirect(303, siteHref(`/quiz/${event.params.slug}/${event.params.token}`, getLocale()));
	}
};
