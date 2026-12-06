import { test, expect, type Page } from '@playwright/test';
import { clearEvents, input, openHarness, readEvents, readState } from './harness.js';

test.describe('length cap', () => {
	test('a digit typed mid-number into a full number is rejected and signalled', async ({
		page
	}) => {
		await openHarness(page, { country: 'HU' });
		await input(page).pressSequentially('+36201234567');
		await expect(input(page)).toHaveValue('+36 20 123 4567');
		await clearEvents(page);

		// clearEvents clicked a button, so focus the input again before placing the caret.
		await input(page).evaluate((el: HTMLInputElement) => {
			el.focus();
			el.setSelectionRange(7, 7);
		});
		await input(page).press('9');

		await expect(input(page)).toHaveValue('+36 20 123 4567');
		expect(await input(page).evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(7);
		expect((await readState(page)).value).toBe('+36201234567');
		const events = await readEvents(page);
		expect(events).toEqual([
			{ name: 'reject', args: [{ reason: 'TOO_LONG', source: 'key', rejected: '9' }] }
		]);
	});

	test('a digit typed at the end of a full number is rejected and signalled', async ({
		page
	}) => {
		await openHarness(page, { country: 'US' });
		await input(page).pressSequentially('2154567890');
		await expect(input(page)).toHaveValue('215 456 7890');
		await clearEvents(page);

		await input(page).focus();
		await input(page).press('5');

		await expect(input(page)).toHaveValue('215 456 7890');
		expect((await readState(page)).value).toBe('+12154567890');
		const events = await readEvents(page);
		expect(events.map((e) => e.name)).toEqual(['reject']);
	});

	test('replacing a selected digit is accepted without a reject signal', async ({ page }) => {
		await openHarness(page, { country: 'HU' });
		await input(page).pressSequentially('+36201234567');
		await clearEvents(page);

		// clearEvents clicked a button, so focus the input again before placing the caret.
		await input(page).evaluate((el: HTMLInputElement) => {
			el.focus();
			el.setSelectionRange(14, 15);
		});
		await input(page).press('8');

		await expect(input(page)).toHaveValue('+36 20 123 4568');
		expect((await readState(page)).value).toBe('+36201234568');
		const events = await readEvents(page);
		expect(events.some((e) => e.name === 'reject')).toBe(false);
	});
});

// Real clipboard paste (Ctrl/Cmd+V), so the browser fires `insertFromPaste` itself.
test.describe('over-long paste and extensions', () => {
	test.beforeEach(async ({ context }) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	});

	const paste = async (page: Page, text: string) => {
		await page.evaluate((t) => navigator.clipboard.writeText(t), text);
		await input(page).press('ControlOrMeta+V');
	};

	test('a paste into the middle of a full number is rejected as a whole', async ({ page }) => {
		await openHarness(page, { country: 'HU' });
		await input(page).pressSequentially('+36201234567');
		await clearEvents(page);

		await input(page).evaluate((el: HTMLInputElement) => {
			el.focus();
			el.setSelectionRange(7, 7);
		});
		await paste(page, '99');

		await expect(input(page)).toHaveValue('+36 20 123 4567');
		expect(await input(page).evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(7);
		expect((await readState(page)).value).toBe('+36201234567');
		expect(await readEvents(page)).toEqual([
			{ name: 'reject', args: [{ reason: 'TOO_LONG', source: 'paste', rejected: '99' }] }
		]);
	});

	test('an over-long paste into an empty field is trimmed and signalled', async ({ page }) => {
		await openHarness(page, { country: 'HU' });
		await input(page).focus();
		await paste(page, '+36201234567999');

		await expect(input(page)).toHaveValue('+36 20 123 4567');
		expect((await readState(page)).value).toBe('+36201234567');
		const rejects = (await readEvents(page)).filter((e) => e.name === 'reject');
		expect(rejects).toEqual([
			{ name: 'reject', args: [{ reason: 'TOO_LONG', source: 'paste', rejected: '999' }] }
		]);
	});

	test('an extension is cut off a pasted number and signalled', async ({ page }) => {
		await openHarness(page, { country: 'US' });
		await input(page).focus();
		await paste(page, '+1 202 555 0123 ext. 45');

		await expect(input(page)).toHaveValue('+1 202 555 0123');
		expect((await readState(page)).value).toBe('+12025550123');
		const rejects = (await readEvents(page)).filter((e) => e.name === 'reject');
		expect(rejects).toEqual([
			{
				name: 'reject',
				args: [{ reason: 'EXTENSION', source: 'paste', rejected: 'ext. 45' }]
			}
		]);
	});
});
