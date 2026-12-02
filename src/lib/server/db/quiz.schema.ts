/**
 * The coffee quiz: levels, quizzes and their questions, written in the dashboard; attempts by
 * visitors, who start with nothing to fill in and give a name and an email only after a pass; and
 * the certificates a pass earns, which anyone can check by their QR code or number.
 *
 * A pass may carry a reward: words staff write (a cup at the café), a code from the café's own
 * system typed in as it is, and a single-use discount code for this site made for each winner.
 */
import { relations, sql } from 'drizzle-orm';
import {
	bigint,
	boolean,
	datetime,
	decimal,
	index,
	int,
	json,
	mysqlTable,
	smallint,
	tinyint,
	uniqueIndex,
	varchar
} from 'drizzle-orm/mysql-core';
import { bigId, file, id, lesserFields, localized, secureFields, status, userRef } from './fields';
import { discountCode } from './orders.schema';
import { DISCOUNT_KINDS, QUIZ_QUESTION_TYPES } from '../../constants';

/** Beginner, Enthusiast, Expert: how the quizzes are grouped on the site, easiest first. */
export const quizLevel = mysqlTable('quiz_level', {
	id: id(),
	name: localized('name').notNull(),
	description: localized('description'),
	sortOrder: smallint('sort_order').default(0).notNull(),
	...lesserFields
});

export const quiz = mysqlTable(
	'quiz',
	{
		id: id(),
		/** Its address: `/quiz/{slug}`. */
		slug: varchar('slug', { length: 80 }).notNull().unique(),
		levelId: int('level_id')
			.notNull()
			.references(() => quizLevel.id, { onDelete: 'restrict' }),
		title: localized('title').notNull(),
		intro: localized('intro'),
		image: file('image'),
		/** The share of the points needed to pass, 1–100. */
		passPercent: tinyint('pass_percent').default(70).notNull(),
		/** Questions drawn for each attempt from those switched on; null asks them all. */
		questionCount: smallint('question_count'),
		/** Null: no clock. */
		timeLimitMinutes: smallint('time_limit_minutes'),
		/** Attempts allowed per visitor (per browser); null is unlimited. */
		maxAttempts: smallint('max_attempts'),
		/** How long to wait after a failed attempt before the next one. */
		retryWaitMinutes: smallint('retry_wait_minutes').default(0).notNull(),
		/** Questions and their answers in a new order for each attempt. */
		shuffle: boolean('shuffle').default(true).notNull(),
		/** After a pass, show which answers were right and why. A fail only ever shows the score. */
		showAnswersOnPass: boolean('show_answers_on_pass').default(true).notNull(),

		/** The reward in words, shown on passing and in the email: "A macchiato on us at the café". */
		rewardText: localized('reward_text'),
		/** A code from the café's own till, shown to every winner as typed. */
		cafeCode: varchar('cafe_code', { length: 64 }),
		/** A single-use code for this site, made for each winner; null makes none. */
		rewardKind: status('reward_kind', DISCOUNT_KINDS),
		rewardValue: decimal('reward_value', { precision: 14, scale: 2, mode: 'number' }),
		/** Order line types the code applies to (`['ticket']`); null or empty: everything. */
		rewardAppliesTo: json('reward_applies_to').$type<string[]>(),
		rewardMaxAmount: decimal('reward_max_amount', { precision: 14, scale: 2, mode: 'number' }),
		rewardMinOrder: decimal('reward_min_order', { precision: 14, scale: 2, mode: 'number' }),
		/** Days the code stays good; null: no end. */
		rewardValidDays: smallint('reward_valid_days'),

		sortOrder: smallint('sort_order').default(0).notNull(),
		...secureFields
	},
	(table) => [index('quiz_level_idx').on(table.levelId, table.sortOrder)]
);

export const quizQuestion = mysqlTable(
	'quiz_question',
	{
		id: id(),
		quizId: int('quiz_id')
			.notNull()
			.references(() => quiz.id, { onDelete: 'cascade' }),
		type: status('type', QUIZ_QUESTION_TYPES).notNull(),
		prompt: localized('prompt').notNull(),
		/** Why the answer is what it is; shown after a pass when the quiz allows it. */
		explanation: localized('explanation'),
		image: file('image'),
		points: smallint('points').default(1).notNull(),
		/**
		 * Multiple answers only: each right pick earns its share and each wrong pick takes one back,
		 * never below nothing. Off, the question counts only when the picks are exactly right.
		 */
		partialCredit: boolean('partial_credit').default(false).notNull(),
		sortOrder: smallint('sort_order').default(0).notNull(),
		...secureFields
	},
	(table) => [index('quiz_question_quiz_idx').on(table.quizId, table.sortOrder)]
);

/**
 * An answer to choose, in its slot (A–F), so editing a question keeps each answer's id. True or
 * false answers have no text: the site words them in the reader's language.
 */
export const quizOption = mysqlTable(
	'quiz_option',
	{
		id: id(),
		questionId: int('question_id')
			.notNull()
			.references(() => quizQuestion.id, { onDelete: 'cascade' }),
		slot: varchar('slot', { length: 1 }).notNull(),
		text: localized('text'),
		isCorrect: boolean('is_correct').default(false).notNull()
	},
	(table) => [uniqueIndex('quiz_option_slot_uq').on(table.questionId, table.slot)]
);

/** The questions one attempt was given, in the order shown, each with its answers' order. */
export type DrawnQuestion = { id: number; options: number[] };

/**
 * One go at a quiz. Opened with nothing to fill in; the link to it is its `token`, so nobody else
 * can see or answer it. A pass asks for the name and email the certificate goes to; a fail never
 * does. Points are kept as they were marked, so later edits to the quiz never change a past result.
 */
export const quizAttempt = mysqlTable(
	'quiz_attempt',
	{
		id: bigId(),
		token: varchar('token', { length: 32 }).notNull().unique(),
		quizId: int('quiz_id')
			.notNull()
			.references(() => quiz.id, { onDelete: 'restrict' }),
		/** The browser that opened it (a long-lived cookie): attempts and waits are counted by it. */
		visitor: varchar('visitor', { length: 32 }).notNull(),
		/** Given after a pass, for the certificate; null until then, and on a fail. */
		name: varchar('name', { length: 120 }),
		/** Lower case. Set once: an attempt claims one certificate. */
		email: varchar('email', { length: 255 }),
		locale: varchar('locale', { length: 8 }).notNull(),
		questions: json('questions').$type<DrawnQuestion[]>().notNull(),
		/** Question id → the option ids picked. */
		answers: json('answers').$type<Record<string, number[]>>(),
		/** Question id → points earned. */
		earned: json('earned').$type<Record<string, number>>(),
		score: decimal('score', { precision: 8, scale: 2, mode: 'number' }),
		maxScore: decimal('max_score', { precision: 8, scale: 2, mode: 'number' }),
		percent: decimal('percent', { precision: 5, scale: 2, mode: 'number' }),
		/** Null until marked. */
		passed: boolean('passed'),
		startedAt: datetime('started_at')
			.notNull()
			.default(sql`CURRENT_TIMESTAMP`),
		/** The clock's end, when the quiz has one. */
		deadline: datetime('deadline'),
		submittedAt: datetime('submitted_at')
	},
	(table) => [
		index('quiz_attempt_visitor_idx').on(table.quizId, table.visitor),
		index('quiz_attempt_started_idx').on(table.startedAt)
	]
);

/**
 * What a pass earns: one per person per quiz. The name, the quiz and the reward are copied at the
 * time, so the certificate reads the same after the quiz is edited. `number` is printed; `token` is
 * the link and the QR code. Both are random, so neither can be guessed from another.
 */
export const quizCertificate = mysqlTable(
	'quiz_certificate',
	{
		id: id(),
		number: varchar('number', { length: 20 }).notNull().unique(),
		token: varchar('token', { length: 32 }).notNull().unique(),
		attemptId: bigint('attempt_id', { mode: 'number', unsigned: true })
			.notNull()
			.unique()
			.references(() => quizAttempt.id, { onDelete: 'restrict' }),
		quizId: int('quiz_id')
			.notNull()
			.references(() => quiz.id, { onDelete: 'restrict' }),
		name: varchar('name', { length: 120 }).notNull(),
		email: varchar('email', { length: 255 }).notNull(),
		locale: varchar('locale', { length: 8 }).notNull(),
		quizTitle: localized('quiz_title').notNull(),
		levelName: localized('level_name').notNull(),
		percent: decimal('percent', { precision: 5, scale: 2, mode: 'number' }).notNull(),
		rewardText: localized('reward_text'),
		cafeCode: varchar('cafe_code', { length: 64 }),
		discountCodeId: int('discount_code_id').references(() => discountCode.id, {
			onDelete: 'set null'
		}),
		issuedAt: datetime('issued_at')
			.notNull()
			.default(sql`CURRENT_TIMESTAMP`),
		revokedAt: datetime('revoked_at'),
		revokedReason: varchar('revoked_reason', { length: 255 }),
		revokedBy: userRef('revoked_by')
	},
	(table) => [uniqueIndex('quiz_certificate_person_uq').on(table.quizId, table.email)]
);

export const quizRelations = relations(quiz, ({ one, many }) => ({
	level: one(quizLevel, { fields: [quiz.levelId], references: [quizLevel.id] }),
	questions: many(quizQuestion)
}));

export const quizQuestionRelations = relations(quizQuestion, ({ one, many }) => ({
	quiz: one(quiz, { fields: [quizQuestion.quizId], references: [quiz.id] }),
	options: many(quizOption)
}));

export const quizOptionRelations = relations(quizOption, ({ one }) => ({
	question: one(quizQuestion, { fields: [quizOption.questionId], references: [quizQuestion.id] })
}));
