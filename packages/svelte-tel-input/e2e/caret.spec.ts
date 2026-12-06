import { test, expect, type Page } from '@playwright/test';
import { input, openHarness } from './harness.js';

const WORD_DELETE = process.platform === 'darwin' ? 'Alt+Backspace' : 'Control+Backspace';

const caret = (page: Page) => input(page).evaluate((el: HTMLInputElement) => el.selectionStart);
const select = (page: Page, start: number, end = start) =>
	input(page).evaluate(
		(el: HTMLInputElement, [s, e]) => el.setSelectionRange(s, e),
		[start, end]
	);
const digitsBeforeCaret = (page: Page) =>
	input(page).evaluate((el: HTMLInputElement) =>
		el.value.slice(0, el.selectionStart ?? 0).replace(/\D/g, '')
	);

test.describe('caret after multi-character edits', () => {
	test('US: deleting a selection from the start keeps the caret at 0', async ({ page }) => {
		await openHarness(page, { country: 'US' });
		await input(page).pressSequentially('2015550123');
		await expect(input(page)).toHaveValue('201 555 0123');

		await select(page, 0, 3);
		await input(page).press('Backspace');

		await expect(input(page)).toHaveValue('555 012 3');
		expect(await caret(page)).toBe(0);
	});

	test('US: word delete leaves the caret where the group was', async ({ page }) => {
		await openHarness(page, { country: 'US' });
		await input(page).pressSequentially('2015550123');
		await expect(input(page)).toHaveValue('201 555 0123');

		await select(page, 7);
		await input(page).press(WORD_DELETE);

		await expect(input(page)).toHaveValue('201 012 3');
		expect(await digitsBeforeCaret(page)).toBe('201');
	});

	// Research R5 (international format)
	test('HU: deleting the selected "+36 20 " keeps the caret at 0', async ({ page }) => {
		await openHarness(page, { country: 'HU' });
		await input(page).pressSequentially('+36201234567');
		await expect(input(page)).toHaveValue('+36 20 123 4567');

		await select(page, 0, 7);
		await input(page).press('Backspace');

		expect(await caret(page)).toBe(0);
	});

	test('HU: word delete of "123" puts the caret before "4"', async ({ page }) => {
		await openHarness(page, { country: 'HU' });
		await input(page).pressSequentially('+36201234567');
		await expect(input(page)).toHaveValue('+36 20 123 4567');

		await select(page, 10);
		await input(page).press(WORD_DELETE);

		await expect(input(page)).toHaveValue('+36 20 456 7');
		expect(await caret(page)).toBe(7);
	});
});
