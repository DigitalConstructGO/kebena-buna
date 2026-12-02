<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import LookupPage from '@nahu/admin-kit/components/lookup/LookupPage.svelte';
	import PageHeader from '@nahu/admin-kit/components/PageHeader.svelte';
	import { Button } from '@nahu/admin-kit/components/ui/button/index.js';
	import { quizLevelEditSchema, quizLevelSchema } from '#lib/schemas/quiz.ts';

	let { data } = $props();
</script>

<PageHeader
	title="Quiz levels"
	description="How quizzes are grouped on the site, easiest first: Beginner, Enthusiast, Expert. A level switched off hides its quizzes."
>
	{#snippet actions()}
		<Button href="/dashboard/content/quizzes" variant="outline">
			<ArrowLeft class="size-4" /> Quizzes
		</Button>
	{/snippet}
</PageHeader>

<LookupPage
	{data}
	tabTitle={false}
	schemas={{ add: quizLevelSchema, edit: quizLevelEditSchema }}
	config={{
		entity: 'Quiz level',
		plural: 'Quiz levels',
		fields: [
			{ name: 'nameEn', label: 'Name (English)', type: 'text' },
			{ name: 'nameAm', label: 'Name (Amharic)', type: 'text', required: false },
			{
				name: 'nameOm',
				label: 'Name (Afaan Oromo)',
				type: 'text',
				required: false,
				inTable: false
			},
			{ name: 'nameAr', label: 'Name (Arabic)', type: 'text', required: false, inTable: false },
			{ name: 'nameIt', label: 'Name (Italian)', type: 'text', required: false, inTable: false },
			{ name: 'nameFr', label: 'Name (French)', type: 'text', required: false, inTable: false },
			{
				name: 'descriptionEn',
				label: 'Description (English)',
				type: 'textarea',
				required: false,
				rows: 3
			},
			{
				name: 'descriptionAm',
				label: 'Description (Amharic)',
				type: 'textarea',
				required: false,
				rows: 3,
				inTable: false
			},
			{
				name: 'descriptionOm',
				label: 'Description (Afaan Oromo)',
				type: 'textarea',
				required: false,
				rows: 3,
				inTable: false
			},
			{
				name: 'descriptionAr',
				label: 'Description (Arabic)',
				type: 'textarea',
				required: false,
				rows: 3,
				inTable: false
			},
			{
				name: 'descriptionIt',
				label: 'Description (Italian)',
				type: 'textarea',
				required: false,
				rows: 3,
				inTable: false
			},
			{
				name: 'descriptionFr',
				label: 'Description (French)',
				type: 'textarea',
				required: false,
				rows: 3,
				inTable: false
			},
			{ name: 'sortOrder', label: 'Order', type: 'number' },
			{ name: 'status', label: 'Shown', type: 'boolean' }
		]
	}}
/>
