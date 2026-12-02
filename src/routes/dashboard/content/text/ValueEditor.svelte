<script lang="ts">
	/**
	 * One box for a line that is not wording: a picture, a number, a link, a date. The same value
	 * serves every language. A picture can be uploaded, chosen from the media library, or given by
	 * its address; the choice shows before it is saved.
	 */
	import { enhance } from '$app/forms';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Upload from '@lucide/svelte/icons/upload';
	import Images from '@lucide/svelte/icons/images';
	import { Button } from '@nahu/admin-kit/components/ui/button/index.js';
	import { Input } from '@nahu/admin-kit/components/ui/input/index.js';
	import type { ValueKind } from '#lib/content/values.ts';

	type Picture = { name: string; alt: string; preview: string };

	let {
		entry,
		library,
		saveAction,
		resetAction,
		onclose
	}: {
		entry: {
			key: string;
			kind: ValueKind;
			hint: string;
			written: { en: string };
			edit: Record<string, string>;
		};
		library: Picture[];
		saveAction: string;
		resetAction: string;
		onclose: () => void;
	} = $props();

	const current = $derived(entry.edit.en || entry.written.en);
	const changed = $derived(Boolean(entry.edit.en));
	const picture = $derived(entry.kind === 'picture');
	/** A slot for one more picture: it ships empty and is only shown once it is given one. */
	const slot = $derived(picture && !entry.written.en);

	let saving = $state(false);
	/** What the picture will be: an upload's preview, a library pick, or a typed address. */
	let upload = $state<string | null>(null);
	let chosen = $state('');
	let address = $state('');
	let showLibrary = $state(false);
	let fileInput = $state<HTMLInputElement>();

	const shown = $derived(
		upload ?? library.find((p) => p.name === chosen)?.preview ?? (address.trim() || current)
	);
	const pending = $derived(Boolean(upload || chosen || address.trim()));

	function pickFile(e: Event & { currentTarget: HTMLInputElement }) {
		const file = e.currentTarget.files?.[0];
		if (upload) URL.revokeObjectURL(upload);
		upload = file ? URL.createObjectURL(file) : null;
		if (file) {
			chosen = '';
			address = '';
		}
	}
	function choose(name: string) {
		chosen = chosen === name ? '' : name;
		if (chosen) clearFile();
		address = '';
	}
	function clearFile() {
		if (upload) URL.revokeObjectURL(upload);
		upload = null;
		if (fileInput) fileInput.value = '';
	}

	$effect(() => () => {
		if (upload) URL.revokeObjectURL(upload);
	});
</script>

<form
	method="POST"
	action={saveAction}
	enctype="multipart/form-data"
	class="mt-3 grid gap-3"
	use:enhance={() => {
		saving = true;
		return async ({ result, update }) => {
			await update({ reset: false });
			saving = false;
			if (result.type === 'success') onclose();
		};
	}}
>
	<input type="hidden" name="key" value={entry.key} />
	<p class="text-xs text-muted-foreground">
		{entry.hint} The same in every language.{#if slot}
			Optional: until it has a picture, nothing shows in its place.{/if}
	</p>

	{#if picture}
		<div class="flex flex-wrap items-start gap-4">
			<figure class="grid gap-1">
				{#if shown}
					<img
						src={shown}
						alt=""
						class="h-40 w-56 rounded-md border bg-muted object-cover"
						loading="lazy"
					/>
				{:else}
					<div
						class="grid h-40 w-56 place-items-center rounded-md border border-dashed bg-muted text-xs text-muted-foreground"
					>
						No picture yet
					</div>
				{/if}
				<figcaption class="text-xs text-muted-foreground">
					{pending
						? 'New picture, not saved yet'
						: changed
							? 'Changed picture'
							: slot
								? 'Empty, not shown on the website'
								: 'Original picture'}
				</figcaption>
			</figure>
			{#if (changed || pending) && !slot}
				<figure class="grid gap-1">
					<img
						src={entry.written.en}
						alt=""
						class="h-24 w-32 rounded-md border bg-muted object-cover opacity-80"
						loading="lazy"
					/>
					<figcaption class="text-xs text-muted-foreground">The original</figcaption>
				</figure>
			{/if}
		</div>

		<div class="flex flex-wrap items-center gap-2">
			<Button type="button" size="sm" variant="outline" onclick={() => fileInput?.click()}>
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
			<Button
				type="button"
				size="sm"
				variant="outline"
				aria-expanded={showLibrary}
				onclick={() => (showLibrary = !showLibrary)}
				disabled={!library.length}
				title={library.length ? undefined : 'The media library has no pictures yet'}
			>
				<Images class="size-4" /> Choose from the media library
			</Button>
			{#if pending}
				<Button
					type="button"
					size="sm"
					variant="ghost"
					onclick={() => {
						clearFile();
						chosen = '';
						address = '';
					}}
				>
					Undo choice
				</Button>
			{/if}
		</div>

		{#if showLibrary}
			<fieldset class="grid gap-2">
				<legend class="mb-1 text-sm font-medium">Media library</legend>
				<div class="grid max-h-72 grid-cols-3 gap-2 overflow-auto sm:grid-cols-5 lg:grid-cols-6">
					{#each library as p (p.name)}
						<label
							class={[
								'cursor-pointer overflow-hidden rounded-md border-2',
								chosen === p.name ? 'border-primary' : 'border-transparent hover:border-muted'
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

		<details class="text-sm" open={Boolean(address)}>
			<summary class="cursor-pointer text-muted-foreground">Or use a picture’s address</summary>
			<Input
				name="value"
				class="mt-2"
				placeholder={current}
				bind:value={address}
				oninput={() => {
					clearFile();
					chosen = '';
				}}
				aria-label="Picture address"
			/>
		</details>
	{:else}
		<Input
			name="value"
			value={current}
			aria-label="Value"
			inputmode={entry.kind === 'number' ? 'decimal' : undefined}
			type={entry.kind === 'email' ? 'email' : entry.kind === 'date' ? 'date' : 'text'}
		/>
		{#if changed}
			<span class="text-xs text-muted-foreground">Original: {entry.written.en}</span>
		{/if}
	{/if}

	<div class="flex flex-wrap gap-2">
		<Button type="submit" size="sm" disabled={saving || (picture && !pending)}>
			{saving ? 'Saving…' : 'Save'}
		</Button>
		{#if changed}
			<Button type="submit" size="sm" variant="outline" formaction={resetAction}>
				<RotateCcw class="size-4" />
				{slot ? 'Take the picture off' : 'Back to the original'}
			</Button>
		{/if}
		<Button type="button" size="sm" variant="ghost" onclick={onclose}>Cancel</Button>
	</div>
</form>
