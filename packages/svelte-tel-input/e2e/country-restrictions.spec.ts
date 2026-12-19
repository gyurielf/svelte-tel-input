import { test, expect } from '@playwright/test';
import { input, openHarness, readState } from './harness.js';

test.describe('country restrictions', () => {
	test('a valid number that belongs to no country (+800) is not allowed', async ({ page }) => {
		await openHarness(page, { country: 'HU', options: { allowedCountries: ['HU'] } });
		await input(page).pressSequentially('+80012345678');
		await input(page).press('Tab');

		const state = await readState(page);
		expect(state.valid).toBe(false);
		expect(state.validationError).toBe('COUNTRY_NOT_ALLOWED');
		// The live result agrees with what the field shows.
		expect(state.validity).toEqual({ valid: false, error: 'COUNTRY_NOT_ALLOWED' });
	});

	test('a valid number from an allowed country is valid', async ({ page }) => {
		await openHarness(page, { country: 'HU', options: { allowedCountries: ['HU'] } });
		await input(page).pressSequentially('+36201234567');
		await input(page).press('Tab');

		const state = await readState(page);
		expect(state.valid).toBe(true);
		expect(state.validationError).toBeNull();
	});
});
