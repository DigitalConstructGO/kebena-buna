/**
 * The site's words: Paraglide's messages, with the dashboard's edits laid over them.
 *
 * Every message is written in `messages/{locale}.json` and compiled by Paraglide. Staff can change
 * any of them from Website › Site text without a rebuild; those edits live in the `site_text` table
 * and reach the messages through `setSiteText` (the server hook on every request, the root layout
 * in the browser). Each compiled message looks its edit up itself (see `#lib/siteTextEdits.ts`),
 * so a page only carries the messages it uses.
 *
 * An edit is a pattern in Paraglide's own syntax, so `{name}` is filled the same way.
 */
export { m } from '#lib/paraglide/messages.js';
export { fill, recordShownText, setSiteText, shownText, type SiteText } from './siteTextEdits.ts';
