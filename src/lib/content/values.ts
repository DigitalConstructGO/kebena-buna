/**
 * Values on the site that staff can change from Website › Site text but that are not words: a
 * number, an address, a date. Each lives in a message like any wording, named by what it holds so
 * the editor knows to show one box instead of six (`VALUE_KINDS`), and is read from the English
 * entry whatever the reader's language. Anything that doesn't read as its kind falls back to the
 * value the design shipped with, so a slip in the dashboard can't break a page.
 *
 * Pictures work the same way (`picture.ts`).
 */

/** Any of the site's messages that takes no inputs. */
type Message = (inputs: Record<string, never>, options: { locale: 'en' }) => string;

const read = (message: Message) => message({}, { locale: 'en' }).trim();

const numbers = (v: string) =>
	v
		.replace(/,/g, '')
		.match(/-?\d+(\.\d+)?/g)
		?.map(Number) ?? [];

/** Whether a value reads as its kind. The dashboard checks with this before saving, too. */
export const VALID = {
	number: (v: string) =>
		/^-?[\d\s,]*\.?\d+$/.test(v) && Number.isFinite(Number(v.replace(/[\s,]/g, ''))),
	span: (v: string) => {
		const n = numbers(v);
		return n.length === 2 && n[0] <= n[1];
	},
	months: (v: string) => {
		const n = v.match(/\d+/g)?.map(Number) ?? [];
		return n.length > 0 && n.every((x) => x >= 1 && x <= 12);
	},
	url: (v: string) => /^(\/(?!\/)|#|https:\/\/|mailto:|tel:)\S*$/.test(v),
	// a real day: 2026-02-30 does not come back as itself
	date: (v: string) =>
		/^\d{4}-\d{2}-\d{2}$/.test(v) &&
		!Number.isNaN(Date.parse(v)) &&
		new Date(v).toISOString().slice(0, 10) === v,
	phone: (v: string) => /^\+?[\d\s()-]{6,}$/.test(v),
	email: (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
	picture: (v: string) => /^(\/(?!\/)|https:\/\/)\S+$/.test(v)
} satisfies Record<string, (v: string) => boolean>;

/** A number: `2,000` and `2 000` read as 2000. */
export function num(message: Message, fallback: number): number {
	const v = read(message);
	return VALID.number(v) ? Number(v.replace(/[\s,]/g, '')) : fallback;
}

/** Two numbers, lowest first: `1400-2100`, `1400–2100` or `1400 to 2100`. */
export function span(message: Message, fallback: [number, number]): [number, number] {
	const v = read(message);
	const [from, to] = numbers(v);
	return VALID.span(v) ? [from, to] : fallback;
}

/** Months as numbers, 1 for January: `10, 11, 12, 1`. */
export function monthList(message: Message, fallback: number[]): number[] {
	const v = read(message);
	return VALID.months(v) ? (v.match(/\d+/g)?.map(Number) ?? fallback) : fallback;
}

/** A link: on this site (`/visit`, `#visit`), or a full `https://`, `mailto:` or `tel:` one. */
export function url(message: Message, fallback: string): string {
	const v = read(message);
	return VALID.url(v) ? v : fallback;
}

/** A day, `2026-06-09`. */
export function isoDate(message: Message, fallback: string): string {
	const v = read(message);
	return VALID.date(v) ? v : fallback;
}

/** A phone number as written for people (`+251 912 605 824`). */
export function tel(message: Message, fallback: string): string {
	const v = read(message);
	return VALID.phone(v) ? v : fallback;
}

/** The `tel:` link for a phone number as written for people. */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/** An email address. */
export function mail(message: Message, fallback: string): string {
	const v = read(message);
	return VALID.email(v) ? v : fallback;
}

/** How each kind of value is named, and what the editor tells staff about it. */
export const VALUE_KINDS = [
	{ suffix: '_num', kind: 'number', hint: 'A number, like 2000.' },
	{
		suffix: '_span',
		kind: 'span',
		hint: 'Lowest and highest, like 1400-2100.'
	},
	{
		suffix: '_month_list',
		kind: 'months',
		hint: 'Months as numbers, 1 for January: like 10, 11, 12, 1.'
	},
	{
		suffix: '_url',
		kind: 'url',
		hint: 'A link: a page of this site (/visit), a section (#visit), or a full address starting https://.'
	},
	{ suffix: '_isodate', kind: 'date', hint: 'A date, written year-month-day: 2026-06-09.' },
	{ suffix: '_tel', kind: 'phone', hint: 'A phone number, as visitors should read it.' },
	{ suffix: '_mail', kind: 'email', hint: 'An email address.' }
] as const;

export type ValueKind = (typeof VALUE_KINDS)[number]['kind'] | 'picture';

/** A message key's kind of value, or null for wording. `written` is its English text. */
export function valueKind(key: string, written: string): ValueKind | null {
	if (/^\/\S+\.(webp|jpe?g|png|avif|gif|svg)$/i.test(written.trim())) return 'picture';
	// a slot for a picture, shipped empty: one more of a slideshow (`_photo_2`), a page's header
	// picture (`_head_photo`), a kingdom's (`kingdoms_gera_photo`); shown only once staff give it one
	if (/_photo(_\d+)?$/.test(key) && !written.trim()) return 'picture';
	return VALUE_KINDS.find((v) => key.endsWith(v.suffix))?.kind ?? null;
}

/** What the editor says about a kind of value. */
export const valueHint = (kind: ValueKind) =>
	kind === 'picture'
		? 'A picture: upload one, choose one from the media library, or paste its address.'
		: (VALUE_KINDS.find((v) => v.kind === kind)?.hint ?? '');
