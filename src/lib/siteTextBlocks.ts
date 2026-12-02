/**
 * Website › Site text edits a page's words the way a visitor meets them: one thing at a time. A
 * thing is what shows together on the page (a history chapter, a step of the journey, a farm, the
 * page's heading) with its pictures, so its picture, title and text are changed in one form.
 *
 * Worked out from the keys: a picture names its thing (`history_ch_origins_photo` is the chapter
 * `history_ch_origins`), and every line under that name belongs to it. A page's header picture
 * (`visit_head_photo`) belongs with the page's heading (`visit_label`, `visit_title`, `visit_lede`).
 * What no picture names stays together as the area's other words.
 */

export type Block = {
	/** The thing's name: the keys' shared start, or `area:` for the area's other words. */
	id: string;
	keys: string[];
};

const HEADING = /^([a-z0-9]+)_(label|title|lede|eyebrow|intro|head)$/;

/** The thing a picture key names: `home_journey_cup_photo_2` → `home_journey_cup`. */
export const pictureBase = (key: string) => key.replace(/_photo(_\d+)?$/, '');

/**
 * `keys` (one area of a page, in the page's order) split into things. `isPicture` says which keys
 * hold a picture.
 */
export function blocksOf(keys: string[], isPicture: (key: string) => boolean): Block[] {
	const pictures = keys.filter(isPicture);
	const heads = new Set<string>();
	const bases = new Set<string>();
	for (const key of pictures) {
		const head = /^([a-z0-9]+)_head_photo$/.exec(key);
		if (head) heads.add(head[1]);
		else bases.add(pictureBase(key));
	}
	// a farm's gallery pictures (`home_farms_gera_gallery_1`) are the farm's (`home_farms_gera`)
	for (const base of [...bases])
		if ([...bases].some((other) => other !== base && base.startsWith(`${other}_`)))
			bases.delete(base);

	const blockOf = (key: string): string | null => {
		const head = HEADING.exec(key)?.[1] ?? /^([a-z0-9]+)_head_photo$/.exec(key)?.[1];
		if (head && heads.has(head)) return `${head}_head`;
		for (const base of bases) if (key === base || key.startsWith(`${base}_`)) return base;
		return null;
	};

	const blocks = new Map<string, string[]>();
	for (const key of keys) {
		const id = blockOf(key) ?? 'area:';
		const list = blocks.get(id) ?? [];
		list.push(key);
		blocks.set(id, list);
	}
	// in the order the page shows them: by each thing's first line
	return [...blocks].map(([id, list]) => ({ id, keys: list }));
}

/** What a line is within its thing, for its label: `history_ch_origins_body` → `body`. */
export const memberOf = (blockId: string, key: string) => {
	if (blockId.endsWith('_head') && !blockId.includes(':')) {
		const page = blockId.slice(0, -'_head'.length);
		return key.slice(page.length + 1);
	}
	return key.startsWith(`${blockId}_`) ? key.slice(blockId.length + 1) : key;
};

const NAMES: Record<string, string> = {
	title: 'Title',
	name: 'Name',
	lede: 'Introduction',
	intro: 'Introduction',
	label: 'Small label above the title',
	eyebrow: 'Small label above the title',
	head: 'Heading',
	body: 'Text',
	text: 'Text',
	summary: 'Summary',
	alt: 'Picture description (read aloud to blind visitors)',
	photo: 'Picture',
	head_photo: 'Header picture (optional)',
	caption: 'Caption',
	cta: 'Button'
};

/** A line's name in its thing's form: `photo_2` → "Picture 2", `body` → "Text". */
export function memberLabel(member: string) {
	if (NAMES[member]) return NAMES[member];
	const photo = /^(.*?)_?photo_(\d+)$/.exec(member);
	if (photo) return `${photo[1] ? words(photo[1]) + ' picture' : 'Picture'} ${photo[2]}`;
	if (member.endsWith('_alt')) return `${words(member.slice(0, -4))}: picture description`;
	if (member.endsWith('_photo')) return `${words(member.slice(0, -6))} picture`;
	return words(member);
}

const words = (s: string) => {
	const w = s.replace(/_(num|span|month_list|url|isodate|tel|mail)$/, '').replace(/_/g, ' ');
	return w.charAt(0).toUpperCase() + w.slice(1);
};
