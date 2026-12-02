/** The dashboard's quiz forms: levels, quizzes with their retry and reward settings, questions. */
import { z } from 'zod/v4';
import {
	DISCOUNT_KINDS,
	ORDER_ITEM_TYPES,
	QUIZ_OPTION_SLOTS,
	QUIZ_QUESTION_TYPES
} from '#lib/constants.ts';
import { LANGS, LANG_SUFFIX, type Lang } from '#lib/languages.ts';
import {
	amText,
	bool,
	boolTrue,
	enText,
	optionalInt,
	optionalMoney,
	optionalText,
	slug,
	sortOrder
} from './common.ts';
import { siteEmail, siteText } from './site.ts';

type Suffix = (typeof LANG_SUFFIX)[Lang];

/** `nameEn`, `nameAm`, … for one translated field: English as `en`, the rest as `other`. */
function translated<F extends string, E extends z.ZodType, O extends z.ZodType>(
	field: F,
	en: () => E,
	other: () => O
) {
	return Object.fromEntries(
		LANGS.map((l) => [`${field}${LANG_SUFFIX[l]}`, l === 'en' ? en() : other()])
	) as { [K in `${F}En`]: E } & { [K in `${F}${Exclude<Suffix, 'En'>}`]: O };
}

export const quizLevelSchema = z.object({
	...translated(
		'name',
		() => enText(80),
		() => amText(80)
	),
	...translated(
		'description',
		() => optionalText(500),
		() => optionalText(500)
	),
	sortOrder,
	status: boolTrue
});
export const quizLevelEditSchema = quizLevelSchema.extend({ id: z.coerce.number() });

const whole = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

export const quizSchema = z.object({
	slug: slug.max(80, 'At most 80 characters'),
	levelId: z.coerce.number().int().positive('Choose the level'),
	...translated(
		'title',
		() => enText(200),
		() => amText(200)
	),
	...translated(
		'intro',
		() => optionalText(2000),
		() => optionalText(2000)
	),
	image: z.file().optional(),
	passPercent: whole(1, 100).default(70),
	questionCount: optionalInt.pipe(z.number().int().min(1).nullable().optional()),
	timeLimitMinutes: optionalInt.pipe(z.number().int().min(1).max(600).nullable().optional()),
	/** Ticked, `maxAttempts` is ignored and anyone may try as often as they like. */
	unlimitedAttempts: boolTrue,
	maxAttempts: optionalInt.pipe(z.number().int().min(1).max(1000).nullable().optional()),
	retryWaitMinutes: whole(0, 10080).default(0),
	shuffle: boolTrue,
	showAnswersOnPass: boolTrue,

	...translated(
		'rewardText',
		() => optionalText(500),
		() => optionalText(500)
	),
	cafeCode: optionalText(64),
	/** Empty: no code for this site. */
	rewardKind: z.preprocess(
		(v) => (v === '' || v == null ? null : v),
		z.enum(DISCOUNT_KINDS).nullable().optional()
	),
	rewardValue: optionalMoney,
	rewardAppliesTo: z.array(z.enum(ORDER_ITEM_TYPES)).default([]),
	rewardMaxAmount: optionalMoney,
	rewardMinOrder: optionalMoney,
	rewardValidDays: optionalInt.pipe(z.number().int().min(1).max(3650).nullable().optional()),

	sortOrder,
	isActive: boolTrue
});
export const quizEditSchema = quizSchema.extend({ id: z.coerce.number() });
export type QuizForm = z.infer<typeof quizSchema>;

/** The settings a quiz form may not hold together, for its action to refuse under the field. */
export function quizProblems(d: QuizForm): { field: keyof QuizForm; text: string }[] {
	const out: { field: keyof QuizForm; text: string }[] = [];
	if (!d.unlimitedAttempts && !d.maxAttempts)
		out.push({ field: 'maxAttempts', text: 'Enter how many tries, or tick unlimited' });
	if (d.rewardKind && !d.rewardValue)
		out.push({ field: 'rewardValue', text: 'Enter how much the code takes off' });
	if (d.rewardKind === 'percent' && (d.rewardValue ?? 0) > 100)
		out.push({ field: 'rewardValue', text: 'A percentage is at most 100' });
	return out;
}

export const questionSchema = z.object({
	quizId: z.coerce.number(),
	type: z.enum(QUIZ_QUESTION_TYPES),
	...translated(
		'prompt',
		() => enText(1000),
		() => amText(1000)
	),
	...translated(
		'explanation',
		() => optionalText(1000),
		() => optionalText(1000)
	),
	...translated(
		'optionA',
		() => optionalText(300),
		() => optionalText(300)
	),
	...translated(
		'optionB',
		() => optionalText(300),
		() => optionalText(300)
	),
	...translated(
		'optionC',
		() => optionalText(300),
		() => optionalText(300)
	),
	...translated(
		'optionD',
		() => optionalText(300),
		() => optionalText(300)
	),
	...translated(
		'optionE',
		() => optionalText(300),
		() => optionalText(300)
	),
	...translated(
		'optionF',
		() => optionalText(300),
		() => optionalText(300)
	),
	/** The slots that are right: `['B']`, `['A', 'C']`. True or false: `A` is true, `B` false. */
	correct: z.array(z.enum(QUIZ_OPTION_SLOTS)).default([]),
	image: z.file().optional(),
	points: whole(1, 100).default(1),
	partialCredit: bool,
	sortOrder,
	isActive: boolTrue
});
export const questionEditSchema = questionSchema.extend({ id: z.coerce.number() });
export type QuestionForm = z.infer<typeof questionSchema>;

/** The answer slots a question form fills in English (true or false fills A and B itself). */
export const filledSlots = (d: Record<string, unknown>) =>
	d.type === 'true_false'
		? (['A', 'B'] as const)
		: QUIZ_OPTION_SLOTS.filter((s) => {
				const v = d[`option${s}En`];
				return typeof v === 'string' && v.trim() !== '';
			});

/** What makes a question unanswerable, for its action to refuse under the field. */
export function questionProblems(d: QuestionForm): { field: keyof QuestionForm; text: string }[] {
	const filled = filledSlots(d) as readonly string[];
	const correct = d.correct.filter((s) => filled.includes(s));
	const out: { field: keyof QuestionForm; text: string }[] = [];
	if (d.type !== 'true_false' && filled.length < 2)
		out.push({ field: 'optionBEn', text: 'Write at least two answers in English' });
	if (d.correct.some((s) => !filled.includes(s)))
		out.push({ field: 'correct', text: 'An answer marked right has no English text' });
	if (d.type === 'multiple' ? correct.length < 1 : correct.length !== 1)
		out.push({
			field: 'correct',
			text:
				d.type === 'multiple' ? 'Mark at least one right answer' : 'Mark exactly one right answer'
		});
	return out;
}

export const revokeCertificateSchema = z.object({
	id: z.coerce.number(),
	reason: z.string().trim().min(1, 'Say why').max(255)
});

/** Starting a quiz on the site: nothing to fill in but the trap for robots. */
export const quizStartSchema = z.object({
	website: z.string().default('')
});

/** After a pass: the name printed on the certificate and the address it is emailed to. */
export const quizClaimSchema = z.object({
	name: siteText(120),
	email: siteEmail,
	website: z.string().default('')
});
