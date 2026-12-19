import { describe, it, expect } from 'vitest';
import { parse, normalizeToE164, pickCountries } from '../lib/utils/index.js';
import { parsePhoneInput, splitExtension } from '../lib/utils/helpers.js';
import { getCountryByIso2 } from '../lib/utils/countryHelpers.js';

describe('parse()', () => {
	it('parses a full E.164 number without a country hint', () => {
		const result = parse('+12154567890');
		expect(result.isValid).toBe(true);
		expect(result.e164).toBe('+12154567890');
		expect(result.countryCode).toBe('US');
	});

	it('parses a national number given a country hint', () => {
		const result = parse('2154567890', 'US');
		expect(result.isValid).toBe(true);
		expect(result.e164).toBe('+12154567890');
		expect(result.countryCode).toBe('US');
	});

	it('returns isValid: false for garbage input', () => {
		const result = parse('not-a-phone');
		expect(result.isValid).toBe(false);
		expect(result.e164).toBeNull();
	});

	it('returns isValid: false for an empty string', () => {
		const result = parse('');
		expect(result.isValid).toBe(false);
		expect(result.e164).toBeNull();
	});

	it('parses a Hungarian number from E.164', () => {
		const result = parse('+36301234567');
		expect(result.isValid).toBe(true);
		expect(result.countryCode).toBe('HU');
		expect(result.e164).toBe('+36301234567');
	});

	it('parses a national Hungarian number with a country hint', () => {
		const result = parse('0630 123 4567', 'HU');
		expect(result.isValid).toBe(true);
		expect(result.e164).toBe('+36301234567');
	});

	it('ignores the country hint when the number leads with a + (E.164)', () => {
		// +1-215... is US regardless of the hint
		const result = parse('+12154567890', 'HU');
		expect(result.countryCode).toBe('US');
		expect(result.e164).toBe('+12154567890');
	});

	it('includes formatInternational when the number is valid', () => {
		const result = parse('+12154567890');
		expect(result.formatInternational).toBeTruthy();
	});
});

describe('normalizeToE164()', () => {
	it('returns E.164 for a valid number without country hint', () => {
		expect(normalizeToE164('+12154567890')).toBe('+12154567890');
	});

	it('returns E.164 for a national number with country hint', () => {
		expect(normalizeToE164('2154567890', 'US')).toBe('+12154567890');
	});

	it('returns null for garbage input', () => {
		expect(normalizeToE164('not-a-phone')).toBeNull();
	});

	it('returns null for an empty string', () => {
		expect(normalizeToE164('')).toBeNull();
	});

	it('returns null for an incomplete number', () => {
		// Not enough digits to be valid
		expect(normalizeToE164('+1215')).toBeNull();
	});
});

describe('pickCountries()', () => {
	it('returns only the requested countries', () => {
		const result = pickCountries(['US', 'HU']);
		expect(result).toHaveLength(2);
		expect(result.map((c) => c.iso2)).toEqual(['US', 'HU']);
	});

	it('preserves the order specified by the caller', () => {
		const result = pickCountries(['GB', 'US', 'HU']);
		expect(result.map((c) => c.iso2)).toEqual(['GB', 'US', 'HU']);
	});

	it('returns an empty array when given an empty list', () => {
		expect(pickCountries([])).toEqual([]);
	});

	it('skips unknown codes gracefully', () => {
		// 'XX' is not a valid CountryCode but the function shouldn't crash
		const result = pickCountries(['US', 'XX' as any, 'HU']);
		expect(result.map((c) => c.iso2)).toEqual(['US', 'HU']);
	});

	it('returns full Country objects with all fields', () => {
		const [us] = pickCountries(['US']);
		expect(us).toMatchObject({
			id: 'US',
			iso2: 'US',
			dialCode: '1',
			name: expect.stringContaining('United States')
		});
	});

	it('returns a single country when given one code', () => {
		const result = pickCountries(['DE']);
		expect(result).toHaveLength(1);
		expect(result[0].iso2).toBe('DE');
	});
});

describe('no silent truncation', () => {
	it('normalizeToE164 returns null for an over-long national number', () => {
		expect(normalizeToE164('20155501239999', 'US')).toBeNull();
	});

	it('parse reports TOO_LONG for an over-long international number', () => {
		const result = parse('+362012345671234');
		expect(result.isValid).toBe(false);
		expect(result.validationError).toBe('TOO_LONG');
	});

	it('parse does not return a shortened, different number', () => {
		expect(parse('+362012345671234').e164).not.toBe('+36201234567');
	});

	it('parse reports TOO_LONG (not INVALID) past 15 digits', () => {
		const result = parse('+491234567890123456');
		expect(result.isValid).toBe(false);
		expect(result.validationError).toBe('TOO_LONG');
	});

	it('still normalizes a correct-length number (control)', () => {
		expect(normalizeToE164('2015550123', 'US')).toBe('+12015550123');
	});

	it('field path and API path differ only in capping', () => {
		const inRange: [string, 'US' | 'HU' | 'GB' | null][] = [
			['+36201234567', null],
			['2015550123', 'US'],
			['07947123456', 'GB'],
			['+3620', null]
		];
		for (const [raw, iso2] of inRange) {
			const country = iso2 ? getCountryByIso2(iso2) : undefined;
			expect(parse(raw, iso2)).toEqual(parsePhoneInput(raw, country));
		}

		// Over-long: the field path (default) caps, the API path reports.
		const field = parsePhoneInput('+362012345671234', undefined);
		expect(field.e164).toBe('+36201234567');
		expect(parse('+362012345671234').validationError).toBe('TOO_LONG');
	});
});

describe('length capping', () => {
	it('capping loop shortens until no longer TOO_LONG', () => {
		const res = parsePhoneInput('99999999999999999', getCountryByIso2('SH'), {
			capLength: true
		});
		expect(res.validationError).not.toBe('TOO_LONG');
	});
});

describe('splitExtension()', () => {
	it.each([
		['+1 202 555 0123 ext. 45', '+1 202 555 0123', 'ext. 45'],
		['+1 202 555 0123 ext 45', '+1 202 555 0123', 'ext 45'],
		['+1 202 555 0123 extension 45', '+1 202 555 0123', 'extension 45'],
		['+1 202 555 0123 x45', '+1 202 555 0123', 'x45'],
		['+12025550123x45', '+12025550123', 'x45'],
		['+36 20 123 4567 #12', '+36 20 123 4567', '#12'],
		['tel:+12025550123;ext=45', 'tel:+12025550123', ';ext=45'],
		['+1 202 555 0123 EXT. 45', '+1 202 555 0123', 'EXT. 45']
	])('cuts %s at the marker', (raw, number, extension) => {
		expect(splitExtension(raw)).toEqual({ number, extension });
	});

	it.each(['+1 202 555 0123', '+1-800-NEXT-DAY', '1-800-FLOWERS', 'x45', '', '20 123'])(
		'leaves %s alone',
		(raw) => {
			expect(splitExtension(raw)).toEqual({ number: raw, extension: null });
		}
	);
});

describe('countryCode resolution', () => {
	it('does not attribute a country-less international number to the selected country', () => {
		const result = parse('+80012345678', 'HU');
		expect(result.isValid).toBe(true);
		expect(result.countryCode).toBeNull();
	});

	it('does not attribute a half-typed foreign number to the selected country', () => {
		expect(parse('+44', 'HU').countryCode).toBeNull();
	});

	it('keeps the selected country when the calling code matches it', () => {
		expect(parse('+3620', 'HU').countryCode).toBe('HU');
	});

	it('national input still uses the selected country', () => {
		expect(parse('2015550123', 'US').countryCode).toBe('US');
	});

	it("libphonenumber's answer wins over the selected country", () => {
		expect(parse('+12015550123', 'CA').countryCode).toBe('US');
	});
});
