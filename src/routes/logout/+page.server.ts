import { redirect } from '@sveltejs/kit';
import { auth } from '#lib/server/auth.ts';
import { TEXT_EDITOR_COOKIE } from '#lib/site/textEditor.ts';

/** Sign out: a POST from the user menu. A GET just goes home. */
export const load = () => redirect(302, '/');

export const actions = {
	default: async (event) => {
		await auth.api.signOut({ headers: event.request.headers });
		event.cookies.delete(TEXT_EDITOR_COOKIE, { path: '/' });
		redirect(303, '/kc-login');
	}
};
