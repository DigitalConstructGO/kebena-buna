import { and, asc, count, eq, isNull, sql } from 'drizzle-orm';
import { message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { postedForm } from '@nahu/admin-kit/server/files';
import { requirePermission } from '@nahu/admin-kit/server/permissions';
import { db } from '#lib/server/db/index.ts';
import { quiz, quizAttempt, quizLevel, quizQuestion } from '#lib/server/db/schema.ts';
import { enOf } from '#lib/server/localized.ts';
import { quizLevelOptions } from '#lib/server/options.ts';
import { refusal } from '#lib/server/content.ts';
import { saveQuiz } from '#lib/server/quizAdmin.ts';
import { quizProblems, quizSchema } from '#lib/schemas/quiz.ts';

/** Website › Quizzes: every quiz with its level, questions and how visitors are doing. */
export const load = async () => {
	const questions = db
		.select({ quizId: quizQuestion.quizId, n: count().as('n') })
		.from(quizQuestion)
		.where(and(eq(quizQuestion.isActive, true), isNull(quizQuestion.deletedAt)))
		.groupBy(quizQuestion.quizId)
		.as('questions');
	const attempts = db
		.select({
			quizId: quizAttempt.quizId,
			sent: sql<number>`count(${quizAttempt.submittedAt})`.as('sent'),
			passed: sql<number>`coalesce(sum(${quizAttempt.passed} = 1), 0)`.as('passed')
		})
		.from(quizAttempt)
		.groupBy(quizAttempt.quizId)
		.as('attempts');
	const [rows, levels] = await Promise.all([
		db
			.select({
				id: quiz.id,
				slug: quiz.slug,
				title: enOf(quiz.title),
				level: enOf(quizLevel.name),
				levelOrder: quizLevel.sortOrder,
				passPercent: quiz.passPercent,
				maxAttempts: quiz.maxAttempts,
				timeLimitMinutes: quiz.timeLimitMinutes,
				rewardKind: quiz.rewardKind,
				cafeCode: quiz.cafeCode,
				rewardText: quiz.rewardText,
				sortOrder: quiz.sortOrder,
				isActive: quiz.isActive,
				questions: questions.n,
				sent: attempts.sent,
				passed: attempts.passed
			})
			.from(quiz)
			.innerJoin(quizLevel, eq(quiz.levelId, quizLevel.id))
			.leftJoin(questions, eq(questions.quizId, quiz.id))
			.leftJoin(attempts, eq(attempts.quizId, quiz.id))
			.where(isNull(quiz.deletedAt))
			.orderBy(asc(quizLevel.sortOrder), asc(quiz.sortOrder), asc(quiz.id)),
		quizLevelOptions()
	]);
	return {
		rows: rows.map((r) => ({
			...r,
			questions: Number(r.questions ?? 0),
			sent: Number(r.sent ?? 0),
			passed: Number(r.passed ?? 0),
			hasReward: Boolean(
				r.rewardKind || r.cafeCode || Object.values(r.rewardText ?? {}).some(Boolean)
			)
		})),
		levels,
		addForm: await superValidate(
			{ levelId: levels[0]?.value, passPercent: 70, unlimitedAttempts: true },
			zod4(quizSchema),
			{ errors: false }
		)
	};
};

export const actions = {
	add: async (event) => {
		requirePermission(event.locals, 'content.manage');
		const posted = await postedForm(event.request);
		const form = await superValidate(posted, zod4(quizSchema));
		if (!form.valid)
			return message(form, { type: 'error', text: 'Check the form' }, { status: 400 });
		const problems = quizProblems(form.data);
		if (problems.length) {
			for (const p of problems) setError(form, p.field as never, p.text);
			return message(form, { type: 'error', text: problems[0].text }, { status: 400 });
		}
		try {
			await saveQuiz(event, form.data, posted);
		} catch (err) {
			const r = refusal(err);
			if (!r) throw err;
			if (r.field) setError(form, r.field as 'slug', r.text);
			return message(form, { type: 'error', text: r.text }, { status: 400 });
		}
		return message(form, { type: 'success', text: 'Quiz added. Now add its questions.' });
	}
};
