<script lang="ts">
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/i18n.ts';
	import { picture } from '#lib/content/picture.ts';
	import { tr } from '#lib/format.ts';
	import { siteHref } from '#lib/site/locale.ts';

	let { data } = $props();
	const locale = $derived(getLocale());
	const c = $derived(data.certificate);
	const quizTitle = $derived(tr(c.quizTitle, locale));
	const level = $derived(tr(c.levelName, locale));
	const issued = $derived(
		new Intl.DateTimeFormat(locale, {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
			timeZone: 'Africa/Addis_Ababa'
		}).format(new Date(c.issuedAt))
	);

	let copied = $state(false);
	async function share() {
		const text = m.cert_share_text({ quiz: quizTitle });
		if (navigator.share) {
			try {
				await navigator.share({ title: m.cert_heading(), text, url: data.url });
				return;
			} catch {
				// Closed without sharing: nothing to do.
				return;
			}
		}
		await navigator.clipboard.writeText(data.url);
		copied = true;
		setTimeout(() => (copied = false), 2500);
	}
</script>

<svelte:head>
	<title>{m.site_page_title({ title: `${m.cert_heading()} · ${c.name}` })}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="page">
	{#if c.revoked}
		<p class="notice bad" role="alert">{m.cert_revoked()}</p>
	{:else}
		<p class="notice ok status">
			<span aria-hidden="true">✓</span>
			{m.cert_valid({ number: c.number })}
		</p>
	{/if}

	<article class={['certificate', { void: c.revoked }]} aria-label={m.cert_heading()}>
		<div class="frame">
			<img
				class="mark"
				src={picture(m.site_nav_logo_photo, '/brand/kebena-mark.webp')}
				alt=""
				width="96"
				height="88"
			/>
			<p class="museum">{m.cert_museum()}</p>
			<h1 class="heading">{m.cert_heading()}</h1>
			<p class="small">{m.cert_certifies()}</p>
			<p class="name">{c.name}</p>
			<p class="body">{m.cert_body({ quiz: quizTitle, level, percent: Math.round(c.percent) })}</p>
			<div class="foot">
				<dl>
					<div>
						<dt>{m.cert_issued()}</dt>
						<dd>{issued}</dd>
					</div>
					<div>
						<dt>{m.cert_number()}</dt>
						<dd class="num">{c.number}</dd>
					</div>
				</dl>
				{#if data.qr}
					<figure class="qr">
						<!-- eslint-disable-next-line svelte/no-at-html-tags -- our own QR SVG, made on the server -->
						{@html data.qr}
						<figcaption>{m.cert_scan()}</figcaption>
					</figure>
				{/if}
			</div>
		</div>
	</article>

	{#if !c.revoked}
		<div class="actions">
			<button type="button" class="btn" onclick={() => window.print()}>{m.cert_print()}</button>
			<button type="button" class="btn ghost" onclick={share}>
				{copied ? m.cert_copied() : m.cert_share()}
			</button>
			<a class="btn ghost" href={siteHref(`/quiz/${c.slug}`, locale)}>{m.cert_try_quiz()}</a>
		</div>
		<p class="hint">{m.cert_print_hint()}</p>
	{/if}
</div>

<style>
	/* The certificate is a document: it keeps its own paper and ink in light and dark alike. */
	.certificate {
		--c-paper: #fbf4e6;
		--c-ink: #2a1609;
		--c-soft: #6b5a44;
		--c-gold: #b8892a;
		--c-band: #9a1d12;
		container-type: inline-size;
		width: 100%;
		max-width: 1000px;
		margin: 0 auto;
		aspect-ratio: 297 / 210;
		padding: 2.2cqi;
		border-radius: 6px;
		background: var(--c-paper);
		color: var(--c-ink);
		box-shadow: 0 20px 60px #0000002e;
	}
	.certificate.void {
		opacity: 0.55;
		filter: grayscale(1);
	}
	.frame {
		display: grid;
		grid-template-rows: auto auto auto auto auto 1fr auto;
		justify-items: center;
		height: 100%;
		padding: 3cqi 5cqi 2.6cqi;
		border: 0.45cqi double var(--c-gold);
		outline: 0.15cqi solid var(--c-band);
		outline-offset: -1.4cqi;
		text-align: center;
	}
	.mark {
		width: max(44px, 8cqi);
		height: auto;
	}
	.museum {
		margin: 0.8cqi 0 0;
		color: var(--c-band);
		font-size: max(10px, 1.5cqi);
		font-weight: 700;
		letter-spacing: 0.3em;
		text-transform: uppercase;
	}
	.heading {
		margin: 0.6cqi 0 0;
		font-family: var(--font-display);
		font-size: max(22px, 4.4cqi);
		font-weight: 800;
		line-height: 1.05;
		color: var(--c-ink);
	}
	.small {
		margin: 2cqi 0 0;
		color: var(--c-soft);
		font-size: max(13px, 1.7cqi);
	}
	.name {
		margin: 0.6cqi 0 0;
		padding: 0 4cqi 0.4cqi;
		border-bottom: 0.15cqi solid var(--c-gold);
		font-family: var(--font-display);
		font-size: max(26px, 5cqi);
		font-weight: 700;
		line-height: 1.15;
		overflow-wrap: anywhere;
	}
	.body {
		max-width: 70cqi;
		margin: 1.6cqi 0 0;
		font-size: max(14px, 1.9cqi);
		line-height: 1.4;
	}
	.foot {
		display: flex;
		align-self: end;
		justify-content: space-between;
		align-items: end;
		width: 100%;
		gap: 4cqi;
	}
	dl {
		display: flex;
		gap: 5cqi;
		margin: 0;
		text-align: start;
	}
	dt {
		color: var(--c-soft);
		font-size: max(10px, 1.2cqi);
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}
	dd {
		margin: 0.3cqi 0 0;
		font-size: max(13px, 1.7cqi);
		font-weight: 600;
	}
	.qr {
		display: grid;
		justify-items: center;
		gap: 0.4cqi;
		margin: 0;
	}
	.qr :global(svg) {
		width: max(84px, 11cqi);
		height: max(84px, 11cqi);
	}
	figcaption {
		color: var(--c-soft);
		font-size: max(10px, 1.1cqi);
	}
	/* A phone is too narrow for a landscape page: the certificate grows as tall as it needs. */
	@media (width < 700px) {
		.certificate {
			aspect-ratio: auto;
			padding: 10px;
		}
		.frame {
			gap: 6px;
			padding: 24px 18px 18px;
			outline-offset: -8px;
		}
		.foot {
			flex-direction: column;
			align-items: center;
			margin-top: 18px;
		}
		dl {
			gap: 24px;
		}
	}
	.status {
		max-width: 1000px;
		margin-inline: auto;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 10px;
	}
	.hint {
		text-align: center;
	}

	@media print {
		@page {
			size: A4 landscape;
			margin: 0;
		}
		/* Only the certificate, on exactly one page: the hidden page around it takes no room. */
		:global(html),
		:global(body) {
			height: 210mm;
			margin: 0;
			overflow: hidden;
		}
		:global(body *) {
			visibility: hidden;
		}
		.certificate,
		.certificate :global(*) {
			visibility: visible;
		}
		.certificate {
			position: fixed;
			inset: 0;
			max-width: none;
			width: 297mm;
			height: 210mm;
			border-radius: 0;
			box-shadow: none;
			aspect-ratio: auto;
			padding: 6mm;
			print-color-adjust: exact;
		}
	}
</style>
