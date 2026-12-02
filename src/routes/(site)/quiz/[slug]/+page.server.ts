import { error, fail, redirect, type Cookies } from '@sveltejs/kit';
import { message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import {
	attemptByToken,
	isOpen,
	newToken,
	openQuiz,
	QuizRefused,
	startAttempt
} from '#lib/server/quiz.ts';
import { floodRefused, isTrapped } from '#lib/server/site.ts';
import { quizStartSchema } from '#lib/schemas/quiz.ts';
import { siteHref } from '#lib/site/locale.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import type { Actions, PageServerLoad } from './$types';

/** The browser that opened an attempt keeps its link here, to come back to it. */
const cookieOf = (quizId: number) => `kq_${quizId}`;
/** Who this browser is to the quiz: attempts and waits are counted by it. */
const VISITOR = 'kq_v';
const kept = { path: '/', httpOnly: true, sameSite: 'lax' } as const;

/** This browser's visitor id, made on its first quiz. */
function visitorOf(cookies: Cookies) {
	const known = cookies.get(VISITOR);
	if (known && /^[A-Za-z0-9_-]{32}$/.test(known)) return known;
	const made = newToken();
	cookies.set(VISITOR, made, { ...kept, maxAge: 60 * 60 * 24 * 365 });
	return made;
}

async function found(slug: string) {
	const q = await openQuiz(slug);
	if (!q) error(404, 'Quiz not found');
	return q;
}

/** A quiz's introduction and its start button; or the way back to an attempt left open. */
export const load: PageServerLoad = async ({ params, cookies }) => {
	const { quiz, card, level } = await found(params.slug);
	const last = cookies.get(cookieOf(quiz.id));
	const mine = last ? await attemptByToken(last) : null;
	const own = mine && mine.attempt.quizId === quiz.id ? mine.attempt : null;
	return {
		quiz: card,
		level: { name: level.name },
		reward: {
			text: quiz.rewardText,
			cafe: Boolean(quiz.cafeCode),
			code: Boolean(quiz.rewardKind)
		},
		open: own && isOpen(own) ? own.token : null,
		last: own?.submittedAt ? own.token : null,
		form: await superValidate(zod4(quizStartSchema))
	};
};

export const actions: Actions = {
	start: async (event) => {
		const { quiz } = await found(event.params.slug);
		const form = await superValidate(event.request, zod4(quizStartSchema));
		if (!form.valid) return fail(400, { form });
		if (isTrapped(form.data)) return message(form, 'ok');
		if (floodRefused(event, 'quiz', 6)) return message(form, 'flood', { status: 429 });
		const locale = getLocale();
		let token: string;
		try {
			token = await startAttempt(quiz, visitorOf(event.cookies), locale);
		} catch (err) {
			if (!(err instanceof QuizRefused)) throw err;
			return message(form, err.message, { status: 400 });
		}
		event.cookies.set(cookieOf(quiz.id), token, { ...kept, maxAge: 60 * 60 * 24 * 30 });
		redirect(303, siteHref(`/quiz/${quiz.slug}/${token}`, locale));
	}
};
