import type { PlaywrightTestConfig } from '@playwright/test';

const isCI = !!process.env.CI;
const PORT = 5174;

const config: PlaywrightTestConfig = {
	use: { baseURL: `http://127.0.0.1:${PORT}` },
	webServer: {
		command: `pnpm exec vite dev --host 127.0.0.1 --port ${PORT} --strictPort`,
		url: `http://127.0.0.1:${PORT}/harness`,
		reuseExistingServer: !isCI,
		timeout: 120_000
	},
	retries: isCI ? 1 : 0,
	reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
	testDir: 'e2e'
};

export default config;
