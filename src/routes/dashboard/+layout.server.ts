import { eq } from 'drizzle-orm';
import { redirect } from '@sveltejs/kit';
import { localToday } from '@nahu/admin-kit/time';
import { hasPermission } from '@nahu/admin-kit/server/permissions';
import { db } from '#lib/server/db/index.ts';
import { roles, user } from '#lib/server/db/schema.ts';
import { TEXT_EDITOR_COOKIE } from '#lib/site/textEditor.ts';

export const load = async ({ locals, setHeaders, cookies }) => {
	// The kit's hook already refuses signed-out requests under /dashboard; this narrows the type.
	if (!locals.user) redirect(302, '/kc-login');
	// Never kept by the browser: Back after signing out must not show the last screen's figures.
	setHeaders({ 'cache-control': 'private, no-store' });

	// Tells the public site to offer this user its "Edit text" mode (`#lib/site/textEditor.ts`).
	if (hasPermission(locals, 'content.manage'))
		cookies.set(TEXT_EDITOR_COOKIE, '1', {
			path: '/',
			httpOnly: false,
			sameSite: 'lax',
			maxAge: 60 * 60 * 24 * 30
		});
	else if (cookies.get(TEXT_EDITOR_COOKIE)) cookies.delete(TEXT_EDITOR_COOKIE, { path: '/' });

	const [account] = await db
		.select({ name: user.name, email: user.email, role: roles.name })
		.from(user)
		.leftJoin(roles, eq(user.roleId, roles.id))
		.where(eq(user.id, locals.user.id));

	return {
		permList: locals.permList,
		isSuperAdmin: locals.isSuperAdmin,
		account: {
			id: locals.user.id,
			name: account?.name ?? locals.user.name,
			email: account?.email ?? '',
			role: account?.role ?? ''
		},
		today: localToday()
	};
};
