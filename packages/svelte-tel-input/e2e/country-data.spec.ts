import { test, expect } from '@playwright/test';
import { input, openHarness, readState } from './harness.js';

test.describe('country data', () => {
	test('a Canadian number with a newer area code (263) stays CA', async ({ page }) => {
		await openHarness(page, { country: 'CA' });
		await input(page).pressSequentially('+12635550123');

		const state = await readState(page);
		expect(state.country).toBe('CA');
		expect(state.value).toBe('+12635550123');
	});
});
