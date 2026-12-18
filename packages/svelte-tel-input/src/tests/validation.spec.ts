import { describe, it, expect } from 'vitest';
import {
	isEffectivelyEmpty,
	resolveValidationError,
	type ValidationInput
} from '../lib/utils/validation.js';

const base: ValidationInput = {
	isEmpty: false,
	isPhoneValid: true,
	phoneError: null,
	resolvedCountry: 'HU',
	currentCountry: 'HU'
};

describe('isEffectivelyEmpty()', () => {
	it.each(['', '   ', 'abc', null, undefined])('treats %j as empty', (raw) => {
		expect(isEffectivelyEmpty(raw)).toBe(true);
	});

	it.each(['+', '1', ' 1 ', 'abc1'])('treats %j as not empty', (raw) => {
		expect(isEffectivelyEmpty(raw)).toBe(false);
	});
});

describe('resolveValidationError()', () => {
	it('empty and not required → null', () => {
		expect(resolveValidationError({ ...base, isEmpty: true, isPhoneValid: false })).toBeNull();
	});

	it('empty and required → REQUIRED', () => {
		expect(
			resolveValidationError({ ...base, isEmpty: true, isPhoneValid: false, required: true })
		).toBe('REQUIRED');
	});

	it('empty wins over every country restriction', () => {
		expect(
			resolveValidationError({
				...base,
				isEmpty: true,
				resolvedCountry: 'GB',
				lockCountry: true,
				allowedCountries: ['US']
			})
		).toBeNull();
	});

	it('lockCountry with a different resolved country → COUNTRY_NOT_ALLOWED, even when invalid', () => {
		expect(
			resolveValidationError({
				...base,
				isPhoneValid: false,
				phoneError: 'TOO_SHORT',
				resolvedCountry: 'GB',
				currentCountry: 'HU',
				lockCountry: true
			})
		).toBe('COUNTRY_NOT_ALLOWED');
	});

	it('lockCountry is ignored without a current country', () => {
		expect(
			resolveValidationError({
				...base,
				resolvedCountry: 'GB',
				currentCountry: null,
				lockCountry: true
			})
		).toBeNull();
	});

	it('allowedCountries wins over validity', () => {
		expect(
			resolveValidationError({
				...base,
				isPhoneValid: false,
				phoneError: 'TOO_SHORT',
				resolvedCountry: 'GB',
				allowedCountries: ['US']
			})
		).toBe('COUNTRY_NOT_ALLOWED');
	});

	it('an allowed country falls through to validity', () => {
		expect(
			resolveValidationError({
				...base,
				isPhoneValid: false,
				phoneError: 'TOO_SHORT',
				allowedCountries: ['HU']
			})
		).toBe('TOO_SHORT');
	});

	it('empty allowedCountries means no restriction', () => {
		expect(
			resolveValidationError({ ...base, resolvedCountry: 'GB', allowedCountries: [] })
		).toBeNull();
	});

	it('valid number without restrictions → null', () => {
		expect(resolveValidationError(base)).toBeNull();
	});

	it('invalid with a granular reason → that reason', () => {
		expect(
			resolveValidationError({ ...base, isPhoneValid: false, phoneError: 'TOO_SHORT' })
		).toBe('TOO_SHORT');
	});

	it('invalid without a reason → INVALID', () => {
		expect(resolveValidationError({ ...base, isPhoneValid: false, phoneError: null })).toBe(
			'INVALID'
		);
	});
});
