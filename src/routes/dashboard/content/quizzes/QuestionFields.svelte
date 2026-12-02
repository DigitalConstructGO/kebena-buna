<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import InputComp from '@nahu/admin-kit/formComponents/InputComp.svelte';
	import LanguageTabs from '#lib/components/LanguageTabs.svelte';
	import { QUIZ_OPTION_SLOTS } from '#lib/constants.ts';

	type Store = ComponentProps<typeof InputComp>['form'];
	/** A question's fields and its answers A–F, shared by the add dialog and the edit dialog. */
	let {
		form,
		errors,
		values,
		image = ''
	}: {
		form: Store;
		errors: Store;
		values: Record<string, unknown>;
		image?: string;
	} = $props();

	const types = [
		{ value: 'single', name: 'One right answer' },
		{ value: 'multiple', name: 'Several right answers' },
		{ value: 'true_false', name: 'True or false' }
	];
	const isTrueFalse = $derived(values.type === 'true_false');
	const english = (slot: string) => {
		const v = values[`option${slot}En`];
		return typeof v === 'string' ? v.trim() : '';
	};
	/** The answers to tick as right: the ones written so far, or true and false. */
	const choices = $derived(
		isTrueFalse
			? [
					{ value: 'A', name: 'True' },
					{ value: 'B', name: 'False' }
				]
			: QUIZ_OPTION_SLOTS.filter((s) => english(s)).map((s) => ({
					value: s,
					name: `${s}. ${english(s)}`
				}))
	);
	const textFields = $derived([
		'prompt',
		'explanation',
		...(isTrueFalse ? [] : QUIZ_OPTION_SLOTS.map((s) => `option${s}`))
	]);
</script>

<div class="grid grid-cols-2 gap-4">
	<div class="col-span-2">
		<InputComp label="Kind" name="type" type="select" items={types} {form} {errors} required />
	</div>
	<InputComp label="Points" name="points" type="number" min="1" {form} {errors} required />
	<InputComp label="Order" name="sortOrder" type="number" min="0" {form} {errors} />
</div>

<!-- In a grid: the dialog scrolls sideways, so the tab row and long text would widen it -->
<div class="grid grid-cols-1">
	<LanguageTabs {form} {errors} fields={textFields}>
		{#snippet children({ lang, suffix, language })}
			<InputComp
				label="Question ({language})"
				name="prompt{suffix}"
				type="textarea"
				rows={2}
				{form}
				{errors}
				required={lang === 'en'}
			/>
			{#if !isTrueFalse}
				<div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
					{#each QUIZ_OPTION_SLOTS as slot (slot)}
						<InputComp
							label="Answer {slot} ({language})"
							name="option{slot}{suffix}"
							{form}
							{errors}
						/>
					{/each}
				</div>
				{#if lang === 'en'}
					<p class="text-xs text-muted-foreground">
						Fill two to six answers; empty ones are left out. Other languages fall back to English.
					</p>
				{/if}
			{/if}
			<InputComp
				label="Why ({language})"
				name="explanation{suffix}"
				type="textarea"
				rows={2}
				description="Optional. Shown with the right answer after a pass."
				{form}
				{errors}
			/>
		{/snippet}
	</LanguageTabs>
</div>

<InputComp
	label={isTrueFalse ? 'The statement is' : 'Right answers'}
	name="correct"
	type="checkbox"
	items={choices}
	selectAll={false}
	description={values.type === 'multiple'
		? 'Tick every right answer.'
		: 'Tick exactly one. Write the answers in English first.'}
	{form}
	{errors}
/>
{#if values.type === 'multiple'}
	<InputComp
		label="Marking"
		name="partialCredit"
		type="checkboxSingle"
		placeholder="Partial credit: each right pick earns its share, each wrong pick takes one back"
		description="Off: the points only for exactly the right answers."
		{form}
		{errors}
	/>
{/if}
<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
	<InputComp
		label="Picture"
		name="image"
		type="file"
		accept="image/*"
		image={image || undefined}
		{form}
		{errors}
	/>
	<InputComp
		label="Active"
		name="isActive"
		type="checkboxSingle"
		placeholder="Asked in the quiz"
		{form}
		{errors}
	/>
</div>
