<script lang="ts">
	import Seo from '../components/utils/Seo.svelte';
	import { cubeIn, cubeOut } from '../utils/examples/exampleHelpers.js';
	import Usage from '../views/Usage.svelte';
	import { onDestroy } from 'svelte';

	interface Props {
		pageHref?: string;
	}

	const { pageHref = '' }: Props = $props();
	const headlines = ['Parse', 'Format', 'Standardize', 'Sanitize', 'Normalize'];
	let currentHeadline = $state(0);
	const headline = $derived(headlines[currentHeadline % headlines.length]);

	const headlineTimeout = setInterval(() => {
		currentHeadline++;
	}, 3000);

	onDestroy(() => {
		if (headlineTimeout) clearInterval(headlineTimeout);
	});
</script>

<Seo
	title="Svelte Tel Input"
	description="Phone number standardization easily via svelte tel input."
	openGraph={{
		title: 'Svelte Tel Input',
		description: 'Phone number standardization easily via svelte tel input.',
		url: `${pageHref}`,
		type: 'website',
		images: [{ url: '/svelte_tel_input_og.png' }]
	}}
	jsonLd={[
		{
			'@type': 'WebApplication',
			name: 'Svelte Tel Input',
			url: 'https://svelte-tel-input.vercel.app/',
			sameAs: [
				'https://svelte-tel-input.vercel.app',
				'https://github.com/gyurielf/svelte-tel-input'
			]
		}
	]}
/>

<div class="container mx-auto md:mt-6 lg:mt-14 mb-14 px-2">
	<div
		class="relative text-center mb-8 xl:mt-0 md:pb-0 md:text-left text-gray-800 dark:text-gray-100"
	>
		<h2
			class="mb-4 text-3xl font-bold tracking-tight xl:mb-8 lg:text-4xl xl:text-5xl 2xl:text-6xl font-display"
		>
			<span class="relative block w-full pt-20 md:pt-10 xl:pt-14">
				{#key headline}
					<span
						class="absolute top-0 left-0 flex flex-col justify-end w-full transition-all md:max-w-md xl:max-w-full h-1/2 text-violet-700"
						in:cubeIn={{ rotateFrom: 90, duration: 600 }}
						out:cubeOut={{ rotateTo: -90, duration: 600 }}
					>
						{headline}
					</span>
				{/key}
				<span>phone numbers easily.</span>
			</span>
		</h2>
	</div>
	dasdasdasdasdsa
	<Usage />
</div>
