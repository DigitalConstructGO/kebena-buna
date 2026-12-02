<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/i18n.ts';
	import { recordAttr } from '#lib/site/siteRecords.ts';
	import HeadPicture from '#lib/site/HeadPicture.svelte';
	import { picture } from '#lib/content/picture.ts';
	import { tr } from '#lib/format.ts';
	import { siteHref } from '#lib/site/locale.ts';
	import Sheet from '#lib/site/shelf/Sheet.svelte';
	import Panorama from '#lib/room/Panorama.svelte';

	let { data } = $props();

	type Scene = (typeof data.scenes)[number];
	type Hotspot = Scene['hotspots'][number];

	const locale = $derived(getLocale());

	// svelte-ignore state_referenced_locally
	let slug = $state(data.start);
	const scene = $derived(data.scenes.find((s) => s.slug === slug) ?? data.scenes[0]);

	/** The scenes under the site they are at: Site A, then Site B. */
	const sites = $derived(
		data.scenes.reduce<{ code: string; name: Scene['site']; scenes: Scene[] }[]>((list, s) => {
			const site = list.find((x) => x.code === s.siteCode);
			if (site) site.scenes.push(s);
			else list.push({ code: s.siteCode, name: s.site, scenes: [s] });
			return list;
		}, [])
	);

	const spots = $derived(
		(scene?.hotspots ?? []).map((h) => ({
			id: h.id,
			yaw: h.yaw,
			pitch: h.pitch,
			label:
				h.link?.to === 'scene'
					? m.tour360_go_room({ name: tr(h.link.name, locale) })
					: tr(h.title, locale),
			door: h.link?.to === 'scene'
		}))
	);

	let room = $state<ReturnType<typeof Panorama>>();
	let sheet = $state<ReturnType<typeof Sheet>>();
	/** The point whose card is open. */
	let held = $state<Hotspot>();

	function go(next: string) {
		if (next === slug) return;
		slug = next;
		const url = new URL(page.url.href);
		url.searchParams.set('scene', next);
		void goto(url, { state: page.state, shallow: true, replace: true });
	}

	function pick(id: number | string) {
		const h = scene?.hotspots.find((x) => x.id === id);
		if (!h) return;
		if (h.link?.to === 'scene') {
			go(h.link.slug);
			room?.focus();
			return;
		}
		held = h;
		sheet?.show();
	}

	/** What the way on from a point's card says. */
	const wayOn = (h: Hotspot) => {
		if (h.link?.to === 'url') return m.tour360_to_link();
		if (h.link?.to !== 'page') return '';
		if (h.link.path.startsWith('/shop')) return m.tour360_to_shop();
		if (h.link.path.startsWith('/events')) return m.tour360_to_event();
		return m.tour360_to_book();
	};
</script>

<svelte:head>
	<title>{m.site_page_title({ title: m.tour360_label() })}</title>
	<meta name="description" content={m.tour360_lede()} />
</svelte:head>

<div class="page">
	<header class="head">
		<p class="label">{m.tour360_label()}</p>
		<h1 class="title">{m.tour360_title()}</h1>
		<p class="lede">{m.tour360_lede()}</p>
	</header>
	<HeadPicture src={picture(m.tour360_head_photo, '')} />

	{#if scene}
		<section class="section">
			<div class="stage" data-kc-record={recordAttr('scene', scene.slug)}>
				<Panorama
					bind:this={room}
					src={scene.panorama}
					lowSrc={scene.preview}
					yaw={scene.yaw}
					pitch={scene.pitch}
					alt={tr(scene.title, locale)}
					{spots}
					labels={{
						zoomIn: m.tour360_zoom_in(),
						zoomOut: m.tour360_zoom_out(),
						fullscreen: m.tour360_fullscreen(),
						leaveFullscreen: m.tour360_leave_fullscreen(),
						loading: m.tour360_loading(),
						hint: m.tour360_hint()
					}}
					onpick={pick}
				/>
			</div>
			<div class="caption" aria-live="polite">
				<p class="label">{tr(scene.site, locale)}</p>
				<h2>{tr(scene.title, locale)}</h2>
				{#if scene.description}<p class="about">{tr(scene.description, locale)}</p>{/if}
			</div>
		</section>

		<section class="section">
			<h2 class="section-title">{m.tour360_rooms()}</h2>
			{#each sites as site (site.code)}
				<div class="site-rooms">
					<p class="label">{tr(site.name, locale)}</p>
					<ul class="rooms">
						{#each site.scenes as s (s.slug)}
							<li data-kc-record={recordAttr('scene', s.slug)}>
								<button
									type="button"
									class="pick"
									aria-current={s.slug === scene.slug ? 'location' : undefined}
									onclick={() => go(s.slug)}
								>
									<img
										src={s.preview ?? s.panorama}
										alt=""
										width="512"
										height="256"
										loading="lazy"
										decoding="async"
									/>
									<span class="name">{tr(s.title, locale)}</span>
									{#if s.slug === scene.slug}<span class="here">{m.tour360_here()}</span>{/if}
								</button>
							</li>
						{/each}
					</ul>
				</div>
			{/each}
		</section>

		<section class="section">
			<p class="notice">
				{m.tour360_visit_note()}
				<a class="link" href={siteHref('/visit', locale)}>{m.tour360_visit_cta()}</a>
			</p>
		</section>
	{:else}
		<section class="section">
			<p class="notice">{m.tour360_empty()}</p>
		</section>
	{/if}
</div>

<!-- A point in the room: what it is, and the way on to the record it stands for. -->
<Sheet
	bind:this={sheet}
	label={held ? tr(held.title, locale) : undefined}
	onclose={() => (held = undefined)}
>
	{#if held}
		{#if held.media}
			<div class="photo" data-kc-record={scene ? recordAttr('scene', scene.slug) : undefined}>
				<img src={held.media} alt="" width="480" height="480" />
			</div>
		{/if}
		<div class={['about', { solo: !held.media }]}>
			{#if scene}<p class="pk-label">{tr(scene.title, locale)}</p>{/if}
			<h3>{tr(held.title, locale)}</h3>
			{#if tr(held.body, locale)}<p class="sub">{tr(held.body, locale)}</p>{/if}
			{#if held.lot || held.station}
				<dl>
					{#if held.lot}
						<div>
							<dt>{m.tour360_lot()}</dt>
							<dd>{held.lot}</dd>
						</div>
					{/if}
					{#if held.station}
						<div>
							<dt>{m.tour360_station()}</dt>
							<dd>{tr(held.station, locale)}</dd>
						</div>
					{/if}
				</dl>
			{/if}
			{#if held.link?.to === 'page'}
				<a class="go" href={siteHref(held.link.path, locale)}>
					<span>{wayOn(held)}</span>
					<svg viewBox="0 0 14 12" aria-hidden="true"><path d="M1 6h11.5M7.5 1l5 5-5 5" /></svg>
				</a>
			{:else if held.link?.to === 'url'}
				<a class="go" href={held.link.url} target="_blank" rel="noopener noreferrer">
					<span>{wayOn(held)}</span>
					<svg viewBox="0 0 14 12" aria-hidden="true"><path d="M1 6h11.5M7.5 1l5 5-5 5" /></svg>
				</a>
			{/if}
			{#if held.videoUrl}
				<a class="alt" href={held.videoUrl} target="_blank" rel="noopener noreferrer">
					{m.tour360_video()}
				</a>
			{/if}
		</div>
	{/if}
</Sheet>

<style>
	.stage {
		height: clamp(380px, 72svh, 780px);
		overflow: hidden;
		border: 1.5px solid var(--accent-ink);
		border-radius: 26px;
		background: var(--well);
		box-shadow: 0 40px 90px -50px rgb(0 0 0 / 0.7);
	}
	.caption {
		display: grid;
		gap: 8px;
		margin-top: 22px;
	}
	.caption h2 {
		margin: 0;
		font-size: clamp(1.6rem, 3vw, 2.4rem);
		font-weight: 800;
		line-height: 1;
		text-transform: uppercase;
	}
	.caption .about {
		max-width: 60ch;
		margin: 0;
		color: var(--ink-soft);
		line-height: 1.5;
	}

	.site-rooms + .site-rooms {
		margin-top: 28px;
	}
	.rooms {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
		gap: 16px;
		margin: 12px 0 0;
		padding: 0;
		list-style: none;
	}
	.pick {
		position: relative;
		display: grid;
		gap: 10px;
		width: 100%;
		padding: 8px 8px 14px;
		border: 1px solid var(--hair);
		border-radius: 20px;
		background: var(--card);
		color: var(--ink);
		font: inherit;
		text-align: start;
		cursor: pointer;
		transition:
			border-color 0.25s ease,
			transform 0.4s var(--ease);
	}
	.pick:hover {
		border-color: var(--accent-ink);
		transform: translateY(-3px);
	}
	.pick:focus-visible {
		outline: 2px solid var(--accent-ink);
		outline-offset: 3px;
	}
	.pick[aria-current] {
		border-color: var(--accent-ink);
		box-shadow: inset 0 0 0 1px var(--accent-ink);
	}
	.pick img {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 2;
		object-fit: cover;
		border-radius: 14px;
		background: var(--well);
	}
	.name {
		padding-inline: 6px;
		font-weight: 600;
		line-height: 1.25;
	}
	.here {
		position: absolute;
		top: 16px;
		inset-inline-start: 16px;
		padding: 4px 10px;
		border-radius: 999px;
		background: var(--gold);
		color: var(--bag-deep);
		font-size: 12px;
		font-weight: 600;
		letter-spacing: 0.04em;
	}

	.solo {
		grid-column: 1 / -1;
	}

	@media (prefers-reduced-motion: reduce) {
		.pick {
			transition: none;
		}
		.pick:hover {
			transform: none;
		}
	}
</style>
