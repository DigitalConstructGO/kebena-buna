<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import type { ColumnDef } from '@tanstack/table-core';
	import PageHeader from '@nahu/admin-kit/components/PageHeader.svelte';
	import DataTable from '@nahu/admin-kit/components/Table/data-table.svelte';
	import { Button } from '@nahu/admin-kit/components/ui/button/index.js';
	import { dateTime, flag, link, sortable, status } from '#lib/cells.ts';
	import { languageName } from '#lib/format.ts';

	let { data } = $props();
	type Row = (typeof data.rows)[number];

	const columns: ColumnDef<Row>[] = [
		{
			id: 'started',
			accessorKey: 'startedAt',
			header: sortable('Started'),
			cell: ({ row }) => dateTime(row.original.startedAt)
		},
		{
			id: 'name',
			accessorKey: 'name',
			header: sortable('Name'),
			cell: ({ row }) => row.original.name ?? '—'
		},
		{
			id: 'email',
			accessorKey: 'email',
			header: 'Email',
			meta: { class: 'hidden md:table-cell' },
			cell: ({ row }) => row.original.email ?? '—'
		},
		{
			id: 'quiz',
			header: 'Quiz',
			cell: ({ row }) => link('quiz', row.original.quizId, row.original.quiz)
		},
		{
			id: 'language',
			header: 'Language',
			meta: { class: 'hidden xl:table-cell' },
			cell: ({ row }) => languageName(row.original.locale)
		},
		{
			id: 'score',
			accessorKey: 'percent',
			header: sortable('Score'),
			meta: { align: 'right' },
			cell: ({ row }) =>
				row.original.submittedAt
					? `${Math.round(Number(row.original.percent))}% (${Number(row.original.score)} / ${Number(row.original.maxScore)})`
					: '—'
		},
		{
			id: 'result',
			header: 'Result',
			cell: ({ row }) =>
				!row.original.submittedAt
					? status('pending', 'Not sent')
					: row.original.passed
						? flag(true, 'Passed')
						: status('failed', 'Failed')
		},
		{
			id: 'certificate',
			header: 'Certificate',
			meta: { class: 'hidden lg:table-cell' },
			cell: ({ row }) => row.original.certificate ?? '—'
		}
	];
</script>

<PageHeader
	title="Quiz attempts"
	description="Every attempt, newest first. Retries are counted per browser; name and email are given only after a pass."
>
	{#snippet actions()}
		<Button href="/dashboard/content/quizzes" variant="outline">
			<ArrowLeft class="size-4" /> Quizzes
		</Button>
		{#if data.filtered}
			<Button href="/dashboard/content/quizzes/attempts" variant="outline">All quizzes</Button>
		{/if}
	{/snippet}
</PageHeader>

<DataTable {columns} data={data.rows} fileName="Quiz attempts" />
