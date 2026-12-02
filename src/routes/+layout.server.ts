import { loadFlash } from 'sveltekit-flash-message/server';
import { GEMINI_API_KEY } from '$app/env/private';
import { siteTextEdits } from '#lib/server/siteText.ts';
import { hasOpenQuiz } from '#lib/server/quiz.ts';

/**
 * The flash message a redirect carried (`redirect(…, { type, message }, cookies)`), the
 * dashboard's edits to the site's words, for the browser's copy of `#lib/i18n.ts`, whether the
 * site assistant is set up (no key, no chat button), and whether a quiz is open (no quiz, no link
 * to the quizzes in the menu or footer).
 */
export const load = loadFlash(async () => {
	const [siteText, quizOpen] = await Promise.all([siteTextEdits(), hasOpenQuiz()]);
	return { siteText, chatOn: Boolean(GEMINI_API_KEY), quizOpen };
});
