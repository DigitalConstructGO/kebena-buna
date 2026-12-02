import { error } from '@sveltejs/kit';
import { certificateQr, certificateUrl, findCertificate } from '#lib/server/quiz.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import type { PageServerLoad } from './$types';

/** A quiz certificate, as its QR code and its email link open it: anyone holding the link may see it. */
export const load: PageServerLoad = async ({ params }) => {
	if (!/^[A-Za-z0-9_-]{20,40}$/.test(params.token)) error(404, 'Certificate not found');
	const c = await findCertificate({ token: params.token });
	if (!c) error(404, 'Certificate not found');
	const locale = getLocale();
	return {
		certificate: {
			number: c.number,
			name: c.name,
			quizTitle: c.quizTitle,
			levelName: c.levelName,
			percent: Number(c.percent),
			issuedAt: c.issuedAt.toISOString(),
			revoked: c.revoked,
			slug: c.slug
		},
		url: certificateUrl(c.token, locale),
		qr: c.revoked ? null : await certificateQr(c.token, locale)
	};
};
