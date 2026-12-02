<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import type { ColumnDef } from '@tanstack/table-core';
	import PageHeader from '@nahu/admin-kit/components/PageHeader.svelte';
	import DataTable from '@nahu/admin-kit/components/Table/data-table.svelte';
	import FormDialog from '@nahu/admin-kit/formComponents/FormDialog.svelte';
	import { Button } from '@nahu/admin-kit/components/ui/button/index.js';
	import { flag, link, sortable } from '#lib/cells.ts';
	import { useLinks } from '#lib/links.ts';
	import { quizSchema } from '#lib/schemas/quiz.ts';
	import QuizFields from './QuizFields.svelte';

	let { data } = $props();
	type Row = (typeof data.rows)[number];
	const href = useLinks();

	const columns: ColumnDef<Row>[] = [
		{
			id: 'title',
			accessorKey: 'title',
			header: sortable('Quiz'),
			cell: ({ row }) => link('quiz', row.original.id, row.original.title)
		},
		{ id: 'level', accessorKey: 'level', header: sortable('Level') },
		{
			id: 'questions',
			accessorKey: 'questions',
			header: sortable('Questions'),
			meta: { align: 'right' }
		},
		{
			id: 'pass',
			header: 'Pass mark',
			meta: { align: 'right', class: 'hidden md:table-cell' },
			cell: ({ row }) => `${row.original.passPercent}%`
		},
		{
			id: 'tries',
			header: 'Attempts',
			meta: { class: 'hidden md:table-cell' },
			cell: ({ row }) =>
				row.original.maxAttempts == null ? 'Unlimited' : `${row.original.maxAttempts} each`
		},
		{
			id: 'clock',
			header: 'Time limit',
			meta: { class: 'hidden lg:table-cell' },
			cell: ({ row }) =>
				row.original.timeLimitMinutes ? `${row.original.timeLimitMinutes} min` : 'None'
		},
		{
			id: 'reward',
			header: 'Reward',
			meta: { class: 'hidden lg:table-cell' },
			cell: ({ row }) => (row.original.hasReward ? 'Yes' : '—')
		},
		{
			id: 'sent',
			accessorKey: 'sent',
			header: sortable('Taken'),
			meta: { align: 'right' }
		},
		{
			id: 'passed',
			accessorKey: 'passed',
			header: sortable('Passed'),
			meta: { align: 'right' },
			cell: ({ row }) =>
				row.original.sent
					? `${row.original.passed} (${Math.round((row.original.passed * 100) / row.original.sent)}%)`
					: '0'
		},
		{
			id: 'state',
			header: 'Status',
			cell: ({ row }) =>
				row.original.questions
					? flag(row.original.isActive, 'Open')
					: flag(false, '', 'No questions')
		}
	];
</script>

<PageHeader
	title="Quizzes"
	description="Coffee-knowledge quizzes for visitors. A pass earns a certificate by email, checkable by its QR code, and the reward you set."
>
	{#snippet actions()}
		<Button href="/dashboard/content/quizzes/levels" variant="outline">Levels</Button>
		<Button href="/dashboard/content/quizzes/attempts" variant="outline">Attempts</Button>
		<Button href="/dashboard/content/quizzes/certificates" variant="outline">Certificates</Button>
		<FormDialog
			title="New quiz"
			triggerLabel="New quiz"
			triggerVariant="default"
			triggerIcon={Plus}
			submitIcon={Plus}
			action="?/add"
			data={data.addForm}
			schema={quizSchema}
			multipart
			resetOnSuccess
		>
			{#snippet fields({ form, errors, values })}
				<QuizFields {form} {errors} {values} levels={data.levels} />
			{/snippet}
		</FormDialog>
	{/snippet}
</PageHeader>

<DataTable rowHref={(row) => href('quiz', row.id)} {columns} data={data.rows} fileName="Quizzes" />
