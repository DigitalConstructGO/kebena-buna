<script lang="ts">
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Search from '@lucide/svelte/icons/search';
	import Pencil from '@lucide/svelte/icons/pencil';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import Eye from '@lucide/svelte/icons/eye';
	import MapPin from '@lucide/svelte/icons/map-pin';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import X from '@lucide/svelte/icons/x';
	import PageHeader from '@nahu/admin-kit/components/PageHeader.svelte';
	import ConfirmAction from '@nahu/admin-kit/components/ConfirmAction.svelte';
	import { Button } from '@nahu/admin-kit/components/ui/button/index.js';
	import { Input } from '@nahu/admin-kit/components/ui/input/index.js';
	import { Textarea } from '@nahu/admin-kit/components/ui/textarea/index.js';
	import { Badge } from '@nahu/admin-kit/components/ui/badge/index.js';
	import { LANGS, LANG_NAMES, LANG_SUFFIX } from '#lib/languages.ts';
	import { TEXT_EDITOR_PARAM } from '#lib/site/textEditor.ts';
	import { PAGE_RECORDS, RECORDS } from '#lib/site/siteRecords.ts';
	import Images from '@lucide/svelte/icons/images';
	import ValueEditor from './ValueEditor.svelte';
	import PagePictures from './PagePictures.svelte';
	import BlockCard from './BlockCard.svelte';
	import FileText from '@lucide/svelte/icons/file-text';
	import Languages from '@lucide/svelte/icons/languages';
	import type { Lang } from '#lib/languages.ts';

	/** What a line that is not wording holds, as its badge says it. */
	const KIND_LABELS = {
		picture: 'Picture',
		number: 'Number',
		span: 'Range',
		months: 'Months',
		url: 'Link',
		date: 'Date',
		phone: 'Phone',
		email: 'Email'
	} as const;

	let { data } = $props();

	/** The keys whose editor is open, and whose list of places is shown in full. */
	let open = $state<Record<string, boolean>>({});
	let allPlaces = $state<Record<string, boolean>>({});
	let saving = $state<string | null>(null);
	let restoring = $state<string | null>(null);

	const label = (key: string) => {
		// a value's kind is on its badge; `contact_phone_tel` reads as "Phone"
		const name = key.replace(/_(num|span|month_list|url|isodate|tel|mail)$/, '');
		const rest = name.split('_').slice(1).join(' ');
		return rest.charAt(0).toUpperCase() + rest.slice(1);
	};
	const rows = (text: string) =>
		Math.min(12, Math.max(2, Math.ceil(text.length / 90) + (text.match(/\n/g)?.length ?? 0)));

	const filters = $derived({
		q: data.q,
		page: data.page,
		area: data.area,
		status: data.status,
		lang: data.lang,
		from: data.from ?? ''
	});
	/** This screen with some filters changed. A new page starts on all its areas. */
	function query(change: Partial<Record<keyof typeof filters | 'p', string>>) {
		const next: Record<string, string> = { ...filters, ...change };
		if ('page' in change && !('area' in change)) next.area = '';
		const params = new URLSearchParams(Object.entries(next).filter(([, v]) => v));
		return params.size ? `?${params}` : '';
	}
	const here = resolve('/dashboard/content/text');
	/** A form action that keeps the filters: `?page=…&/save`, not `?/save`, which drops them. */
	const act = (name: string) => {
		const params = [...page.url.searchParams].filter(([k]) => !k.startsWith('/'));
		return `?${new URLSearchParams(params)}${params.length ? '&' : ''}/${name}`;
	};
	/** The site page a line is on, asked to point at it (`TextEditMode`). */
	const onSite = (path: string, key: string) =>
		`${path}?${new URLSearchParams({ [TEXT_EDITOR_PARAM]: key })}`;

	const statusLabel = $derived(data.statuses.find((s) => s.id === data.status)?.label ?? '');
	const heading = $derived(
		[data.pageLabel || (data.status ? '' : 'All lines'), data.area, statusLabel]
			.filter(Boolean)
			.join(' › ')
	);
	const filtered = $derived(Boolean(data.q || data.page || data.area || data.status));
	/** The screens where this page's other pictures (an event's, a product's) are changed. */
	const elsewhere = $derived((PAGE_RECORDS[data.page] ?? []).map((kind) => RECORDS[kind]));

	/** A line asked for by name (from the site's "Edit text") starts open. */
	const isOpen = (key: string) => open[key] ?? key === data.focus;

	/** A page is edited one language at a time, English unless another is picked. */
	const editLang = $derived((data.lang || 'en') as Lang);
	/** The things whose form is open; an area's only thing, or the one asked for, starts open. */
	let openBlocks = $state<Record<string, boolean>>({});
	const blockOpen = (b: (typeof data.blocks)[number]) =>
		openBlocks[`${data.area}|${b.id}`] ??
		(data.blocks.length === 1 || b.entries.some((e) => e.key === data.focus));
	const seeOnSite = (key: string) => (data.pagePath ? onSite(data.pagePath, key) : null);
	/** A page's areas, with the things it lists first when it lists any. */
	const listedLabel = $derived(
		(PAGE_RECORDS[data.page] ?? []).map((k) => RECORDS[k].what + 's').join(' and ')
	);
	const sitePages = $derived(data.pages.filter((p) => p.id.startsWith('/(')));
	const otherPages = $derived(data.pages.filter((p) => !p.id.startsWith('/(')));

	// ...and in view, at its language.
	$effect(() => {
		const key = data.focus;
		if (!key) return;
		void tick().then(() => {
			const block = data.blocks.find((b) => b.entries.some((e) => e.key === key));
			const row = document.getElementById(block ? `block-${block.id}` : `line-${key}`);
			row?.scrollIntoView({ block: 'center' });
			const field = block
				? document.getElementById(`t-${key}`)
				: row?.querySelector<HTMLTextAreaElement>(`textarea[lang="${data.lang || 'en'}"]`);
			field?.focus({ preventScroll: true });
		});
	});
</script>

<PageHeader
	title="Site text"
	description="The words and pictures of the public website. Pick a page, then a part of it: each thing on it (a chapter, a step, a heading) opens as one form with its pictures and words together. Saved changes show on the website at once. Tip: on the website itself, the Edit text button (bottom left, while you're signed in) opens whatever you click."
/>

{#if data.from}
	<div
		class="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm"
	>
		<span>Opened from the website page <span class="font-mono">{data.from}</span>.</span>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a public page, checked on the server -->
		<a
			href={data.from}
			class="inline-flex items-center gap-1 font-medium text-primary hover:underline"
		>
			<ArrowLeft class="size-4" /> Back to that page
		</a>
	</div>
{/if}

<div class="mt-4 grid gap-6 lg:grid-cols-[16rem_1fr]">
	<nav aria-label="Filters" class="flex min-w-0 flex-col gap-1 text-sm">
		<form method="GET" class="relative mb-2">
			<Search class="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
			<Input
				name="q"
				value={data.q}
				placeholder={data.pageLabel ? `Search ${data.pageLabel}` : 'Search any language'}
				class="pl-8"
				aria-label="Search the site's words"
			/>
			{#each ['page', 'area', 'status', 'from'] as const as name (name)}
				{#if filters[name]}<input type="hidden" {name} value={filters[name]} />{/if}
			{/each}
		</form>

		<!-- finding lines by what's wrong with them: tucked away, the pages come first -->
		<details class="mb-1" open={Boolean(data.status)}>
			<summary
				class="cursor-pointer px-2 py-1 text-xs font-medium tracking-wide text-muted-foreground uppercase"
			>
				Find lines that are…
			</summary>
			{#each data.statuses as s (s.id)}
				{@const active = data.status === s.id}
				<a
					href="{here}{query({ status: s.id })}"
					class={[
						'flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-muted',
						{ 'bg-muted font-medium': active }
					]}
					aria-current={active ? 'true' : undefined}
				>
					<span>{s.label}</span>
					{#if s.id}<span class="text-muted-foreground tabular-nums">{s.total}</span>{/if}
				</a>
			{/each}
		</details>

		<p class="px-2 pt-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">Pages</p>
		<!-- on a phone the pages are a list to pick from, not a column to scroll past -->
		<form method="GET" class="lg:hidden">
			{#each ['q', 'status', 'from'] as const as name (name)}
				{#if filters[name]}<input type="hidden" {name} value={filters[name]} />{/if}
			{/each}
			<select
				name="page"
				aria-label="Page"
				class="h-9 w-full rounded-md border bg-background px-2"
				value={data.page}
				onchange={(e) => e.currentTarget.form?.requestSubmit()}
			>
				<option value="">All pages</option>
				{#each data.pages as p (p.id)}
					<option value={p.id}>{p.label} ({p.total})</option>
				{/each}
			</select>
		</form>
		<div class="hidden flex-col gap-1 lg:flex">
			<a
				href="{here}{query({ page: '' })}"
				class={['rounded-md px-2 py-1.5 hover:bg-muted', { 'bg-muted font-medium': !data.page }]}
				aria-current={!data.page ? 'true' : undefined}
			>
				All pages
			</a>
			{#each data.pages as p (p.id)}
				{@const active = data.page === p.id}
				<a
					href="{here}{query({ page: p.id })}"
					class={[
						'flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-muted',
						{ 'bg-muted font-medium': active, 'text-muted-foreground': p.id === '-' }
					]}
					aria-current={active ? 'true' : undefined}
				>
					<span class="flex min-w-0 items-center gap-1.5">
						{p.label}
						{#if PAGE_RECORDS[p.id]}
							<Images
								class="size-3.5 shrink-0 text-muted-foreground"
								aria-label="its pictures can be changed here"
							/>
						{/if}
					</span>
					<span class="shrink-0 text-muted-foreground tabular-nums">
						{#if p.edited}<span class="text-primary" title="Edited">{p.edited} ·</span>{/if}
						{p.total}
					</span>
				</a>
			{/each}
		</div>
	</nav>

	<section aria-label={data.byBlock ? data.pageLabel : heading} class="min-w-0">
		{#if data.start}
			<h2 class="mb-1 text-lg font-semibold">Choose a page to edit</h2>
			<p class="mb-4 text-sm text-muted-foreground">
				Each page opens part by part. Or search above for any words, in any language.
			</p>
			<ul class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
				{#each sitePages as p (p.id)}
					<li>
						<a
							href="{here}{query({ page: p.id })}"
							class="flex h-full flex-col gap-1 rounded-lg border p-3 hover:border-primary hover:bg-muted/40"
						>
							<span class="flex items-center gap-2 font-medium">
								<FileText class="size-4 text-muted-foreground" aria-hidden="true" />
								{p.label}
							</span>
							<span class="flex flex-wrap gap-1 text-xs text-muted-foreground">
								<span>{p.total} {p.total === 1 ? 'text' : 'texts'}</span>
								{#if p.pictures}<span>· {p.pictures} pictures</span>{/if}
								{#if p.listed}<span>· its listed items’ pictures</span>{/if}
								{#if p.edited}<span class="text-primary">· {p.edited} changed</span>{/if}
							</span>
						</a>
					</li>
				{/each}
			</ul>
			{#if otherPages.length}
				<h3 class="mt-6 mb-2 text-sm font-semibold">Shared and behind the scenes</h3>
				<ul class="flex flex-wrap gap-2">
					{#each otherPages as p (p.id)}
						<li>
							<a
								href="{here}{query({ page: p.id })}"
								class="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm hover:bg-muted"
							>
								{p.label} <span class="text-xs text-muted-foreground tabular-nums">{p.total}</span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		{:else if data.byBlock}
			<div class="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<div class="min-w-0">
					<a
						href="{here}{query({ page: '', area: '' })}"
						class="text-xs text-muted-foreground hover:underline"
					>
						← All pages
					</a>
					<h2 class="text-lg font-semibold">{data.pageLabel}</h2>
				</div>
				<div class="flex flex-wrap items-center gap-3 text-sm">
					<form method="GET" class="flex items-center gap-2">
						{#each ['page', 'area', 'from'] as const as name (name)}
							{#if filters[name]}<input type="hidden" {name} value={filters[name]} />{/if}
						{/each}
						<Languages class="size-4 text-muted-foreground" aria-hidden="true" />
						<select
							name="lang"
							aria-label="Language to edit"
							class="h-9 rounded-md border bg-background px-2"
							value={editLang}
							onchange={(e) => e.currentTarget.form?.requestSubmit()}
						>
							{#each LANGS as l (l)}<option value={l}>Editing in {LANG_NAMES[l]}</option>{/each}
						</select>
					</form>
					{#if data.pagePath}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a public page -->
						<a
							href={data.pagePath}
							target="_blank"
							rel="noopener"
							class="inline-flex items-center gap-1 text-primary hover:underline"
						>
							Open this page <ExternalLink class="size-3.5" />
						</a>
					{/if}
				</div>
			</div>

			<nav aria-label="Parts of the page" class="mb-4 flex flex-wrap gap-1.5">
				{#if data.listed}
					<a
						href="{here}{query({ area: '@listed' })}"
						class={[
							'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm hover:bg-muted',
							{
								'border-primary bg-primary text-primary-foreground hover:bg-primary':
									data.area === '@listed'
							}
						]}
						aria-current={data.area === '@listed' ? 'page' : undefined}
					>
						<Images class="size-3.5" /> Its {listedLabel}
					</a>
				{/if}
				{#each data.areas as a (a.name)}
					{@const active = data.area === a.name}
					<a
						href="{here}{query({ area: a.name })}"
						class={[
							'rounded-full border px-3 py-1 text-sm hover:bg-muted',
							{ 'border-primary bg-primary text-primary-foreground hover:bg-primary': active }
						]}
						aria-current={active ? 'page' : undefined}
					>
						{a.name}
					</a>
				{/each}
			</nav>

			{#if data.area === '@listed'}
				<PagePictures groups={data.pictures} library={data.library} action={act('picture')} />
				{#if !data.pictures.length}
					<p class="rounded-lg border p-6 text-center text-sm text-muted-foreground">
						Nothing is listed here yet.
					</p>
				{/if}
			{:else if !data.blocks.length}
				<p class="rounded-lg border p-6 text-center text-sm text-muted-foreground">
					Nothing to edit in this part.
				</p>
			{:else}
				<ul class="grid gap-3">
					{#each data.blocks as b (data.area + '|' + b.id)}
						<BlockCard
							block={b}
							area={data.area}
							only={data.blocks.length === 1}
							lang={editLang}
							library={data.library}
							{act}
							{seeOnSite}
							focus={data.focus}
							bind:open={() => blockOpen(b), (v) => (openBlocks[`${data.area}|${b.id}`] = v)}
						/>
					{/each}
				</ul>
			{/if}
		{:else}
			<div class="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<h2 class="text-lg font-semibold">
					{heading}
					{#if data.q}<span class="font-normal text-muted-foreground">
							matching “{data.q}”
						</span>{/if}
				</h2>
				<div class="flex flex-wrap items-center gap-3 text-sm">
					<span class="text-muted-foreground tabular-nums">
						{data.total}
						{data.total === 1 ? 'line' : 'lines'}
					</span>
					{#if data.pagePath}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a public page -->
						<a
							href={data.pagePath}
							target="_blank"
							rel="noopener"
							class="inline-flex items-center gap-1 text-primary hover:underline"
						>
							Open this page <ExternalLink class="size-3.5" />
						</a>
					{/if}
					{#if filtered}
						<a
							href="{here}{data.from ? query({ q: '', page: '', area: '', status: '' }) : ''}"
							class="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
						>
							<X class="size-3.5" /> Clear filters
						</a>
					{/if}
				</div>
			</div>

			{#if data.areas.length > 1 || data.area}
				<div role="group" aria-label="Areas of the page" class="mb-4 flex flex-wrap gap-1.5">
					<a
						href="{here}{query({ area: '' })}"
						class={[
							'rounded-full border px-3 py-1 text-xs hover:bg-muted',
							{ 'border-primary bg-primary text-primary-foreground hover:bg-primary': !data.area }
						]}
						aria-current={!data.area ? 'true' : undefined}
					>
						All areas
					</a>
					{#each data.areas as a (a.name)}
						{@const active = data.area === a.name}
						<a
							href="{here}{query({ area: a.name })}"
							class={[
								'rounded-full border px-3 py-1 text-xs hover:bg-muted',
								{ 'border-primary bg-primary text-primary-foreground hover:bg-primary': active }
							]}
							aria-current={active ? 'true' : undefined}
						>
							{a.name} <span class="tabular-nums opacity-70">{a.total}</span>
						</a>
					{/each}
				</div>
			{/if}

			{#if elsewhere.length}
				<div
					class="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm"
				>
					<Images class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					<span class="min-w-0 flex-1">
						Each {elsewhere.map((r) => r.what).join(' or ')} here has its own pictures, changed in its
						own screen rather than in Site text.
						{#if data.areas.some((a) => a.name === 'Stand-in pictures')}
							The stand-in pictures below show only for one with no picture of its own.
						{/if}
						On the website, the Edit text button links each one straight to its screen.
					</span>
					{#each elsewhere as r (r.list)}
						<Button variant="outline" size="sm" href={r.list}>
							<ExternalLink class="size-4" />
							{r.screen}
						</Button>
					{/each}
				</div>
			{/if}

			{#if !data.entries.length}
				<p class="rounded-lg border p-6 text-center text-sm text-muted-foreground">
					{data.q || filtered ? 'No line matches these filters.' : 'Nothing here yet.'}
				</p>
			{:else}
				<ul class="divide-y divide-border rounded-lg border">
					{#each data.entries as e, i (e.key)}
						{@const edited = LANGS.filter((l) => e.edit[l])}
						{@const live = e.where.find((w) => w.path)}
						{@const places = allPlaces[e.key] ? e.where : e.where.slice(0, 4)}
						{#if data.page && !data.area && e.area !== data.entries[i - 1]?.area}
							<li class="bg-muted/50 px-3 py-1.5 text-xs font-semibold tracking-wide uppercase">
								{e.area}
							</li>
						{/if}
						<li
							id="line-{e.key}"
							class={[
								'scroll-mt-24 p-3',
								{ 'bg-primary/5 ring-2 ring-primary ring-inset': data.focus === e.key }
							]}
						>
							<div class="flex flex-wrap items-start justify-between gap-3">
								<div class="min-w-0 flex-1">
									<p class="text-sm font-medium">
										{label(e.key)}
										{#if e.kind}
											<Badge variant="outline" class="ml-1 align-middle">
												{KIND_LABELS[e.kind]}
											</Badge>
											{#if edited.length}
												<Badge variant="secondary" class="ml-1 align-middle">Changed</Badge>
											{/if}
										{:else if e.removed}
											<Badge variant="destructive" class="ml-1 align-middle">
												Removed from the website
											</Badge>
										{:else}
											{#each edited as l (l)}
												<Badge variant="secondary" class="ml-1 align-middle">Edited · {l}</Badge>
											{/each}
										{/if}
										{#if e.missing.length && !e.removed && !e.kind}
											<Badge variant="outline" class="ml-1 align-middle">
												No {e.missing.map((l) => LANG_NAMES[l]).join(', ')} yet
											</Badge>
										{/if}
									</p>

									<p class="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
										<MapPin class="size-3.5 shrink-0" aria-label="Shows on" />
										{#each places as w (w.page + w.area)}
											<a
												href="{here}{query({ q: '', status: '', page: w.page, area: w.area })}"
												class="rounded border px-1.5 py-0.5 hover:bg-muted hover:text-foreground"
												title="Show every line in this area"
											>
												{w.label} › {w.area}
											</a>
										{/each}
										{#if e.where.length > places.length}
											<button
												type="button"
												class="px-1 underline hover:text-foreground"
												onclick={() => (allPlaces[e.key] = true)}
											>
												+{e.where.length - places.length} more
											</button>
										{/if}
										<span class="ml-1 font-mono opacity-70">{e.key}</span>
									</p>

									{#if isOpen(e.key)}
										<!-- the editor below shows it -->
									{:else if e.kind === 'picture' && !(e.edit.en || e.written.en)}
										<p class="mt-1.5 text-sm text-muted-foreground italic">
											No picture yet: add one to show it on the website.
										</p>
									{:else if e.kind === 'picture'}
										<img
											src={e.edit.en || e.written.en}
											alt={label(e.key)}
											class="mt-2 h-20 w-32 rounded-md border bg-muted object-cover"
											loading="lazy"
										/>
									{:else if e.kind}
										<p class="mt-1.5 font-mono text-sm break-all">{e.edit.en || e.written.en}</p>
									{:else}
										<p
											class={[
												'mt-1.5 line-clamp-3 text-sm whitespace-pre-line',
												{ 'text-muted-foreground line-through': e.removed }
											]}
										>
											{e.removed ? e.written.en : e.edit.en || e.written.en}
										</p>
									{/if}
								</div>

								{#if !isOpen(e.key)}
									<div class="flex flex-wrap items-center gap-2">
										<Button variant="outline" size="sm" onclick={() => (open[e.key] = true)}>
											<Pencil class="size-4" /> Edit
										</Button>
										{#if live}
											<Button
												variant="ghost"
												size="sm"
												href={onSite(live.path ?? '/', e.key)}
												target="_blank"
												rel="noopener"
												title="Open {live.label} with this line pointed out"
											>
												<ExternalLink class="size-4" /> See on site
											</Button>
										{/if}
										{#if e.kind}
											<!-- a picture or a value is changed, never removed -->
										{:else if e.removed}
											<form
												method="POST"
												action={act('reset')}
												use:enhance={() => {
													restoring = e.key;
													return async ({ update }) => {
														await update({ reset: false });
														restoring = null;
													};
												}}
											>
												<input type="hidden" name="key" value={e.key} />
												<Button type="submit" size="sm" disabled={restoring === e.key}>
													<Eye class="size-4" />
													{restoring === e.key ? 'Restoring…' : 'Restore'}
												</Button>
											</form>
										{:else}
											<ConfirmAction
												action={act('remove')}
												label="Remove"
												icon={EyeOff}
												variant="outline"
												title="Remove this line from the website?"
												description="“{(e.edit.en || e.written.en).slice(
													0,
													120
												)}” stops showing, in every language, wherever it is used ({e.where
													.map((w) => w.label)
													.filter((v, j, all) => all.indexOf(v) === j)
													.join(
														', '
													)}). A button or form message left blank can confuse visitors. Restore brings it back at any time."
												confirmLabel="Remove from website"
												busyLabel="Removing…"
												fields={{ key: e.key }}
											/>
										{/if}
									</div>
								{/if}
							</div>

							{#if isOpen(e.key) && e.kind}
								<ValueEditor
									entry={{ ...e, kind: e.kind }}
									library={data.library}
									saveAction={act('value')}
									resetAction={act('reset')}
									onclose={() => (open[e.key] = false)}
								/>
							{:else if isOpen(e.key)}
								<form
									method="POST"
									action={act('save')}
									class="mt-3 grid gap-3"
									use:enhance={() => {
										saving = e.key;
										return async ({ result, update }) => {
											await update({ reset: false });
											saving = null;
											if (result.type === 'success') open[e.key] = false;
										};
									}}
								>
									<input type="hidden" name="key" value={e.key} />
									{#if e.removed}
										<p class="rounded-md border border-dashed p-2 text-sm text-muted-foreground">
											This line is removed from the website. Saving puts it back with the wording
											below.
										</p>
									{/if}
									{#each LANGS as l (l)}
										{@const value = e.removed ? e.written[l] : (e.edit[l] ?? e.written[l])}
										<label class="grid gap-1 text-sm">
											<span class="flex items-center gap-2">
												{LANG_NAMES[l]}
												{#if e.edit[l] && !e.removed}<Badge variant="secondary">Edited</Badge>{/if}
											</span>
											<Textarea
												name="text{LANG_SUFFIX[l]}"
												{value}
												rows={rows(value)}
												dir={l === 'ar' ? 'rtl' : 'auto'}
												lang={l}
												placeholder={e.written[l] || 'Shows the English until written'}
											/>
											{#if e.edit[l] && e.written[l] && !e.removed}
												<span class="text-xs text-muted-foreground">Written: {e.written[l]}</span>
											{/if}
										</label>
									{/each}
									<div class="flex flex-wrap gap-2">
										<Button type="submit" size="sm" disabled={saving === e.key}>
											{saving === e.key ? 'Saving…' : e.removed ? 'Save and show again' : 'Save'}
										</Button>
										{#if edited.length && !e.removed}
											<Button type="submit" size="sm" variant="outline" formaction={act('reset')}>
												<RotateCcw class="size-4" /> Reset to written
											</Button>
										{/if}
										<Button
											type="button"
											size="sm"
											variant="ghost"
											onclick={() => (open[e.key] = false)}
										>
											Cancel
										</Button>
									</div>
								</form>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}

			{#if data.pageCount > 1}
				<nav
					aria-label="Pages of lines"
					class="mt-3 flex items-center justify-between gap-2 text-sm"
				>
					{#if data.current > 1}
						<a
							href="{here}{query({ p: String(data.current - 1) })}"
							class="text-primary hover:underline"
						>
							← Previous
						</a>
					{:else}<span></span>{/if}
					<span class="text-muted-foreground tabular-nums">
						Page {data.current} of {data.pageCount}
					</span>
					{#if data.current < data.pageCount}
						<a
							href="{here}{query({ p: String(data.current + 1) })}"
							class="text-primary hover:underline"
						>
							Next →
						</a>
					{:else}<span></span>{/if}
				</nav>
			{/if}
		{/if}
	</section>
</div>
