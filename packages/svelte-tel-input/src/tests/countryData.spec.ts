import { describe, it, expect } from 'vitest';
import { parsePhoneNumber } from 'libphonenumber-js/max';
import { countries, countryUnicodeFlags } from '../lib/assets/index.js';
import { guessCountryByPartialNumber } from '../lib/utils/countryHelpers.js';
import { parse } from '../lib/utils/index.js';

// Drift guards: after a `libphonenumber-js` bump, a failure here means
// "refresh `allCountry.ts` / `unicodeFlags.ts`", not "relax the test".

/** Listed area codes that libphonenumber does not (yet) attribute to the country. */
const NOT_YET_ASSIGNED = new Set(['CA:387']);

const nanpCountries = countries.filter((c) => c.dialCode === '1' && c.areaCodes);

const libCountryOf = (e164: string): string | undefined => {
	try {
		return parsePhoneNumber(e164)?.country;
	} catch {
		return undefined;
	}
};

const nanpLibCountry = new Map<string, string | undefined>();
for (let ac = 200; ac <= 999; ac++) {
	nanpLibCountry.set(String(ac), libCountryOf(`+1${ac}2345678`));
}

const decodeEntities = (s: string): string =>
	s
		.replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
		.replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(parseInt(d, 10)));

const regionalIndicators = (iso2: string): string =>
	String.fromCodePoint(0x1f1e6 + iso2.charCodeAt(0) - 65, 0x1f1e6 + iso2.charCodeAt(1) - 65);

describe('country data', () => {
	it('lists every NANP area code libphonenumber attributes to a country', () => {
		const violations: string[] = [];
		for (const c of nanpCountries) {
			for (const [ac, lib] of nanpLibCountry) {
				if (lib === c.iso2 && !c.areaCodes!.includes(ac))
					violations.push(`${c.iso2}:${ac}`);
			}
		}
		expect(violations).toEqual([]);
	});

	it('does not list NANP area codes libphonenumber attributes elsewhere', () => {
		const violations: string[] = [];
		for (const c of nanpCountries) {
			for (const ac of c.areaCodes!) {
				const key = `${c.iso2}:${ac}`;
				if (NOT_YET_ASSIGNED.has(key)) continue;
				const lib = nanpLibCountry.get(ac) ?? libCountryOf(`+1${ac}2345678`);
				if (lib !== c.iso2) violations.push(`${key} (libphonenumber: ${lib ?? 'none'})`);
			}
		}
		expect(violations).toEqual([]);
	});

	it('uses the regional-indicator flag of each key', () => {
		const violations: string[] = [];
		for (const [iso2, entity] of Object.entries(countryUnicodeFlags)) {
			if (decodeEntities(entity) !== regionalIndicators(iso2)) violations.push(iso2);
		}
		expect(violations).toEqual([]);
	});

	it('detects Tristan da Cunha within +290 and keeps Saint Helena the default', () => {
		expect(guessCountryByPartialNumber({ partialE164Number: '+29081234' }).country?.iso2).toBe(
			'TA'
		);
		expect(guessCountryByPartialNumber({ partialE164Number: '+29022123' }).country?.iso2).toBe(
			'SH'
		);
	});

	it('shows New Caledonia numbers without dots', () => {
		const formatted = parse('751234', 'NC').formattedNumber;
		expect(formatted).toBeTruthy();
		expect(formatted).not.toContain('.');
	});
});
