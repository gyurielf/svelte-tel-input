import { test, expect } from '@playwright/test';
import { input, openHarness, patch, readEvents, readState } from './harness.js';

// Plan 018 + research R06: no errors before the first blur. `'eager'` then clears errors
// live ("reward early") but raises new ones only on blur ("punish late").
test.describe('validation timing', () => {
	test('untouched: a parent country change with required does not report invalid', async ({
		page
	}) => {
		await openHarness(page, { country: 'US', required: true, options: { validateOn: 'blur' } });
		await patch(page, 0, { country: 'HU' });
		await expect.poll(async () => (await readState(page)).country).toBe('HU');
		expect((await readState(page)).valid).not.toBe(false);
		await expect(input(page)).not.toHaveAttribute('aria-invalid');
	});

	test("'eager': fixing the number clears the error without another blur", async ({ page }) => {
		await openHarness(page, { country: 'US', options: { validateOn: 'eager' } });
		await input(page).pressSequentially('215');
		await expect(input(page)).not.toHaveAttribute('aria-invalid');
		await input(page).press('Tab');
		await expect.poll(async () => (await readState(page)).valid).toBe(false);
		await expect(input(page)).toHaveAttribute('aria-invalid', 'true');

		await input(page).click();
		await input(page).press('End');
		await input(page).pressSequentially('4567890');
		await expect.poll(async () => (await readState(page)).valid).toBe(true);
		await expect(input(page)).not.toHaveAttribute('aria-invalid');
	});

	test("'eager' regression: clear, then retype a valid number drops the stale TOO_SHORT", async ({
		page
	}) => {
		await openHarness(page, { country: 'HU', options: { validateOn: 'eager' } });
		await input(page).pressSequentially('2');
		await input(page).press('Tab');
		await expect.poll(async () => (await readState(page)).validationError).toBe('TOO_SHORT');

		await input(page).click();
		await input(page).press('ControlOrMeta+a');
		await input(page).press('Backspace');
		await expect(input(page)).toHaveValue('');
		await expect.poll(async () => (await readState(page)).valid).toBe(true);

		await input(page).pressSequentially('201234567');
		await expect(input(page)).toHaveValue('20 123 4567');
		const state = await readState(page);
		expect(state.valid).toBe(true);
		expect(state.validationError).toBeNull();
		await expect(input(page)).not.toHaveAttribute('aria-invalid');
	});
});

// "Phone-aware eager": while typing, only errors more typing can't fix are shown.
test.describe('phone-aware eager (default)', () => {
	test('the default is eager: no error while typing, the live validity is bound', async ({
		page
	}) => {
		await openHarness(page, { country: 'US', required: true });
		await expect
			.poll(async () => (await readState(page)).validity)
			.toEqual({ valid: false, error: 'REQUIRED' });
		await input(page).pressSequentially('215');
		await expect
			.poll(async () => (await readState(page)).validity)
			.toEqual({ valid: false, error: 'TOO_SHORT' });
		const state = await readState(page);
		expect(state.valid).toBe(true);
		await expect(input(page)).not.toHaveAttribute('aria-invalid');

		await input(page).pressSequentially('4567890');
		await expect
			.poll(async () => (await readState(page)).validity)
			.toEqual({ valid: true, error: null });
	});

	test('a shown error stays while the user fixes it and clears on the valid keystroke', async ({
		page
	}) => {
		await openHarness(page, { country: 'US' });
		await input(page).pressSequentially('215');
		await input(page).press('Tab');
		await expect(input(page)).toHaveAttribute('aria-invalid', 'true');

		await input(page).click();
		await input(page).press('End');
		await input(page).pressSequentially('456789');
		await expect(input(page)).toHaveValue('215 456 789');
		await expect(input(page)).toHaveAttribute('aria-invalid', 'true');
		expect((await readState(page)).validationError).toBe('TOO_SHORT');

		await input(page).press('0');
		await expect(input(page)).not.toHaveAttribute('aria-invalid');
		await expect.poll(async () => (await readState(page)).valid).toBe(true);
	});

	test('required + shown error: a parent country change that empties the field drops it', async ({
		page
	}) => {
		await openHarness(page, { country: 'US', required: true });
		await input(page).pressSequentially('215');
		await input(page).press('Tab');
		await expect(input(page)).toHaveAttribute('aria-invalid', 'true');

		await patch(page, 0, { country: 'HU' });
		await expect.poll(async () => (await readState(page)).country).toBe('HU');
		await expect(input(page)).toHaveValue('');
		await expect(input(page)).not.toHaveAttribute('aria-invalid');
		expect((await readState(page)).validationError).toBeNull();
	});

	test('a full-length invalid number is flagged on its last digit, without a blur', async ({
		page
	}) => {
		await openHarness(page, { country: 'US' });
		await input(page).pressSequentially('023456789');
		await expect(input(page)).not.toHaveAttribute('aria-invalid');
		await input(page).press('0');
		await expect(input(page)).toHaveAttribute('aria-invalid', 'true');
		await expect.poll(async () => (await readState(page)).valid).toBe(false);
	});

	test('a pasted wrong number is flagged at once', async ({ page, context }) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		await openHarness(page, { country: 'US' });
		await page.evaluate(() => navigator.clipboard.writeText('215 456'));
		await input(page).click();
		await input(page).press('ControlOrMeta+v');
		await expect(input(page)).toHaveAttribute('aria-invalid', 'true');
		await expect.poll(async () => (await readState(page)).validationError).toBe('TOO_SHORT');
	});
});

test.describe('native form integration', () => {
	const submitted = async (page: Parameters<typeof readEvents>[0]) =>
		(await readEvents(page)).some((e) => e.name === 'submit');

	test('submitting an empty required field shows REQUIRED (native invalid event)', async ({
		page
	}) => {
		await openHarness(
			page,
			{ country: 'US', required: true, options: { validateOn: 'eager' } },
			{ form: true }
		);
		await page.getByTestId('submit-0').click();
		await expect.poll(async () => (await readState(page)).validationError).toBe('REQUIRED');
		await expect(input(page)).toHaveAttribute('aria-invalid', 'true');
		expect(await submitted(page)).toBe(false);
	});

	test('nativeValidation blocks submit of an invalid number and shows the error', async ({
		page
	}) => {
		await openHarness(
			page,
			{ country: 'US', options: { validateOn: 'eager', nativeValidation: true } },
			{ form: true }
		);
		await input(page).pressSequentially('215');
		expect((await readState(page)).valid).not.toBe(false);

		await page.getByTestId('submit-0').click();
		await expect.poll(async () => (await readState(page)).validationError).toBe('TOO_SHORT');
		expect(await submitted(page)).toBe(false);
		expect(await input(page).evaluate((el: HTMLInputElement) => el.validationMessage)).toBe(
			'Invalid phone number'
		);

		await input(page).press('End');
		await input(page).pressSequentially('4567890');
		await expect.poll(async () => (await readState(page)).valid).toBe(true);
		await page.getByTestId('submit-0').click();
		await expect.poll(() => submitted(page)).toBe(true);
	});

	test('without nativeValidation an invalid number does not block the submit', async ({
		page
	}) => {
		await openHarness(
			page,
			{ country: 'US', options: { validateOn: 'eager' } },
			{ form: true }
		);
		await input(page).pressSequentially('215');
		await page.getByTestId('submit-0').click();
		await expect.poll(() => submitted(page)).toBe(true);
	});

	test('a native form reset clears the field and its state', async ({ page }) => {
		await openHarness(page, { country: 'US' }, { form: true });
		await input(page).pressSequentially('2154567890');
		await expect(input(page)).toHaveValue('215 456 7890');
		await page.getByTestId('form-reset-0').click();
		await expect(input(page)).toHaveValue('');
		await expect.poll(async () => (await readState(page)).value).toBe('');
	});
});
