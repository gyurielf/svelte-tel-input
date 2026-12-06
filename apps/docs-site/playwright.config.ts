import type { PlaywrightTestConfig } from '@playwright/test';

const isCI = !!process.env.CI;
const PORT = 4329;
// Set in CI to the Vercel preview URL; unset locally.
const externalBaseURL = process.env.PLAYWRIGHT_BASE_URL;
// Optional: Vercel "Protection Bypass for Automation" secret, if previews are protected.
const bypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;

const config: PlaywrightTestConfig = {
	use: {
		baseURL: externalBaseURL ?? `http://127.0.0.1:${PORT}`,
		...(bypassSecret
			? {
					extraHTTPHeaders: {
						'x-vercel-protection-bypass': bypassSecret,
						'x-vercel-set-bypass-cookie': 'true'
					}
				}
			: {})
	},
	// Only start a local server when no external URL is given.
	webServer: externalBaseURL
		? undefined
		: {
				command: `pnpm build && pnpm exec astro preview --host 127.0.0.1 --port ${PORT}`,
				url: `http://127.0.0.1:${PORT}`,
				// Astro 7 auto-backgrounds `astro preview` when it detects an AI agent, which
				// Playwright sees as the server exiting early. Force a foreground server.
				env: { ASTRO_PREVIEW_BACKGROUND: '0' },
				reuseExistingServer: !isCI,
				timeout: 180_000
			},
	retries: isCI ? 1 : 0,
	reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
	testDir: 'tests'
};

export default config;
