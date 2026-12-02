import { openQuizzes } from '#lib/server/quiz.ts';
import type { PageServerLoad } from './$types';

/** The coffee quizzes, by level, easiest first. */
export const load: PageServerLoad = async () => ({ levels: await openQuizzes() });
