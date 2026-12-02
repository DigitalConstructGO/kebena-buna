/**
 * The public site's "Edit text" mode, for staff who can change the site's words (Website › Site
 * text). The dashboard sets a cookie when such a user opens it; the site sees the cookie and offers
 * the mode. The cookie only says "show the button": every edit is still made on the dashboard,
 * which checks the user's permission itself.
 */
export const TEXT_EDITOR_COOKIE = 'kc_text_editor';

/** The URL parameter that asks the site to point at one line: `/visit?kc-text=visit_title`. */
export const TEXT_EDITOR_PARAM = 'kc-text';

/** Whether this browser belongs to someone who may edit the site's words. Browser only. */
export const mayEditText = () =>
	typeof document !== 'undefined' &&
	document.cookie.split(';').some((c) => c.trim() === `${TEXT_EDITOR_COOKIE}=1`);

/** The dashboard's address for one line of the site's words (or for a page's, without a key). */
export function siteTextHref(opts: { key?: string; page?: string; lang?: string; from?: string }) {
	const params = new URLSearchParams();
	for (const [name, value] of Object.entries(opts)) if (value) params.set(name, value);
	return `/dashboard/content/text?${params}`;
}
