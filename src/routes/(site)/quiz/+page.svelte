<script lang="ts">
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/i18n.ts';
	import HeadPicture from '#lib/site/HeadPicture.svelte';
	import { picture } from '#lib/content/picture.ts';
	import { tr } from '#lib/format.ts';
	import { siteHref } from '#lib/site/locale.ts';
	import { pictureOf } from '#lib/site/visit/pictures.ts';

	let { data } = $props();
	const locale = $derived(getLocale());
</script>

<svelte:head>
	<title>{m.site_page_title({ title: m.quiz_title() })}</title>
	<meta name="description" content={m.quiz_lede()} />
</svelte:head>

<div class="page">
	<header class="head">
		<p class="label">{m.quiz_label()}</p>
		<h1 class="title">{m.quiz_title()}</h1>
		<p class="lede">{m.quiz_lede()}</p>
	</header>
	<HeadPicture src={picture(m.quiz_head_photo, '')} />

	{#each data.levels as level (level.id)}
		<section class="section">
			<h2 class="section-title">{tr(level.name, locale)}</h2>
			{#if tr(level.description, locale)}<p class="muted">{tr(level.description, locale)}</p>{/if}
			<div class="cards">
				{#each level.quizzes as q (q.id)}
					<a class="card quiz" href={siteHref(`/quiz/${q.slug}`, locale)}>
						{#if q.image}
							<img
								src={pictureOf(q.image, 'quiz')}
								alt=""
								width="480"
								height="270"
								loading="lazy"
							/>
						{/if}
						<h3>{tr(q.title, locale)}</h3>
						{#if tr(q.intro, locale)}<p class="muted intro">{tr(q.intro, locale)}</p>{/if}
						<ul class="facts">
							<li>{m.quiz_fact_questions({ count: q.questions })}</li>
							<li>{m.quiz_fact_pass({ percent: q.passPercent })}</li>
							{#if q.timeLimitMinutes}
								<li>{m.quiz_fact_minutes({ minutes: q.timeLimitMinutes })}</li>
							{/if}
							{#if q.hasReward}<li class="prize">{m.quiz_fact_reward()}</li>{/if}
						</ul>
						<span class="btn small">{m.quiz_take()}</span>
					</a>
				{/each}
			</div>
		</section>
	{:else}
		<p class="notice">{m.quiz_none()}</p>
	{/each}
</div>

<style>
	.quiz {
		display: grid;
		gap: 10px;
		align-content: start;
		color: inherit;
		text-decoration: none;
		transition: border-color 0.25s;
	}
	.quiz:hover,
	.quiz:focus-visible {
		border-color: var(--accent-ink);
	}
	.quiz img {
		width: 100%;
		height: auto;
		aspect-ratio: 16 / 9;
		object-fit: cover;
		border-radius: 12px;
	}
	h3 {
		margin: 0;
		font-family: var(--font-display);
		font-size: 1.35rem;
		line-height: 1.2;
	}
	.intro {
		margin: 0;
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.facts li {
		padding: 3px 10px;
		border: 1px solid var(--hair);
		border-radius: 999px;
		color: var(--ink-soft);
		font-size: 13px;
	}
	.facts .prize {
		border-color: var(--accent-ink);
		color: var(--accent-ink);
	}
	.btn {
		justify-self: start;
	}
</style>
