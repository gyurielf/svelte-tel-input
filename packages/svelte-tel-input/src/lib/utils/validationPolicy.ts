import type {
	CountryCode,
	TelInputOptions,
	ValidationError,
	ValidationTiming
} from '#lib/types/index.js';
import { isTooLong, normalizeForLibphonenumber } from '#lib/utils/helpers.js';

/**
 * What caused a validation pass.
 * - `'input'`: the user typed or deleted.
 * - `'commit'`: a paste, drop or autofill, a finished entry. Judged like a blur,
 *   but doesn't mark the field touched.
 * - `'blur'`: the field lost focus.
 * - `'external'`: the parent changed `value`, `country`, `required` or the
 *   validation options, or the component mounted with a value.
 * - `'check'`: `api.checkValidity()` or the native `invalid` event (form submit).
 */
export type ValidationEvent = 'input' | 'commit' | 'blur' | 'external' | 'check';

export type ResolvedValidationPolicy = Required<ValidationTiming> & {
	/** `'always'` / `'input'`: report every pass, as before validation timing existed. */
	legacy: boolean;
	/** Whether a blur validates at all (`false` only for `'input'`). */
	blurValidates: boolean;
	/** `REQUIRED` (empty field) waits for the first submit. */
	requiredOnSubmit: boolean;
};

/** Errors no amount of extra digits can fix, whatever the length. */
const ALWAYS_UNFIXABLE: ReadonlySet<ValidationError> = new Set<ValidationError>([
	'TOO_LONG',
	'INVALID_COUNTRY',
	'COUNTRY_NOT_ALLOWED'
]);

/**
 * Can more typing still fix `error`? `false` when the error is one of the
 * unfixable codes, or when the number already has its maximum length: the input
 * rejects the next digit (same `isTooLong` check as the input action), so the
 * user has to delete or change something. `REQUIRED` and `NOT_A_NUMBER` (a lone
 * `+`) are always fixable.
 */
export const isFixableByTyping = (
	error: ValidationError,
	displayed: string,
	country: CountryCode | null | undefined
): boolean => {
	if (error === null || error === 'REQUIRED' || error === 'NOT_A_NUMBER') return true;
	if (ALWAYS_UNFIXABLE.has(error)) return false;
	const normalized = normalizeForLibphonenumber(displayed);
	if (!/\d/.test(normalized)) return true;
	return !isTooLong(normalized + '0', country ?? undefined);
};

const policy = (
	timing: Required<ValidationTiming>,
	extra: Partial<ResolvedValidationPolicy> = {}
): ResolvedValidationPolicy => ({
	...timing,
	legacy: false,
	blurValidates: true,
	requiredOnSubmit: true,
	...extra
});

const PRESETS: Record<string, ResolvedValidationPolicy> = {
	always: policy(
		{ raise: 'input', clear: 'input', unfixableOnInput: true },
		{ legacy: true, requiredOnSubmit: false }
	),
	input: policy(
		{ raise: 'input', clear: 'input', unfixableOnInput: true },
		{ legacy: true, requiredOnSubmit: false, blurValidates: false }
	),
	blur: policy({ raise: 'blur', clear: 'blur', unfixableOnInput: false }),
	eager: policy({ raise: 'blur', clear: 'input', unfixableOnInput: true }),
	submit: policy({ raise: 'submit', clear: 'input', unfixableOnInput: false })
};

/** Turns a `validateOn` option (preset name or `{ raise, clear }`) into a policy. */
export const resolveValidationPolicy = (
	validateOn: TelInputOptions['validateOn'] = 'eager'
): ResolvedValidationPolicy => {
	if (typeof validateOn === 'string') return PRESETS[validateOn] ?? PRESETS.eager;
	return policy({
		raise: validateOn.raise,
		clear: validateOn.clear,
		unfixableOnInput: validateOn.unfixableOnInput ?? false
	});
};

export interface ValidityContext {
	event: ValidationEvent;
	/** Blurred or checked since mount or the last `reset()`. */
	touched: boolean;
	/** Checked (submitted) since mount or the last `reset()`. */
	submitted: boolean;
	/** The error currently shown, `null` when the field is shown as valid. */
	shown: ValidationError;
	/** The new validation result. */
	next: ValidationError;
	/** Whether more typing can still fix `next` (see {@link isFixableByTyping}). */
	fixable: boolean;
}

/**
 * Decides what the field shows after a validation pass: the error to show
 * (`null` = shown as valid), or `undefined` to keep showing what it shows now.
 * What is shown goes to `valid` / `validationError`, `aria-invalid` and
 * `onValidityChange`. The live result (`validity`, `api.getValidity()`,
 * `detailedValue`) is not affected.
 *
 * The rule: while typing, show only errors that more typing can't fix; show
 * everything else on blur (or submit); keep a shown error, updated, while the user
 * fixes it and clear it as soon as it is fixed. An emptied field is not flagged
 * `REQUIRED` before the first submit.
 *
 * - `raise` is the earliest event that may show a NEW error; later events may too
 *   (input → blur → check). After the first submit, `'submit'` acts as `'blur'`
 *   and `REQUIRED` may appear on blur.
 * - `clear` is when an error that is already shown may clear or change.
 * - Before the field is touched (first blur or check), parent changes never raise
 *   unless `raise: 'input'`.
 * - `unfixableOnInput` raises errors that more typing can't fix while typing.
 * - A paste, drop or autofill (`'commit'`) is judged like a blur.
 * - `check` always shows the result.
 */
export const nextShownError = (
	p: ResolvedValidationPolicy,
	ctx: ValidityContext
): ValidationError | undefined => {
	const { touched, submitted, shown, next, fixable } = ctx;
	if (ctx.event === 'check') return next;
	if (ctx.event === 'blur' && !p.blurValidates) return undefined;
	if (p.legacy) return next;

	const event = ctx.event === 'commit' ? 'blur' : ctx.event;
	const raise = submitted && p.raise === 'submit' ? 'blur' : p.raise;
	const requiredWaits = p.requiredOnSubmit && !submitted;

	if (event === 'input') {
		if (shown !== null) {
			if (p.clear !== 'input') return undefined;
			// Clearing the field to retype isn't a new mistake: REQUIRED waits for submit.
			if (next === 'REQUIRED' && requiredWaits) return null;
			// Keep the error, updated, until the number is valid: its clearing is the
			// signal that the fix worked.
			return next;
		}
		if (next === null) return undefined;
		if (p.unfixableOnInput && !fixable) return next;
		if (raise !== 'input') return undefined;
		if (next === 'REQUIRED' && requiredWaits) return undefined;
		return next;
	}

	// 'blur' (or a commit) and 'external'.
	if (event === 'external' && !touched && raise !== 'input') {
		// An error shown for the old value no longer applies; raise nothing new.
		return shown === null ? undefined : null;
	}
	// An emptied field isn't flagged before the first submit, even if it showed an
	// error for the number it held.
	if (next === 'REQUIRED' && requiredWaits) return shown === null ? undefined : null;
	if (shown !== null || next === null) return next;
	if (raise === 'submit') return undefined;
	return next;
};
