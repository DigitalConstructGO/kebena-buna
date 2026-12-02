import { fail } from '@sveltejs/kit';
import { findCertificate } from '#lib/server/quiz.ts';
import { floodRefused } from '#lib/server/site.ts';
import type { Actions } from './$types';

/** Checking a quiz certificate by the number printed on it. */
export const actions: Actions = {
	default: async (event) => {
		const raw = (await event.request.formData()).get('number');
		const number = (typeof raw === 'string' ? raw : '').trim().toUpperCase().slice(0, 20);
		if (!number) return fail(400, { number, missing: true });
		if (floodRefused(event, 'certificate-check', 10)) return fail(429, { number, flood: true });
		const c = await findCertificate({ number });
		if (!c) return { number, found: null };
		return {
			number,
			found: {
				number: c.number,
				token: c.token,
				name: c.name,
				quizTitle: c.quizTitle,
				levelName: c.levelName,
				percent: Number(c.percent),
				issuedAt: c.issuedAt.toISOString(),
				revoked: c.revoked
			}
		};
	}
};
