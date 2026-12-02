<script lang="ts">
	import { superForm } from 'sveltekit-superforms';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/i18n.ts';
	import { tr } from '#lib/format.ts';
	import { siteHref } from '#lib/site/locale.ts';
	import { pictureOf } from '#lib/site/visit/pictures.ts';
	import Trap from '#lib/site/Trap.svelte';
	import FormNotice from '#lib/site/FormNotice.svelte';

	let { data } = $props();
	// svelte-ignore state_referenced_locally
	const { form, enhance, delayed, message } = superForm(data.form);

	const locale = $derived(getLocale());
	const q = $derived(data.quiz);
	const title = $derived(tr(q.title, locale));
	const rewardText = $derived(tr(data.reward.text, locale));
	const tries = $derived(
		q.maxAttempts == null ? m.quiz_rule_unlimited() : m.quiz_rule_attempts({ count: q.maxAttempts })
	);
</script>

<svelte:head>
	<title>{m.site_page_title({ title })}</title>
	<meta name="description" content={tr(q.intro, locale) || m.quiz_lede()} />
</svelte:head>

<div class="page">
	<header class="head">
		<p class="label">
			<a class="link" href={siteHref('/quiz', locale)}>{m.quiz_label()}</a> · {tr(
				data.level.name,
				locale
			)}
		</p>
		<h1 class="title">{title}</h1>
		{#if tr(q.intro, locale)}<p class="lede">{tr(q.intro, locale)}</p>{/if}
	</header>

	<div class="section split">
		<div class="form">
			{#if data.open}
				<p class="notice ok">{m.quiz_open_attempt()}</p>
				<a class="btn" href={siteHref(`/quiz/${q.slug}/${data.open}`, locale)}>
					{m.quiz_continue()}
				</a>
			{:else}
				<form method="POST" action="?/start" class="form" use:enhance>
					<Trap bind:value={$form.website} />
					<FormNotice message={$message} thanks="" />
					{#if typeof $message === 'string' && $message !== 'ok' && $message !== 'flood'}
						<p class="notice bad" role="alert">{$message}</p>
					{/if}
					<button class="btn" disabled={$delayed}>{m.quiz_start()}</button>
					<p class="muted">{m.quiz_start_hint()}</p>
				</form>
				{#if data.last}
					<a class="link" href={siteHref(`/quiz/${q.slug}/${data.last}`, locale)}>
						{m.quiz_last_result()}
					</a>
				{/if}
			{/if}
		</div>

		<aside class="aside card rules">
			{#if q.image}
				<img src={pictureOf(q.image, 'quiz')} alt="" width="480" height="270" />
			{/if}
			<h2 class="section-title">{m.quiz_rules()}</h2>
			<ul>
				<li>{m.quiz_fact_questions({ count: q.questions })}</li>
				<li>{m.quiz_rule_pass({ percent: q.passPercent })}</li>
				<li>
					{q.timeLimitMinutes
						? m.quiz_rule_minutes({ minutes: q.timeLimitMinutes })
						: m.quiz_rule_no_clock()}
				</li>
				<li>{tries}</li>
				{#if q.retryWaitMinutes}
					<li>{m.quiz_rule_wait({ minutes: q.retryWaitMinutes })}</li>
				{/if}
				<li>{m.quiz_rule_certificate()}</li>
			</ul>
			{#if q.hasReward}
				<h3 class="label">{m.quiz_reward()}</h3>
				<p>{rewardText || m.quiz_reward_generic()}</p>
				{#if data.reward.code}<p class="muted">{m.quiz_reward_has_code()}</p>{/if}
				{#if data.reward.cafe}<p class="muted">{m.quiz_reward_has_cafe()}</p>{/if}
			{/if}
		</aside>
	</div>
</div>

<style>
	.rules {
		display: grid;
		gap: 12px;
		align-content: start;
	}
	.rules img {
		width: 100%;
		height: auto;
		aspect-ratio: 16 / 9;
		object-fit: cover;
		border-radius: 12px;
	}
	ul {
		display: grid;
		gap: 6px;
		margin: 0;
		padding-inline-start: 1.2em;
	}
	h3,
	p {
		margin: 0;
	}
	.btn {
		justify-self: start;
	}
</style>
