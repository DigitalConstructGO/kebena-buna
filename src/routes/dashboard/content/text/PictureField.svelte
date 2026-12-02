<script lang="ts">
	/**
	 * A picture inside a thing's form (`BlockCard`): what shows now, and a new one to put in its
	 * place, uploaded or picked from the media library. Saved with the rest of the form; going back
	 * to the original is a button of its own.
	 */
	import Upload from '@lucide/svelte/icons/upload';
	import Images from '@lucide/svelte/icons/images';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import { Button } from '@nahu/admin-kit/components/ui/button/index.js';

	type Picture = { name: string; alt: string; preview: string };

	let {
		key,
		label,
		current,
		original,
		changed,
		library,
		resetAction
	}: {
		key: string;
		label: string;
		current: string;
		original: string;
		changed: boolean;
		library: Picture[];
		resetAction: string;
	} = $props();

	let upload = $state<string | null>(null);
	let chosen = $state('');
	let showLibrary = $state(false);
	let fileInput = $state<HTMLInputElement>();

	const shown = $derived(upload ?? library.find((p) => p.name === chosen)?.preview ?? current);
	const pending = $derived(Boolean(upload || chosen));

	function pickFile(e: Event & { currentTarget: HTMLInputElement }) {
		const file = e.currentTarget.files?.[0];
		if (upload) URL.revokeObjectURL(upload);
		upload = file ? URL.createObjectURL(file) : null;
		if (file) chosen = '';
	}
	function choose(name: string) {
		chosen = chosen === name ? '' : name;
		if (chosen) clearFile();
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

<div class="grid content-start gap-2">
	<span class="text-sm font-medium">{label}</span>
	{#if shown}
		<img
			src={shown}
			alt=""
			loading="lazy"
			class={[
				'aspect-[4/3] w-full max-w-64 rounded-md border bg-muted object-cover',
				{ 'ring-2 ring-primary': pending }
			]}
		/>
	{:else}
		<div
			class="grid aspect-[4/3] w-full max-w-64 place-items-center rounded-md border border-dashed bg-muted p-2 text-center text-xs text-muted-foreground"
		>
			No picture yet. Optional: nothing shows until it has one.
		</div>
	{/if}
	<span class="text-xs text-muted-foreground">
		{pending
			? 'New picture: saved with the form'
			: changed
				? 'Changed picture'
				: current
					? 'Original picture'
					: 'Empty'}
	</span>

	<div class="flex flex-wrap gap-1">
		<Button type="button" size="sm" variant="outline" onclick={() => fileInput?.click()}>
			<Upload class="size-4" /> Upload
		</Button>
		<input
			bind:this={fileInput}
			type="file"
			name="file:{key}"
			accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
			class="sr-only"
			onchange={pickFile}
		/>
		{#if library.length}
			<Button
				type="button"
				size="sm"
				variant="outline"
				aria-expanded={showLibrary}
				onclick={() => (showLibrary = !showLibrary)}
			>
				<Images class="size-4" /> Library
			</Button>
		{/if}
		{#if pending}
			<Button
				type="button"
				size="sm"
				variant="ghost"
				onclick={() => {
					clearFile();
					chosen = '';
				}}
			>
				Undo
			</Button>
		{:else if changed}
			<Button
				type="submit"
				size="sm"
				variant="ghost"
				formaction={resetAction}
				name="key"
				value={key}
				title={original ? 'Show the original picture again' : 'Take the picture off'}
			>
				<RotateCcw class="size-4" />
				{original ? 'Original' : 'Remove'}
			</Button>
		{/if}
	</div>

	{#if showLibrary}
		<fieldset class="grid max-h-56 grid-cols-4 gap-1 overflow-auto rounded-md border p-1">
			<legend class="sr-only">Media library</legend>
			{#each library as p (p.name)}
				<label
					class={[
						'cursor-pointer overflow-hidden rounded border-2',
						chosen === p.name ? 'border-primary' : 'border-transparent hover:border-muted'
					]}
				>
					<input
						type="radio"
						name="library:{key}"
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
		</fieldset>
	{/if}
</div>
