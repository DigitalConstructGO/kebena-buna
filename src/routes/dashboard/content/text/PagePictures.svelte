<script lang="ts">
	/**
	 * What a page lists (its experiences, events, products…), each with its picture, at the top of
	 * the page's site text. A picture is changed here, by upload or from the media library, without
	 * going to the thing's own screen; that screen is a click away for everything else about it.
	 */
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import Upload from '@lucide/svelte/icons/upload';
	import Images from '@lucide/svelte/icons/images';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import ImageIcon from '@lucide/svelte/icons/image';
	import { Button } from '@nahu/admin-kit/components/ui/button/index.js';
	import { Badge } from '@nahu/admin-kit/components/ui/badge/index.js';
	import { RECORDS, recordHref, type RecordKind } from '#lib/site/siteRecords.ts';

	type Item = {
		id: number;
		slug: string;
		name: string;
		picture: string | null;
		standIn: string | null;
		onSite: boolean;
	};
	type Group = { kind: RecordKind; canChange: boolean; fixed: boolean; items: Item[] };
	type Picture = { name: string; alt: string; preview: string };

	let { groups, library, action }: { groups: Group[]; library: Picture[]; action: string } =
		$props();

	const PLURAL: Record<RecordKind, string> = {
		event: 'Events',
		experience: 'Experiences',
		product: 'Products',
		bundle: 'Bundles',
		quiz: 'Quizzes',
		post: 'Journal posts',
		page: 'Pages',
		scene: 'Tour rooms'
	};

	/** The one thing whose picture is being changed: `kind:id`. */
	let open = $state<string | null>(null);
	let saving = $state(false);
	let upload = $state<string | null>(null);
	let chosen = $state('');
	let fileInput = $state<HTMLInputElement>();

	const keyOf = (kind: RecordKind, id: number) => `${kind}:${id}`;

	function reset() {
		if (upload) URL.revokeObjectURL(upload);
		upload = null;
		chosen = '';
		if (fileInput) fileInput.value = '';
	}
	function toggle(key: string) {
		reset();
		open = open === key ? null : key;
	}
	function pickFile(e: Event & { currentTarget: HTMLInputElement }) {
		const file = e.currentTarget.files?.[0];
		if (upload) URL.revokeObjectURL(upload);
		upload = file ? URL.createObjectURL(file) : null;
		if (file) chosen = '';
	}
	function choose(name: string) {
		chosen = chosen === name ? '' : name;
		if (chosen) {
			if (upload) URL.revokeObjectURL(upload);
			upload = null;
			if (fileInput) fileInput.value = '';
		}
	}
	const preview = $derived(upload ?? library.find((p) => p.name === chosen)?.preview ?? null);

	$effect(() => () => {
		if (upload) URL.revokeObjectURL(upload);
	});

	const submit: SubmitFunction = () => {
		saving = true;
		return async ({ result, update }) => {
			await update({ reset: false });
			saving = false;
			if (result.type === 'success') {
				reset();
				open = null;
			}
		};
	};
</script>

{#each groups as g (g.kind)}
	{@const r = RECORDS[g.kind]}
	<section aria-labelledby="pics-{g.kind}" class="mb-6 rounded-lg border">
		<header
			class="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2"
		>
			<div class="min-w-0">
				<h3 id="pics-{g.kind}" class="flex items-center gap-2 text-sm font-semibold">
					<ImageIcon class="size-4" aria-hidden="true" />
					{PLURAL[g.kind]} on this page: their pictures
				</h3>
				<p class="text-xs text-muted-foreground">
					{#if g.fixed}
						360° photos: change them in {r.screen}.
					{:else if g.canChange}
						Change a picture right here. Everything else about each {r.what} is in {r.screen}.
					{:else}
						You can see these pictures, but changing them needs access to {r.screen}.
					{/if}
				</p>
			</div>
			<Button variant="outline" size="sm" href={r.list}>
				<ExternalLink class="size-4" />
				{r.screen}
			</Button>
		</header>

		<ul class="grid grid-cols-2 gap-3 p-3 sm:grid-cols-3 xl:grid-cols-4">
			{#each g.items as item (item.id)}
				{@const key = keyOf(g.kind, item.id)}
				{@const shown = item.picture ?? item.standIn}
				<li
					class={[
						'grid content-start gap-2 rounded-md border p-2',
						{ 'border-primary ring-1 ring-primary': open === key }
					]}
				>
					{#if shown}
						<img
							src={shown}
							alt=""
							loading="lazy"
							class={[
								'aspect-[4/3] w-full rounded bg-muted object-cover',
								{ 'opacity-60': !item.picture }
							]}
						/>
					{:else}
						<div
							class="grid aspect-[4/3] w-full place-items-center rounded border border-dashed bg-muted text-xs text-muted-foreground"
						>
							No picture
						</div>
					{/if}
					<div class="min-w-0">
						<p class="truncate text-sm font-medium" title={item.name}>{item.name}</p>
						<p class="flex flex-wrap gap-1 pt-1">
							{#if !item.picture && item.standIn}
								<Badge variant="outline">Stand-in picture</Badge>
							{:else if !item.picture}
								<Badge variant="outline">No picture</Badge>
							{/if}
							{#if !item.onSite}<Badge variant="secondary">Not on the website</Badge>{/if}
						</p>
					</div>
					<div class="flex flex-wrap gap-1">
						{#if g.canChange}
							<Button
								size="sm"
								variant={open === key ? 'default' : 'outline'}
								aria-expanded={open === key}
								aria-controls="pick-{key}"
								onclick={() => toggle(key)}
							>
								{item.picture ? 'Change picture' : 'Add picture'}
							</Button>
						{/if}
						<Button
							size="sm"
							variant="ghost"
							href={recordHref({ kind: g.kind, slug: item.slug })}
							title="Open this {r.what} in {r.screen}"
						>
							<ExternalLink class="size-4" /> Open
						</Button>
					</div>
				</li>

				{#if open === key}
					<li id="pick-{key}" class="col-span-full">
						<form
							method="POST"
							{action}
							enctype="multipart/form-data"
							class="grid gap-3 rounded-md border bg-muted/30 p-3"
							use:enhance={submit}
						>
							<input type="hidden" name="kind" value={g.kind} />
							<input type="hidden" name="id" value={item.id} />
							<p class="text-sm font-medium">New picture for “{item.name}”</p>
							<div class="flex flex-wrap items-start gap-4">
								{#if preview}
									<img
										src={preview}
										alt=""
										class="h-32 w-44 rounded-md border bg-muted object-cover"
									/>
								{:else}
									<div
										class="grid h-32 w-44 place-items-center rounded-md border border-dashed bg-muted text-center text-xs text-muted-foreground"
									>
										Upload one, or pick one from the media library below
									</div>
								{/if}
								<div class="flex flex-wrap items-center gap-2">
									<Button
										type="button"
										size="sm"
										variant="outline"
										onclick={() => fileInput?.click()}
									>
										<Upload class="size-4" /> Upload a picture
									</Button>
									<input
										bind:this={fileInput}
										type="file"
										name="file"
										accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
										class="sr-only"
										onchange={pickFile}
									/>
								</div>
							</div>

							{#if library.length}
								<fieldset class="grid gap-2">
									<legend class="mb-1 flex items-center gap-1 text-sm font-medium">
										<Images class="size-4" /> Media library
									</legend>
									<div
										class="grid max-h-60 grid-cols-4 gap-2 overflow-auto sm:grid-cols-6 lg:grid-cols-8"
									>
										{#each library as p (p.name)}
											<label
												class={[
													'cursor-pointer overflow-hidden rounded-md border-2',
													chosen === p.name
														? 'border-primary'
														: 'border-transparent hover:border-muted'
												]}
											>
												<input
													type="radio"
													name="library"
													value={p.name}
													checked={chosen === p.name}
													onclick={() => choose(p.name)}
													class="sr-only"
												/>
												<img
													src={p.preview}
													alt={p.alt || p.name}
													class="aspect-square w-full object-cover"
													loading="lazy"
												/>
											</label>
										{/each}
									</div>
								</fieldset>
							{/if}

							<div class="flex flex-wrap gap-2">
								<Button type="submit" size="sm" disabled={saving || !preview}>
									{saving ? 'Saving…' : 'Save picture'}
								</Button>
								{#if item.picture}
									<Button
										type="submit"
										size="sm"
										variant="outline"
										name="clear"
										value="1"
										disabled={saving}
									>
										{item.standIn ? 'Use the stand-in instead' : 'Take the picture off'}
									</Button>
								{/if}
								<Button type="button" size="sm" variant="ghost" onclick={() => toggle(key)}>
									Cancel
								</Button>
							</div>
						</form>
					</li>
				{/if}
			{/each}
		</ul>
	</section>
{/each}
