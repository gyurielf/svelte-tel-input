import type { CountryCode, ValidationError } from '#lib/types/index.js';

/** Input with no digits and no `+` counts as empty (e.g. "", "   ", "abc"). */
export const isEffectivelyEmpty = (raw: string | null | undefined): boolean =>
	!/[0-9+]/.test(raw ?? '');

export interface ValidationInput {
	isEmpty: boolean;
	isPhoneValid: boolean;
	/** libphonenumber's granular reason when the number itself is invalid. */
	phoneError: ValidationError;
	resolvedCountry: CountryCode | null | undefined;
	currentCountry: CountryCode | null | undefined;
	required?: boolean | null;
	allowedCountries?: CountryCode[];
	lockCountry?: boolean;
}

/**
 * The validation rules, shared by `<TelInput>` and `validateTelInput`.
 * Order: empty → `lockCountry` → `allowedCountries` → number validity.
 * Country restrictions win over validity, so a disallowed country is reported
 * as such even while its number is still incomplete.
 */
export const resolveValidationError = (i: ValidationInput): ValidationError => {
	if (i.isEmpty) return i.required ? 'REQUIRED' : null;
	if (
		i.lockCountry &&
		i.currentCountry != null &&
		i.resolvedCountry != null &&
		i.resolvedCountry !== i.currentCountry
	) {
		return 'COUNTRY_NOT_ALLOWED';
	}
	if (
		i.allowedCountries?.length &&
		i.resolvedCountry != null &&
		!i.allowedCountries.includes(i.resolvedCountry)
	) {
		return 'COUNTRY_NOT_ALLOWED';
	}
	if (i.isPhoneValid) return null;
	return i.phoneError ?? 'INVALID';
};
