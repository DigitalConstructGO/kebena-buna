<!--
	A page's header picture, under its heading. Each page has one in Website › Site text
	(`<page>_head_photo`), shipped empty: nothing shows until staff give it a picture.
-->
<script lang="ts">
	let { src }: { src: string } = $props();
</script>

{#if src}
	<div class="section">
		<img class="hero-pic" {src} alt="" decoding="async" fetchpriority="high" />
	</div>
{/if}
