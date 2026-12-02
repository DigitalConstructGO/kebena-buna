<!--
	After a pass: the name printed on the certificate and the address it is emailed to. Asked only
	now, so taking the quiz needs nothing filled in.
-->
<script lang="ts">
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import { m } from '#lib/i18n.ts';
	import Field from '#lib/site/Field.svelte';
	import Trap from '#lib/site/Trap.svelte';
	import FormNotice from '#lib/site/FormNotice.svelte';

	let {
		data,
		reward
	}: {
		data: SuperValidated<{ name: string; email: string; website: string }>;
		reward: boolean;
	} = $props();
	// svelte-ignore state_referenced_locally
	const { form, errors, enhance, delayed, message } = superForm(data);
</script>

<form method="POST" action="?/claim" class="form claim" use:enhance>
	<h2 class="section-title">{m.quiz_claim_title()}</h2>
	<p>
		{m.quiz_claim_lede()}
		{#if reward}{m.quiz_claim_reward()}{/if}
	</p>
	<Trap bind:value={$form.website} />
	<div class="fields two">
		<Field
			label={m.quiz_your_name()}
			name="name"
			bind:value={$form.name}
			errors={$errors.name}
			hint={m.quiz_name_hint()}
			required
			autocomplete="name"
		/>
		<Field
			label={m.contact_email()}
			name="email"
			type="email"
			bind:value={$form.email}
			errors={$errors.email}
			hint={m.quiz_email_hint()}
			required
			autocomplete="email"
		/>
	</div>
	<FormNotice message={$message} thanks="" />
	<button class="btn" disabled={$delayed}>{m.quiz_claim_send()}</button>
</form>

<style>
	.claim {
		width: 100%;
		margin-top: 8px;
		padding-top: 16px;
		border-top: 1px solid var(--hair);
	}
	.claim h2,
	.claim p {
		margin: 0;
	}
	.btn {
		justify-self: start;
	}
</style>
