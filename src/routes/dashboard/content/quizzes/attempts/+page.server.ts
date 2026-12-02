import { desc, eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { quiz, quizAttempt, quizCertificate } from '#lib/server/db/schema.ts';
import { enOf } from '#lib/server/localized.ts';

/** Website › Quiz attempts: who took which quiz, how they did, and the certificate a pass earned. */
export const load = async ({ url }) => {
	const quizId = Number(url.searchParams.get('quiz')) || null;
	const rows = await db
		.select({
			id: quizAttempt.id,
			quizId: quizAttempt.quizId,
			quiz: enOf(quiz.title),
			name: quizAttempt.name,
			email: quizAttempt.email,
			locale: quizAttempt.locale,
			score: quizAttempt.score,
			maxScore: quizAttempt.maxScore,
			percent: quizAttempt.percent,
			passed: quizAttempt.passed,
			startedAt: quizAttempt.startedAt,
			submittedAt: quizAttempt.submittedAt,
			certificate: quizCertificate.number
		})
		.from(quizAttempt)
		.innerJoin(quiz, eq(quizAttempt.quizId, quiz.id))
		.leftJoin(quizCertificate, eq(quizCertificate.attemptId, quizAttempt.id))
		.where(quizId ? eq(quizAttempt.quizId, quizId) : undefined)
		.orderBy(desc(quizAttempt.id))
		.limit(2000);
	return { rows, filtered: Boolean(quizId) };
};
