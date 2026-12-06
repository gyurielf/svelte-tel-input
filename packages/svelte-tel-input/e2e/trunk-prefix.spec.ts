import { test, expect } from '@playwright/test';
import { input, openHarness, readState } from './harness.js';

test.describe('trunk prefix', () => {
	test('GB: the typed 0 stays after every keystroke', async ({ page }) => {
		await openHarness(page, { country: 'GB' });
		const expected = [
			'0',
			'07',
			'079',
			'0794',
			'07947',
			'07947 1',
			'07947 12',
			'07947 123',
			'07947 1234',
			'07947 12345',
			'07947 123456'
		];
		const typed = '07947123456';
		for (let i = 0; i < typed.length; i++) {
			await input(page).press(typed[i]);
			await expect(input(page)).toHaveValue(expected[i]);
		}
		expect((await readState(page)).value).toBe('+447947123456');
	});

	test('GG: a mobile typed nationally is not rewritten into a landline', async ({ page }) => {
		await openHarness(page, { country: 'GG' });
		await input(page).pressSequentially('07781123456');
		await expect(input(page)).toHaveValue('07781 123456');
		expect((await readState(page)).value).toBe('+447781123456');
	});

	test('GB: a 0 typed in front of a complete number is kept', async ({ page }) => {
		await openHarness(page, { country: 'GB' });
		await input(page).pressSequentially('7947123456');
		await expect(input(page)).toHaveValue('7947 123456');

		await input(page).press('Home');
		await input(page).press('0');

		await expect(input(page)).toHaveValue('07947 123456');
		expect((await readState(page)).value).toBe('+447947123456');
	});
});
