<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import InputComp from '@nahu/admin-kit/formComponents/InputComp.svelte';
	import LanguageTabs from '#lib/components/LanguageTabs.svelte';
	import { ORDER_ITEM_TYPES } from '#lib/constants.ts';
	import { choicesOf } from '#lib/format.ts';

	type Store = ComponentProps<typeof InputComp>['form'];
	/** A quiz's fields, shared by the add dialog and the edit dialog. */
	let {
		form,
		errors,
		values,
		levels,
		image = ''
	}: {
		form: Store;
		errors: Store;
		/** The form's current values, to show only the settings that apply. */
		values: Record<string, unknown>;
		levels: { value: number; name: string }[];
		/** The stored picture, shown while editing. */
		image?: string;
	} = $props();

	const kinds = [
		{ value: '', name: 'No code for this site' },
		{ value: 'percent', name: 'Percent off' },
		{ value: 'fixed', name: 'Birr off' }
	];
</script>

<!-- In a grid: the dialog scrolls sideways, so the tab row and long text would widen it -->
<div class="grid grid-cols-1">
	<LanguageTabs {form} {errors} fields={['title', 'intro', 'rewardText']}>
		{#snippet children({ lang, suffix, language })}
			<InputComp
				label="Title ({language})"
				name="title{suffix}"
				{form}
				{errors}
				required={lang === 'en'}
			/>
			<InputComp
				label="Introduction ({language})"
				name="intro{suffix}"
				type="textarea"
				rows={3}
				description="Shown before the visitor starts."
				{form}
				{errors}
			/>
			<InputComp
				label="Reward in words ({language})"
				name="rewardText{suffix}"
				type="textarea"
				rows={2}
				description="Optional. Shown to winners and in their email, e.g. “A macchiato on us at the café”."
				{form}
				{errors}
			/>
		{/snippet}
	</LanguageTabs>
</div>

<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
	<InputComp label="Level" name="levelId" type="select" items={levels} {form} {errors} required />
	<InputComp
		label="Address"
		name="slug"
		description="The page is /quiz/this-address"
		{form}
		{errors}
		required
	/>
	<InputComp
		label="Pass mark (%)"
		name="passPercent"
		type="number"
		min="1"
		max="100"
		description="The share of the points needed to pass and earn the certificate."
		{form}
		{errors}
		required
	/>
	<InputComp
		label="Questions per attempt"
		name="questionCount"
		type="number"
		min="1"
		description="Drawn at random from those switched on. Empty: ask them all."
		{form}
		{errors}
	/>
	<InputComp
		label="Time limit (minutes)"
		name="timeLimitMinutes"
		type="number"
		min="1"
		description="Empty: no clock."
		{form}
		{errors}
	/>
	<InputComp
		label="Wait before retrying (minutes)"
		name="retryWaitMinutes"
		type="number"
		min="0"
		description="After a failed attempt. 0: straight away."
		{form}
		{errors}
	/>
	<InputComp
		label="Attempts"
		name="unlimitedAttempts"
		type="checkboxSingle"
		placeholder="Unlimited attempts"
		{form}
		{errors}
	/>
	{#if !values.unlimitedAttempts}
		<InputComp
			label="Attempts per person"
			name="maxAttempts"
			type="number"
			min="1"
			description="Counted per browser: visitors fill nothing in to start, and give a name and email only after passing."
			{form}
			{errors}
			required
		/>
	{/if}
	<InputComp
		label="Order"
		name="shuffle"
		type="checkboxSingle"
		placeholder="Shuffle questions and answers for each attempt"
		{form}
		{errors}
	/>
	<InputComp
		label="After a pass"
		name="showAnswersOnPass"
		type="checkboxSingle"
		placeholder="Show the right answers and explanations"
		description="A fail only ever shows the score, so answers cannot be found by guessing."
		{form}
		{errors}
	/>
	<InputComp label="Order on the page" name="sortOrder" type="number" min="0" {form} {errors} />
	<InputComp
		label="Picture"
		name="image"
		type="file"
		accept="image/*"
		image={image || undefined}
		{form}
		{errors}
	/>
</div>

<div class="grid grid-cols-1 gap-4 rounded-md border p-4 sm:grid-cols-2">
	<div class="col-span-full">
		<p class="text-sm font-medium">Reward for passing</p>
		<p class="text-xs text-muted-foreground">
			Any mix of: the words above, the café's own code, and a single-use code for this site made for
			each winner. One reward per person per quiz.
		</p>
	</div>
	<InputComp
		label="Café code"
		name="cafeCode"
		description="A code from the café's own system, shown to winners as typed."
		{form}
		{errors}
	/>
	<InputComp
		label="Code for this site"
		name="rewardKind"
		type="select"
		items={kinds}
		description="A free ticket is 100% off Tickets, with “most it takes off” set to one ticket's price."
		{form}
		{errors}
	/>
	{#if values.rewardKind}
		<InputComp
			label="Value"
			name="rewardValue"
			type="number"
			step="0.01"
			description="Percent, or birr off"
			{form}
			{errors}
			required
		/>
		<InputComp
			label="Most it takes off (ETB)"
			name="rewardMaxAmount"
			type="number"
			step="0.01"
			{form}
			{errors}
		/>
		<InputComp
			label="Minimum order (ETB)"
			name="rewardMinOrder"
			type="number"
			step="0.01"
			{form}
			{errors}
		/>
		<InputComp
			label="Good for (days)"
			name="rewardValidDays"
			type="number"
			min="1"
			description="Empty: no end date."
			{form}
			{errors}
		/>
		<div class="col-span-full">
			<InputComp
				label="Applies to"
				name="rewardAppliesTo"
				type="checkbox"
				items={choicesOf(ORDER_ITEM_TYPES)}
				description="None ticked: everything. Tickets for a visit, Booking for an experience package."
				{form}
				{errors}
			/>
		</div>
	{/if}
</div>

<InputComp
	label="Active"
	name="isActive"
	type="checkboxSingle"
	placeholder="Open on the website"
	{form}
	{errors}
/>
