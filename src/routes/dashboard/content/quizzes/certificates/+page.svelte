<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import type { ColumnDef } from '@tanstack/table-core';
	import PageHeader from '@nahu/admin-kit/components/PageHeader.svelte';
	import DataTable from '@nahu/admin-kit/components/Table/data-table.svelte';
	import ConfirmAction from '@nahu/admin-kit/components/ConfirmAction.svelte';
	import RowButton from '@nahu/admin-kit/components/RowButton.svelte';
	import FormDialog from '@nahu/admin-kit/formComponents/FormDialog.svelte';
	import InputComp from '@nahu/admin-kit/formComponents/InputComp.svelte';
	import { renderComponent } from '@nahu/admin-kit/components/ui/data-table/index.js';
	import { Button } from '@nahu/admin-kit/components/ui/button/index.js';
	import { dateTime, flag, link, sortable, status } from '#lib/cells.ts';
	import { revokeCertificateSchema } from '#lib/schemas/quiz.ts';

	let { data } = $props();
	type Row = (typeof data.rows)[number];
	let revoking = $state<{ id: number } | null>(null);
	let revokeOpen = $state(false);

	const columns: ColumnDef<Row>[] = [
		{
			id: 'number',
			accessorKey: 'number',
			header: sortable('Number'),
			cell: ({ row }) => row.original.number
		},
		{ id: 'name', accessorKey: 'name', header: sortable('Name') },
		{
			id: 'email',
			accessorKey: 'email',
			header: 'Email',
			meta: { class: 'hidden lg:table-cell' }
		},
		{
			id: 'quiz',
			header: 'Quiz',
			cell: ({ row }) => link('quiz', row.original.quizId, row.original.quiz)
		},
		{
			id: 'percent',
			header: 'Score',
			meta: { align: 'right' },
			cell: ({ row }) => `${Math.round(Number(row.original.percent))}%`
		},
		{
			id: 'code',
			header: 'Reward code',
			meta: { class: 'hidden md:table-cell' },
			cell: ({ row }) =>
				row.original.discountCode
					? link(
							'discount',
							row.original.discountId,
							`${row.original.discountCode}${row.original.discountUsed ? ' (used)' : ''}`
						)
					: '—'
		},
		{
			id: 'issued',
			accessorKey: 'issuedAt',
			header: sortable('Issued'),
			cell: ({ row }) => dateTime(row.original.issuedAt)
		},
		{
			id: 'state',
			header: 'Status',
			cell: ({ row }) =>
				row.original.revokedAt ? status('cancelled', 'Revoked') : flag(true, 'Valid')
		},
		{
			id: 'view',
			header: '',
			cell: ({ row }) =>
				renderComponent(RowButton, {
					label: 'View',
					onclick: () => window.open(`/certificates/${row.original.token}`, '_blank')
				})
		},
		{
			id: 'actions',
			header: '',
			cell: ({ row }) =>
				row.original.revokedAt
					? renderComponent(ConfirmAction, {
							action: '?/restore',
							fields: { id: row.original.id },
							label: 'Restore',
							variant: 'ghost',
							title: `Make ${row.original.number} valid again?`,
							description:
								'Its page and the check show it as valid, and its reward code works again.'
						})
					: renderComponent(RowButton, {
							label: 'Revoke',
							onclick: () => {
								revoking = { id: row.original.id };
								revokeOpen = true;
							}
						})
		},
		{
			id: 'resend',
			header: '',
			cell: ({ row }) =>
				row.original.revokedAt
					? ''
					: renderComponent(ConfirmAction, {
							action: '?/resend',
							fields: { id: row.original.id },
							label: 'Resend',
							variant: 'ghost',
							title: `Email ${row.original.number} again?`,
							description: `To ${row.original.email}, with its link and reward.`
						})
		}
	];
</script>

<PageHeader
	title="Quiz certificates"
	description="Earned by passing a quiz. Anyone can check one by its QR code or number at /certificates/verify."
>
	{#snippet actions()}
		<Button href="/dashboard/content/quizzes" variant="outline">
			<ArrowLeft class="size-4" /> Quizzes
		</Button>
		{#if data.filtered}
			<Button href="/dashboard/content/quizzes/certificates" variant="outline">All quizzes</Button>
		{/if}
	{/snippet}
</PageHeader>

<DataTable {columns} data={data.rows} fileName="Quiz certificates" />

<FormDialog
	title="Revoke certificate"
	action="?/revoke"
	data={data.revokeForm}
	schema={revokeCertificateSchema}
	bind:open={revokeOpen}
	hideTrigger
	seed={revoking ?? undefined}
>
	{#snippet fields({ form, errors })}
		<InputComp type="hidden" name="id" {form} {errors} />
		<p class="text-sm text-muted-foreground">
			Its page and the check will say it is revoked, and its reward code stops working unless it was
			already used.
		</p>
		<InputComp label="Reason" name="reason" {form} {errors} required />
	{/snippet}
</FormDialog>
