import { fail } from '@sveltejs/kit';
import { desc, eq, like } from 'drizzle-orm';
import { requirePermission } from '@nahu/admin-kit/server/permissions';
import { recordAudit } from '@nahu/admin-kit/server/audit';
import { fileUrl, publicFileUrl } from '@nahu/admin-kit/files';
import { saveUploadedFile, UploadRefused } from '@nahu/admin-kit/server/files';
import where from 'virtual:site-text-where';
import { db } from '#lib/server/db/index.ts';
import { media } from '#lib/server/db/schema.ts';
import { forgetPublicImageNames } from '#lib/server/site.ts';
import { pagePictures, pictureSource, setRecordPicture } from '#lib/server/sitePictures.ts';
import { PAGE_RECORDS, RECORDS, isRecordKind } from '#lib/site/siteRecords.ts';
import { blocksOf } from '#lib/siteTextBlocks.ts';
import { VALID, valueHint, valueKind } from '#lib/content/values.ts';
import {
	MESSAGE_KEYS,
	hideSiteText,
	isHidden,
	resetSiteText,
	saveSiteText,
	siteTextEdits,
	writtenText
} from '#lib/server/siteText.ts';
import { LANGS, LANG_SUFFIX as suffix, type Lang } from '#lib/languages.ts';
import type { Actions, PageServerLoad } from './$types';

/** Keys that aren't page text. */
const HIDDEN = new Set(['hello_world']);
const PER_PAGE = 50;

/** The narrowing a status asks for. */
const STATUSES = {
	edited: 'Edited',
	removed: 'Removed from the website',
	untranslated: 'Missing a translation',
	pictures: 'Pictures',
	values: 'Numbers, links and dates',
	unused: 'Not used on the site'
} as const;
type Status = keyof typeof STATUSES;

const LATE_AREAS = [
	'Contact details',
	'After sending',
	'Error messages',
	'Form checks',
	'Form replies',
	'Replies and notices',
	'Form controls',
	'Browser tab and search engines'
];
const areaRank = (area: string) =>
	area === 'Page heading' ? 0 : area === 'Page content' ? 1 : 2 + LATE_AREAS.indexOf(area) + 1;

const keys = () => MESSAGE_KEYS.filter((k) => !HIDDEN.has(k));
/** What a line holds: wording (null), a picture, or a value like a number or a link. */
const kindOf = (key: string) => valueKind(key, writtenText(key, 'en'));
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif']);
const isPicture = (key: string) => kindOf(key) === 'picture';
const pageOf = new Map(where.pages.map((p) => [p.id, p]));
/** The area of a page that lists the things it shows (its experiences…), with their pictures. */
const LISTED = '@listed';
const usesOf = (key: string) => where.keys[key] ?? [{ page: '-', area: 'Not found in the code' }];

/** A path on this site to go back to, or null: never another site, never the dashboard. */
function backTo(raw: string | null) {
	if (!raw?.startsWith('/') || raw.startsWith('//') || raw.startsWith('/dashboard')) return null;
	return raw;
}

/**
 * The public site's words, narrowed by page, area, status and search, with each line's places on
 * the site and each language's edit. `key` opens one line where it sits (the site's "Edit text"
 * mode links here); `from` is the site page that sent the user, to go back to.
 */
export const load: PageServerLoad = async ({ url, locals }) => {
	const edits = await siteTextEdits();
	const all = keys();
	const param = (name: string) => url.searchParams.get(name)?.trim() ?? '';

	const focus = all.includes(param('key')) ? param('key') : '';
	const q = param('q').toLowerCase();
	const status = (param('status') in STATUSES ? param('status') : '') as Status | '';
	let page = pageOf.has(param('page')) ? param('page') : '';
	let area = param('area');
	// a line asked for by name opens among its neighbours: the page and area it was found in
	if (focus && !page && !area) ({ page, area } = usesOf(focus)[0]);

	// a picture or a value is one entry for every language, so it can't be missing a translation
	const missing = (key: string) =>
		kindOf(key)
			? []
			: LANGS.filter((lang) => !writtenText(key, lang).trim() && !edits[key]?.[lang]);
	const is = (key: string, s: Status) => {
		const edit = edits[key];
		if (s === 'removed') return isHidden(edit);
		if (s === 'edited') return Boolean(edit) && !isHidden(edit);
		if (s === 'unused') return usesOf(key).every((u) => u.page === '-');
		if (s === 'pictures') return kindOf(key) === 'picture';
		if (s === 'values') return Boolean(kindOf(key)) && kindOf(key) !== 'picture';
		return missing(key).length > 0;
	};
	const matches = (key: string) =>
		key.includes(q) ||
		LANGS.some((lang) => (edits[key]?.[lang] || writtenText(key, lang)).toLowerCase().includes(q));

	const counts = Object.fromEntries(
		Object.keys(STATUSES).map((s) => [s, all.filter((k) => is(k, s as Status)).length])
	) as Record<Status, number>;

	// search and status narrow everything; the page and area lists count what is left
	const base = all.filter((k) => (!q || matches(k)) && (!status || is(k, status)));
	const pages = where.pages
		.map((p) => {
			const on = base.filter((k) => usesOf(k).some((u) => u.page === p.id));
			return {
				...p,
				total: on.length,
				edited: on.filter((k) => edits[k]).length,
				pictures: on.filter(isPicture).length,
				listed: Boolean(PAGE_RECORDS[p.id])
			};
		})
		.filter((p) => p.total || p.id === page);

	const onPage = (key: string) => usesOf(key).filter((u) => !page || u.page === page);
	const inPage = page ? base.filter((k) => onPage(k).length) : base;
	const areaCounts = new Map<string, number>();
	for (const key of inPage)
		for (const a of new Set(onPage(key).map((u) => u.area)))
			areaCounts.set(a, (areaCounts.get(a) ?? 0) + 1);
	/*
	 * A page is edited one area at a time, each thing in it as one form (`blocksOf`); with a search
	 * or a status, the lines matching it are listed one by one instead.
	 */
	const byBlock = Boolean(page) && !q && !status;
	const listed = byBlock && Boolean(PAGE_RECORDS[page]);
	if (area === LISTED && !listed) area = '';
	if (area && area !== LISTED && !areaCounts.has(area)) area = '';
	// what a visitor reads first comes first; the messages forms answer with, last
	const areas = [...areaCounts]
		.map(([name, total], i) => ({ name, total, i }))
		.sort((a, b) => areaRank(a.name) - areaRank(b.name) || a.i - b.i)
		.map(({ name, total }) => ({ name, total }));
	const areaOrder = new Map(areas.map((a, i) => [a.name, i]));
	// the things the page lists come first, then what a visitor reads first
	if (byBlock && !area) area = listed ? LISTED : (areas[0]?.name ?? '');

	const firstArea = (key: string) =>
		Math.min(
			...onPage(key).map((u) => (area && u.area !== area ? 999 : (areaOrder.get(u.area) ?? 999)))
		);
	const shown = (area ? inPage.filter((k) => onPage(k).some((u) => u.area === area)) : inPage)
		.map((key, i) => ({ key, i, at: firstArea(key) }))
		// a page's lines come grouped by area, each area in the file's order
		.sort((a, b) => (page && !area ? a.at - b.at : 0) || a.i - b.i)
		.map((s) => s.key);

	const perPage = byBlock ? Infinity : PER_PAGE;
	const pageCount = Math.max(1, Math.ceil(shown.length / perPage));
	const at = focus ? shown.indexOf(focus) : -1;
	const current =
		at >= 0
			? Math.floor(at / perPage) + 1
			: Math.min(pageCount, Math.max(1, Number(param('p')) || 1));

	const label = (id: string) => pageOf.get(id)?.label ?? id;
	const onScreen =
		area === LISTED
			? []
			: byBlock
				? shown
				: !page && !q && !status
					? [] // the start: a choice of pages, not every line of the site
					: shown.slice((current - 1) * PER_PAGE, current * PER_PAGE);
	const entries = entriesOf(onScreen, edits, {
		page,
		area,
		onPage,
		missing,
		label
	});
	// what the page lists (its experiences, events, products…), with their pictures, when no
	// search or status narrows the lines to words
	const pictures = area === LISTED ? await pagePictures(PAGE_RECORDS[page], locals) : [];
	const blocks = byBlock
		? blocksOf(onScreen, isPicture).map((b) => ({
				id: b.id,
				entries: b.keys.map((key) => entries.find((e) => e.key === key)!)
			}))
		: [];

	return {
		pictures,
		blocks,
		byBlock,
		listed,
		start: !page && !q && !status,
		pages,
		areas,
		page,
		pageLabel: page ? label(page) : '',
		pagePath: page ? (pageOf.get(page)?.path ?? null) : null,
		area,
		status,
		q,
		focus,
		lang: (LANGS as readonly string[]).includes(param('lang')) ? (param('lang') as Lang) : '',
		from: backTo(url.searchParams.get('from')),
		statuses: Object.entries(STATUSES).map(([id, label]) => ({
			id,
			label,
			total: counts[id as Status]
		})),
		editedTotal: Object.keys(edits).length,
		total: shown.length,
		current,
		pageCount,
		entries,
		/** The media library's pictures, to choose from when a picture line is open. */
		library:
			entries.some((e) => e.kind === 'picture') || pictures.some((g) => g.canChange)
				? (
						await db
							.select({ name: media.fileName, alt: media.alt })
							.from(media)
							.where(like(media.mimeType, 'image/%'))
							.orderBy(desc(media.id))
							.limit(60)
					).map((r) => ({ name: r.name, alt: r.alt?.en ?? '', preview: fileUrl(r.name) }))
				: []
	};
};

/** One page of the list, each line with its wording, its edits and where it shows. */
function entriesOf(
	keys: string[],
	edits: Awaited<ReturnType<typeof siteTextEdits>>,
	context: {
		page: string;
		area: string;
		onPage: (key: string) => { page: string; area: string }[];
		missing: (key: string) => Lang[];
		label: (id: string) => string;
	}
) {
	const { page, area, onPage, missing, label } = context;
	return keys.map((key) => {
		const uses = usesOf(key);
		const kind = kindOf(key);
		return {
			key,
			kind,
			hint: kind ? valueHint(kind) : '',
			written: Object.fromEntries(LANGS.map((l) => [l, writtenText(key, l)])) as Record<
				Lang,
				string
			>,
			edit: edits[key] ?? {},
			removed: isHidden(edits[key]),
			missing: missing(key),
			/** The area it is in on the page being looked at, for the grouping. */
			area: onPage(key).find((u) => !area || u.area === area)?.area ?? uses[0].area,
			// the page being looked at first
			where: [...uses.filter((u) => u.page === page), ...uses.filter((u) => u.page !== page)].map(
				(u) => ({
					page: u.page,
					area: u.area,
					label: label(u.page),
					path: pageOf.get(u.page)?.path ?? null
				})
			)
		};
	});
}

const text = (data: FormData, name: string) => {
	const v = data.get(name);
	return typeof v === 'string' ? v : '';
};

function keyOf(data: FormData) {
	const key = text(data, 'key');
	return MESSAGE_KEYS.includes(key) && !HIDDEN.has(key) ? key : null;
}

const refuse = (text: string) => fail(400, { message: { type: 'error', text } });

/**
 * The picture a form picked: a new upload (kept in the media library, in `folder`), or one already
 * in the library. `fileName` is null when it picked neither.
 */
async function pickedPicture(
	data: FormData,
	folder: string,
	userId: string | undefined,
	names = { file: 'file', library: 'library' }
): Promise<{ fileName: string | null } | { refused: string }> {
	const file = data.get(names.file);
	const chosen = text(data, names.library);
	if (file instanceof File && file.size) {
		if (!IMAGE_TYPES.has(file.type))
			return { refused: 'Only pictures (JPEG, PNG, WebP, AVIF or GIF) can be used.' };
		try {
			const fileName = await saveUploadedFile(file);
			await db.insert(media).values({
				fileName,
				mimeType: file.type,
				sizeBytes: file.size,
				folder,
				createdBy: userId
			});
			return { fileName };
		} catch (err) {
			if (err instanceof UploadRefused) return { refused: err.message };
			throw err;
		}
	}
	if (chosen) {
		const [row] = await db
			.select({ fileName: media.fileName, mimeType: media.mimeType })
			.from(media)
			.where(eq(media.fileName, chosen));
		if (!row?.mimeType.startsWith('image/'))
			return { refused: 'That picture is no longer in the media library.' };
		return { fileName: row.fileName };
	}
	return { fileName: null };
}
const gone = () => refuse('That line no longer exists.');

export const actions: Actions = {
	save: async (event) => {
		requirePermission(event.locals, 'content.manage');
		const data = await event.request.formData();
		const key = keyOf(data);
		if (!key) return gone();

		const values = Object.fromEntries(
			LANGS.map((lang) => [lang, text(data, `text${suffix[lang]}`)])
		) as Record<Lang, string>;
		const tooLong = LANGS.find((lang) => values[lang].length > 20_000);
		if (tooLong) return fail(400, { message: { type: 'error', text: 'That text is too long.' } });

		const before = (await siteTextEdits())[key] ?? {};
		const after = await saveSiteText(key, values, event.locals.user?.id);
		await recordAudit(db, event, {
			table: 'site_text',
			recordId: key,
			action: 'update',
			before,
			after
		});
		return {
			message: {
				type: 'success',
				text: Object.keys(after).length
					? 'Saved. The website shows it now.'
					: isHidden(before)
						? 'Back on the website, in the written wording.'
						: 'Same as the written wording; nothing to keep.'
			}
		};
	},

	/**
	 * One thing on a page in one go (`blocksOf`): its words in the language being edited
	 * (`t:{key}`), its numbers and links (`v:{key}`), and its pictures (`file:{key}`, an upload, or
	 * `library:{key}`). Only what changed is kept; nothing is kept if anything is wrong.
	 */
	block: async (event) => {
		requirePermission(event.locals, 'content.manage');
		const data = await event.request.formData();
		const lang = text(data, 'lang') as Lang;
		if (!LANGS.includes(lang)) return refuse('Choose the language you are editing.');
		const lineKeys = [...new Set(data.getAll('keys').map(String))].filter(
			(key) => MESSAGE_KEYS.includes(key) && !HIDDEN.has(key)
		);
		if (!lineKeys.length) return gone();

		const edits = await siteTextEdits();
		const now = (key: string, l: Lang) => edits[key]?.[l] ?? writtenText(key, l);
		const changes: { key: string; values: Record<Lang, string>; picture?: boolean }[] = [];
		const problems: string[] = [];
		const all = (value: string) =>
			Object.fromEntries(LANGS.map((l) => [l, value])) as Record<Lang, string>;

		for (const key of lineKeys) {
			const kind = kindOf(key);
			if (kind === 'picture') {
				const picked = await pickedPicture(data, 'site-text', event.locals.user?.id, {
					file: `file:${key}`,
					library: `library:${key}`
				});
				if ('refused' in picked) problems.push(picked.refused);
				else if (picked.fileName)
					changes.push({ key, values: all(publicFileUrl(picked.fileName)), picture: true });
			} else if (kind) {
				if (!data.has(`v:${key}`)) continue;
				const value = text(data, `v:${key}`).trim();
				if (value === now(key, 'en').trim()) continue;
				if (!value || !VALID[kind](value))
					problems.push(`“${value}” doesn’t look right. ${valueHint(kind)}`);
				else changes.push({ key, values: all(value) });
			} else {
				// a removed line isn't in the form: Restore brings it back first
				if (!data.has(`t:${key}`) || isHidden(edits[key])) continue;
				const value = text(data, `t:${key}`);
				if (value.length > 20_000) problems.push('One of the texts is too long.');
				if (value.trim() === now(key, lang).trim()) continue;
				const values = Object.fromEntries(
					LANGS.map((l) => [l, l === lang ? value : now(key, l)])
				) as Record<Lang, string>;
				changes.push({ key, values });
			}
		}
		if (problems.length) return refuse(problems.join(' '));
		if (!changes.length) return { message: { type: 'success', text: 'Nothing changed.' } };

		for (const change of changes) {
			const before = edits[change.key] ?? {};
			const after = await saveSiteText(change.key, change.values, event.locals.user?.id);
			await recordAudit(db, event, {
				table: 'site_text',
				recordId: change.key,
				action: 'update',
				before,
				after
			});
		}
		if (changes.some((c) => c.picture)) forgetPublicImageNames();
		return {
			message: {
				type: 'success',
				text: `Saved ${changes.length === 1 ? 'the change' : `${changes.length} changes`}. The website shows ${changes.length === 1 ? 'it' : 'them'} now.`
			}
		};
	},

	/**
	 * A picture, number, link or date: one value for every language. A picture can be a new upload
	 * (kept in the media library, folder `site-text`), one from the library, or an address.
	 */
	value: async (event) => {
		requirePermission(event.locals, 'content.manage');
		const data = await event.request.formData();
		const key = keyOf(data);
		if (!key) return gone();
		const kind = kindOf(key);
		if (!kind) return refuse('That line is wording: change it in each language.');

		let value = text(data, 'value').trim();
		if (kind === 'picture') {
			const picked = await pickedPicture(data, 'site-text', event.locals.user?.id);
			if ('refused' in picked) return refuse(picked.refused);
			if (picked.fileName) value = publicFileUrl(picked.fileName);
		}
		if (!value) return refuse('Nothing to save. To go back to the original, use Reset.');
		if (!VALID[kind](value)) return refuse(`That doesn’t look right. ${valueHint(kind)}`);

		const before = (await siteTextEdits())[key] ?? {};
		const after = await saveSiteText(
			key,
			Object.fromEntries(LANGS.map((lang) => [lang, value])),
			event.locals.user?.id
		);
		if (kind === 'picture') forgetPublicImageNames();
		await recordAudit(db, event, {
			table: 'site_text',
			recordId: key,
			action: 'update',
			before,
			after
		});
		return {
			message: {
				type: 'success',
				text: Object.keys(after).length
					? 'Saved. The website shows it now.'
					: 'Same as the original; nothing to keep.'
			}
		};
	},

	/**
	 * The picture of something a page lists (an experience, an event, a product…), changed here
	 * rather than in its own screen; `clear` takes it away, so the stand-in shows. Needs the
	 * permission that thing's own screen does.
	 */
	picture: async (event) => {
		requirePermission(event.locals, 'content.manage');
		const data = await event.request.formData();
		const kind = text(data, 'kind');
		const id = Number(text(data, 'id'));
		if (!isRecordKind(kind) || !Number.isInteger(id) || id < 1)
			return refuse('That is no longer in the dashboard.');
		requirePermission(event.locals, pictureSource(kind).permission);

		let fileName: string | null = null;
		if (!text(data, 'clear')) {
			const picked = await pickedPicture(data, 'pictures', event.locals.user?.id);
			if ('refused' in picked) return refuse(picked.refused);
			if (!picked.fileName) return refuse('Choose a picture first: upload one or pick one.');
			fileName = picked.fileName;
		}
		const done = await setRecordPicture(kind, id, fileName, event.locals.user?.id);
		if (!done) return refuse(`That ${RECORDS[kind].what} can’t be changed here.`);
		forgetPublicImageNames();
		await recordAudit(db, event, {
			table: kind,
			recordId: String(id),
			action: 'update',
			before: { image: done.before },
			after: { image: fileName }
		});
		return {
			message: {
				type: 'success',
				text: fileName
					? 'Saved. The website shows the new picture now.'
					: 'Picture taken away. The website shows the stand-in, if there is one.'
			}
		};
	},

	/** Takes a line off the website, in every language, until it is restored. */
	remove: async (event) => {
		requirePermission(event.locals, 'content.manage');
		const key = keyOf(await event.request.formData());
		if (!key) return gone();
		// a picture or a number left empty would only fall back to the original
		if (kindOf(key)) return refuse('Pictures, numbers and links can’t be removed, only changed.');
		const before = (await siteTextEdits())[key] ?? {};
		const after = await hideSiteText(key, event.locals.user?.id);
		await recordAudit(db, event, {
			table: 'site_text',
			recordId: key,
			action: 'update',
			before,
			after
		});
		return {
			message: {
				type: 'success',
				text: 'Removed. The website no longer shows this line; Restore brings it back.'
			}
		};
	},

	reset: async (event) => {
		requirePermission(event.locals, 'content.manage');
		const key = keyOf(await event.request.formData());
		if (!key) return gone();
		const before = (await siteTextEdits())[key];
		if (!before) return { message: { type: 'success', text: 'Already the written wording.' } };
		await resetSiteText(key);
		forgetPublicImageNames();
		await recordAudit(db, event, {
			table: 'site_text',
			recordId: key,
			action: 'delete',
			detail: { before }
		});
		return {
			message: {
				type: 'success',
				text: isHidden(before)
					? 'Restored. The website shows the written wording again.'
					: 'Back to the written wording.'
			}
		};
	}
};
