import { expect, type Locator, type Page } from '@playwright/test';

// Helpers for the dev-only harness route `src/routes/harness/+page.svelte`.
// The test ids and params are a contract other e2e specs rely on: extend, never rename.

export type HarnessState = {
	value: unknown;
	country: unknown;
	valid: unknown;
	validationError: unknown;
	detailedValue: unknown;
	/** The live result (`bind:validity`); absent until the component writes it. */
	validity?: { valid: boolean; error: string | null };
};

export type HarnessEvent = { name: string; args: unknown[] };

export async function openHarness(
	page: Page,
	props: Record<string, unknown> = {},
	opts: { count?: number; undef?: string[]; form?: boolean } = {}
): Promise<void> {
	const params = new URLSearchParams({ props: JSON.stringify(props) });
	if (opts.form) params.set('form', '1');
	if (opts.count !== undefined) params.set('count', String(opts.count));
	if (opts.undef?.length) params.set('undef', opts.undef.join(','));
	await page.goto(`/harness?${params.toString()}`);
	// `onLoad` fires from the component's onMount, so this also means hydration is done.
	await expect
		.poll(async () => (await readEvents(page, 0)).some((e) => e.name === 'load'))
		.toBe(true);
}

export function input(page: Page, i = 0): Locator {
	return page.getByTestId(`tel-input-${i}`);
}

async function readJson<T>(page: Page, testId: string): Promise<T> {
	return JSON.parse((await page.getByTestId(testId).textContent()) ?? '');
}

export function readState(page: Page, i = 0): Promise<HarnessState> {
	return readJson<HarnessState>(page, `state-${i}`);
}

export function readEvents(page: Page, i = 0): Promise<HarnessEvent[]> {
	return readJson<HarnessEvent[]>(page, `events-${i}`);
}

export async function patch(page: Page, i: number, obj: Record<string, unknown>): Promise<void> {
	await page.getByTestId(`patch-${i}`).fill(JSON.stringify(obj));
	await page.getByTestId(`apply-${i}`).click();
}

export async function clearEvents(page: Page, i = 0): Promise<void> {
	await page.getByTestId(`clear-events-${i}`).click();
}
