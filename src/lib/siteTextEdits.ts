/**
 * The dashboard's edits to the site's words, which every compiled message checks first.
 *
 * The check is added to each Paraglide message at build time (`siteTextEdits` in vite.config.ts),
 * not by wrapping `m` at runtime: a wrapper has to reach messages by name, and that put every
 * message in every language into every page's JavaScript. This module imports nothing, because
 * the messages import it.
 */

/**
 * `{ key: { en: '…', am: '…' } }` — only the keys and languages someone edited. An empty string is
 * a line removed from the website: it shows nothing until someone restores it.
 */
export type SiteText = Record<string, Record<string, string>>;

let edits: SiteText = {};

/** Replaces the edits in force. Cheap; the same object for every visitor in a language. */
export function setSiteText(next: SiteText | null | undefined) {
	edits = next ?? {};
}

/** `{name}` in a pattern filled from the message's inputs; an unknown name is left as written. */
export function fill(pattern: string, inputs?: Record<string, unknown>): string {
	return pattern.replace(/\{\s*([A-Za-z_][\w]*)\s*\}/g, (whole, name: string) => {
		const value = inputs?.[name];
		return typeof value === 'string' || typeof value === 'number' ? String(value) : whole;
	});
}

/** The edit in force for a message in a language, filled; undefined when nobody edited it. */
export function edited(
	key: string,
	inputs: Record<string, unknown> | undefined,
	locale: string
): string | undefined {
	const edit = edits[key]?.[locale];
	return edit === undefined ? undefined : edit && fill(edit, inputs);
}

/**
 * What each message said on this page, kept only for staff who can edit the site's words, so the
 * site's "Edit text" mode can tell which line a click landed on. Off for everyone else.
 */
let shown: Map<string, Set<string>> | undefined;

/** Starts keeping what each message says; called before the page's first render. */
export function recordShownText() {
	shown ??= new Map();
}

/** The messages this page has shown so far, with what they said. */
export function shownText(): ReadonlyMap<string, ReadonlySet<string>> {
	return shown ?? new Map();
}

/** Every compiled message's answer passes through here (see vite.config.ts). */
export function said(key: string, text: string): string {
	if (shown) {
		const texts = shown.get(key) ?? new Set();
		// a counter or a name can make a message say many things; a few is enough to find it
		if (texts.size < 20) shown.set(key, texts.add(text));
	}
	return text;
}
