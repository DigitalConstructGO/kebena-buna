/**
 * Marking a quiz attempt, apart from the database so it can be tested on its own. Only the server
 * marks: the browser never learns which answers are right before the attempt is sent.
 *
 * - One answer (and true or false): the question's points when the one pick is right.
 * - Multiple answers: all its points when the picks are exactly the right ones. With partial
 *   credit, each right pick earns its share and each wrong pick takes one share back, never below
 *   nothing, so ticking every box earns nothing.
 *
 * The percent is of the points the attempt was given; it passes at the quiz's mark or above.
 */
import type { QuizQuestionType } from '#lib/constants.ts';

export type MarkedQuestion = {
	id: number;
	type: QuizQuestionType;
	points: number;
	partialCredit: boolean;
	/** The answers shown, in any order. */
	options: number[];
	/** Those of them that are right. */
	correct: number[];
};

export type Marking = {
	earned: Record<string, number>;
	score: number;
	maxScore: number;
	percent: number;
	passed: boolean;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

/** The points `picked` earns on `q`. Picks that are not among its answers are ignored. */
export function markQuestion(q: MarkedQuestion, picked: readonly number[]): number {
	const shown = new Set(q.options);
	const picks = [...new Set(picked)].filter((id) => shown.has(id));
	const correct = new Set(q.correct.filter((id) => shown.has(id)));
	if (!correct.size || !picks.length) return 0;

	if (q.type !== 'multiple') return picks.length === 1 && correct.has(picks[0]) ? q.points : 0;

	const right = picks.filter((id) => correct.has(id)).length;
	const wrong = picks.length - right;
	if (!q.partialCredit) return right === correct.size && wrong === 0 ? q.points : 0;
	return r2(q.points * Math.max(0, (right - wrong) / correct.size));
}

/** Marks every question the attempt was given against `answers` (question id → picks). */
export function markAttempt(
	questions: readonly MarkedQuestion[],
	answers: Record<string, readonly number[]>,
	passPercent: number
): Marking {
	const earned: Record<string, number> = {};
	let score = 0;
	let maxScore = 0;
	for (const q of questions) {
		const points = markQuestion(q, answers[q.id] ?? []);
		earned[q.id] = points;
		score += points;
		maxScore += q.points;
	}
	score = r2(score);
	const percent = maxScore > 0 ? r2((score * 100) / maxScore) : 0;
	return {
		earned,
		score,
		maxScore,
		percent,
		passed: maxScore > 0 && percent + 1e-9 >= passPercent
	};
}

/**
 * The picks in a posted attempt: each question's inputs are named `q{id}` (one radio, or several
 * checkboxes), their values option ids. Only the questions and answers the attempt was given count.
 */
export function answersFromForm(
	form: FormData,
	questions: readonly { id: number; options: readonly number[] }[]
): Record<string, number[]> {
	const answers: Record<string, number[]> = {};
	for (const q of questions) {
		const shown = new Set(q.options);
		const picks = form
			.getAll(`q${q.id}`)
			.map((v) => Number(v))
			.filter((id) => Number.isInteger(id) && shown.has(id));
		if (picks.length) answers[q.id] = [...new Set(picks)];
	}
	return answers;
}
