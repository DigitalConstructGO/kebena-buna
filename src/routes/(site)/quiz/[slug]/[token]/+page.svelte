<script lang="ts">
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/i18n.ts';
	import { tr } from '#lib/format.ts';
	import { siteHref } from '#lib/site/locale.ts';
	import { pictureOf } from '#lib/site/visit/pictures.ts';
	import ClaimCertificate from './ClaimCertificate.svelte';

	let { data } = $props();
	const locale = $derived(getLocale());
	const title = $derived(tr(data.quiz.title, locale));

	/** True or false answers are worded by the site, in the reader's language. */
	const optionText = (
		q: { type: string },
		o: { slot: string; text: Record<string, string> | null }
	) =>
		q.type === 'true_false'
			? o.slot === 'A'
				? m.quiz_true()
				: m.quiz_false()
			: tr(o.text, locale);

	/* ── The clock ─────────────────────────────────────────────────────────────────────────── */

	let form = $state<HTMLFormElement>();
	let now = $state(Date.now());
	const deadline = $derived(
		data.state === 'open' && data.deadline ? new Date(data.deadline).getTime() : null
	);
	const left = $derived(deadline ? Math.max(0, Math.round((deadline - now) / 1000)) : null);
	const clock = $derived(
		left == null ? '' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
	);
	let sent = false;

	$effect(() => {
		if (!deadline) return;
		const timer = setInterval(() => {
			now = Date.now();
			// Time is up: what is ticked so far is sent.
			if (deadline - now <= 0 && !sent && form) {
				sent = true;
				form.requestSubmit();
			}
		}, 1000);
		return () => clearInterval(timer);
	});

	/* ── The result ────────────────────────────────────────────────────────────────────────── */

	const picked = (qid: number, oid: number) =>
		data.state === 'done' && (data.answers[qid] ?? []).includes(oid);
	const until = (date: Date | string) =>
		new Intl.DateTimeFormat(locale, {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
			timeZone: 'Africa/Addis_Ababa'
		}).format(new Date(date));
</script>

<svelte:head>
	<title>{m.site_page_title({ title })}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="page">
	<header class="head">
		<p class="label">
			<a class="link" href={siteHref('/quiz', locale)}>{m.quiz_label()}</a> · {tr(
				data.level,
				locale
			)}
		</p>
		<h1 class="title">{title}</h1>
	</header>

	{#if data.state === 'open'}
		{#if clock}
			<p class={['clock', { low: (left ?? 0) < 60 }]} role="timer" aria-live="off">
				{m.quiz_time_left()} <span class="num">{clock}</span>
			</p>
		{/if}
		<form method="POST" action="?/submit" class="section questions" bind:this={form}>
			{#each data.questions as q, i (q.id)}
				<fieldset class="card question">
					<legend>
						<span class="label">
							{m.quiz_question_n({ n: i + 1, total: data.questions.length })}
						</span>
						<span class="prompt">{tr(q.prompt, locale)}</span>
					</legend>
					{#if q.image}
						<img src={pictureOf(q.image, 'quiz')} alt="" width="640" height="360" loading="lazy" />
					{/if}
					{#if q.type === 'multiple'}<p class="hint">{m.quiz_pick_all()}</p>{/if}
					<div class="opts">
						{#each q.options as o (o.id)}
							<label class="opt">
								<input
									type={q.type === 'multiple' ? 'checkbox' : 'radio'}
									name="q{q.id}"
									value={o.id}
								/>
								<span class="mid">{optionText(q, o)}</span>
							</label>
						{/each}
					</div>
				</fieldset>
			{/each}
			<button class="btn">{m.quiz_send()}</button>
			<p class="hint">{m.quiz_send_hint()}</p>
		</form>
	{:else}
		<section class={['section result card', { pass: data.passed }]}>
			<p class="score num">{Math.round(data.percent)}%</p>
			<p class="verdict">
				{data.passed
					? data.name
						? m.quiz_passed({ name: data.name })
						: m.quiz_passed_anon()
					: m.quiz_failed({ percent: data.quiz.passPercent })}
			</p>
			<p class="muted">{m.quiz_points({ score: data.score, max: data.maxScore })}</p>

			{#if data.claim}
				<ClaimCertificate data={data.claim} reward={data.quiz.hasReward} />
			{:else if data.held}
				<p class="notice ok">{m.quiz_certificate_already()}</p>
			{:else if data.passed && data.reward}
				{#if data.reward.revoked}
					<p class="notice bad">{m.cert_revoked()}</p>
				{:else}
					<a class="btn" href={siteHref(`/certificates/${data.reward.token}`, locale)}>
						{m.quiz_view_certificate()}
					</a>
					<p class="muted">{m.quiz_certificate_sent()}</p>
					{#if tr(data.reward.rewardText, locale) || data.reward.cafeCode || data.reward.discount}
						<div class="reward">
							<h2 class="label">{m.quiz_reward()}</h2>
							{#if tr(data.reward.rewardText, locale)}
								<p>{tr(data.reward.rewardText, locale)}</p>
							{/if}
							{#if data.reward.cafeCode}
								<p>
									{m.quiz_reward_cafe_label()} <strong class="code">{data.reward.cafeCode}</strong>
								</p>
							{/if}
							{#if data.reward.discount}
								<p>
									{m.quiz_reward_code_label()}
									<strong class="code">{data.reward.discount.code}</strong>
								</p>
								{#if data.reward.discount.expiresAt}
									<p class="muted">
										{m.quiz_reward_until({ date: until(data.reward.discount.expiresAt) })}
									</p>
								{/if}
							{/if}
						</div>
					{/if}
				{/if}
			{:else if data.again}
				{#if data.again.left === 0}
					<p class="muted">{m.quiz_no_tries_left()}</p>
				{:else if data.again.waitMinutes}
					<p class="muted">{m.quiz_err_wait({ minutes: data.again.waitMinutes })}</p>
				{:else}
					<a class="btn" href={siteHref(`/quiz/${data.quiz.slug}`, locale)}>{m.quiz_try_again()}</a>
					{#if data.again.left != null}
						<p class="muted">{m.quiz_tries_left({ count: data.again.left })}</p>
					{/if}
				{/if}
			{/if}
		</section>

		{#if data.questions.length}
			<section class="section questions">
				<h2 class="section-title">{m.quiz_review()}</h2>
				{#each data.questions as q, i (q.id)}
					<div class="card question">
						<p class="label">
							{m.quiz_question_n({ n: i + 1, total: data.questions.length })} ·
							{m.quiz_points({ score: data.earned[q.id] ?? 0, max: q.points })}
						</p>
						<p class="prompt">{tr(q.prompt, locale)}</p>
						<ul class="review">
							{#each q.options as o (o.id)}
								<li class={{ right: o.isCorrect, chose: picked(q.id, o.id) }}>
									<span class="mark" aria-hidden="true">
										{o.isCorrect ? '✓' : picked(q.id, o.id) ? '✗' : ''}
									</span>
									{optionText(q, o)}
									{#if o.isCorrect}<span class="sr">{m.quiz_right_answer()}</span>{/if}
									{#if picked(q.id, o.id)}<span class="tag">{m.quiz_your_pick()}</span>{/if}
								</li>
							{/each}
						</ul>
						{#if tr(q.explanation, locale)}<p class="muted">{tr(q.explanation, locale)}</p>{/if}
					</div>
				{/each}
			</section>
		{/if}
		<p><a class="link" href={siteHref('/quiz', locale)}>{m.quiz_more()}</a></p>
	{/if}
</div>

<style>
	.questions {
		display: grid;
		gap: 18px;
	}
	.question {
		display: grid;
		gap: 12px;
		margin: 0;
	}
	/* The site styles a legend as a small label; here it holds the question itself. */
	.question legend {
		display: grid;
		gap: 4px;
		float: left;
		width: 100%;
		padding: 0;
		font-family: inherit;
		font-size: inherit;
		font-weight: inherit;
		font-stretch: normal;
		letter-spacing: normal;
		text-transform: none;
		color: var(--ink);
	}
	.question img {
		width: 100%;
		max-width: 640px;
		height: auto;
		border-radius: 12px;
	}
	.prompt {
		margin: 0;
		color: var(--ink-strong);
		font-family: var(--font-display);
		font-size: 1.2rem;
		font-weight: 600;
		line-height: 1.3;
	}
	.clock {
		position: sticky;
		top: 84px;
		z-index: 2;
		justify-self: end;
		width: fit-content;
		margin: 0 0 0 auto;
		padding: 6px 14px;
		border: 1px solid var(--hair);
		border-radius: 999px;
		background: var(--card-solid);
		color: var(--ink);
	}
	.clock.low {
		border-color: var(--danger);
		color: var(--danger);
	}
	.btn {
		justify-self: start;
	}
	.result {
		display: grid;
		gap: 10px;
		justify-items: start;
	}
	.result.pass {
		border-color: var(--accent-ink);
	}
	.score {
		margin: 0;
		font-family: var(--font-display);
		font-size: clamp(3rem, 9vw, 5rem);
		font-weight: 800;
		line-height: 1;
		color: var(--ink-strong);
	}
	.verdict {
		margin: 0;
		font-size: 1.2rem;
		color: var(--ink);
	}
	.result p {
		margin: 0;
	}
	.reward {
		display: grid;
		gap: 6px;
		width: 100%;
		margin-top: 8px;
		padding: 14px 16px;
		border: 1px dashed var(--accent-ink);
		border-radius: 14px;
	}
	.reward h2 {
		margin: 0;
	}
	.code {
		font-family: ui-monospace, monospace;
		letter-spacing: 0.06em;
		color: var(--accent-ink);
	}
	.review {
		display: grid;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.review li {
		display: flex;
		gap: 8px;
		align-items: baseline;
		padding: 8px 12px;
		border: 1px solid var(--hair);
		border-radius: 12px;
		color: var(--ink);
	}
	.review li.right {
		border-color: var(--ok);
	}
	.review li.chose:not(.right) {
		border-color: var(--danger);
	}
	.mark {
		width: 1em;
		font-weight: 700;
	}
	.right .mark {
		color: var(--ok);
	}
	.chose:not(.right) .mark {
		color: var(--danger);
	}
	.tag {
		margin-inline-start: auto;
		color: var(--ink-soft);
		font-size: 13px;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
