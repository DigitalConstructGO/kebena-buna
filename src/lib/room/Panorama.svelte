<!--
	The look-around room: one equirectangular (2:1) photo drawn around the visitor with WebGL, and
	the scene's points laid over it as buttons. Drag (or swipe sideways) to turn, pinch or the
	buttons to zoom, arrow keys and +/- from the keyboard. A small preview is shown while the full
	photo loads. Nothing is drawn while the view is off screen or still.

	Without WebGL the photo is shown flat in a strip the visitor can scroll along.
-->
<script lang="ts" module>
	export type PanoramaSpot = {
		id: number | string;
		yaw: number;
		pitch: number;
		label: string;
		/** A doorway to another scene gets an arrow rather than a dot. */
		door?: boolean;
	};
	export type PanoramaLabels = {
		zoomIn: string;
		zoomOut: string;
		fullscreen: string;
		leaveFullscreen: string;
		loading: string;
		hint: string;
	};
</script>

<script lang="ts">
	import type { RoomView, ViewerApi } from './types.ts';

	let {
		src,
		lowSrc,
		yaw = 0,
		pitch = 0,
		alt,
		spots = [],
		labels,
		onpick
	}: {
		src: string;
		lowSrc?: string | null;
		/** Where the visitor is looking on arrival, in degrees. */
		yaw?: number;
		pitch?: number;
		/** Describes the picture for people who cannot see it. */
		alt: string;
		spots?: PanoramaSpot[];
		labels: PanoramaLabels;
		onpick?: (id: PanoramaSpot['id']) => void;
	} = $props();

	const MIN_FOV = 30;
	const MAX_FOV = 100;
	const START_FOV = 78;
	const MAX_PITCH = 85;
	/** Degrees a second the view drifts on arrival, until the visitor takes over. */
	const DRIFT = 2.5;

	let root = $state<HTMLDivElement>();
	let canvas = $state<HTMLCanvasElement>();
	let layer = $state<HTMLDivElement>();
	let noGl = $state(false);
	let loading = $state(true);
	let full = $state(false);
	/** Phones without element fullscreen: the room fills the window instead. */
	let pinned = $state(false);

	const view: RoomView = { yaw: 0, pitch: 0, fov: START_FOV };
	const rad = (d: number) => (d * Math.PI) / 180;
	const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
	const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

	/** The camera's forward, right and up directions for the current view. */
	function basis() {
		const y = rad(view.yaw);
		const p = rad(view.pitch);
		const f = [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)];
		const r = [Math.cos(y), 0, Math.sin(y)];
		// up = right × forward
		const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
		return { f, r, u };
	}

	let width = 1;
	let height = 1;
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- read each frame, never rendered
	const listeners = new Set<(v: RoomView) => void>();

	const api: ViewerApi = {
		getView: () => ({ ...view }),
		project(y, p) {
			const { f, r, u } = basis();
			const d = [
				Math.sin(rad(y)) * Math.cos(rad(p)),
				Math.sin(rad(p)),
				-Math.cos(rad(y)) * Math.cos(rad(p))
			];
			const dot = (a: number[]) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2];
			const z = dot(f);
			const t = Math.tan(rad(view.fov) / 2);
			const aspect = width / height;
			const nx = dot(r) / (z * aspect * t);
			const ny = dot(u) / (z * t);
			return {
				x: ((nx + 1) / 2) * width,
				y: ((1 - ny) / 2) * height,
				visible: z > 0.05 && Math.abs(nx) < 1.05 && Math.abs(ny) < 1.05
			};
		},
		subscribe(fn) {
			listeners.add(fn);
			fn({ ...view });
			return () => listeners.delete(fn);
		},
		lookAt(y, p, opts = {}) {
			return turnTo(y, p, opts.fov ?? view.fov, opts.duration ?? 700);
		},
		limits: () => ({ yaw: null, pitch: [-MAX_PITCH, MAX_PITCH] })
	};

	/** Turn smoothly to face a point. Resolves when the turn ends. */
	export function lookAt(y: number, p: number) {
		return api.lookAt(y, p);
	}

	/** Puts keyboard focus on the room, e.g. after the doorway that held it has gone. */
	export function focus() {
		root?.focus({ preventScroll: true });
	}

	// ── Motion ──────────────────────────────────────────────────────────────────────────────
	const reduced = () =>
		typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	let drifting = false;
	let spin = 0; // degrees per ms of yaw left over from a fling
	let tween: {
		from: RoomView;
		to: RoomView;
		start: number;
		ms: number;
		done: () => void;
	} | null = null;

	function turnTo(y: number, p: number, fov: number, ms: number) {
		drifting = false;
		spin = 0;
		tween?.done();
		const to = { yaw: view.yaw + wrap(y - view.yaw), pitch: clamp(p, -MAX_PITCH, MAX_PITCH), fov };
		if (reduced() || ms <= 0) {
			Object.assign(view, to);
			tween = null;
			request();
			return Promise.resolve();
		}
		return new Promise<void>((done) => {
			tween = { from: { ...view }, to, start: performance.now(), ms, done };
			request();
		});
	}

	function setFov(fov: number) {
		view.fov = clamp(fov, MIN_FOV, MAX_FOV);
		request();
	}

	function stop() {
		drifting = false;
		spin = 0;
		if (tween) {
			tween.done();
			tween = null;
		}
	}

	// ── Drawing ─────────────────────────────────────────────────────────────────────────────
	let gl: WebGLRenderingContext | null = null;
	let uni: Record<'f' | 'r' | 'u' | 'k', WebGLUniformLocation | null> | null = null;
	let texture: WebGLTexture | null = null;
	let frame = 0;
	let last = 0;
	let onScreen = true;

	const VERT = `attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}`;
	const FRAG = `precision highp float;varying vec2 v;uniform sampler2D t;uniform vec3 f,r,u;uniform vec2 k;
const float PI=3.14159265358979;
void main(){vec3 d=normalize(f+v.x*k.x*r+v.y*k.y*u);
gl_FragColor=texture2D(t,vec2(.5+atan(d.x,-d.z)/(2.*PI),.5-asin(clamp(d.y,-1.,1.))/PI));}`;

	function setUp(c: HTMLCanvasElement) {
		const g = c.getContext('webgl', { antialias: false, alpha: false });
		if (!g) return null;
		const shader = (type: number, code: string) => {
			const s = g.createShader(type)!;
			g.shaderSource(s, code);
			g.compileShader(s);
			return s;
		};
		const prog = g.createProgram()!;
		g.attachShader(prog, shader(g.VERTEX_SHADER, VERT));
		g.attachShader(prog, shader(g.FRAGMENT_SHADER, FRAG));
		g.linkProgram(prog);
		if (!g.getProgramParameter(prog, g.LINK_STATUS)) return null;
		g.useProgram(prog);
		g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
		g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
		const at = g.getAttribLocation(prog, 'p');
		g.enableVertexAttribArray(at);
		g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0);
		uni = {
			f: g.getUniformLocation(prog, 'f'),
			r: g.getUniformLocation(prog, 'r'),
			u: g.getUniformLocation(prog, 'u'),
			k: g.getUniformLocation(prog, 'k')
		};
		texture = g.createTexture();
		g.bindTexture(g.TEXTURE_2D, texture);
		// No mipmaps: photos of any size work, and there is no seam where the picture wraps.
		g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
		g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
		g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
		g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
		return g;
	}

	/** Puts a photo on the texture, shrunk first if it is bigger than the device can hold. */
	function upload(img: HTMLImageElement) {
		if (!gl) return;
		const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
		let source: TexImageSource = img;
		if (img.naturalWidth > max) {
			const c = document.createElement('canvas');
			c.width = max;
			c.height = Math.round((img.naturalHeight * max) / img.naturalWidth);
			c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
			source = c;
		}
		gl.bindTexture(gl.TEXTURE_2D, texture);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
		request();
	}

	function request() {
		if (!frame && onScreen && gl) frame = requestAnimationFrame(draw);
	}

	function step(now: number) {
		const dt = last ? Math.min(64, now - last) : 16;
		last = now;
		let moving = false;
		if (tween) {
			const k = Math.min(1, (now - tween.start) / tween.ms);
			const e = 1 - Math.pow(1 - k, 3);
			view.yaw = tween.from.yaw + (tween.to.yaw - tween.from.yaw) * e;
			view.pitch = tween.from.pitch + (tween.to.pitch - tween.from.pitch) * e;
			view.fov = tween.from.fov + (tween.to.fov - tween.from.fov) * e;
			if (k >= 1) {
				tween.done();
				tween = null;
			} else moving = true;
		} else if (spin) {
			view.yaw += spin * dt;
			spin *= Math.pow(0.9, dt / 16);
			if (Math.abs(spin) < 0.002) spin = 0;
			moving = true;
		} else if (drifting) {
			view.yaw += (DRIFT * dt) / 1000;
			moving = true;
		}
		view.yaw = wrap(view.yaw);
		return moving;
	}

	function draw(now: number) {
		frame = 0;
		if (!gl || !uni) return;
		const moving = step(now);
		const { f, r, u } = basis();
		const t = Math.tan(rad(view.fov) / 2);
		gl.uniform3fv(uni.f, f);
		gl.uniform3fv(uni.r, r);
		gl.uniform3fv(uni.u, u);
		gl.uniform2f(uni.k, (t * width) / height, t);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		place();
		for (const fn of listeners) fn({ ...view });
		if (moving) request();
		else last = 0;
	}

	/** Moves each point's button to where its spot is on screen. */
	function place() {
		if (!layer) return;
		const buttons = layer.querySelectorAll<HTMLElement>('.spot');
		spots.forEach((s, i) => {
			const b = buttons[i];
			if (!b) return;
			const at = api.project(s.yaw, s.pitch);
			b.style.transform = `translate3d(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px, 0)`;
			b.classList.toggle('away', !at.visible);
			// near the right edge the name goes on the dot's left, clear of the zoom buttons
			b.classList.toggle('flip', at.x > width - 260);
		});
	}

	function resize() {
		if (!canvas || !root) return;
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		width = Math.max(1, root.clientWidth);
		height = Math.max(1, root.clientHeight);
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		gl?.viewport(0, 0, canvas.width, canvas.height);
		request();
	}

	// Set up once the canvas is there; tear down with the component.
	$effect(() => {
		if (!canvas || !root) return;
		gl = setUp(canvas);
		if (!gl) {
			noGl = true;
			return;
		}
		const sized = new ResizeObserver(resize);
		sized.observe(root);
		const seen = new IntersectionObserver(([entry]) => {
			onScreen = entry.isIntersecting;
			if (onScreen) request();
		});
		seen.observe(root);
		const wheel = (e: WheelEvent) => {
			// Inside the page the wheel scrolls it; a pinch on a trackpad or fullscreen zooms.
			if (!e.ctrlKey && !full && !pinned) return;
			e.preventDefault();
			stop();
			setFov(view.fov * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
		};
		root.addEventListener('wheel', wheel, { passive: false });
		const fs = () => {
			full = document.fullscreenElement === root;
			request();
		};
		document.addEventListener('fullscreenchange', fs);
		resize();
		return () => {
			cancelAnimationFrame(frame);
			frame = 0;
			sized.disconnect();
			seen.disconnect();
			root?.removeEventListener('wheel', wheel);
			document.removeEventListener('fullscreenchange', fs);
			gl?.getExtension('WEBGL_lose_context')?.loseContext();
			gl = null;
		};
	});

	// A new scene: face its starting point and load its photo, the small one first.
	$effect(() => {
		const url = src;
		const low = lowSrc;
		const start = { yaw, pitch };
		if (!gl) return;
		stop();
		// a phone held upright sees little to either side at the usual angle: start wider there
		Object.assign(view, { ...start, fov: height > width ? 95 : START_FOV });
		drifting = !reduced();
		loading = true;
		let cancelled = false;
		const load = (url: string) =>
			new Promise<HTMLImageElement>((resolve, reject) => {
				const img = new Image();
				img.decoding = 'async';
				img.onload = () => resolve(img);
				img.onerror = reject;
				img.src = url;
			});
		const big = load(url);
		if (low)
			load(low)
				.then((img) => !cancelled && loading && upload(img))
				.catch(() => {});
		big
			.then((img) => {
				if (cancelled) return;
				upload(img);
				loading = false;
			})
			.catch(() => {
				if (!cancelled) loading = false;
			});
		request();
		return () => {
			cancelled = true;
		};
	});

	// Points come and go with the scene: put them in place as soon as they are drawn.
	$effect(() => {
		void spots;
		queueMicrotask(place);
	});

	// ── Input ───────────────────────────────────────────────────────────────────────────────
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- read each frame, never rendered
	const pointers = new Map<number, { x: number; y: number }>();
	let pinch = 0;
	let lastMove = { t: 0, dYaw: 0 };

	const degPerPx = () => view.fov / height;
	const gap = () => {
		const [a, b] = [...pointers.values()];
		return Math.hypot(a.x - b.x, a.y - b.y);
	};

	function down(e: PointerEvent) {
		if ((e.target as HTMLElement).closest('button')) return;
		stop();
		root?.setPointerCapture(e.pointerId);
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		if (pointers.size === 2) pinch = gap();
	}

	function move(e: PointerEvent) {
		const was = pointers.get(e.pointerId);
		if (!was) return;
		const now = { x: e.clientX, y: e.clientY };
		pointers.set(e.pointerId, now);
		if (pointers.size === 2) {
			const d = gap();
			if (pinch) setFov(view.fov * (pinch / d));
			pinch = d;
			return;
		}
		const dYaw = -(now.x - was.x) * degPerPx();
		view.yaw = wrap(view.yaw + dYaw);
		view.pitch = clamp(view.pitch + (now.y - was.y) * degPerPx(), -MAX_PITCH, MAX_PITCH);
		const t = performance.now();
		lastMove = { t, dYaw: dYaw / Math.max(8, t - lastMove.t) };
		request();
	}

	function up(e: PointerEvent) {
		if (!pointers.delete(e.pointerId)) return;
		pinch = 0;
		// a fling keeps turning for a moment, unless the finger rested before letting go
		if (!pointers.size && !reduced() && performance.now() - lastMove.t < 60) {
			spin = clamp(lastMove.dYaw, -0.4, 0.4);
			request();
		}
	}

	function key(e: KeyboardEvent) {
		if (e.target !== root) return;
		const turn: Record<string, [number, number]> = {
			ArrowLeft: [-15, 0],
			ArrowRight: [15, 0],
			ArrowUp: [0, 10],
			ArrowDown: [0, -10]
		};
		if (turn[e.key]) {
			e.preventDefault();
			const [dy, dp] = turn[e.key];
			void turnTo(view.yaw + dy, view.pitch + dp, view.fov, 250);
		} else if (e.key === '+' || e.key === '=') {
			e.preventDefault();
			void turnTo(view.yaw, view.pitch, clamp(view.fov - 10, MIN_FOV, MAX_FOV), 200);
		} else if (e.key === '-') {
			e.preventDefault();
			void turnTo(view.yaw, view.pitch, clamp(view.fov + 10, MIN_FOV, MAX_FOV), 200);
		}
	}

	const zoom = (by: number) =>
		void turnTo(view.yaw, view.pitch, clamp(view.fov + by, MIN_FOV, MAX_FOV), 250);

	async function toggleFull() {
		if (!root) return;
		if (document.fullscreenElement) return void (await document.exitFullscreen());
		if (pinned) {
			pinned = false;
			return queueMicrotask(resize);
		}
		if (root.requestFullscreen) await root.requestFullscreen().catch(() => (pinned = true));
		else pinned = true;
		queueMicrotask(resize);
	}

	/** A point reached with the keyboard is turned to, so the visitor sees what they are on. */
	function focusSpot(s: PanoramaSpot) {
		if (!api.project(s.yaw, s.pitch).visible) void api.lookAt(s.yaw, s.pitch);
	}
</script>

<svelte:window onkeydown={(e) => pinned && e.key === 'Escape' && toggleFull()} />

<!-- The room itself takes focus so the arrow keys turn it; Svelte does not count `application`. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
	class="room"
	class:pinned
	class:full={full || pinned}
	bind:this={root}
	role="application"
	aria-roledescription="360°"
	aria-label={`${alt}. ${labels.hint}`}
	tabindex="0"
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={up}
	onkeydown={key}
>
	{#if noGl}
		<div class="flat">
			<img {src} {alt} />
		</div>
	{:else}
		<canvas bind:this={canvas} aria-hidden="true"></canvas>
		<div class="spots" bind:this={layer}>
			{#each spots as s (s.id)}
				<button
					type="button"
					class="spot"
					class:door={s.door}
					onclick={() => onpick?.(s.id)}
					onfocus={() => focusSpot(s)}
				>
					<span class="dot" aria-hidden="true">
						{#if s.door}
							<svg viewBox="0 0 14 12"><path d="M1 6h11.5M7.5 1l5 5-5 5" /></svg>
						{/if}
					</span>
					<span class="tag">{s.label}</span>
				</button>
			{/each}
		</div>
	{/if}

	{#if loading && !noGl}
		<p class="wait" role="status">{labels.loading}</p>
	{/if}

	<div class="tools">
		{#if !noGl}
			<button type="button" onclick={() => zoom(-12)} aria-label={labels.zoomIn}>
				<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
			</button>
			<button type="button" onclick={() => zoom(12)} aria-label={labels.zoomOut}>
				<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10" /></svg>
			</button>
		{/if}
		<button
			type="button"
			onclick={toggleFull}
			aria-label={full || pinned ? labels.leaveFullscreen : labels.fullscreen}
		>
			<svg viewBox="0 0 16 16" aria-hidden="true">
				{#if full || pinned}
					<path d="M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4" />
				{:else}
					<path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4" />
				{/if}
			</svg>
		</button>
	</div>
</div>

<style>
	.room {
		position: relative;
		overflow: hidden;
		width: 100%;
		height: 100%;
		background: #0e130f;
		cursor: grab;
		/* sideways drags turn the room; up and down still scroll the page */
		touch-action: pan-y;
		user-select: none;
		-webkit-user-select: none;
	}
	.room:active {
		cursor: grabbing;
	}
	.room:focus-visible {
		outline: 2px solid var(--gold);
		outline-offset: -4px;
	}
	.room.full {
		touch-action: none;
	}
	.room.pinned {
		position: fixed;
		inset: 0;
		z-index: 60;
		width: 100vw;
		height: 100dvh;
	}
	canvas {
		display: block;
		width: 100%;
		height: 100%;
	}
	.flat {
		height: 100%;
		overflow-x: auto;
		touch-action: pan-x pan-y;
	}
	.flat img {
		display: block;
		height: 100%;
		width: auto;
		max-width: none;
	}

	.spots {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	.spot {
		position: absolute;
		top: 0;
		left: 0;
		width: 44px;
		height: 44px;
		/* the dot's centre sits on the point */
		margin: -22px 0 0 -22px;
		padding: 0;
		border: 0;
		background: none;
		color: #f4ebd9;
		font: inherit;
		cursor: pointer;
		pointer-events: auto;
		transition: opacity 0.2s ease;
		will-change: transform;
	}
	/* behind the visitor: hidden, but still reachable with Tab, which turns the room to it */
	.spot:global(.away) {
		opacity: 0;
		pointer-events: none;
	}
	.spot:global(.away):focus-visible {
		opacity: 1;
	}
	.dot {
		position: relative;
		display: grid;
		place-items: center;
		flex: none;
		width: 44px;
		height: 44px;
		border-radius: 50%;
		background: radial-gradient(circle, var(--gold) 0 7px, rgb(220 174 60 / 0.28) 8px 100%);
		box-shadow: 0 0 0 1.5px rgb(244 235 217 / 0.85);
	}
	.dot::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 50%;
		box-shadow: 0 0 0 2px var(--gold);
		animation: ring 2.4s ease-out infinite;
	}
	.door .dot {
		background: rgb(25 33 27 / 0.72);
	}
	.dot svg {
		width: 16px;
		height: 14px;
		fill: none;
		stroke: var(--gold);
		stroke-width: 1.8;
	}
	.tag {
		position: absolute;
		top: 50%;
		left: 54px;
		max-width: 16rem;
		padding: 7px 12px;
		border-radius: 999px;
		background: rgb(25 33 27 / 0.78);
		backdrop-filter: blur(8px);
		-webkit-backdrop-filter: blur(8px);
		font-size: 14px;
		line-height: 1.2;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		opacity: 0;
		transform: translate(-6px, -50%);
		transition:
			opacity 0.2s ease,
			transform 0.2s ease;
	}
	.spot:global(.flip) .tag {
		right: 54px;
		left: auto;
		transform: translate(6px, -50%);
	}
	.door .tag,
	.spot:hover .tag,
	.spot:focus-visible .tag {
		opacity: 1;
		transform: translate(0, -50%);
	}
	.spot:focus-visible {
		outline: none;
	}
	.spot:focus-visible .dot {
		box-shadow:
			0 0 0 1.5px rgb(244 235 217 / 0.85),
			0 0 0 4px var(--gold);
	}
	@keyframes ring {
		from {
			opacity: 0.9;
			transform: scale(0.45);
		}
		to {
			opacity: 0;
			transform: scale(1.25);
		}
	}

	.wait {
		position: absolute;
		left: 50%;
		bottom: 18px;
		margin: 0;
		padding: 8px 14px;
		border-radius: 999px;
		background: rgb(25 33 27 / 0.78);
		color: #f4ebd9;
		font-size: 14px;
		transform: translateX(-50%);
	}

	.tools {
		position: absolute;
		top: 14px;
		right: 14px;
		display: grid;
		gap: 8px;
	}
	.tools button {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 1px solid rgb(244 235 217 / 0.3);
		border-radius: 50%;
		background: rgb(25 33 27 / 0.72);
		backdrop-filter: blur(8px);
		-webkit-backdrop-filter: blur(8px);
		color: #f4ebd9;
		cursor: pointer;
	}
	.tools button:hover {
		background: rgb(25 33 27 / 0.9);
	}
	.tools button:focus-visible {
		outline: 2px solid var(--gold);
		outline-offset: 2px;
	}
	.tools svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.6;
	}

	@media (prefers-reduced-motion: reduce) {
		.dot::after {
			animation: none;
			opacity: 0;
		}
		.spot,
		.tag {
			transition: none;
		}
	}
</style>
