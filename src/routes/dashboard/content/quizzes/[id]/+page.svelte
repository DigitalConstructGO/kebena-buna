<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import type { ColumnDef } from '@tanstack/table-core';
	import PageHeader from '@nahu/admin-kit/components/PageHeader.svelte';
	import PageSection from '@nahu/admin-kit/components/PageSection.svelte';
	import SingleTable from '@nahu/admin-kit/components/SingleTable.svelte';
	import Statuses from '@nahu/admin-kit/components/Table/statuses.svelte';
	import ConfirmAction from '@nahu/admin-kit/components/ConfirmAction.svelte';
	import RowButton from '@nahu/admin-kit/components/RowButton.svelte';
	import Empty from '@nahu/admin-kit/components/Empty.svelte';
	import DataTable from '@nahu/admin-kit/components/Table/data-table.svelte';
	import FormDialog from '@nahu/admin-kit/formComponents/FormDialog.svelte';
	import InputComp from '@nahu/admin-kit/formComponents/InputComp.svelte';
	import { renderComponent } from '@nahu/admin-kit/components/ui/data-table/index.js';
	import { Button } from '@nahu/admin-kit/components/ui/button/index.js';
	import { dateTime, flag as flagCell, status } from '#lib/cells.ts';
	import { flag } from '#lib/status.ts';
	import { humanize, tr } from '#lib/format.ts';
	import { stampRows, useLinks } from '#lib/links.ts';
	import { questionEditSchema, questionSchema, quizEditSchema } from '#lib/schemas/quiz.ts';
	import QuizFields from '../QuizFields.svelte';
	import QuestionFields from '../QuestionFields.svelte';

	let { data } = $props();
	const q = $derived(data.quiz);
	const href = useLinks();

	type Question = (typeof data.questions)[number];
	type Attempt = (typeof data.recent)[number];
	let editing = $state<Question | null>(null);
	let editOpen = $state(false);

	const asked = $derived(data.questions.filter((x) => x.isActive).length);
	const totalPoints = $derived(
		data.questions.filter((x) => x.isActive).reduce((sum, x) => sum + x.points, 0)
	);
	const reward = $derived(
		[
			tr(q.rewardText) && `“${tr(q.rewardText)}”`,
			q.cafeCode && `Café code ${q.cafeCode}`,
			q.rewardKind &&
				`${q.rewardKind === 'percent' ? `${Number(q.rewardValue)}%` : `ETB ${Number(q.rewardValue)}`} off${
					q.rewardAppliesTo?.length ? ` ${q.rewardAppliesTo.map(humanize).join(', ')}` : ''
				}${q.rewardValidDays ? `, for ${q.rewardValidDays} days` : ''} (own code per winner)`
		]
			.filter(Boolean)
			.join(' · ') || 'None'
	);

	const columns: ColumnDef<Question>[] = [
		{ id: 'order', header: '#', cell: ({ row }) => row.original.sortOrder },
		{ id: 'prompt', header: 'Question', cell: ({ row }) => row.original.promptText },
		{
			id: 'type',
			header: 'Kind',
			meta: { class: 'hidden md:table-cell' },
			cell: ({ row }) =>
				row.original.type === 'true_false'
					? 'True or false'
					: row.original.type === 'multiple'
						? `Several${row.original.partialCredit ? ', partial credit' : ''}`
						: 'One answer'
		},
		{
			id: 'answers',
			header: 'Right',
			meta: { class: 'hidden md:table-cell' },
			cell: ({ row }) =>
				row.original.type === 'true_false'
					? row.original.correct[0] === 'A'
						? 'True'
						: 'False'
					: `${row.original.correct.join(', ')} of ${row.original.answers}`
		},
		{
			id: 'points',
			header: 'Points',
			meta: { align: 'right' },
			cell: ({ row }) => row.original.points
		},
		{ id: 'active', header: 'Status', cell: ({ row }) => flagCell(row.original.isActive) },
		{
			id: 'edit',
			header: '',
			cell: ({ row }) =>
				renderComponent(RowButton, {
					label: 'Edit',
					onclick: () => {
						editing = row.original;
						editOpen = true;
					}
				})
		},
		{
			id: 'delete',
			header: '',
			cell: ({ row }) =>
				renderComponent(ConfirmAction, {
					action: '?/deleteQuestion',
					fields: { id: row.original.id },
					label: 'Remove',
					variant: 'ghost',
					title: 'Remove this question?',
					description: 'It is no longer asked. Past results keep their marks.'
				})
		}
	];

	const attemptColumns: ColumnDef<Attempt>[] = [
		{ id: 'name', header: 'Name', cell: ({ row }) => row.original.name ?? '—' },
		{
			id: 'email',
			header: 'Email',
			meta: { class: 'hidden md:table-cell' },
			cell: ({ row }) => row.original.email ?? '—'
		},
		{ id: 'started', header: 'Started', cell: ({ row }) => dateTime(row.original.startedAt) },
		{
			id: 'score',
			header: 'Score',
			meta: { align: 'right' },
			cell: ({ row }) =>
				row.original.submittedAt ? `${Math.round(Number(row.original.percent))}%` : '—'
		},
		{
			id: 'result',
			header: 'Result',
			cell: ({ row }) =>
				!row.original.submittedAt
					? status('pending', 'Not sent')
					: row.original.passed
						? flagCell(true, 'Passed')
						: status('failed', 'Failed')
		}
	];
</script>

<PageHeader title={q.titleText} eyebrow="Quiz" description={q.level}>
	{#snippet badges()}
		<Statuses {...flag(q.isActive, 'Open', 'Closed')} />
	{/snippet}
	{#snippet actions()}
		<Button href="/dashboard/content/quizzes" variant="outline">
			<ArrowLeft class="size-4" /> Quizzes
		</Button>
		<Button href="/quiz/{q.slug}" target="_blank" variant="outline">
			<ExternalLink class="size-4" /> View on site
		</Button>
		<FormDialog
			title="Edit {q.titleText}"
			action="?/edit"
			data={data.editForm}
			schema={quizEditSchema}
			multipart
		>
			{#snippet fields({ form, errors, values })}
				<InputComp type="hidden" name="id" {form} {errors} />
				<QuizFields {form} {errors} {values} levels={data.levels} image={q.image ?? ''} />
			{/snippet}
		</FormDialog>
		<ConfirmAction
			action="?/delete"
			label="Delete"
			icon={Trash2}
			variant="destructive"
			title="Delete this quiz?"
			description="It leaves the website. Its attempts and certificates are kept, and certificates still check as valid."
		/>
	{/snippet}
</PageHeader>

<div class="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[22rem_minmax(0,1fr)]">
	<div class="flex flex-col gap-6">
		<PageSection title="Rules">
			<SingleTable
				singleTable={[
					{ name: 'Address', value: `/quiz/${q.slug}` },
					{ name: 'Pass mark', value: `${q.passPercent}%` },
					{
						name: 'Questions',
						value: q.questionCount
							? `${Math.min(q.questionCount, asked)} drawn from ${asked}`
							: `All ${asked} (${totalPoints} points)`
					},
					{
						name: 'Time limit',
						value: q.timeLimitMinutes ? `${q.timeLimitMinutes} minutes` : 'None'
					},
					{
						name: 'Attempts',
						value: q.maxAttempts == null ? 'Unlimited' : `${q.maxAttempts} per visitor`
					},
					{
						name: 'Retry after a fail',
						value: q.retryWaitMinutes ? `${q.retryWaitMinutes} minutes` : 'Straight away'
					},
					{ name: 'Shuffled', value: q.shuffle ? 'Yes' : 'No' },
					{ name: 'Answers after a pass', value: q.showAnswersOnPass ? 'Shown' : 'Hidden' },
					{ name: 'Reward', value: reward, long: 60 },
					...stampRows(data.stamps, href)
				]}
			/>
		</PageSection>
		<PageSection title="Results">
			<SingleTable
				singleTable={[
					{ name: 'Started', value: data.stats.started },
					{ name: 'Sent', value: data.stats.sent },
					{
						name: 'Passed',
						value: data.stats.sent
							? `${data.stats.passed} (${Math.round((data.stats.passed * 100) / data.stats.sent)}%)`
							: '0'
					},
					{ name: 'Average score', value: `${Math.round(data.stats.average)}%` },
					{
						name: 'Certificates',
						value: data.stats.certificates,
						href: `/dashboard/content/quizzes/certificates?quiz=${q.id}`
					}
				]}
			/>
		</PageSection>
	</div>
	<div class="flex flex-col gap-6">
		<PageSection
			title="Questions"
			hint="Written in English first; other languages fall back to it. The right answers never reach the visitor's browser before they send."
		>
			{#snippet actions()}
				<FormDialog
					title="Add a question"
					triggerLabel="Add question"
					triggerIcon={Plus}
					submitIcon={Plus}
					action="?/addQuestion"
					data={data.addForm}
					schema={questionSchema}
					multipart
					resetOnSuccess
				>
					{#snippet fields({ form, errors, values })}
						<InputComp type="hidden" name="quizId" {form} {errors} />
						<QuestionFields {form} {errors} {values} />
					{/snippet}
				</FormDialog>
			{/snippet}
			{#if data.questions.length}
				<DataTable variant="compact" {columns} data={data.questions} />
			{:else}<Empty message="No questions yet: the quiz stays off the site until it has one" />{/if}
		</PageSection>
		<PageSection title="Latest attempts">
			{#snippet actions()}
				<Button href="/dashboard/content/quizzes/attempts?quiz={q.id}" variant="outline" size="sm">
					All attempts
				</Button>
			{/snippet}
			{#if data.recent.length}
				<DataTable variant="compact" columns={attemptColumns} data={data.recent} />
			{:else}<Empty message="Nobody has taken it yet" />{/if}
		</PageSection>
	</div>
</div>

<FormDialog
	title="Edit question"
	action="?/editQuestion"
	data={data.questionForm}
	schema={questionEditSchema}
	bind:open={editOpen}
	hideTrigger
	multipart
	seed={editing ?? undefined}
>
	{#snippet fields({ form, errors, values })}
		<InputComp type="hidden" name="id" {form} {errors} />
		<InputComp type="hidden" name="quizId" {form} {errors} />
		<QuestionFields {form} {errors} {values} image={editing?.imageFile ?? ''} />
	{/snippet}
</FormDialog>
