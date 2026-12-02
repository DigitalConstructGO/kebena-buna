/**
 * The 360° tour on the public site (10.1): every scene staff have placed, at Site A and Site B,
 * with its hotspots. Each hotspot's target becomes a link the visitor can follow — a product in
 * the shop, an experience, an event, another scene, or an outside page — and only while that
 * record is on show; a lot or a station is shown by name in the hotspot's card.
 */
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/mysql-core';
import { publicFileUrl } from '@nahu/admin-kit/files';
import { db } from '#lib/server/db/index.ts';
import {
	bookable,
	event as museumEvent,
	location,
	lot,
	product,
	station,
	tourHotspot,
	tourScene
} from '#lib/server/db/schema.ts';
import type { Localized } from '#lib/server/db/fields.ts';
import { onSale } from '#lib/server/cart.ts';

/** Bookables booked through the group request form rather than their own page (8.1). */
const BY_REQUEST = new Set(['private_event', 'school_visit']);

const target = alias(tourScene, 'target');

/** Where a hotspot leads: a page on the site, another scene, or an outside link. */
export type TourLink =
	| { to: 'page'; path: string; name: Localized }
	| { to: 'scene'; slug: string; name: Localized }
	| { to: 'url'; url: string };

export async function tourScenes() {
	const scenes = await db
		.select({
			id: tourScene.id,
			slug: tourScene.slug,
			title: tourScene.title,
			description: tourScene.description,
			panorama: tourScene.panorama,
			preview: tourScene.preview,
			initialYaw: tourScene.initialYaw,
			initialPitch: tourScene.initialPitch,
			isStart: tourScene.isStart,
			siteCode: location.code,
			site: location.name
		})
		.from(tourScene)
		.innerJoin(location, eq(tourScene.locationId, location.id))
		.where(isNull(tourScene.deletedAt))
		.orderBy(asc(location.code), asc(tourScene.sortOrder), asc(tourScene.id));
	if (!scenes.length) return [];

	const spots = await db
		.select({
			hotspot: tourHotspot,
			product: { slug: product.slug, name: product.name },
			bookable: {
				slug: bookable.slug,
				kind: bookable.kind,
				name: bookable.name,
				publishStatus: bookable.publishStatus,
				isActive: bookable.isActive,
				deletedAt: bookable.deletedAt
			},
			event: {
				slug: museumEvent.slug,
				title: museumEvent.title,
				publishStatus: museumEvent.publishStatus,
				isActive: museumEvent.isActive,
				deletedAt: museumEvent.deletedAt
			},
			lot: lot.code,
			station: station.name,
			scene: { slug: target.slug, title: target.title, deletedAt: target.deletedAt }
		})
		.from(tourHotspot)
		.leftJoin(product, and(eq(tourHotspot.productId, product.id), onSale))
		.leftJoin(bookable, eq(tourHotspot.bookableId, bookable.id))
		.leftJoin(museumEvent, eq(tourHotspot.eventId, museumEvent.id))
		.leftJoin(lot, eq(tourHotspot.lotId, lot.id))
		.leftJoin(station, eq(tourHotspot.stationId, station.id))
		.leftJoin(target, eq(tourHotspot.targetSceneId, target.id))
		.where(
			and(
				inArray(
					tourHotspot.sceneId,
					scenes.map((s) => s.id)
				),
				isNull(tourHotspot.deletedAt)
			)
		)
		.orderBy(asc(tourHotspot.sortOrder), asc(tourHotspot.id));

	const linkOf = (r: (typeof spots)[number]): TourLink | null => {
		const h = r.hotspot;
		if (h.kind === 'product' && r.product?.slug)
			return { to: 'page', path: `/shop/${r.product.slug}`, name: r.product.name };
		const b = r.bookable;
		if (
			h.kind === 'booking' &&
			b?.slug &&
			b.publishStatus === 'published' &&
			b.isActive &&
			!b.deletedAt
		)
			return {
				to: 'page',
				path: BY_REQUEST.has(b.kind) ? '/groups' : `/experiences/${b.slug}`,
				name: b.name
			};
		const e = r.event;
		if (e?.slug && e.publishStatus === 'published' && e.isActive && !e.deletedAt)
			return { to: 'page', path: `/events/${e.slug}`, name: e.title };
		if (h.kind === 'scene' && r.scene?.slug && !r.scene.deletedAt)
			return { to: 'scene', slug: r.scene.slug, name: r.scene.title };
		if (h.url && /^https?:\/\//.test(h.url)) return { to: 'url', url: h.url };
		return null;
	};

	return scenes.map((s) => ({
		slug: s.slug,
		title: s.title,
		description: s.description,
		panorama: publicFileUrl(s.panorama),
		preview: s.preview ? publicFileUrl(s.preview) : null,
		yaw: s.initialYaw ?? 0,
		pitch: s.initialPitch ?? 0,
		isStart: s.isStart,
		siteCode: s.siteCode,
		site: s.site,
		hotspots: spots
			.filter((r) => r.hotspot.sceneId === s.id)
			.map((r) => ({
				id: r.hotspot.id,
				kind: r.hotspot.kind,
				yaw: r.hotspot.yaw,
				pitch: r.hotspot.pitch,
				title: r.hotspot.title,
				body: r.hotspot.body,
				media: r.hotspot.media ? publicFileUrl(r.hotspot.media) : null,
				videoUrl: r.hotspot.videoUrl,
				lot: r.lot,
				station: r.station,
				link: linkOf(r)
			}))
	}));
}

export type TourScene = Awaited<ReturnType<typeof tourScenes>>[number];
