import type { CountryCode, DetailedValue, ValidationError } from '#lib/types/index.js';
import { guessCountryByPartialNumber } from '#lib/utils/countryHelpers.js';

/** Input with no digits and no `+` counts as empty (e.g. "", "   ", "abc"). */
export const isEffectivelyEmpty = (raw: string | null | undefined): boolean =>
	!/[0-9+]/.test(raw ?? '');

/**
 * The country a typed number belongs to, for validation purposes. This is the
 * only definition of "which country is this number".
 * - National input: the parsed country, else the selected country.
 * - International input: the parsed country, else a full dial-code match, else
 *   `null` (a number that belongs to no country, such as `+800`, or a calling
 *   code that isn't complete yet).
 */
export const resolveCountry = (
	raw: string,
	detail: Pick<DetailedValue, 'countryCode'> | null | undefined,
	selected: CountryCode | null | undefined
): CountryCode | null => {
	if (detail?.countryCode) return detail.countryCode;
	if (!raw.trimStart().startsWith('+')) return selected ?? null;
	const guess = guessCountryByPartialNumber({
		partialE164Number: raw,
		currentCountryIso2: selected ?? null
	});
	return guess.fullDialCodeMatch ? (guess.country?.iso2 ?? null) : null;
};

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
 * Order: empty → country-less valid number under a restriction → `lockCountry`
 * → `allowedCountries` → number validity.
 * Country restrictions win over validity, so a disallowed country is reported
 * as such even while its number is still incomplete.
 */
export const resolveValidationError = (i: ValidationInput): ValidationError => {
	if (i.isEmpty) return i.required ? 'REQUIRED' : null;
	// A valid number that belongs to no country (e.g. `+800` freephone) can't
	// satisfy a country restriction.
	const restricted =
		!!i.allowedCountries?.length || (!!i.lockCountry && i.currentCountry != null);
	if (restricted && i.resolvedCountry == null && i.isPhoneValid) return 'COUNTRY_NOT_ALLOWED';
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
