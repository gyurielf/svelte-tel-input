import {
	AsYouType,
	Metadata,
	getExampleNumber,
	formatIncompletePhoneNumber,
	validatePhoneNumberLength
} from 'libphonenumber-js/max/es6';
import type { Country, DetailedValue, ValidationError } from '#lib/types/index.js';
import type { CountryCode } from 'libphonenumber-js';
import { examplePhoneNumbers, countries } from '#lib/assets/index.js';
import { getCountryByIso2 } from './countryHelpers.js';

export const generatePlaceholder = (
	country: CountryCode,
	{ spaces, format }: { spaces: boolean; format?: 'international' | 'national' } = {
		spaces: true,
		format: 'international'
	}
) => {
	const examplePhoneNumber = getExampleNumber(country, examplePhoneNumbers);
	if (examplePhoneNumber) {
		if (format === 'national') {
			return toNationalFormat(
				examplePhoneNumber.formatInternational().trim(),
				examplePhoneNumber.countryCallingCode,
				spaces
			);
		}
		return spaces ? examplePhoneNumber.formatInternational().trim() : examplePhoneNumber.number;
	} else {
		console.error(`No country found with this country code: ${country}`);
		return '';
	}
};

// ---------------------------------------------------------------------------
// Phone-number normalizer
// ---------------------------------------------------------------------------

export const normalizeForLibphonenumber = (input: string): string => {
	let value = '';
	for (let i = 0; i < input.length; i++) {
		const ch = input[i];
		if (ch >= '0' && ch <= '9') {
			value += ch;
			continue;
		}
		if (ch === '+' && value.length === 0) {
			value += ch;
		}
	}
	return value;
};

// An extension marker followed by the extension digits at the very end of the text:
// `;ext=45`, `ext. 45`, `extension 45`, `x45` (after a space, digit or punctuation)
// and `#45`. The digits must run to the end, so letters inside a vanity number such
// as `1-800-NEXT-DAY` are not mistaken for a marker.
const EXTENSION_RE =
	/\s*(?:;\s*ext\s*=|\b(?:extension|extn|ext)\b\.?|(?<=[\s\d.)-])x|#)\s*[:.]?\s*\d{1,10}\s*#?\s*$/i;

/**
 * Split raw text (e.g. a paste) at a trailing extension marker. `number` is the
 * text before the marker; `extension` is the cut-off part, trimmed, or `null` when
 * there is no extension.
 */
export const splitExtension = (raw: string): { number: string; extension: string | null } => {
	const match = EXTENSION_RE.exec(raw);
	if (!match || !/\d/.test(raw.slice(0, match.index))) return { number: raw, extension: null };
	return { number: raw.slice(0, match.index), extension: match[0].trim() };
};

export const capToMaxValidLength = (input: string, defaultCountryIso2?: string): string => {
	let capped = input;

	const hasPlus = capped.startsWith('+');
	const digitsOnly = capped.replace(/[^0-9]/g, '');
	if (digitsOnly.length > 15) {
		const first15 = digitsOnly.slice(0, 15);
		capped = hasPlus ? `+${first15}` : first15;
	}

	while (capped.length > 1 && capped !== '+') {
		const res = defaultCountryIso2
			? validatePhoneNumberLength(capped, defaultCountryIso2 as CountryCode)
			: validatePhoneNumberLength(capped);
		if (res !== 'TOO_LONG') break;
		capped = capped.slice(0, -1);
	}
	return capped;
};

/** True when `normalized` (output of normalizeForLibphonenumber) exceeds the maximum length. */
export const isTooLong = (normalized: string, defaultCountryIso2?: string): boolean => {
	const digits = normalized.replace(/[^0-9]/g, '');
	if (digits.length > 15) return true;
	if (!digits) return false;
	const country = normalized.startsWith('+')
		? undefined
		: (defaultCountryIso2 as CountryCode | undefined);
	const res = country
		? validatePhoneNumberLength(normalized, country)
		: validatePhoneNumberLength(normalized);
	return res === 'TOO_LONG';
};

const formatNanp = (e164ish: string): string => {
	if (!e164ish.startsWith('+1')) return e164ish;
	const digits = e164ish.replace(/[^0-9]/g, '');
	const national = digits.slice(1);
	const a = national.slice(0, 3);
	const b = national.slice(3, 6);
	const c = national.slice(6, 10);
	let rest = '';
	if (national.length <= 3) rest = a;
	else if (national.length <= 6) rest = `${a} ${b}`;
	else rest = `${a} ${b} ${c}`;
	return `+1 ${rest}`.trimEnd();
};

const stripSpecialChars = (s: string): string =>
	s
		.replace(/[().\-/]/g, ' ')
		.replace(/\s{2,}/g, ' ')
		.trim();

const stripCallingCode = (internationalFormat: string, countryCallingCode: string): string =>
	internationalFormat.slice(countryCallingCode.length + 1).trim();

const nationalPrefixCache = new Map<string, string | null>();

/** The country's national (trunk) prefix, e.g. `'0'` for GB, `'06'` for HU; `null` when none. */
const getNationalPrefix = (iso2: string): string | null => {
	const cached = nationalPrefixCache.get(iso2);
	if (cached !== undefined) return cached;
	const metadata = new Metadata();
	metadata.selectNumberingPlan(iso2 as CountryCode);
	// `nationalPrefix()` exists at runtime but is missing from the bundled typings.
	const plan = metadata.numberingPlan as unknown as
		{ nationalPrefix?: () => string | number | undefined } | undefined;
	const raw = plan?.nationalPrefix?.();
	const prefix = typeof raw === 'string' && raw.length > 0 ? raw : null;
	nationalPrefixCache.set(iso2, prefix);
	return prefix;
};

export const toNationalFormat = (
	internationalFormat: string,
	countryCallingCode: string,
	spaces: boolean
): string => {
	const prefix = `+${countryCallingCode} `;
	const national = internationalFormat.startsWith(prefix)
		? internationalFormat.slice(prefix.length)
		: internationalFormat;
	return spaces ? national : national.replace(/\s/g, '');
};

export const parsePhoneInput = (
	input: string,
	country: Country | undefined,
	{ capLength = true }: { capLength?: boolean } = {}
): DetailedValue => {
	const normalized = normalizeForLibphonenumber(input);
	const defaultCountryIso2 = country?.iso2;
	const capped = capLength
		? capToMaxValidLength(
				normalized,
				normalized.startsWith('+') ? undefined : defaultCountryIso2
			)
		: normalized;

	const asYouType = new AsYouType({
		defaultCountry: country?.iso2,
		defaultCallingCode: country?.dialCode
	});
	asYouType.input(capped);
	const phone = asYouType.getNumber();
	const countryCallingCode = asYouType.getCallingCode() || phone?.countryCallingCode || null;
	const libCountry = asYouType.getCountry() ?? null;
	// International input: never attribute the number to the selected country
	// unless the calling code actually matches it (e.g. `+800…`, a half-typed `+44…`).
	const countryCode = capped.startsWith('+')
		? (libCountry ?? (country && countryCallingCode === country.dialCode ? country.iso2 : null))
		: (libCountry ?? country?.iso2 ?? null);
	const formatInternational = phone?.formatInternational() || null;
	const formatNational = phone?.formatNational() || null;
	const nationalNumber = phone?.nationalNumber || null;

	let formattedNumber: string | null = null;
	if (capped) {
		if (capped.startsWith('+')) {
			let raw = formatIncompletePhoneNumber(capped) || capped;
			if (countryCallingCode === '1' && (countryCode === 'US' || countryCode === 'CA')) {
				raw = formatNanp(capped);
			}
			formattedNumber = stripSpecialChars(raw);
		} else if (defaultCountryIso2) {
			const formatted = formatIncompletePhoneNumber(
				capped,
				defaultCountryIso2 as CountryCode
			);
			if (formatted === capped && country?.dialCode) {
				// Calling-code leak: libphonenumber consumed a leading digit that
				// equals the country calling code as the code itself, so
				// nationalNumber is shorter than what the user typed (e.g. US "11"
				// → nationalNumber "1"). Those digits are national input, not a
				// trunk prefix — fall through to the synthesis branch below so the
				// typed digit is preserved instead of being sliced off.
				const isCallingCodeLeak =
					!!countryCallingCode &&
					capped.startsWith(countryCallingCode) &&
					phone?.nationalNumber === capped.slice(countryCallingCode.length);
				if (phone && phone.nationalNumber !== capped && !isCallingCodeLeak) {
					// Trunk-prefixed input that libphonenumber can't format yet (e.g. GB
					// "07…"). Build the display from the user's own digits: the trunk
					// prefix as typed, then the remainder formatted like national
					// significant digits. Never rebuild from phone.nationalNumber: for
					// GG/JE/IM libphonenumber rewrites short local numbers into a
					// different area code (07781… → 1481 773…).
					const trunk = getNationalPrefix(defaultCountryIso2);
					if (trunk && capped.startsWith(trunk)) {
						const rest = capped.slice(trunk.length);
						const restFormatted = rest
							? stripCallingCode(
									formatIncompletePhoneNumber(`+${country.dialCode}${rest}`),
									country.dialCode
								)
							: '';
						formattedNumber = stripSpecialChars(`${trunk}${restFormatted}`);
					} else {
						formattedNumber =
							formatInternational && countryCallingCode
								? stripCallingCode(formatInternational, countryCallingCode)
								: stripSpecialChars(capped);
					}
				} else {
					// National significant digits (partial or complete, no trunk prefix).
					// Synthesize an international string to get consistent spacing from
					// the first digit, then strip "+{dialCode} ".
					const intl = formatIncompletePhoneNumber(`+${country.dialCode}${capped}`);
					formattedNumber = stripSpecialChars(stripCallingCode(intl, country.dialCode));
				}
			} else {
				formattedNumber = stripSpecialChars(formatted || capped);
			}
		} else {
			formattedNumber = capped;
		}
	}
	const phoneNumber = phone?.number || null;
	const uri = phone?.getURI() || null;

	const isValid = asYouType.isValid();

	let phoneValidationError: ValidationError = null;
	if (!isValid && capped) {
		const lengthResult = defaultCountryIso2
			? validatePhoneNumberLength(capped, defaultCountryIso2 as CountryCode)
			: validatePhoneNumberLength(capped);
		phoneValidationError = lengthResult ?? 'INVALID';
	}

	return {
		countryCallingCode,
		countryCode,
		e164: phoneNumber,
		formatInternational,
		formatNational,
		formatOriginal:
			formatInternational && countryCallingCode
				? stripCallingCode(formatInternational, countryCallingCode)
				: null,
		formattedNumber,
		isPossible: asYouType.isPossible(),
		isPhoneValid: isValid,
		isValid,
		nationalNumber,
		phoneNumber,
		uri,
		validationError: phoneValidationError
	};
};

/**
 * Parse a raw phone number string into a `DetailedValue`.
 *
 * @param raw     - The raw input (E.164, national, or incomplete).
 * @param country - Optional ISO 3166-1 alpha-2 country code used as the
 *                  default country when the number has no leading `+`.
 *
 * Never truncates: over-long input is reported as `TOO_LONG`.
 */
export const parse = (raw: string, country?: CountryCode | null): DetailedValue => {
	const countryObj = country ? getCountryByIso2(country) : undefined;
	return parsePhoneInput(raw, countryObj, { capLength: false });
};

/**
 * Normalize a raw phone number string to E.164 format.
 * Returns `null` when the number cannot be parsed or is not valid.
 *
 * @param raw     - The raw input (E.164, national, or incomplete).
 * @param country - Optional ISO 3166-1 alpha-2 country code used as the
 *                  default country when the number has no leading `+`.
 */
export const normalizeToE164 = (raw: string, country?: CountryCode | null): string | null => {
	const result = parse(raw, country);
	return result.isValid ? (result.e164 ?? null) : null;
};

/**
 * Return a subset of the full `countries` list filtered to the given codes,
 * preserving the order of `codes`.
 *
 * Useful for building country-picker dropdowns that only show relevant countries
 * and for pairing with the `allowedCountries` option.
 *
 * @param codes - ISO 3166-1 alpha-2 country codes to include (e.g. `['US', 'HU', 'GB']`).
 */
export const pickCountries = (codes: CountryCode[]): Country[] => {
	const set = new Set(codes);
	const map = new Map<CountryCode, Country>();
	for (const c of countries) {
		if (set.has(c.iso2)) map.set(c.iso2, c);
	}
	return codes.filter((code) => map.has(code)).map((code) => map.get(code)!);
};
