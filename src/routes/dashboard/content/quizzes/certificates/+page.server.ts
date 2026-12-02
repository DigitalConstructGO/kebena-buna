import { desc, eq } from 'drizzle-orm';
import { message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { requirePermission } from '@nahu/admin-kit/server/permissions';
import { db } from '#lib/server/db/index.ts';
import { discountCode, quizCertificate } from '#lib/server/db/schema.ts';
import { enOf } from '#lib/server/localized.ts';
import { resendCertificate, restoreCertificate, revokeCertificate } from '#lib/server/quizAdmin.ts';
import { revokeCertificateSchema } from '#lib/schemas/quiz.ts';

/** Website › Quiz certificates: every certificate earned, its reward code, and revoking one. */
export const load = async ({ url }) => {
	const quizId = Number(url.searchParams.get('quiz')) || null;
	const rows = await db
		.select({
			id: quizCertificate.id,
			number: quizCertificate.number,
			token: quizCertificate.token,
			quizId: quizCertificate.quizId,
			quiz: enOf(quizCertificate.quizTitle),
			level: enOf(quizCertificate.levelName),
			name: quizCertificate.name,
			email: quizCertificate.email,
			percent: quizCertificate.percent,
			cafeCode: quizCertificate.cafeCode,
			discountId: discountCode.id,
			discountCode: discountCode.code,
			discountUsed: discountCode.usedCount,
			issuedAt: quizCertificate.issuedAt,
			revokedAt: quizCertificate.revokedAt,
			revokedReason: quizCertificate.revokedReason
		})
		.from(quizCertificate)
		.leftJoin(discountCode, eq(quizCertificate.discountCodeId, discountCode.id))
		.where(quizId ? eq(quizCertificate.quizId, quizId) : undefined)
		.orderBy(desc(quizCertificate.id))
		.limit(2000);
	return {
		rows,
		filtered: Boolean(quizId),
		revokeForm: await superValidate(zod4(revokeCertificateSchema), { errors: false })
	};
};

const idOf = async (request: Request) => Number((await request.formData()).get('id'));

export const actions = {
	revoke: async (event) => {
		requirePermission(event.locals, 'content.manage');
		const form = await superValidate(event.request, zod4(revokeCertificateSchema));
		if (!form.valid)
			return message(form, { type: 'error', text: 'Check the form' }, { status: 400 });
		await revokeCertificate(event, form.data.id, form.data.reason);
		return message(form, { type: 'success', text: 'Certificate revoked' });
	},
	restore: async (event) => {
		requirePermission(event.locals, 'content.manage');
		await restoreCertificate(event, await idOf(event.request));
		return { message: { type: 'success', text: 'Certificate valid again' } };
	},
	resend: async (event) => {
		requirePermission(event.locals, 'content.manage');
		const queued = await resendCertificate(await idOf(event.request));
		return {
			message: queued
				? { type: 'success', text: 'Email queued' }
				: { type: 'error', text: 'Nothing sent: the certificate is revoked' }
		};
	}
};
