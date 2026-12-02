import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import autoAdapter from '@sveltejs/adapter-auto';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { svelteTesting } from '@testing-library/svelte/vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			preprocess: [vitePreprocess()],
			adapter: autoAdapter()
		}),
		svelteTesting()
	],
	test: {
		name: 'unit-tests',
		globals: true,
		environment: 'jsdom',
		setupFiles: ['./src/tests/vitest.setup.ts'],
		include: ['src/tests/**/*.{test,spec}.{js,ts}'],
		testTimeout: 8000,
		pool: 'vmThreads'
	}
});
