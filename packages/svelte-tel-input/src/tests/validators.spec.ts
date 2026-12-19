import { describe, it, expect } from 'vitest';
import { validateTelInput } from '../lib/validators/index.js';
import type { CountryCode } from '../lib/types';

describe('validateTelInput()', () => {
	describe('empty input', () => {
		it('returns null for empty string when not required', () => {
			expect(validateTelInput('')).toBeNull();
		});

		it('returns "REQUIRED" for empty string when required', () => {
			expect(validateTelInput('', { required: true })).toBe('REQUIRED');
		});

		it('returns null for whitespace-only input when not required', () => {
			expect(validateTelInput('   ')).toBeNull();
		});

		it('returns "REQUIRED" for whitespace-only input when required', () => {
			expect(validateTelInput('   ', { required: true })).toBe('REQUIRED');
		});
	});

	describe('rule order (same as the component)', () => {
		it('reports a disallowed country before an incomplete number', () => {
			// A partial GB number: invalid (TOO_SHORT), but its country is known.
			expect(validateTelInput('07947', { country: 'GB', allowedCountries: ['US'] })).toBe(
				'COUNTRY_NOT_ALLOWED'
			);
		});
	});

	describe('numbers without a country (+800 freephone)', () => {
		it('rejects them under allowedCountries', () => {
			expect(
				validateTelInput('+80012345678', { allowedCountries: ['HU'], country: 'HU' })
			).toBe('COUNTRY_NOT_ALLOWED');
		});

		it('rejects them under lockCountry', () => {
			expect(validateTelInput('+80012345678', { lockCountry: true, country: 'HU' })).toBe(
				'COUNTRY_NOT_ALLOWED'
			);
		});

		it('accepts them without restrictions', () => {
			expect(validateTelInput('+80012345678')).toBeNull();
		});

		it('does not use the country hint as the country of a foreign number', () => {
			expect(validateTelInput('+4479', { allowedCountries: ['HU'], country: 'HU' })).toBe(
				'COUNTRY_NOT_ALLOWED'
			);
		});
	});

	describe('lockCountry', () => {
		it('returns "COUNTRY_NOT_ALLOWED" for a number from another country', () => {
			expect(validateTelInput('+447947123456', { lockCountry: true, country: 'HU' })).toBe(
				'COUNTRY_NOT_ALLOWED'
			);
		});

		it('returns null for a valid number from the locked country', () => {
			expect(
				validateTelInput('+36201234567', { lockCountry: true, country: 'HU' })
			).toBeNull();
		});

		it('has no effect without a country', () => {
			expect(validateTelInput('+447947123456', { lockCountry: true })).toBeNull();
		});
	});

	describe('valid numbers', () => {
		it('returns null for a valid E.164 US number', () => {
			expect(validateTelInput('+12154567890')).toBeNull();
		});

		it('returns null for a valid national number with country hint', () => {
			expect(validateTelInput('2154567890', { country: 'US' })).toBeNull();
		});

		it('returns null for a valid HU number', () => {
			expect(validateTelInput('+36301234567')).toBeNull();
		});
	});

	describe('invalid numbers', () => {
		it('returns "invalid" for a garbage string', () => {
			expect(validateTelInput('not-a-phone')).toBe('INVALID');
		});

		it('returns "TOO_SHORT" for an incomplete number', () => {
			expect(validateTelInput('+1215')).toBe('TOO_SHORT');
		});

		it('returns "TOO_SHORT" for an incomplete number with country hint', () => {
			expect(validateTelInput('215', { country: 'US' })).toBe('TOO_SHORT');
		});

		it('returns "INVALID_COUNTRY" for digits-only without recognizable country code', () => {
			expect(validateTelInput('+0001234')).toBe('INVALID_COUNTRY');
		});
	});

	describe('allowedCountries', () => {
		it('returns null when country is in allowedCountries', () => {
			expect(validateTelInput('+12154567890', { allowedCountries: ['US', 'HU'] })).toBeNull();
		});

		it('returns "COUNTRY_NOT_ALLOWED" when country is not in allowedCountries', () => {
			expect(validateTelInput('+12154567890', { allowedCountries: ['HU', 'GB'] })).toBe(
				'COUNTRY_NOT_ALLOWED'
			);
		});

		it('returns null when allowedCountries is empty (no restriction)', () => {
			expect(validateTelInput('+12154567890', { allowedCountries: [] })).toBeNull();
		});
	});

	describe('usage with schema validators (integration patterns)', () => {
		it('works as a Zod .refine() predicate', () => {
			const isValid = (val: string) => !validateTelInput(val, { required: true });
			expect(isValid('+12154567890')).toBe(true);
			expect(isValid('')).toBe(false);
			expect(isValid('garbage')).toBe(false);
		});

		it('works as a Valibot v.check() predicate', () => {
			const check = (val: string) => validateTelInput(val) === null;
			expect(check('+12154567890')).toBe(true);
			expect(check('garbage')).toBe(false);
		});

		it('allows passing the error message to the schema library', () => {
			const opts = { required: true, allowedCountries: ['HU'] as CountryCode[] };
			expect(validateTelInput('', opts)).toBe('REQUIRED');
			expect(validateTelInput('+12154567890', opts)).toBe('COUNTRY_NOT_ALLOWED');
			expect(validateTelInput('+36301234567', opts)).toBeNull();
		});
	});
});

describe('validateTelInput() over-long input', () => {
	it('reports TOO_LONG for an over-long international number', () => {
		expect(validateTelInput('+362012345671234')).toBe('TOO_LONG');
	});

	it('reports TOO_LONG for an over-long national number', () => {
		expect(validateTelInput('20155501239999', { country: 'US' })).toBe('TOO_LONG');
	});
});
