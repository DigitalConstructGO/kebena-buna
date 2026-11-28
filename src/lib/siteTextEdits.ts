/**
 * The dashboard's edits to the site's words, which every compiled message checks first.
 *
 * The check is added to each Paraglide message at build time (`siteTextEdits` in vite.config.ts),
 * not by wrapping `m` at runtime: a wrapper has to reach messages by name, and that put every
 * message in every language into every page's JavaScript. This module imports nothing, because
 * the messages import it.
 */

/** `{ key: { en: '…', am: '…' } }` — only the keys and languages someone edited. */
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
	return edit ? fill(edit, inputs) : undefined;
}
