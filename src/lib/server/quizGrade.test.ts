import { describe, expect, it } from 'vitest';
import { answersFromForm, markAttempt, markQuestion, type MarkedQuestion } from './quizGrade.ts';

const single: MarkedQuestion = {
	id: 1,
	type: 'single',
	points: 2,
	partialCredit: false,
	options: [10, 11, 12],
	correct: [11]
};
const multi: MarkedQuestion = {
	id: 2,
	type: 'multiple',
	points: 4,
	partialCredit: false,
	options: [20, 21, 22, 23],
	correct: [20, 22]
};
const partial: MarkedQuestion = { ...multi, id: 3, partialCredit: true };
const truth: MarkedQuestion = {
	id: 4,
	type: 'true_false',
	points: 1,
	partialCredit: false,
	options: [40, 41],
	correct: [40]
};

describe('markQuestion', () => {
	it('gives one-answer questions their points only for the right pick', () => {
		expect(markQuestion(single, [11])).toBe(2);
		expect(markQuestion(single, [10])).toBe(0);
		expect(markQuestion(single, [])).toBe(0);
		expect(markQuestion(single, [10, 11])).toBe(0);
		expect(markQuestion(truth, [40])).toBe(1);
		expect(markQuestion(truth, [41])).toBe(0);
	});

	it('wants exactly the right set without partial credit', () => {
		expect(markQuestion(multi, [20, 22])).toBe(4);
		expect(markQuestion(multi, [22, 20, 20])).toBe(4);
		expect(markQuestion(multi, [20])).toBe(0);
		expect(markQuestion(multi, [20, 21, 22])).toBe(0);
	});

	it('shares the points with partial credit, wrong picks taking shares back', () => {
		expect(markQuestion(partial, [20, 22])).toBe(4);
		expect(markQuestion(partial, [20])).toBe(2);
		expect(markQuestion(partial, [20, 21])).toBe(0);
		expect(markQuestion(partial, [20, 21, 22])).toBe(2);
		expect(markQuestion(partial, [20, 21, 22, 23])).toBe(0);
	});

	it('ignores picks that were not among the answers shown', () => {
		expect(markQuestion(single, [99])).toBe(0);
		expect(markQuestion(multi, [20, 22, 99])).toBe(4);
	});

	it('gives nothing for a question with no right answer', () => {
		expect(markQuestion({ ...single, correct: [] }, [11])).toBe(0);
	});
});

describe('markAttempt', () => {
	const qs = [single, multi, partial, truth];

	it('adds up points and passes at the mark', () => {
		const m = markAttempt(qs, { 1: [11], 2: [20, 22], 3: [20], 4: [41] }, 70);
		expect(m.earned).toEqual({ 1: 2, 2: 4, 3: 2, 4: 0 });
		expect(m.score).toBe(8);
		expect(m.maxScore).toBe(11);
		expect(m.percent).toBe(72.73);
		expect(m.passed).toBe(true);
	});

	it('fails below the mark and passes exactly on it', () => {
		expect(markAttempt([single, truth], { 1: [11] }, 70).passed).toBe(false);
		expect(markAttempt([single, truth], { 1: [11], 4: [40] }, 100).passed).toBe(true);
		expect(markAttempt([multi], { 2: [20, 22] }, 100).percent).toBe(100);
	});

	it('counts an unanswered question as nothing', () => {
		const m = markAttempt(qs, {}, 50);
		expect(m.score).toBe(0);
		expect(m.passed).toBe(false);
	});

	it('never passes an empty quiz', () => {
		expect(markAttempt([], {}, 0).passed).toBe(false);
	});
});

describe('answersFromForm', () => {
	it('reads radios and checkboxes, keeping only answers that were shown', () => {
		const form = new FormData();
		form.append('q1', '11');
		form.append('q2', '20');
		form.append('q2', '22');
		form.append('q2', '99');
		form.append('q2', 'x');
		form.append('q9', '90');
		expect(answersFromForm(form, [single, multi, truth])).toEqual({ 1: [11], 2: [20, 22] });
	});
});
