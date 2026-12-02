import { error } from '@sveltejs/kit';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { message, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { redirect } from 'sveltekit-flash-message/server';
import { postedForm } from '@nahu/admin-kit/server/files';
import { requirePermission } from '@nahu/admin-kit/server/permissions';
import { db } from '#lib/server/db/index.ts';
import { quiz, quizAttempt, quizLevel } from '#lib/server/db/schema.ts';
import { enOf } from '#lib/server/localized.ts';
import { stampsOf } from '#lib/server/people.ts';
import { idParam } from '#lib/server/records.ts';
import { quizLevelOptions } from '#lib/server/options.ts';
import { refusal } from '#lib/server/content.ts';
import {
	deleteQuestion,
	deleteQuiz,
	questionsOf,
	quizFormValues,
	quizStats,
	saveQuestion,
	saveQuiz
} from '#lib/server/quizAdmin.ts';
import {
	questionEditSchema,
	questionProblems,
	questionSchema,
	quizEditSchema,
	quizProblems,
	type QuestionForm
} from '#lib/schemas/quiz.ts';

async function found(raw: string) {
	const id = idParam(raw, 'Quiz');
	const [row] = await db
		.select({ quiz, level: enOf(quizLevel.name) })
		.from(quiz)
		.innerJoin(quizLevel, eq(quiz.levelId, quizLevel.id))
		.where(and(eq(quiz.id, id), isNull(quiz.deletedAt)));
	if (!row) error(404, 'Quiz not found');
	return row;
}

/** One quiz: its settings and reward, its questions, and how visitors have done. */
export const load = async ({ params }) => {
	const { quiz: q, level } = await found(params.id);
	const [questions, stats, recent, stamps, levels] = await Promise.all([
		questionsOf(q.id),
		quizStats(q.id),
		db
			.select({
				id: quizAttempt.id,
				name: quizAttempt.name,
				email: quizAttempt.email,
				percent: quizAttempt.percent,
				passed: quizAttempt.passed,
				startedAt: quizAttempt.startedAt,
				submittedAt: quizAttempt.submittedAt
			})
			.from(quizAttempt)
			.where(eq(quizAttempt.quizId, q.id))
			.orderBy(desc(quizAttempt.id))
			.limit(20),
		stampsOf(q),
		quizLevelOptions()
	]);
	return {
		quiz: { ...q, titleText: (q.title as Record<string, string>).en ?? q.slug, level },
		questions,
		stats,
		recent,
		stamps,
		levels,
		editForm: await superValidate(quizFormValues(q), zod4(quizEditSchema), {
			errors: false,
			id: 'quiz'
		}),
		addForm: await superValidate(
			{
				quizId: q.id,
				type: 'single',
				points: 1,
				sortOrder: (questions.at(-1)?.sortOrder ?? 0) + 1
			},
			zod4(questionSchema),
			{ errors: false, id: 'addQuestion' }
		),
		questionForm: await superValidate({ quizId: q.id }, zod4(questionEditSchema), {
			errors: false,
			id: 'editQuestion'
		})
	};
};

/** Runs a question save, answering a refusal under its field. */
async function questionWrite(
	event: Parameters<typeof saveQuestion>[0],
	schema: typeof questionSchema | typeof questionEditSchema,
	formId: string,
	quizId: number
) {
	requirePermission(event.locals, 'content.manage');
	const posted = await postedForm(event.request);
	const form = await superValidate(posted, zod4(schema), { id: formId });
	if (!form.valid) return message(form, { type: 'error', text: 'Check the form' }, { status: 400 });
	if (form.data.quizId !== quizId) error(400, 'Wrong quiz');
	const data = form.data as QuestionForm & { id?: number };
	const problems = questionProblems(data);
	if (problems.length) {
		for (const p of problems) setError(form, p.field as never, p.text);
		return message(form, { type: 'error', text: problems[0].text }, { status: 400 });
	}
	try {
		await saveQuestion(event, data, posted, data.id);
	} catch (err) {
		const r = refusal(err);
		if (!r) throw err;
		if (r.field) setError(form, r.field as never, r.text);
		return message(form, { type: 'error', text: r.text }, { status: 400 });
	}
	return message(form, { type: 'success', text: data.id ? 'Question saved' : 'Question added' });
}

export const actions = {
	edit: async (event) => {
		requirePermission(event.locals, 'content.manage');
		const { quiz: q } = await found(event.params.id);
		const posted = await postedForm(event.request);
		const form = await superValidate(posted, zod4(quizEditSchema), { id: 'quiz' });
		if (!form.valid)
			return message(form, { type: 'error', text: 'Check the form' }, { status: 400 });
		const problems = quizProblems(form.data);
		if (problems.length) {
			for (const p of problems) setError(form, p.field as never, p.text);
			return message(form, { type: 'error', text: problems[0].text }, { status: 400 });
		}
		try {
			await saveQuiz(event, form.data, posted, q.id);
		} catch (err) {
			const r = refusal(err);
			if (!r) throw err;
			if (r.field) setError(form, r.field as 'slug', r.text);
			return message(form, { type: 'error', text: r.text }, { status: 400 });
		}
		return message(form, { type: 'success', text: 'Quiz saved' });
	},
	addQuestion: async (event) => {
		const { quiz: q } = await found(event.params.id);
		return questionWrite(event, questionSchema, 'addQuestion', q.id);
	},
	editQuestion: async (event) => {
		const { quiz: q } = await found(event.params.id);
		return questionWrite(event, questionEditSchema, 'editQuestion', q.id);
	},
	deleteQuestion: async (event) => {
		requirePermission(event.locals, 'content.manage');
		const { quiz: q } = await found(event.params.id);
		const id = Number((await event.request.formData()).get('id'));
		await deleteQuestion(event, q.id, id);
		return { message: { type: 'success', text: 'Question removed' } };
	},
	delete: async (event) => {
		requirePermission(event.locals, 'content.manage');
		const { quiz: q } = await found(event.params.id);
		await deleteQuiz(event, q.id);
		redirect(
			'/dashboard/content/quizzes',
			{ type: 'success', message: 'Quiz deleted' },
			event.cookies
		);
	}
};
