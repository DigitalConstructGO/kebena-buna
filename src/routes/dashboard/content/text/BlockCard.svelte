<script lang="ts">
	/**
	 * One thing on a page, as a visitor meets it (`#lib/siteTextBlocks.ts`): a history chapter, a step
	 * of the journey, the page's heading. Shut, it shows its pictures and title; open, every picture,
	 * number and word of it in one form, the words in the language being edited, saved together.
	 */
	import { enhance } from '$app/forms';
	import Pencil from '@lucide/svelte/icons/pencil';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import Eye from '@lucide/svelte/icons/eye';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import { Button } from '@nahu/admin-kit/components/ui/button/index.js';
	import { Input } from '@nahu/admin-kit/components/ui/input/index.js';
	import { Textarea } from '@nahu/admin-kit/components/ui/textarea/index.js';
	import { Badge } from '@nahu/admin-kit/components/ui/badge/index.js';
	import { LANG_NAMES, type Lang } from '#lib/languages.ts';
	import { memberLabel, memberOf } from '#lib/siteTextBlocks.ts';
	import PictureField from './PictureField.svelte';
	import type { PageData } from './$types';

	type Block = PageData['blocks'][number];
	type Entry = Block['entries'][number];
	type Picture = { name: string; alt: string; preview: string };

	let {
		block,
		area,
		only,
		lang,
		library,
		act,
		seeOnSite,
		open = $bindable(false),
		focus = ''
	}: {
		block: Block;
		/** The area it is in, to name the area's other words. */
		area: string;
		/** The area's only thing: named after the area. */
		only: boolean;
		lang: Lang;
		library: Picture[];
		act: (name: string) => string;
		/** The site page, pointing at a line (`TextEditMode`), when the page has an address. */
		seeOnSite: (key: string) => string | null;
		open?: boolean;
		focus?: string;
	} = $props();

	const entries = $derived(block.entries);
	const pictures = $derived(entries.filter((e) => e.kind === 'picture'));
	const values = $derived(entries.filter((e) => e.kind && e.kind !== 'picture'));
	const words = $derived(entries.filter((e) => !e.kind));
	const loose = $derived(block.id === 'area:');

	const textOf = (e: Entry, l: Lang = 'en') => e.edit[l] ?? e.written[l] ?? '';
	const picOf = (e: Entry) => e.edit.en || e.written.en;
	const nameOf = (e: Entry) =>
		memberLabel(loose ? e.key.split('_').slice(1).join('_') : memberOf(block.id, e.key));

	const titleLine = $derived(words.find((e) => /_(title|name)$/.test(e.key)));
	const title = $derived(
		loose
			? only
				? area
				: `Other words in ${area}`
			: block.id.endsWith('_head')
				? 'Page heading'
				: titleLine
					? textOf(titleLine).replace(/<[^>]*>/g, '')
					: memberLabel(block.id.split('_').slice(-1)[0])
	);
	const snippet = $derived(
		words
			.filter((e) => e !== titleLine && !e.removed)
			.map((e) => textOf(e, lang) || textOf(e))
			.find(Boolean)
			?.replace(/<[^>]*>/g, '') ?? ''
	);
	const thumbs = $derived(pictures.map(picOf).filter(Boolean).slice(0, 4));
	const edited = $derived(entries.filter((e) => Object.keys(e.edit).length && !e.removed).length);
	const untranslated = $derived(
		lang === 'en' ? 0 : words.filter((e) => !e.removed && !textOf(e, lang).trim()).length
	);
	const removed = $derived(words.filter((e) => e.removed).length);
	const site = $derived(seeOnSite(entries[0].key));

	const rows = (text: string) =>
		Math.min(12, Math.max(2, Math.ceil(text.length / 80) + (text.match(/\n/g)?.length ?? 0)));

	let saving = $state(false);
</script>

<li
	id="block-{block.id}"
	class={[
		'scroll-mt-24 rounded-lg border bg-card',
		{ 'ring-2 ring-primary': open || entries.some((e) => e.key === focus) }
	]}
>
	{#if !open}
		<button
			type="button"
			class="flex w-full items-start gap-3 p-3 text-left hover:bg-muted/40"
			onclick={() => (open = true)}
		>
			{#if thumbs.length}
				<span class="flex shrink-0 -space-x-6">
					{#each thumbs as src, i (i)}
						<img
							{src}
							alt=""
							loading="lazy"
							class="h-16 w-20 rounded-md border-2 border-background bg-muted object-cover"
						/>
					{/each}
				</span>
			{/if}
			<span class="grid min-w-0 flex-1 gap-1">
				<span class="font-medium">{title}</span>
				{#if snippet}
					<span class="line-clamp-2 text-sm text-muted-foreground">{snippet}</span>
				{/if}
				<span class="flex flex-wrap gap-1 text-xs">
					<Badge variant="outline">
						{[
							pictures.length &&
								`${pictures.length} ${pictures.length === 1 ? 'picture' : 'pictures'}`,
							words.length && `${words.length} ${words.length === 1 ? 'text' : 'texts'}`,
							values.length &&
								`${values.length} ${values.length === 1 ? 'number or link' : 'numbers and links'}`
						]
							.filter(Boolean)
							.join(' · ')}
					</Badge>
					{#if edited}<Badge variant="secondary">{edited} changed</Badge>{/if}
					{#if untranslated}
						<Badge variant="outline">{untranslated} not in {LANG_NAMES[lang]} yet</Badge>
					{/if}
					{#if removed}<Badge variant="destructive">{removed} removed</Badge>{/if}
				</span>
			</span>
			<span class="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary">
				<Pencil class="size-4" /> Edit
			</span>
		</button>
	{:else}
		<form
			method="POST"
			action={act('block')}
			enctype="multipart/form-data"
			class="grid gap-4 p-3"
			use:enhance={({ submitter }) => {
				saving = true;
				// Original, Remove and Restore act on one line and leave the form open
				const whole = !submitter?.hasAttribute('formaction');
				return async ({ result, update }) => {
					await update({ reset: false });
					saving = false;
					if (whole && result.type === 'success') open = false;
				};
			}}
		>
			<div class="flex flex-wrap items-start justify-between gap-2">
				<div>
					<h3 class="font-semibold">{title}</h3>
					{#if words.length}
						<p class="text-xs text-muted-foreground">
							Words in {LANG_NAMES[lang]}. Words in braces, like {'{name}'}, are filled in by the
							site: keep them as they are.
						</p>
					{/if}
				</div>
				<div class="flex gap-1">
					{#if site}
						<Button variant="ghost" size="sm" href={site} target="_blank" rel="noopener">
							<ExternalLink class="size-4" /> See on site
						</Button>
					{/if}
					<Button type="button" variant="ghost" size="sm" onclick={() => (open = false)}>
						<ChevronUp class="size-4" /> Close
					</Button>
				</div>
			</div>

			<input type="hidden" name="lang" value={lang} />
			{#each entries as e (e.key)}<input type="hidden" name="keys" value={e.key} />{/each}

			{#if pictures.length}
				<div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
					{#each pictures as e (e.key)}
						<PictureField
							key={e.key}
							label={nameOf(e)}
							current={picOf(e)}
							original={e.written.en}
							changed={Boolean(e.edit.en)}
							{library}
							resetAction={act('reset')}
						/>
					{/each}
				</div>
			{/if}

			{#each values as e (e.key)}
				<label class="grid max-w-md gap-1 text-sm">
					<span class="font-medium">{nameOf(e)}</span>
					<Input
						name="v:{e.key}"
						value={picOf(e)}
						inputmode={e.kind === 'number' ? 'decimal' : undefined}
						type={e.kind === 'email' ? 'email' : e.kind === 'date' ? 'date' : 'text'}
					/>
					<span class="text-xs text-muted-foreground">
						{e.hint}{#if e.edit.en}
							Original: {e.written.en}{/if}
					</span>
				</label>
			{/each}

			{#each words as e (e.key)}
				<div class="grid gap-1 text-sm">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<label for="t-{e.key}" class="flex items-center gap-2 font-medium">
							{nameOf(e)}
							{#if e.removed}
								<Badge variant="destructive">Removed from the website</Badge>
							{:else if e.edit[lang]}
								<Badge variant="secondary">Changed</Badge>
							{/if}
						</label>
						<span class="flex gap-1">
							{#if e.removed}
								<Button
									type="submit"
									size="sm"
									variant="outline"
									formaction={act('reset')}
									name="key"
									value={e.key}
								>
									<Eye class="size-4" /> Restore
								</Button>
							{:else}
								{#if Object.keys(e.edit).length}
									<Button
										type="submit"
										size="sm"
										variant="ghost"
										formaction={act('reset')}
										name="key"
										value={e.key}
										title="The written wording again, in every language"
									>
										<RotateCcw class="size-4" /> Original
									</Button>
								{/if}
								<Button
									type="submit"
									size="sm"
									variant="ghost"
									formaction={act('remove')}
									name="key"
									value={e.key}
									title="Stop showing these words, in every language; Restore brings them back"
								>
									<EyeOff class="size-4" /> Hide
								</Button>
							{/if}
						</span>
					</div>
					{#if lang !== 'en' && !e.removed}
						<p class="rounded bg-muted/60 px-2 py-1 text-xs text-muted-foreground">
							English: {textOf(e)}
						</p>
					{/if}
					{#if e.removed}
						<p class="text-muted-foreground line-through">{e.written[lang] || e.written.en}</p>
					{:else}
						<Textarea
							id="t-{e.key}"
							name="t:{e.key}"
							value={textOf(e, lang)}
							rows={rows(textOf(e, lang) || textOf(e))}
							dir={lang === 'ar' ? 'rtl' : 'auto'}
							{lang}
							placeholder={lang === 'en'
								? ''
								: 'Not translated yet: the English shows until written'}
						/>
						{#if e.edit[lang] && e.written[lang]}
							<span class="text-xs text-muted-foreground">Original: {e.written[lang]}</span>
						{/if}
					{/if}
				</div>
			{/each}

			<div class="sticky bottom-0 flex flex-wrap gap-2 border-t bg-card pt-3">
				<Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
				<Button type="button" variant="ghost" onclick={() => (open = false)}>Cancel</Button>
			</div>
		</form>
	{/if}
</li>
