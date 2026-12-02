/**
 * Things on the public site that are edited in their own dashboard screens, not in Website › Site
 * text: an event, a product, a journal post… with their pictures. The site's "Edit text" mode links
 * a click on one to its screen, and Site text says which screens a page's other pictures come from.
 *
 * A thing is named by its kind and its public slug (`event:coffee-ceremony`), never its id, so the
 * public page gives nothing away; `/dashboard/edit/{kind}/{slug}` finds it and opens its screen.
 */
import { prefixLocale } from './locale.ts';

export const RECORDS = {
	event: { what: 'event', screen: 'Visits › Events', list: '/dashboard/visits/events' },
	experience: {
		what: 'experience',
		screen: 'Setup › What can be booked',
		list: '/dashboard/bookings/bookables'
	},
	product: { what: 'product', screen: 'Catalogue › Products', list: '/dashboard/catalog/products' },
	bundle: { what: 'bundle', screen: 'Catalogue › Bundles', list: '/dashboard/catalog/bundles' },
	quiz: { what: 'quiz', screen: 'Website › Quizzes', list: '/dashboard/content/quizzes' },
	post: { what: 'journal post', screen: 'Website › Posts', list: '/dashboard/content/posts' },
	page: { what: 'page', screen: 'Website › Pages', list: '/dashboard/content/pages' },
	scene: { what: 'tour room', screen: 'Website › Virtual tour', list: '/dashboard/content/tour' }
} as const;

export type RecordKind = keyof typeof RECORDS;
export type SiteRecord = { kind: RecordKind; slug: string };

export const isRecordKind = (kind: string): kind is RecordKind => Object.hasOwn(RECORDS, kind);

/** The attribute that marks a picture with no link to its own page: `data-kc-record="scene:hall"`. */
export const RECORD_ATTR = 'data-kc-record';
export const recordAttr = (kind: RecordKind, slug: string) => `${kind}:${slug}`;

export function parseRecord(value: string | null | undefined): SiteRecord | null {
	const [kind, ...rest] = (value ?? '').split(':');
	const slug = rest.join(':');
	return isRecordKind(kind) && slug ? { kind, slug } : null;
}

/** The dashboard's way to one thing: it looks the slug up and opens the thing's screen. */
export const recordHref = (r: SiteRecord) =>
	`/dashboard/edit/${r.kind}/${encodeURIComponent(r.slug)}`;

const PAGES: [RegExp, RecordKind][] = [
	[/^\/events\/([^/]+)\/?$/, 'event'],
	[/^\/experiences\/([^/]+)\/?$/, 'experience'],
	[/^\/shop\/bundle\/([^/]+)\/?$/, 'bundle'],
	[/^\/shop\/(?!bundle\/?$)([^/]+)\/?$/, 'product'],
	[/^\/quiz\/([^/]+)(\/[^/]+)?\/?$/, 'quiz'],
	[/^\/journal\/([^/]+)\/?$/, 'post']
];

/** The thing a public address is the page of: `/am/events/x` → the event `x`. */
export function recordAt(pathname: string): SiteRecord | null {
	const locale = prefixLocale(pathname);
	const path = locale ? pathname.slice(locale.length + 1) || '/' : pathname;
	for (const [re, kind] of PAGES) {
		const slug = re.exec(path)?.[1];
		if (slug) return { kind, slug: decodeURIComponent(slug) };
	}
	return null;
}

/** The thing a page of the site shows, by its route: a page made in Website › Pages, an event… */
export function recordOfPage(routeId: string | null, pathname: string): SiteRecord | null {
	if (routeId === '/(site)/[...path]') {
		const slug = pathname.split('/').filter(Boolean).pop();
		return slug ? { kind: 'page', slug: decodeURIComponent(slug) } : null;
	}
	return recordAt(pathname);
}

/** For Site text: the screens each page's own pictures (not its site text) are changed in. */
export const PAGE_RECORDS: Record<string, RecordKind[]> = {
	'/(site)/events': ['event'],
	'/(site)/events/[slug]': ['event'],
	'/(site)/experiences': ['experience'],
	'/(site)/experiences/[slug]': ['experience'],
	'/(site)/virtual-tour': ['scene'],
	'/(site)/shop': ['product', 'bundle'],
	'/(site)/shop/[slug]': ['product'],
	'/(site)/shop/bundle/[slug]': ['bundle'],
	'/(site)/cart': ['product', 'bundle'],
	'/(site)/journal': ['post'],
	'/(site)/journal/[slug]': ['post'],
	'/(site)/quiz': ['quiz'],
	'/(site)/quiz/[slug]': ['quiz'],
	'/(site)/quiz/[slug]/[token]': ['quiz'],
	'/(site)/[...path]': ['page']
};
