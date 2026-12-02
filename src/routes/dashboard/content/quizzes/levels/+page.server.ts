import { lookupDeleteAction } from '@nahu/admin-kit/server/lookupDelete';
import { quizLevel } from '#lib/server/db/schema.ts';
import { localizedCrud } from '#lib/server/records.ts';
import { quizLevelEditSchema, quizLevelSchema } from '#lib/schemas/quiz.ts';

/** Website › Quizzes › Levels: how quizzes are grouped on the site, easiest first. */
const crud = localizedCrud({
	table: quizLevel,
	permission: 'content.manage',
	label: 'Quiz level',
	addSchema: quizLevelSchema,
	editSchema: quizLevelEditSchema,
	localized: ['name', 'description']
});

export const load = () => crud.load();
export const actions = { ...crud.actions, delete: lookupDeleteAction(quizLevel, 'quiz level') };
