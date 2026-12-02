/** Where each of the site's words shows, worked out from the source at build time. */
declare module 'virtual:site-text-where' {
	const where: import('../scripts/siteTextWhere.ts').SiteTextWhere;
	export default where;
}
