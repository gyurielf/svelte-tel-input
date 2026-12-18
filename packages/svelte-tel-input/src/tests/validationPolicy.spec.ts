import { describe, it, expect } from 'vitest';
import {
	isFixableByTyping,
	nextShownError,
	resolveValidationPolicy,
	type ValidationEvent
} from '../lib/utils/validationPolicy';
import type { ValidationError } from '../lib/types';

const KEEP = undefined;
const UNFIXABLE = new Set<ValidationError>(['TOO_LONG', 'INVALID_COUNTRY', 'COUNTRY_NOT_ALLOWED']);

type Row = [
	preset: Parameters<typeof resolveValidationPolicy>[0],
	event: ValidationEvent,
	touched: boolean,
	shown: ValidationError,
	next: ValidationError,
	/** What the field shows afterwards; `undefined` (KEEP) = unchanged. */
	expected: ValidationError | undefined,
	extra?: { submitted?: boolean; fixable?: boolean }
];

// prettier-ignore
const rows: Row[] = [
	// legacy presets show everything (except blur in 'input')
	['always', 'input',    false, null,        'TOO_SHORT', 'TOO_SHORT'],
	['always', 'external', false, null,        'REQUIRED',  'REQUIRED'],
	['always', 'blur',     false, null,        'REQUIRED',  'REQUIRED'],
	['always', 'commit',   false, null,        'TOO_SHORT', 'TOO_SHORT'],
	['input',  'blur',     true,  null,        'TOO_SHORT', KEEP],
	['input',  'input',    false, 'TOO_SHORT', null,        null],

	// check always shows the result
	['submit', 'check',    false, null,        'REQUIRED',  'REQUIRED'],
	['eager',  'check',    false, null,        'TOO_SHORT', 'TOO_SHORT'],

	// before touch: silent for typing and parent changes
	['eager',  'input',    false, null,        'TOO_SHORT', KEEP],
	['eager',  'external', false, null,        'REQUIRED',  KEEP],
	['blur',   'external', false, null,        null,        KEEP],
	// ...and a parent change drops an error shown for the old value
	['eager',  'external', false, 'TOO_LONG',  'TOO_SHORT', null],

	// blur raises (eager/blur), not for submit
	['eager',  'blur',     false, null,        'TOO_SHORT', 'TOO_SHORT'],
	['blur',   'blur',     false, null,        'TOO_SHORT', 'TOO_SHORT'],
	['submit', 'blur',     true,  null,        'TOO_SHORT', KEEP],

	// REQUIRED waits for the first submit
	['eager',  'blur',     false, null,        'REQUIRED',  KEEP],
	['blur',   'blur',     true,  null,        'REQUIRED',  KEEP],
	// ...even when the field showed an error for the number it held
	['eager',  'blur',     true,  'TOO_SHORT', 'REQUIRED',  null],
	['blur',   'blur',     true,  'TOO_SHORT', 'REQUIRED',  null],
	['eager',  'external', true,  'TOO_SHORT', 'REQUIRED',  null],
	['blur',   'external', true,  'TOO_SHORT', 'REQUIRED',  null],
	['eager',  'external', true,  'TOO_SHORT', 'REQUIRED',  'REQUIRED',  { submitted: true }],
	['blur',   'blur',     true,  'TOO_SHORT', 'REQUIRED',  'REQUIRED',  { submitted: true }],
	['submit', 'external', true,  'TOO_SHORT', 'REQUIRED',  'REQUIRED',  { submitted: true }],

	// after the first submit: 'submit' raises on blur, REQUIRED may appear on blur
	['submit', 'blur',     true,  null,        'TOO_SHORT', 'TOO_SHORT', { submitted: true }],
	['submit', 'input',    true,  null,        'TOO_SHORT', KEEP,        { submitted: true }],
	['eager',  'blur',     true,  null,        'REQUIRED',  'REQUIRED',  { submitted: true }],
	['submit', 'external', true,  null,        'TOO_SHORT', 'TOO_SHORT', { submitted: true }],

	// touched, nothing shown: typing never raises a fixable error (raise: blur/submit)
	['eager',  'input',    true,  null,        'TOO_SHORT', KEEP],
	['submit', 'input',    true,  null,        'TOO_SHORT', KEEP],
	// ...but a parent change after touch may (raise: blur)
	['eager',  'external', true,  null,        'TOO_SHORT', 'TOO_SHORT'],

	// shown error, typing (clear: 'input'): fixed → clear; being fixed → keep, updated
	['eager',  'input',    true,  'TOO_SHORT', null,        null],
	['eager',  'input',    true,  'TOO_SHORT', 'TOO_SHORT', 'TOO_SHORT'],
	['eager',  'input',    true,  'INVALID',   'TOO_SHORT', 'TOO_SHORT'],
	['submit', 'input',    true,  'REQUIRED',  'TOO_SHORT', 'TOO_SHORT', { submitted: true }],
	['eager',  'input',    true,  'TOO_SHORT', 'INVALID',   'INVALID',   { fixable: false }],
	['eager',  'input',    true,  'INVALID',   'TOO_LONG',  'TOO_LONG'],
	// ...even before touch (an error raised by typing or a paste)
	['eager',  'input',    false, 'TOO_LONG',  'TOO_SHORT', 'TOO_SHORT'],
	// ...but clearing the field to retype isn't flagged before the first submit
	['eager',  'input',    true,  'TOO_SHORT', 'REQUIRED',  null],
	['eager',  'input',    true,  'TOO_SHORT', 'REQUIRED',  'REQUIRED',  { submitted: true }],
	[{ raise: 'input', clear: 'input' }, 'input', true, 'TOO_SHORT', 'REQUIRED', null],
	// clear: 'blur' keeps the error while typing
	['blur',   'input',    true,  'TOO_SHORT', null,        KEEP],
	['blur',   'blur',     true,  'TOO_SHORT', null,        null],
	// raise: 'input' updates the shown error too
	[{ raise: 'input', clear: 'input' }, 'input', true, 'INVALID', 'TOO_SHORT', 'TOO_SHORT'],

	// valid stays valid; blur confirms
	['eager',  'input',    true,  null,        null,        KEEP],
	['eager',  'blur',     true,  null,        null,        null],

	// a paste, drop or autofill is judged like a blur
	['eager',  'commit',   false, null,        'TOO_SHORT', 'TOO_SHORT'],
	['eager',  'commit',   false, null,        'REQUIRED',  KEEP],
	['blur',   'commit',   true,  'TOO_SHORT', null,        null],
	['submit', 'commit',   false, null,        'INVALID',   KEEP],

	// object form
	[{ raise: 'input', clear: 'blur' }, 'input', false, null,        'TOO_SHORT', 'TOO_SHORT'],
	[{ raise: 'input', clear: 'blur' }, 'input', false, 'TOO_SHORT', null,        KEEP],
	[{ raise: 'input', clear: 'blur' }, 'input', false, null,        'REQUIRED',  KEEP],
	[{ raise: 'blur', clear: 'input' }, 'input', true,  'TOO_SHORT', null,        null],

	// errors typing can't fix: raised while typing by 'eager', even untouched
	['eager',  'input',    false, null,        'COUNTRY_NOT_ALLOWED', 'COUNTRY_NOT_ALLOWED'],
	['eager',  'input',    false, null,        'TOO_LONG',            'TOO_LONG'],
	['eager',  'input',    false, null,        'INVALID_COUNTRY',     'INVALID_COUNTRY'],
	['eager',  'input',    false, null,        'INVALID',             'INVALID', { fixable: false }],
	['eager',  'input',    false, null,        'INVALID_LENGTH',      KEEP],
	['eager',  'input',    false, null,        'NOT_A_NUMBER',        KEEP],
	['blur',   'input',    true,  null,        'COUNTRY_NOT_ALLOWED', KEEP],
	['submit', 'input',    true,  null,        'TOO_LONG',            KEEP],
	[{ raise: 'blur', clear: 'blur', unfixableOnInput: true }, 'input', false, null, 'TOO_LONG', 'TOO_LONG']
];

describe('nextShownError', () => {
	it.each(rows)(
		'%j on %s (touched=%s, shown=%s, next=%s) → %s',
		(preset, event, touched, shown, next, expected, extra = {}) => {
			expect(
				nextShownError(resolveValidationPolicy(preset), {
					event,
					touched,
					submitted: extra.submitted ?? false,
					shown,
					next,
					fixable: extra.fixable ?? !UNFIXABLE.has(next)
				})
			).toBe(expected);
		}
	);

	it("'eager' preset has the same timing as { raise: 'blur', clear: 'input', unfixableOnInput: true }", () => {
		const preset = resolveValidationPolicy('eager');
		const custom = resolveValidationPolicy({
			raise: 'blur',
			clear: 'input',
			unfixableOnInput: true
		});
		expect(preset).toEqual(custom);
	});

	it('defaults to eager', () => {
		expect(resolveValidationPolicy(undefined)).toEqual(resolveValidationPolicy('eager'));
	});
});

describe('isFixableByTyping', () => {
	// prettier-ignore
	const cases: [ValidationError, string, Parameters<typeof isFixableByTyping>[2], boolean][] = [
		[null,                  '',                  'US', true],
		['REQUIRED',            '',                  'US', true],
		['NOT_A_NUMBER',        '+',                 null, true],
		['TOO_LONG',            '+1 201 555 01234',  null, false],
		['INVALID_COUNTRY',     '+999',              null, false],
		['COUNTRY_NOT_ALLOWED', '+36 20',            'US', false],
		// more digits can still fix it
		['TOO_SHORT',           '(201) 555',         'US', true],
		['TOO_SHORT',           '+1 201 555',        null, true],
		// full length: the next digit is rejected, so the error is final
		['INVALID',             '023 456 7890',      'US', false],
		['INVALID',             '+1 023 456 7890',   null, false],
		['INVALID',             '+36 99 123 4567',   null, false]
	];
	it.each(cases)('%s for %j (%s) → %s', (error, displayed, country, expected) => {
		expect(isFixableByTyping(error, displayed, country)).toBe(expected);
	});
});
