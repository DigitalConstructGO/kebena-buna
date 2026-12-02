import { error, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import {
	bookable,
	bundle,
	event,
	page,
	post,
	product,
	quiz,
	tourScene
} from '#lib/server/db/schema.ts';
import { isRecordKind, type RecordKind } from '#lib/site/siteRecords.ts';

/** Each kind's table, and the screen where it (and its pictures) are changed. */
const SCREENS = {
	event: { table: event, href: (id: number) => `/dashboard/visits/events/${id}/edit` },
	experience: { table: bookable, href: (id: number) => `/dashboard/bookings/bookables/${id}` },
	product: { table: product, href: (id: number) => `/dashboard/catalog/products/${id}` },
	bundle: { table: bundle, href: (id: number) => `/dashboard/catalog/bundles/${id}` },
	quiz: { table: quiz, href: (id: number) => `/dashboard/content/quizzes/${id}` },
	post: { table: post, href: (id: number) => `/dashboard/content/posts/${id}` },
	page: { table: page, href: (id: number) => `/dashboard/content/pages/${id}` },
	scene: { table: tourScene, href: (id: number) => `/dashboard/content/tour/${id}` }
} satisfies Record<RecordKind, unknown>;

/**
 * From the public site's "Edit text" mode: the thing a page shows, named by its public slug
 * (`#lib/site/siteRecords.ts`), opened in its own screen. That screen checks the user may edit it.
 */
export const GET = async ({ params }) => {
	if (!isRecordKind(params.kind)) error(404, 'Nothing of that kind is edited here.');
	const { table, href } = SCREENS[params.kind];
	const [row] = await db
		.select({ id: table.id })
		.from(table)
		.where(eq(table.slug, params.slug))
		.limit(1);
	if (!row) error(404, 'It isn’t in the dashboard any more.');
	redirect(303, href(row.id));
};
