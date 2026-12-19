import { expect, type Page } from '@playwright/test';

/**
 * Switch playground tabs and wait for the outgoing panel's exit animation
 * (AnimatePresence popLayout, ~260ms) to finish. During that window both
 * panels — each with its own TelInput — are in the DOM, which makes
 * strict-mode locators like getByTestId('tel-input') resolve to 2 elements.
 */
export async function switchTab(page: Page, name: 'Usage' | 'Validation' | 'Events' | 'API') {
	await page.getByRole('tab', { name }).click();
	await expect(page.getByTestId('tel-input')).toHaveCount(1);
}

/**
 * Pick a `validateOn` mode in the Validation tab's options, then go back to `returnTo`.
 * The playground uses the library default (`'eager'`); tests about live, every-change
 * validation pick `'always'`.
 */
export async function setValidateOn(
	page: Page,
	mode: 'eager' | 'blur' | 'submit' | 'always' | 'input',
	returnTo?: 'Usage' | 'Validation' | 'Events' | 'API'
) {
	await switchTab(page, 'Validation');
	await page.locator('select[id^="validateOn-"]').selectOption(mode);
	if (returnTo && returnTo !== 'Validation') await switchTab(page, returnTo);
}
