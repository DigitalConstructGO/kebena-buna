<script lang="ts">
	import { enhance } from '$app/forms';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/i18n.ts';
	import HeadPicture from '#lib/site/HeadPicture.svelte';
	import { picture } from '#lib/content/picture.ts';
	import { tr } from '#lib/format.ts';
	import { siteHref } from '#lib/site/locale.ts';
	import Field from '#lib/site/Field.svelte';

	let { form } = $props();
	const locale = $derived(getLocale());
	let number = $state('');
	let busy = $state(false);
	const date = (iso: string) =>
		new Intl.DateTimeFormat(locale, {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
			timeZone: 'Africa/Addis_Ababa'
		}).format(new Date(iso));
</script>

<svelte:head>
	<title>{m.site_page_title({ title: m.verify_title() })}</title>
	<meta name="description" content={m.verify_lede()} />
</svelte:head>

<div class="page">
	<header class="head">
		<p class="label">{m.quiz_label()}</p>
		<h1 class="title">{m.verify_title()}</h1>
		<p class="lede">{m.verify_lede()}</p>
	</header>
	<HeadPicture src={picture(m.verify_head_photo, '')} />

	<div class="section split">
		<form
			method="POST"
			class="form"
			use:enhance={() => {
				busy = true;
				return async ({ update }) => {
					await update({ reset: false });
					busy = false;
				};
			}}
		>
			<Field
				label={m.cert_number()}
				name="number"
				bind:value={number}
				placeholder="KQ-XXXX-XXXX"
				errors={form?.missing ? [m.site_err_required()] : null}
				required
				autocomplete="off"
				autocapitalize="characters"
			/>
			{#if form?.flood}<p class="notice bad" role="alert">{m.site_err_flood()}</p>{/if}
			<button class="btn" disabled={busy}>{m.verify_check()}</button>
		</form>

		<div aria-live="polite">
			{#if form && 'found' in form}
				{#if form.found}
					{@const c = form.found}
					<div class={['card result', { bad: c.revoked }]}>
						<p class={['notice', c.revoked ? 'bad' : 'ok']}>
							{c.revoked ? m.cert_revoked() : m.cert_valid({ number: c.number })}
						</p>
						<dl>
							<dt class="label">{m.verify_holder()}</dt>
							<dd>{c.name}</dd>
							<dt class="label">{m.verify_quiz()}</dt>
							<dd>{tr(c.quizTitle, locale)} · {tr(c.levelName, locale)}</dd>
							<dt class="label">{m.verify_score()}</dt>
							<dd class="num">{Math.round(c.percent)}%</dd>
							<dt class="label">{m.cert_issued()}</dt>
							<dd>{date(c.issuedAt)}</dd>
						</dl>
						{#if !c.revoked}
							<a class="btn ghost small" href={siteHref(`/certificates/${c.token}`, locale)}>
								{m.verify_open()}
							</a>
						{/if}
					</div>
				{:else}
					<p class="notice bad" role="alert">{m.verify_not_found({ number: form.number })}</p>
				{/if}
			{/if}
		</div>
	</div>
</div>

<style>
	.result {
		display: grid;
		gap: 12px;
		justify-items: start;
	}
	dl {
		display: grid;
		gap: 4px;
		margin: 0;
	}
	dt {
		margin-top: 8px;
	}
	dd {
		margin: 0;
	}
</style>
