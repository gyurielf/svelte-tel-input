import type { CountryCode } from 'libphonenumber-js';
import type { HTMLInputAttributes } from 'svelte/elements';

export interface Country {
	id: string;
	label: string;
	name: string;
	iso2: CountryCode;
	/** International dial code */
	dialCode: string;
	/** Order (if >1 country with the same dial code) */
	priority: number;
	areaCodes: string[] | null;
}

export interface DetailedValue {
	countryCode?: CountryCode | null;
	isPossible: boolean;
	/**
	 * Whether the phone number itself is valid according to libphonenumber-js,
	 * regardless of any application-level constraints (e.g. `allowedCountries`).
	 * Use `isValid` as the source of truth for overall form validity.
	 */
	isPhoneValid: boolean;
	/**
	 * Overall validity: `true` only when the number is valid **and** all
	 * component-level constraints (e.g. `allowedCountries`) are satisfied.
	 * This is the field you should check in your application logic.
	 */
	isValid: boolean;
	phoneNumber: string | null;
	countryCallingCode: string | null;
	formattedNumber: string | null;
	formatOriginal: string | null;
	nationalNumber: string | null;
	formatInternational: string | null;
	formatNational: string | null;
	uri: string | null;
	e164: string | null;
	/** Granular validation error when `isValid` is `false`. */
	validationError: ValidationError;
}

/**
 * A parse result carried from the input action to the component, alongside the
 * country it was parsed with, so the component can reuse it instead of parsing
 * the same input a second time.
 */
export interface PreParsed {
	detail: DetailedValue;
	countryIso2: CountryCode | null;
}

/**
 * Why `onReject` fired: an edit, or part of it, was refused.
 */
export interface RejectDetail {
	/**
	 * - `'TOO_LONG'`: the edit would make the number longer than any valid number.
	 *   Same code as `ValidationError`, but the refused part never reached `value`,
	 *   so `validationError` is not set.
	 * - `'EXTENSION'`: a pasted, dropped or autofilled number ended with an extension
	 *   (`ext. 45`, `x45`, `#45`, `;ext=45`). The extension was cut off at its marker
	 *   and the number before it was kept.
	 */
	reason: 'TOO_LONG' | 'EXTENSION';
	/**
	 * Where the refused edit came from. A typed character (`'key'`) or an over-long
	 * paste, drop or autofill into the middle of the number is refused as a whole, and
	 * the field is left as it was. An over-long paste, drop or autofill at the end (or
	 * into an empty field) is trimmed from the end: the kept part goes in and
	 * `rejected` holds the dropped digits.
	 */
	source: 'key' | 'paste' | 'drop' | 'autofill';
	/** The text that was refused: the typed digit, the pasted text, the trimmed digits or the extension. */
	rejected: string;
}

/**
 * The reason the current phone number input is invalid.
 * - `'REQUIRED'` — field is empty and `required` is `true`
 * - `'COUNTRY_NOT_ALLOWED'` — the resolved country is not in `options.allowedCountries`, or `options.lockCountry` rejects an international number that resolves to a different country than the locked one
 * - `'TOO_SHORT'` — number has too few digits
 * - `'TOO_LONG'` — number has too many digits
 * - `'NOT_A_NUMBER'` — input does not look like a phone number at all
 * - `'INVALID_COUNTRY'` — country code is not recognized
 * - `'INVALID_LENGTH'` — number length doesn't match any valid length for the country
 * - `'INVALID'` — fallback when the specific reason cannot be determined
 * - `null` — no error (input is valid)
 */
export type ValidationError =
	| 'REQUIRED'
	| 'COUNTRY_NOT_ALLOWED'
	| 'TOO_SHORT'
	| 'TOO_LONG'
	| 'NOT_A_NUMBER'
	| 'INVALID_COUNTRY'
	| 'INVALID_LENGTH'
	| 'INVALID'
	| null;

export interface TelInputOptions {
	/**
	 * It generates a placeholder into your input for the selected country. E.g. if the country is `US`, the placeholder will be `201 555 0123` by default.
	 * If you need other format, you can use tha `national` -> `(201) 555-0123` and `international` -> `+1 201 555 0123` mode.
	 * @default true
	 */

	autoPlaceholder?: boolean;
	/**
	 * Allow or disallow spaces in the input field
	 * @default true
	 */
	spaces?: boolean;
	/**
	 * Control when validation is triggered.
	 * @default 'always'
	 */
	validateOn?: 'input' | 'blur' | 'always';
	/**
	 * Restrict validation to a specific set of countries.
	 * When provided, any resolved country that is not in this list will cause
	 * the field to be marked invalid with `validationError = 'COUNTRY_NOT_ALLOWED'`.
	 * Pass `undefined` (or omit) to allow all countries.
	 */
	allowedCountries?: CountryCode[];
	/**
	 * Prevent the country from changing when the user types a different
	 * international dial code (e.g. `+1`, `+36`).
	 * The input stays locked to the current `country` (or `defaultCountry`).
	 * @default false
	 */
	lockCountry?: boolean;
}

export interface Props extends HTMLInputAttributes {
	/**
	 * Autocomplete attribute for autofill hints (e.g. 'tel', 'tel-national').
	 */
	autocomplete?: AutoFill | null;
	/** You can set the classes of the input field*/
	class?: string;
	/** You can disable the component and set the disabled attribute of the input field */
	disabled?: boolean;
	/** You can set the id attribute of the input field */
	id?: string;
	/** You can set the name attribute of the input field */
	name?: string | null;
	/** It will overwrite the autoPlaceholder ! */
	placeholder?: string | null;
	/** You can set the readonly attribute of the input field */
	readonly?: boolean | null;
	/** Set the required attribute on the input element */
	required?: boolean | null;
	/** You can set the size attribute of the input field */
	size?: number | null;
	/** The core value of the input, this is the only one what you can store. It's an E164 phone number.*/
	value: string;
	/** It accepts any Country Code Alpha-2 (ISO 3166) -- DEFAULT COUNTRY */
	country?: CountryCode | null | undefined;
	/**
	 * Country to restore when `api.reset()` is called without `{ country: true }`.
	 * If not set, `reset()` clears `country` to `null`.
	 */
	defaultCountry?: CountryCode | null;
	/** Detailed parse of the E164 phone number */
	detailedValue?: Readonly<Partial<DetailedValue> | null>;
	/** Validity of the input based on the config settings. */
	valid?: boolean;
	/** The reason the current value is invalid, or `null` when valid. */
	validationError?: Readonly<ValidationError>;
	/** You can turn on and off certain features by this object */
	options?: TelInputOptions;
	/** Binding to the underlying `<input>` element */
	el?: HTMLInputElement | undefined;
	/**
	 * Run runtime type-checking on incoming props, throwing a descriptive
	 * `TypeError` on a mismatch. Off by default so it adds nothing to production
	 * bundles; enable it (e.g. in development) to catch malformed props early.
	 * @default false
	 */
	validateProps?: boolean;
	/**
	 * Callback fired when the country changes (auto-detected or user-selected).
	 * @param newCountry The new country code or null.
	 */
	onCountryChange?: (newCountry: CountryCode | null) => void;
	/**
	 * Callback fired when validity changes.
	 * @param newValidity The new validity state.
	 * @param error The validation error type.
	 */
	onValidityChange?: (newValidity: boolean, error: Readonly<ValidationError>) => void;
	/**
	 * Callback fired when the value or details change.
	 * @param newValue The new E164 value.
	 * @param newDetails The new detailed value object.
	 */
	onValueChange?: (newValue: string, newDetails: Readonly<Partial<DetailedValue> | null>) => void;
	/**
	 * Callback fired on parse or validation errors.
	 * @param error The error message.
	 */
	onError?: (error: string) => void;
	/**
	 * Callback fired when an edit, or part of it, is refused. A digit typed into a
	 * number that is already at its maximum length, or an over-long paste into the
	 * middle of the number, is refused as a whole: `value` does not change and
	 * `onValueChange` does not fire. An over-long paste at the end is trimmed, and an
	 * extension is cut off a pasted number: the kept part goes in as usual, then
	 * `onReject` fires. Use it to give the user a cue, such as a polite live-region
	 * message ("Maximum length reached").
	 * @param detail Why and what was refused.
	 */
	onReject?: (detail: RejectDetail) => void;
	/**
	 * Callback fired after component initialization.
	 */
	onLoad?: () => void;
	/**
	 * Controls how the initial `value` is displayed in the input field.
	 * - `'international'` — displays the number with the country dial code prefix (e.g. `+36 20 123 4567`). This is the default.
	 * - `'national'` — displays the national part only (e.g. `20 123 4567`), while `value` remains E164. The `country` prop will be auto-detected from the value if not explicitly set.
	 *
	 * This only affects the initial render and outside change from the provided `value` prop; user input behaviour is unchanged.
	 * @default 'international'
	 */
	initialFormat?: 'international' | 'national';
	/**
	 * Controls the format of the auto-generated placeholder (when `autoPlaceholder` is enabled).
	 * - `'international'` — placeholder includes the country dial code prefix (e.g. `+1 201 555 0123`).
	 * - `'national'` — placeholder shows the national part only (e.g. `201 555 0123`).
	 *
	 * When not provided, `initialFormat` is used as the fallback. If neither is provided, defaults to `'international'`.
	 */
	placeholderFormat?: 'international' | 'national';
}

export type { CountryCode };
