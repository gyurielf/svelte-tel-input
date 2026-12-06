import { test, expect, type Page } from '@playwright/test';
import { input, openHarness, readState } from './harness.js';

const caret = (page: Page) => input(page).evaluate((el: HTMLInputElement) => el.selectionStart);
const place = (page: Page, pos: number) =>
	input(page).evaluate((el: HTMLInputElement, p) => el.setSelectionRange(p, p), pos);

test.describe('Backspace/Delete next to a formatting space (one press)', () => {
	test('US: backspace after a space deletes the preceding digit', async ({ page }) => {
		await openHarness(page, { country: 'US' });
		await input(page).pressSequentially('2154567');
		await expect(input(page)).toHaveValue('215 456 7');

		await place(page, 4);
		await input(page).press('Backspace');

		await expect(input(page)).toHaveValue('214 567');
		expect(String((await readState(page)).value).replace(/\D/g, '')).toMatch(/214567$/);
	});

	test('US: delete before a space deletes the following digit', async ({ page }) => {
		await openHarness(page, { country: 'US' });
		await input(page).pressSequentially('2154567');
		await expect(input(page)).toHaveValue('215 456 7');

		await place(page, 3);
		await input(page).press('Delete');

		await expect(input(page)).toHaveValue('215 567');
	});

	test('HU: backspace between the space and the 4 deletes the 3', async ({ page }) => {
		await openHarness(page, { country: 'HU' });
		await input(page).pressSequentially('+36301234567');
		await expect(input(page)).toHaveValue('+36 30 123 4567');

		await place(page, 11);
		await input(page).press('Backspace');

		await expect(input(page)).toHaveValue('+36 30 124 567');
		expect(await caret(page)).toBe(9);
	});

	test('HU: delete between the 3 and the space deletes the 4', async ({ page }) => {
		await openHarness(page, { country: 'HU' });
		await input(page).pressSequentially('+36301234567');
		await expect(input(page)).toHaveValue('+36 30 123 4567');

		await place(page, 10);
		await input(page).press('Delete');

		await expect(input(page)).toHaveValue('+36 30 123 567');
		expect(await caret(page)).toBe(11);
	});

	test('holding backspace from the end empties the field', async ({ page }) => {
		await openHarness(page, { country: 'US' });
		await input(page).pressSequentially('2154567890');
		await expect(input(page)).toHaveValue('215 456 7890');

		await input(page).press('End');
		for (let i = 0; i < 10; i++) await input(page).press('Backspace');

		await expect(input(page)).toHaveValue('');
	});
});
