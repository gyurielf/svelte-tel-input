import { expect, test } from '@playwright/test';
import { input, openHarness, patch, readState } from './harness.js';

test('typing formats the number and binds E.164', async ({ page }) => {
	await openHarness(page, { country: 'US' });
	await input(page).pressSequentially('2154567890');
	await expect(input(page)).toHaveValue('215 456 7890');
	const state = await readState(page);
	expect(state.value).toBe('+12154567890');
	expect(state.valid).toBe(true);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('SSR renders the formatted value before hydration', async ({ page }) => {
		await page.goto(
			'/harness?props=' + encodeURIComponent(JSON.stringify({ value: '+36301234567' }))
		);
		await expect(input(page)).toHaveValue('+36 30 123 4567');
	});
});

test('two instances are independent', async ({ page }) => {
	await openHarness(page, { country: 'US' }, { count: 2 });
	await input(page, 0).pressSequentially('2154567890');
	await expect(input(page, 0)).toHaveValue('215 456 7890');
	expect((await readState(page, 1)).value).toBe('');
});

test('an external patch updates value and country', async ({ page }) => {
	await openHarness(page);
	await patch(page, 0, { value: '+447947123456' });
	await expect(input(page)).toHaveValue('+44 7947 123456');
	expect((await readState(page)).country).toBe('GB');
});

test('reset clears the value', async ({ page }) => {
	await openHarness(page, { country: 'US' });
	await input(page).pressSequentially('2154567890');
	await expect(input(page)).toHaveValue('215 456 7890');
	await page.getByTestId('reset-0').click();
	await expect(input(page)).toHaveValue('');
	expect((await readState(page)).value).toBe('');
});
