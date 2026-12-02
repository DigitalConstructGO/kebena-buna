/**
 * The pictures of what a public page lists (its experiences, events, products, posts…), for
 * Website › Site text: shown beside the page's words, and changed there in one step instead of in
 * each thing's own screen. Each kind needs the permission its own screen does.
 */
import { and, asc, desc, eq, isNull, notInArray, sql, type SQL } from 'drizzle-orm';
import type { AnyMySqlColumn } from 'drizzle-orm/mysql-core';
import { hasPermission } from '@nahu/admin-kit/server/permissions';
import { publicFileUrl } from '@nahu/admin-kit/files';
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
import { enOf } from '#lib/server/localized.ts';
import { BY_REQUEST } from '#lib/server/experiences.ts';
import { bagPhoto } from '#lib/content/bag.ts';
import { pictureOf } from '#lib/site/visit/pictures.ts';
import type { RecordKind } from '#lib/site/siteRecords.ts';

type Locals = Parameters<typeof hasPermission>[0];

/** Every table here has the kit's main-record columns (`isActive`, `deletedAt`, `updatedBy`). */
type Source = {
	table: typeof event;
	id: AnyMySqlColumn;
	slug: AnyMySqlColumn;
	name: AnyMySqlColumn;
	image: AnyMySqlColumn;
	deletedAt: AnyMySqlColumn;
	/** On the website as things stand: published, switched on, of a kind the page lists. */
	onSite: SQL;
	order: SQL[];
	/** The kind the stand-in picture is chosen by (`pictures.ts`), when it has one. */
	kind?: AnyMySqlColumn;
	permission: string;
	/** What shows when it has no picture of its own, if anything does. */
	standIn?: (kind: string) => string;
	/** A 360° photo, changed only in its own screen. */
	fixed?: boolean;
};

const published = (status: AnyMySqlColumn, active: AnyMySqlColumn) =>
	sql`(${status} = 'published' and ${active} = 1)`;

const SOURCES: Record<RecordKind, Source> = {
	experience: {
		table: bookable as unknown as typeof event,
		id: bookable.id,
		slug: bookable.slug,
		name: bookable.name,
		image: bookable.image,
		deletedAt: bookable.deletedAt,
		onSite: and(
			published(bookable.publishStatus, bookable.isActive),
			notInArray(bookable.kind, [...BY_REQUEST])
		)!,
		order: [asc(bookable.sortOrder), asc(bookable.id)],
		kind: bookable.kind,
		permission: 'bookings.manage',
		standIn: (kind) => pictureOf(null, kind)
	},
	event: {
		table: event,
		id: event.id,
		slug: event.slug,
		name: event.title,
		image: event.image,
		deletedAt: event.deletedAt,
		onSite: published(event.publishStatus, event.isActive),
		order: [desc(event.startsAt)],
		permission: 'events.manage',
		standIn: () => pictureOf(null, 'event')
	},
	product: {
		table: product as unknown as typeof event,
		id: product.id,
		slug: product.slug,
		name: product.name,
		image: product.image,
		deletedAt: product.deletedAt,
		onSite: sql`(${published(product.publishStatus, product.isActive)} and ${product.isMemberOnly} = 0)`,
		order: [asc(product.sortOrder), asc(product.id)],
		permission: 'catalog.manage',
		standIn: () => bagPhoto()
	},
	bundle: {
		table: bundle as unknown as typeof event,
		id: bundle.id,
		slug: bundle.slug,
		name: bundle.name,
		image: bundle.image,
		deletedAt: bundle.deletedAt,
		onSite: published(bundle.publishStatus, bundle.isActive),
		order: [asc(bundle.sortOrder), asc(bundle.id)],
		permission: 'catalog.manage',
		standIn: () => bagPhoto()
	},
	quiz: {
		table: quiz as unknown as typeof event,
		id: quiz.id,
		slug: quiz.slug,
		name: quiz.title,
		image: quiz.image,
		deletedAt: quiz.deletedAt,
		onSite: sql`${quiz.isActive} = 1`,
		order: [asc(quiz.sortOrder), asc(quiz.id)],
		permission: 'content.manage',
		standIn: () => pictureOf(null, 'quiz')
	},
	post: {
		table: post as unknown as typeof event,
		id: post.id,
		slug: post.slug,
		name: post.title,
		image: post.coverImage,
		deletedAt: post.deletedAt,
		onSite: published(post.publishStatus, post.isActive),
		order: [desc(post.id)],
		permission: 'content.manage'
	},
	page: {
		table: page as unknown as typeof event,
		id: page.id,
		slug: page.slug,
		name: page.title,
		image: page.heroImage,
		deletedAt: page.deletedAt,
		onSite: published(page.publishStatus, page.isActive),
		order: [asc(page.sortOrder), asc(page.id)],
		permission: 'content.manage'
	},
	scene: {
		table: tourScene as unknown as typeof event,
		id: tourScene.id,
		slug: tourScene.slug,
		name: tourScene.title,
		image: sql`coalesce(${tourScene.preview}, ${tourScene.panorama})` as unknown as AnyMySqlColumn,
		deletedAt: tourScene.deletedAt,
		onSite: sql`${tourScene.isActive} = 1`,
		order: [asc(tourScene.sortOrder), asc(tourScene.id)],
		permission: 'content.manage',
		fixed: true
	}
};

export const pictureSource = (kind: RecordKind) => SOURCES[kind];

/** The things of these kinds, newest or in their own order, with their pictures. */
export async function pagePictures(kinds: RecordKind[], locals: Locals) {
	const groups = await Promise.all(
		kinds.map(async (kind) => {
			const s = SOURCES[kind];
			const rows = await db
				.select({
					id: s.id,
					slug: s.slug,
					name: enOf(s.name),
					image: s.image,
					onSite: sql<number>`${s.onSite}`.mapWith(Number),
					kind: s.kind ?? sql<string>`''`
				})
				.from(s.table)
				.where(isNull(s.deletedAt))
				.orderBy(...s.order)
				.limit(60);
			return {
				kind,
				canChange: !s.fixed && hasPermission(locals, s.permission),
				fixed: Boolean(s.fixed),
				items: rows.map((r) => ({
					id: Number(r.id),
					slug: String(r.slug),
					name: r.name || String(r.slug),
					picture: r.image ? publicFileUrl(String(r.image)) : null,
					standIn: s.standIn?.(String(r.kind)) ?? null,
					onSite: Boolean(r.onSite)
				}))
			};
		})
	);
	return groups.filter((g) => g.items.length);
}

/** Gives one thing a stored picture (a file name), or takes its picture away (`null`). */
export async function setRecordPicture(
	kind: RecordKind,
	id: number,
	fileName: string | null,
	userId: string | undefined
) {
	const s = SOURCES[kind];
	if (s.fixed) return false;
	const where = and(eq(s.id, id), isNull(s.deletedAt));
	const [before] = await db.select({ image: s.image }).from(s.table).where(where);
	if (!before) return false;
	await db
		.update(s.table)
		.set({ [imageField(kind)]: fileName, updatedBy: userId ?? null })
		.where(where);
	return { before: before.image as string | null };
}

/** The image column's property name, for `set()`. */
const imageField = (kind: RecordKind) =>
	kind === 'post' ? 'coverImage' : kind === 'page' ? 'heroImage' : 'image';
