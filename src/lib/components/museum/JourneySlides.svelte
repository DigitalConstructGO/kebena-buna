<script lang="ts">
	import { prefersReducedMotion } from 'svelte/motion';
	import { srcsetFor } from '#lib/img.js';
	import type { Photo } from '#lib/content/museum.js';
	import { m } from '#lib/i18n.ts';

	/**
	 * A journey card's photos. One photo is a plain picture to press for a larger view; more turn
	 * as a slideshow: by themselves every few seconds while the card is on screen (never with reduced
	 * motion, and not again once the reader has turned them), or by the arrows, dots, keys or a swipe.
	 */
	let {
		photos,
		title,
		sizes,
		onopen
	}: {
		photos: Photo[];
		/** The step's title, for the labels. */
		title: string;
		sizes: string;
		/** Pressed: the photo to open large. */
		onopen: (src: string) => void;
	} = $props();

	/** How long each photo stays before the next turns in by itself. */
	const STAY = 5000;

	/** Photos that fail to load drop out of the turn. */
	let broken = $state<Record<string, boolean>>({});
	const shown = $derived(photos.filter((p) => !broken[p.src]));
	const many = $derived(shown.length > 1);
	let at = $state(0);
	/** Kept in range when a photo drops out. */
	const current = $derived(shown.length ? at % shown.length : 0);

	let root = $state<HTMLElement>();
	/** On screen, under the pointer or holding focus, turned by hand. */
	let seen = $state(false);
	let held = $state(false);
	let focused = $state(false);
	let stopped = $state(false);

	const show = (k: number) => (at = (k + shown.length) % shown.length);
	/** Turned by the reader: from then on the photos stay where they put them. */
	const turn = (by: number) => {
		stopped = true;
		show(current + by);
	};
	/** Right to left, "next" lies the other way. */
	const rtl = () => root?.matches(':dir(rtl)') ?? false;

	$effect(() => {
		if (!root || !many) return;
		const io = new IntersectionObserver(([e]) => (seen = e.isIntersecting), { threshold: 0.6 });
		io.observe(root);
		return () => io.disconnect();
	});

	$effect(() => {
		if (!many || !seen || held || focused || stopped || prefersReducedMotion.current) return;
		const t = setInterval(() => show(current + 1), STAY);
		return () => clearInterval(t);
	});

	function onkeydown(e: KeyboardEvent) {
		if (!many || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
		e.preventDefault();
		turn((e.key === 'ArrowRight') !== rtl() ? 1 : -1);
	}

	/** A swipe turns the photos; the press that ends it doesn't open the viewer. */
	let from: { x: number; y: number } | null = null;
	let swiped = false;
	function onpointerdown(e: PointerEvent) {
		from = many && e.pointerType !== 'mouse' ? { x: e.clientX, y: e.clientY } : null;
		swiped = false;
	}
	function onpointerup(e: PointerEvent) {
		if (!from) return;
		const dx = e.clientX - from.x;
		const dy = e.clientY - from.y;
		from = null;
		if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
		swiped = true;
		turn(dx < 0 !== rtl() ? 1 : -1);
	}
</script>

<div
	class="slides"
	bind:this={root}
	role={many ? 'group' : undefined}
	aria-roledescription={many ? 'carousel' : undefined}
	aria-label={many ? m.home_journey_photos_label({ title }) : undefined}
	{onkeydown}
	{onpointerdown}
	{onpointerup}
	onpointercancel={() => (from = null)}
	onpointerenter={(e) => (held = e.pointerType === 'mouse')}
	onpointerleave={() => (held = false)}
	onfocusin={() => (focused = true)}
	onfocusout={(e) => (focused = root?.contains(e.relatedTarget as Node | null) ?? false)}
>
	{#if shown.length}
		<button
			type="button"
			class="zoom"
			aria-label={m.home_view_larger({ title })}
			onclick={() => {
				if (swiped) swiped = false;
				else onopen(shown[current].src);
			}}
		>
			{#each shown as p, k (p.src)}
				<img
					class={{ on: k === current }}
					src={p.src}
					srcset={srcsetFor(p.src)}
					{sizes}
					alt={p.alt}
					loading="lazy"
					decoding="async"
					draggable="false"
					onerror={() => (broken = { ...broken, [p.src]: true })}
				/>
			{/each}
		</button>
	{/if}

	{#if many}
		<button
			type="button"
			class="arrow prev"
			aria-label={m.home_journey_prev_photo()}
			onclick={() => turn(-1)}
		>
			<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
				<path d="M12 5 7 10l5 5" />
			</svg>
		</button>
		<button
			type="button"
			class="arrow next"
			aria-label={m.home_journey_next_photo()}
			onclick={() => turn(1)}
		>
			<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
				<path d="m8 5 5 5-5 5" />
			</svg>
		</button>
		<div class="dots">
			{#each shown as p, k (p.src)}
				<button
					type="button"
					class={['dot', { on: k === current }]}
					aria-label={m.home_journey_show_photo({ n: k + 1, total: shown.length })}
					aria-current={k === current ? 'true' : undefined}
					onclick={() => {
						stopped = true;
						show(k);
					}}
				></button>
			{/each}
		</div>
	{/if}
</div>

<style>
	.slides {
		position: relative;
		width: 100%;
		height: 100%;
		/* a sideways swipe is ours, an upward one still scrolls the page */
		touch-action: pan-y;
	}
	.zoom {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		padding: 0;
		border: 0;
		background: none;
		cursor: zoom-in;
	}
	.zoom:focus-visible {
		outline: 2px solid var(--color-lime-400);
		outline-offset: -2px;
	}
	img {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		opacity: 0;
		transition: opacity 0.7s ease;
		user-select: none;
	}
	img.on {
		opacity: 1;
	}

	/* over the photo, so light on dark whatever the page's theme */
	.arrow {
		position: absolute;
		top: 50%;
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		margin-top: -20px;
		border: 0;
		border-radius: 50%;
		background: rgb(20 12 6 / 0.45);
		color: #fff;
		cursor: pointer;
		backdrop-filter: blur(4px);
		transition:
			opacity 0.25s,
			background-color 0.2s;
	}
	.arrow:hover {
		background: rgb(20 12 6 / 0.7);
	}
	.arrow:focus-visible,
	.dot:focus-visible {
		outline: 2px solid var(--color-lime-400);
		outline-offset: 2px;
	}
	.prev {
		inset-inline-start: 10px;
	}
	.next {
		inset-inline-end: 10px;
	}
	.arrow:dir(rtl) svg {
		transform: scaleX(-1);
	}
	.arrow svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	/* with a mouse the arrows wait until the photo is pointed at */
	@media (hover: hover) {
		.arrow {
			opacity: 0;
		}
		.slides:hover .arrow,
		.arrow:focus-visible {
			opacity: 1;
		}
	}

	.dots {
		position: absolute;
		inset-inline: 0;
		bottom: 4px;
		display: flex;
		justify-content: center;
		pointer-events: none;
	}
	.dot {
		/* a finger-sized hit area around a small pill */
		position: relative;
		width: 24px;
		height: 32px;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
		pointer-events: auto;
	}
	.dot::after {
		content: '';
		position: absolute;
		top: 50%;
		left: 50%;
		width: 7px;
		height: 7px;
		border-radius: 4px;
		background: rgb(255 255 255 / 0.6);
		box-shadow: 0 0 0 1px rgb(0 0 0 / 0.25);
		transform: translate(-50%, -50%);
		transition:
			width 0.3s,
			background-color 0.3s;
	}
	.dot.on::after {
		width: 18px;
		background: #fff;
	}

	@media (prefers-reduced-motion: reduce) {
		img,
		.dot::after {
			transition: none;
		}
	}
</style>
