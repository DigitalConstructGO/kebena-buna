<script lang="ts">
	/**
	 * "Edit text" on the public site, for staff who can change its words: switched on, a click on
	 * any words shows which line of Website › Site text they are, with a link straight to it. The
	 * dashboard's "See on site" comes back the other way (`?kc-text=key`) and points the line out.
	 * What isn't site text (an event, a product, a post, with its pictures) links to its own screen
	 * instead (`siteRecords.ts`): from a click on it, and from the bar on its own page.
	 *
	 * The lines are known from what the page's messages said as it rendered (`recordShownText`,
	 * started by the root layout for these users only). Staff-facing, so its words are English, like
	 * the dashboard's. Loaded only for those users, so visitors never download it.
	 */
	import { onMount, tick } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { shownText } from '#lib/siteTextEdits.ts';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { TEXT_EDITOR_PARAM, siteTextHref } from '#lib/site/textEditor.ts';
	import {
		RECORDS,
		RECORD_ATTR,
		parseRecord,
		recordAt,
		recordHref,
		recordOfPage,
		type SiteRecord
	} from '#lib/site/siteRecords.ts';

	type Line = { key: string; text: string; raw: string };
	type Box = { top: number; left: number; width: number; height: number };
	type Card = {
		x: number;
		y: number;
		title: string;
		lines: Line[];
		record?: SiteRecord;
		note?: string;
	};

	const STORE = 'kc-text-edit-on';
	let on = $state(false);
	let box = $state<Box | null>(null);
	let card = $state<Card | null>(null);

	const norm = (s: string) =>
		s
			.replace(/<[^>]*>/g, ' ')
			.replace(/\s+/g, ' ')
			.trim()
			.toLowerCase();
	/** A line holding a picture's address, shown as the picture. */
	const isPicture = (raw: string) =>
		/^(\/(?!\/)|https:\/\/)\S+\.(webp|jpe?g|png|avif|gif|svg)$/i.test(raw.trim());
	const label = (key: string) => {
		const rest = key.split('_').slice(1).join(' ');
		return rest.charAt(0).toUpperCase() + rest.slice(1);
	};

	let lines: Line[] = [];
	let linesFrom = -1;
	/** Every line the page has shown, as it reads on the page; rebuilt when more were shown. */
	function shownLines() {
		const shown = shownText();
		let size = 0;
		for (const texts of shown.values()) size += texts.size;
		if (size !== linesFrom) {
			linesFrom = size;
			lines = [...shown].flatMap(([key, texts]) =>
				[...texts].map((raw) => ({ key, raw, text: norm(raw) })).filter((l) => l.text.length > 1)
			);
		}
		return lines;
	}

	/** An element's words, with the ones a visitor reads off it in other ways (alt, placeholder…). */
	function wordsOf(el: Element) {
		const parts = [el.textContent ?? ''];
		for (const name of ['alt', 'title', 'aria-label', 'placeholder', 'value', 'src']) {
			const v = el.getAttribute(name);
			if (v) parts.push(v);
		}
		return norm(parts.join(' | '));
	}

	const ours = (el: Element) => Boolean(el.closest('[data-text-editor]'));

	/** The lines nearest a clicked element: its own words first, then its parents'. */
	function linesAt(target: Element, depths = 7): { el: Element; lines: Line[] } | null {
		const all = shownLines();
		let el: Element | null = target;
		for (
			let depth = 0;
			el && el !== document.body && depth < depths;
			depth++, el = el.parentElement
		) {
			const words = wordsOf(el);
			const found = all.filter((l) => words.includes(l.text));
			if (!found.length) continue;
			// the line that is all of the element's words; else the longest ones in it, without a short
			// word that merely occurs inside them ("Visit" in "Plan your visit")
			const parts = words.split(' | ');
			const exact = found.filter((l) => parts.includes(l.text));
			found.sort((a, b) => b.text.length - a.text.length);
			const best = exact.length
				? exact
				: found.filter((l) => l.text.length * 3 >= found[0].text.length);
			const first = best.filter((l, i) => best.findIndex((o) => o.key === l.key) === i);
			return { el, lines: first.slice(0, 6) };
		}
		return null;
	}

	/** Where a line shows on the page: the innermost visible element holding its words. */
	function locate(key: string): Element | null {
		const texts = [...(shownText().get(key) ?? [])].map(norm).filter((t) => t.length > 1);
		if (!texts.length) return null;
		const has = (el: Element) => {
			const words = wordsOf(el);
			return texts.some((t) => words.includes(t));
		};
		for (const el of document.body.querySelectorAll('*')) {
			if (ours(el) || !has(el) || [...el.children].some(has)) continue;
			const r = el.getBoundingClientRect();
			if (r.width || r.height) return el;
		}
		return null;
	}

	const boxOf = (el: Element): Box => {
		const r = el.getBoundingClientRect();
		return { top: r.top - 4, left: r.left - 4, width: r.width + 8, height: r.height + 8 };
	};

	function setOn(value: boolean) {
		on = value;
		box = null;
		card = null;
		try {
			if (value) sessionStorage.setItem(STORE, '1');
			else sessionStorage.removeItem(STORE);
		} catch {
			// private windows may refuse storage; the mode just won't survive a reload
		}
	}

	/** This page's address, to come back to from the dashboard. */
	const from = () => {
		const url = new URL(page.url.href);
		url.searchParams.delete(TEXT_EDITOR_PARAM);
		return url.pathname + url.search;
	};
	const editHref = (key: string) => siteTextHref({ key, lang: getLocale(), from: from() });
	const pageHref = () => siteTextHref({ page: page.route.id ?? '', from: from() });

	/** The thing this page is of, when it is one: an event's page, a product's, a post's. */
	const pageRecord = $derived(recordOfPage(page.route.id, page.url.pathname));

	const isPictureEl = (el: Element) =>
		el.matches('img, picture, canvas, svg, svg *, [style*="background-image"]');

	/**
	 * The thing a click was on: a picture marked with it, else a link to its page (a shelf card, a
	 * cart line), else (`orPage`) the thing the page itself is of.
	 */
	function recordFrom(target: Element, orPage: boolean): SiteRecord | null {
		const marked = parseRecord(target.closest(`[${RECORD_ATTR}]`)?.getAttribute(RECORD_ATTR));
		if (marked) return marked;
		const link = target.closest('a[href]')?.getAttribute('href');
		const url = link ? new URL(link, location.href) : null;
		const linked = url?.origin === location.origin ? recordAt(url.pathname) : null;
		if (linked) return linked;
		return orPage ? pageRecord : null;
	}

	let frame = 0;
	function onMove(e: PointerEvent) {
		if (!on || card) return;
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(() => {
			const target = e.target instanceof Element ? e.target : null;
			const hit = target && !ours(target) ? linesAt(target) : null;
			box = hit ? boxOf(hit.el) : null;
		});
	}

	function onClick(e: MouseEvent) {
		if (!on || !(e.target instanceof Element) || ours(e.target)) return;
		// in this mode a click picks words; it doesn't follow links or press buttons
		e.preventDefault();
		e.stopImmediatePropagation();
		// a picture is only its own line (a site-text picture), never the words around it
		const picture = isPictureEl(e.target);
		const hit = linesAt(e.target, picture ? 1 : 7);
		const record = recordFrom(e.target, picture || !hit) ?? undefined;
		box = hit ? boxOf(hit.el) : record ? boxOf(e.target) : null;
		card = {
			x: e.clientX,
			y: e.clientY,
			title: hit ? 'Site text here' : record ? 'Edited in its own screen' : 'Nothing to edit here',
			lines: hit?.lines ?? [],
			record,
			note:
				hit || record
					? undefined
					: 'No site text here. Products, events, pages and posts are edited in their own dashboard screens.'
		};
	}

	function onKey(e: KeyboardEvent) {
		if (e.key !== 'Escape' || !on) return;
		if (card) card = null;
		else setOn(false);
	}

	/** Arriving from the dashboard's "See on site": point the line out. */
	async function pointOut() {
		const key = page.url.searchParams.get(TEXT_EDITOR_PARAM);
		if (!key) return;
		on = true;
		await tick();
		const el = locate(key);
		const raw = [...(shownText().get(key) ?? [])][0] ?? '';
		const line = { key, raw, text: norm(raw) };
		if (!el) {
			card = {
				x: 24,
				y: innerHeight - 96,
				title: 'Not on this page right now',
				lines: [line],
				note: 'This line isn’t showing on this page right now. It may appear only after something happens (a form error, a confirmation) or on another page.'
			};
			return;
		}
		el.scrollIntoView({ block: 'center' });
		// wait for the scroll before measuring
		await new Promise((done) => setTimeout(done, 400));
		box = boxOf(el);
		const r = el.getBoundingClientRect();
		card = { x: r.left, y: r.bottom, title: 'Here it is', lines: [line] };
	}

	onMount(() => {
		try {
			on = sessionStorage.getItem(STORE) === '1';
		} catch {
			on = false;
		}
		void pointOut();
		const clear = () => (box = card ? box : null);
		addEventListener('scroll', clear, { passive: true });
		return () => removeEventListener('scroll', clear);
	});
	afterNavigate(({ type }) => {
		if (type === 'enter') return;
		box = null;
		card = null;
	});

	const cardStyle = $derived.by(() => {
		if (!card) return '';
		const left = Math.max(8, Math.min(card.x, innerWidth - 336));
		return card.y > innerHeight * 0.6
			? `left:${left}px;bottom:${Math.max(8, innerHeight - card.y + 12)}px`
			: `left:${left}px;top:${card.y + 12}px`;
	});
</script>

<svelte:window onpointermove={onMove} onclickcapture={onClick} onkeydown={onKey} />

<div data-text-editor class="kc-te">
	{#if on && box}
		<div
			class="box"
			style="top:{box.top}px;left:{box.left}px;width:{box.width}px;height:{box.height}px"
		></div>
	{/if}

	{#if on && card}
		<div class="card" style={cardStyle} role="dialog" aria-label="Edit these words">
			<div class="card-head">
				<strong>{card.title}</strong>
				<button type="button" class="close" aria-label="Close" onclick={() => (card = null)}>
					×
				</button>
			</div>
			{#if card.note}<p class="note">{card.note}</p>{/if}
			{#each card.lines as l (l.key)}
				<a class="line" href={editHref(l.key)}>
					<span class="name">{label(l.key)}</span>
					{#if isPicture(l.raw)}
						<img class="thumb" src={l.raw} alt="" />
					{:else if l.raw}
						<span class="said">“{l.raw.replace(/<[^>]*>/g, '')}”</span>
					{/if}
					<span class="go">Edit in the dashboard →</span>
				</a>
			{/each}
			{#if card.record}
				{@const r = RECORDS[card.record.kind]}
				<a class="line" href={recordHref(card.record)}>
					<span class="name">This {r.what}’s pictures and words</span>
					<span class="said">Changed in {r.screen}, not in Site text.</span>
					<span class="go">Open it in the dashboard →</span>
				</a>
			{/if}
			<a class="all" href={pageHref()}>All site text on this page</a>
		</div>
	{/if}

	<div class="bar">
		<button
			type="button"
			class={['toggle', { on }]}
			aria-pressed={on}
			onclick={() => setOn(!on)}
			title="Staff only: pick any words on the page to edit them"
		>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path
					d="M12 20h9M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
			{on ? 'Done' : 'Edit text'}
		</button>
		{#if on}
			<span class="hint">Click any words to edit them · Esc to stop</span>
			<a class="hint-link" href={pageHref()}>All on this page</a>
		{/if}
		{#if pageRecord}
			<a class="hint-link" href={recordHref(pageRecord)}>
				Edit this {RECORDS[pageRecord.kind].what}
			</a>
		{/if}
	</div>
</div>

<style>
	.kc-te {
		font:
			14px/1.4 system-ui,
			sans-serif;
		color: #f5f5f4;
		letter-spacing: normal;
		text-transform: none;
	}
	.bar {
		position: fixed;
		left: max(16px, env(safe-area-inset-left));
		bottom: max(16px, env(safe-area-inset-bottom));
		z-index: 2147483000;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 10px;
		max-width: calc(100vw - 112px);
		padding: 4px;
		border-radius: 999px;
		background: #1c1917;
		box-shadow: 0 4px 16px rgb(0 0 0 / 0.3);
	}
	.toggle {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 8px 14px;
		border: 0;
		border-radius: 999px;
		background: #292524;
		color: inherit;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.toggle.on {
		background: #f59e0b;
		color: #1c1917;
	}
	.toggle svg {
		width: 16px;
		height: 16px;
	}
	.hint {
		font-size: 13px;
		opacity: 0.85;
	}
	.hint-link {
		margin-right: 10px;
		color: #fbbf24;
		font-size: 13px;
	}
	.box {
		position: fixed;
		z-index: 2147482999;
		border: 2px solid #f59e0b;
		border-radius: 4px;
		background: rgb(245 158 11 / 0.08);
		pointer-events: none;
	}
	.card {
		position: fixed;
		z-index: 2147483001;
		width: min(320px, calc(100vw - 16px));
		max-height: 60vh;
		overflow: auto;
		padding: 10px;
		border-radius: 10px;
		background: #1c1917;
		box-shadow: 0 8px 28px rgb(0 0 0 / 0.35);
	}
	.card-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 6px;
	}
	.close {
		border: 0;
		background: none;
		color: inherit;
		font-size: 20px;
		line-height: 1;
		cursor: pointer;
	}
	.note {
		margin: 0 0 8px;
		font-size: 13px;
		opacity: 0.85;
	}
	.line {
		display: grid;
		gap: 2px;
		margin-bottom: 6px;
		padding: 8px;
		border-radius: 6px;
		background: #292524;
		color: inherit;
		text-decoration: none;
	}
	.line:hover,
	.line:focus-visible {
		background: #44403c;
	}
	.name {
		font-weight: 600;
	}
	.said {
		display: -webkit-box;
		overflow: hidden;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		font-size: 13px;
		opacity: 0.8;
	}
	.thumb {
		width: 96px;
		height: 64px;
		border-radius: 4px;
		object-fit: cover;
	}
	.go,
	.all {
		color: #fbbf24;
		font-size: 13px;
	}
	.all {
		display: inline-block;
		margin-top: 2px;
	}
</style>
