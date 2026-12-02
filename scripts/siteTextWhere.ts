/**
 * Where each of the site's words shows: for every message key, the pages (routes) and the area of
 * the page (menu, footer, hero, a form's checks…) whose code uses it. Website › Site text lists and
 * filters by it, and links each line to the page it is on.
 *
 * Worked out from the source, not kept by hand: every `m.key` in a file that imports `m` is a use,
 * and a use is on a page when the page's route files import their way to it. Plain `.ts` modules
 * are followed name by name (the shop's layout imports `footerContent` from museum.ts, which must
 * not put the whole home page on every page); a `.svelte` file is used whole.
 *
 * Served to the app as `virtual:site-text-where` by the Vite plugin at the bottom.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

export type TextPage = {
	id: string;
	label: string;
	/** Its address on the public site, when it has one without parameters. */
	path: string | null;
};
export type TextUse = { page: string; area: string };
export type SiteTextWhere = { pages: TextPage[]; keys: Record<string, TextUse[]> };

/** Every page, in the order a visitor meets them. Routes missing here still show, by address. */
const PAGES: [id: string, label: string][] = [
	['*', 'Every page: menu, footer, chat'],
	['/(museum)', 'Home'],
	['/(museum)/history', 'History'],
	['/(museum)/kingdoms', 'Kingdoms'],
	['/(site)/visit', 'Visit and tickets'],
	['/(site)/events', 'Events'],
	['/(site)/events/[slug]', 'An event'],
	['/(site)/experiences', 'Experiences'],
	['/(site)/experiences/[slug]', 'An experience'],
	['/(site)/groups', 'Groups and schools'],
	['/(site)/virtual-tour', 'Virtual tour'],
	['/(site)/shop', 'Shop'],
	['/(site)/shop/[slug]', 'A product'],
	['/(site)/shop/bundle/[slug]', 'A bundle'],
	['/(site)/cart', 'Cart'],
	['/(site)/checkout', 'Checkout'],
	['/(site)/discount', 'Checkout: discount codes'],
	['/(site)/pay/[txRef]', 'Payment'],
	['/(site)/track', 'Track an order'],
	['/(site)/track/[number]', 'An order’s status'],
	['/(site)/trace/[code]', 'Trace a bag'],
	['/(site)/membership', 'Membership'],
	['/(site)/subscriptions', 'Subscriptions'],
	['/(site)/wholesale', 'Wholesale'],
	['/(site)/contact', 'Contact'],
	['/(site)/faq', 'Questions (FAQ)'],
	['/(site)/journal', 'Journal'],
	['/(site)/journal/[slug]', 'A journal post'],
	['/(site)/quiz', 'Quizzes'],
	['/(site)/quiz/[slug]', 'A quiz'],
	['/(site)/quiz/[slug]/[token]', 'Quiz results'],
	['/(site)/certificates/[token]', 'A certificate'],
	['/(site)/certificates/verify', 'Check a certificate'],
	['/(site)/[...path]', 'Pages made in Website › Pages'],
	['/+error', 'Error page'],
	['/api/chat', 'Site assistant'],
	['emails', 'Emails and text messages'],
	['dashboard', 'Dashboard screens'],
	['-', 'Not found on any page']
];

/** Components by what a visitor would call them; others are named from their file. */
const COMPONENTS: Record<string, string> = {
	SiteNav: 'Menu',
	SiteFooter: 'Footer',
	ChatWidget: 'Site assistant chat',
	Hero: 'Hero',
	Bag: 'Coffee bag',
	Doorway: 'Doorways',
	Wayfinder: 'Floor plan',
	EthiopiaMap: 'Map',
	Consent: 'Consent box',
	DiscountCode: 'Discount code',
	FormNotice: 'Form notices',
	PayWith: 'Payment choice',
	Sheet: 'Product sheet',
	ProductViewer: 'Product viewer',
	TicketCheckout: 'Ticket checkout',
	ClaimCertificate: 'Claim a certificate'
};

/** `.ts` files by what their words are; others are named from their file. */
const MODULES: [test: RegExp, area: string][] = [
	[/\/components\/museum\/hero\//, 'Hero'],
	[/\/content\/bag\.ts$/, 'Coffee bag'],
	[/\/site\/visit\/pictures\.ts$/, 'Stand-in pictures'],
	[/\/site\/kitLabels\.ts$/, 'Form controls'],
	[/\/schemas\//, 'Form checks'],
	[/\/server\/email\//, 'Email layout'],
	[/\/server\/jobs\//, 'Emails and texts'],
	[/\/server\//, 'Replies and notices'],
	[/\/\+(page|layout)\.server\.ts$|\/\+server\.ts$/, 'Form replies']
];

const words = (s: string) =>
	s
		.replace(/([a-z])([A-Z])/g, '$1 $2')
		.replace(/[-_]+/g, ' ')
		.toLowerCase()
		.replace(/^./, (c) => c.toUpperCase());

/** Sections of a written page, from the key itself: `visit_title` is its heading. */
function pageArea(key: string) {
	if (/(^|_)err(_|$)/.test(key)) return 'Error messages';
	if (/_page_(title|description)$/.test(key)) return 'Browser tab and search engines';
	if (/^[a-z0-9]+_(label|title|lede|eyebrow|head|intro|head_photo)$/.test(key))
		return 'Page heading';
	if (/_(thanks|sent)(_|$)/.test(key)) return 'After sending';
	return 'Page content';
}

/** The part of the page a use in `file` is: its component, or the section its key names. */
function areaOf(file: string, key: string, decl = ''): string {
	const name = file.split('/').pop() ?? file;
	if (name === '+error.svelte') return 'Error page';
	if (name.startsWith('+') && name.endsWith('.svelte')) return pageArea(key);
	if (name.endsWith('.svelte')) {
		const base = name.slice(0, -'.svelte'.length);
		return COMPONENTS[base] ?? words(base);
	}
	// the museum's address, hours, phone and email, wherever they show
	if (file.endsWith('/lib/content/contact.ts')) return 'Contact details';
	// home_farms_title is the Farms section of museum.ts; history_ch2_… a chapter of story.ts
	if (file.includes('/lib/content/') && !file.endsWith('/bag.ts')) {
		if (/footer/i.test(decl)) return 'Footer';
		if (pageArea(key) === 'Page heading') return 'Page heading';
		if (key.startsWith('contact_')) return 'Contact details';
		const section = key.split('_')[1] ?? '';
		return /^ch\d*$/.test(section)
			? 'Chapters'
			: section === 'dir'
				? 'Compass points'
				: section === 'fact'
					? 'Key figures'
					: words(section);
	}
	const known = MODULES.find(([re]) => re.test(file));
	if (known) return known[1];
	return words(name.replace(/\.(ts|js)$/, ''));
}

// ---------------------------------------------------------------------------------------------

type Import = { file: string; names: string[] | '*' };
type Decl = { keys: string[]; refs: Set<string> };
type Parsed = {
	/** Top-level declarations by name; `*` is a whole `.svelte` file, `` the module's own code. */
	decls: Map<string, Decl>;
	/** Imported local name → where it comes from and its name there. */
	locals: Map<string, { file: string; name: string }>;
	/** Imports used whole: side effects, `import * as`, `export * from`. */
	whole: Import[];
};

const KEY_USE = /\bm\.([A-Za-z_$][\w$]*)/g;
const IMPORTS_M =
	/import\s*\{[^}]*\bm\b[^}]*\}\s*from\s*['"][^'"]*(i18n(\.ts)?|paraglide\/messages(\.js)?)['"]/;
const IMPORT =
	/(?:import|export)\s+(type\s+)?([\w\s{},*$]*?)\s*from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
const DECL =
	/^(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|type|interface|enum)\s+([A-Za-z_$][\w$]*)/;

/** Code without its comments and import lines, so neither counts as a use. */
const bare = (code: string) =>
	code
		.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, ' ')
		.replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
		.replace(/^\s*import\s[^;]*?from\s*['"][^'"]+['"];?/gm, ' ');

function walk(dir: string, out: string[] = []) {
	for (const entry of readdirSync(dir)) {
		if (entry === 'node_modules' || entry === 'paraglide' || entry.startsWith('.')) continue;
		const path = join(dir, entry);
		if (statSync(path).isDirectory()) walk(path, out);
		else if (/\.(svelte|ts|js)$/.test(entry) && !/\.(test|spec)\.ts$/.test(entry)) out.push(path);
	}
	return out;
}

/** An import specifier as a file under `src`, or null for packages and generated code. */
function resolver(src: string, files: Set<string>) {
	return (from: string, spec: string): string | null => {
		let base: string;
		if (spec.startsWith('#lib/') || spec.startsWith('$lib/'))
			base = join(src, 'lib', spec.slice(5));
		else if (spec.startsWith('.')) base = resolve(dirname(from), spec);
		else return null;
		const tries = [
			base,
			base.replace(/\.js$/, '.ts'),
			`${base}.ts`,
			`${base}.js`,
			join(base, 'index.ts')
		];
		return tries.find((t) => files.has(t)) ?? null;
	};
}

function parse(
	file: string,
	code: string,
	keys: Set<string>,
	find: ReturnType<typeof resolver>
): Parsed {
	const svelte = file.endsWith('.svelte');
	const locals = new Map<string, { file: string; name: string }>();
	const whole: Import[] = [];

	for (const match of code.matchAll(IMPORT)) {
		const [, typeOnly, clause, spec1, spec2, spec3] = match;
		if (typeOnly) continue;
		const spec = spec1 ?? spec2 ?? spec3;
		const target = spec ? find(file, spec) : null;
		if (!target) continue;
		if (!clause || spec3) {
			whole.push({ file: target, names: '*' });
			continue;
		}
		// `import X, { a as b, type T } from`, `import * as ns from`, `export { a } from`, `export * from`
		if (/^\*\s*$/.test(clause) || /\*\s+as\s+/.test(clause)) {
			whole.push({ file: target, names: '*' });
			continue;
		}
		const braces = /\{([\s\S]*)\}/.exec(clause)?.[1];
		const head = clause
			.replace(/\{[\s\S]*\}/, '')
			.replace(/,/g, ' ')
			.trim();
		if (head)
			locals.set(head, { file: target, name: target.endsWith('.svelte') ? '*' : 'default' });
		for (const part of braces?.split(',') ?? []) {
			const [name, alias] = part
				.replace(/^\s*type\s+/, '')
				.trim()
				.split(/\s+as\s+/);
			if (!name || part.trim().startsWith('type ')) continue;
			locals.set(alias ?? name, { file: target, name });
			// a re-export is used whenever the module is
			if (match[0].startsWith('export')) whole.push({ file: target, names: [name] });
		}
	}

	const usesM = IMPORTS_M.test(code);
	/** `m.key`, and keys a module looks up by name: `text('history_title')`, `` `kingdoms_${id}` ``. */
	const keysIn = (text: string) => {
		if (!usesM) return [];
		const found = [...text.matchAll(KEY_USE)].map((u) => u[1]);
		if (!svelte) {
			for (const [, name] of text.matchAll(/['"`]([a-z][a-z0-9]*_[\w]*)['"`]/g))
				if (keys.has(name)) found.push(name);
			for (const [, prefix] of text.matchAll(/`([a-z][a-z0-9]*_(?:\w*_)?)\$\{/g))
				for (const key of keys) if (key.startsWith(prefix)) found.push(key);
		}
		return [...new Set(found.filter((k) => keys.has(k)))];
	};

	const decls = new Map<string, Decl>();
	const chunks: [string, string][] = [];
	if (svelte) chunks.push(['*', code]);
	else {
		let name = '';
		let lines: string[] = [];
		for (const line of code.split('\n')) {
			const decl = DECL.exec(line)?.[1];
			if (decl) {
				chunks.push([name, lines.join('\n')]);
				name = decl;
				lines = [];
			}
			lines.push(line);
		}
		chunks.push([name, lines.join('\n')]);
	}
	const names = [...new Set([...chunks.map(([n]) => n), ...locals.keys()])].filter(Boolean);
	for (const [name, chunk] of chunks) {
		// a module's strings name no code ('/visit' is not `visit()`); a component's hold its markup
		const code = bare(chunk);
		const text = svelte ? code : code.replace(/'[^'\n]*'|"[^"\n]*"/g, "''");
		const refs = new Set(
			names.filter(
				(n) => n !== name && new RegExp(`(^|[^\\w$.])${n.replace(/\$/g, '\\$')}\\b`).test(text)
			)
		);
		const prior = decls.get(name);
		decls.set(name, {
			keys: [...(prior?.keys ?? []), ...keysIn(code)],
			refs: new Set([...(prior?.refs ?? []), ...refs])
		});
	}
	return { decls, locals, whole };
}

/** The route id a route file belongs to (`src/routes/(site)/visit/+page.svelte` → `/(site)/visit`). */
function routeOf(routes: string, file: string) {
	const rel = relative(routes, dirname(file)).split(sep).join('/');
	return `/${rel}`.replace(/\/$/, '') || '/';
}

/** Scans `root/src` for every use of every key in `keys`. */
export function scanSiteText(root: string, keys: string[]): SiteTextWhere {
	const src = join(root, 'src');
	const routes = join(src, 'routes');
	const all = walk(src);
	const find = resolver(src, new Set(all));
	const known = new Set(keys);
	const parsed = new Map<string, Parsed>();
	const parsedOf = (file: string) => {
		let p = parsed.get(file);
		if (!p) parsed.set(file, (p = parse(file, readFileSync(file, 'utf8'), known, find)));
		return p;
	};

	/** Every (file, declaration) a route file reaches through its imports. */
	const reach = (entry: string) => {
		const seen = new Map<string, Set<string>>();
		const queue: [string, string][] = [[entry, '*']];
		for (let next = queue.pop(); next; next = queue.pop()) {
			const [file, asked] = next;
			const done = seen.get(file) ?? new Set<string>();
			seen.set(file, done);
			const p = parsedOf(file);
			// a component is used whole; a module's own top-level code runs whenever it is imported
			const names = asked === '*' || file.endsWith('.svelte') ? [...p.decls.keys()] : [asked, ''];
			for (const name of names) {
				const decl = p.decls.get(name);
				if (done.has(name) || !decl) continue;
				done.add(name);
				for (const ref of decl.refs) {
					const local = p.locals.get(ref);
					queue.push(
						local ? [local.file, local.name === 'default' ? '*' : local.name] : [file, ref]
					);
				}
			}
			if (done.has('#whole')) continue;
			done.add('#whole');
			for (const w of p.whole)
				for (const n of w.names === '*' ? ['*'] : w.names) queue.push([w.file, n]);
		}
		return seen;
	};

	const entries: [page: string, file: string][] = [];
	for (const file of all) {
		if (!file.startsWith(routes + sep)) continue;
		const name = file.split(sep).pop()!;
		if (!/^\+(page|layout|error|server)(\.server)?\.(svelte|ts)$/.test(name)) continue;
		const route = routeOf(routes, file);
		const page =
			route.startsWith('/dashboard') || route === '/kc-login'
				? 'dashboard'
				: name.startsWith('+layout')
					? '*'
					: name === '+error.svelte'
						? '/+error'
						: route;
		entries.push([page, file]);
	}
	const jobs = join(src, 'lib', 'server', 'jobs', 'index.ts');
	if (all.includes(jobs)) entries.push(['emails', jobs]);

	/** `file#decl` → the pages it is on. */
	const on = new Map<string, Set<string>>();
	for (const [page, file] of entries) {
		for (const [f, decls] of reach(file)) {
			for (const d of decls) {
				const id = `${f}#${d}`;
				on.set(id, (on.get(id) ?? new Set()).add(page));
			}
		}
	}

	const uses = new Map<string, Map<string, TextUse>>();
	for (const [file, p] of parsed) {
		const rel = '/' + relative(root, file).split(sep).join('/');
		for (const [name, decl] of p.decls) {
			if (!decl.keys.length) continue;
			let pages = [...(on.get(`${file}#${name}`) ?? [])];
			// a component in a layout is on every page; listing each page that also uses it adds nothing
			if (pages.includes('*')) pages = ['*'];
			if (!pages.length) pages = ['-'];
			for (const key of decl.keys) {
				// story.ts builds history and kingdoms together; each page shows only its own
				const own = rel.includes('/lib/content/')
					? pages.filter((pg) => pg.endsWith(`/${key.split('_')[0]}`))
					: [];
				const area = areaOf(rel, key, name);
				const byKey = uses.get(key) ?? new Map<string, TextUse>();
				for (const page of own.length ? own : pages) byKey.set(`${page}|${area}`, { page, area });
				uses.set(key, byKey);
			}
		}
	}
	// files no route reaches were never parsed: unused, or used only where the scan can't see
	for (const file of all) parsedOf(file);
	for (const [file, p] of parsed) {
		const rel = '/' + relative(root, file).split(sep).join('/');
		for (const [name, decl] of p.decls)
			for (const key of decl.keys)
				if (!uses.has(key))
					uses.set(key, new Map([['-', { page: '-', area: areaOf(rel, key, name) }]]));
	}

	const order = new Map(PAGES.map(([id], i) => [id, i]));
	const used = new Set([...uses.values()].flatMap((m) => [...m.values()].map((u) => u.page)));
	if (keys.some((k) => !uses.has(k))) used.add('-');
	const pages = [...used]
		.sort((a, b) => (order.get(a) ?? 900) - (order.get(b) ?? 900) || a.localeCompare(b))
		.map((id) => ({
			id,
			label: PAGES.find(([p]) => p === id)?.[1] ?? (id.replace(/\/\([^)]+\)/g, '') || '/'),
			path:
				id.startsWith('/') && !id.includes('[') && id !== '/+error' && !id.startsWith('/api')
					? id.replace(/\/\([^)]+\)/g, '') || '/'
					: null
		}));

	return {
		pages,
		keys: Object.fromEntries(
			keys.map((k) => [
				k,
				[...(uses.get(k)?.values() ?? [{ page: '-', area: 'Not found in the code' }])]
			])
		)
	};
}

/** `virtual:site-text-where`: the scan, worked out when first asked for and again on edits. */
export function siteTextWhere(): Plugin {
	const id = 'virtual:site-text-where';
	const resolved = '\0' + id;
	let root = process.cwd();
	return {
		name: 'kebena:site-text-where',
		configResolved(config) {
			root = config.root;
		},
		resolveId: (source) => (source === id ? resolved : undefined),
		load(source) {
			if (source !== resolved) return;
			const en = JSON.parse(readFileSync(join(root, 'messages', 'en.json'), 'utf8')) as Record<
				string,
				unknown
			>;
			const keys = Object.keys(en).filter((k) => !k.startsWith('$'));
			return `export default ${JSON.stringify(scanSiteText(root, keys))};`;
		},
		configureServer(server) {
			const stale = (file: string) => {
				if (!/\.(svelte|ts|js|json)$/.test(file) || file.includes(`${sep}paraglide${sep}`)) return;
				const mod = server.moduleGraph.getModuleById(resolved);
				if (mod) server.moduleGraph.invalidateModule(mod);
			};
			server.watcher.on('change', stale);
			server.watcher.on('add', stale);
		}
	};
}
