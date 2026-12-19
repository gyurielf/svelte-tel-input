// Dev-only playground config. Never published: svelte-package only ships src/lib.
import type { CountryCode, TelInputOptions, ValidationError } from '#lib/types/index.js';

export type ValidateOnChoice =
	'unset' | 'eager' | 'blur' | 'submit' | 'always' | 'input' | 'custom';
export type AutocompleteChoice =
	'unset' | 'off' | 'tel' | 'tel-national' | 'tel-country-code' | 'tel-local';

/** Every non-bound prop and option of `<TelInput>`, plus the playground's own setup. */
export interface PlaygroundConfig {
	// Values the instances start with (on load and on remount).
	initialValue: string;
	initialCountry: CountryCode | '';

	// Plain props.
	defaultCountry: CountryCode | '';
	initialFormat: 'international' | 'national';
	placeholderFormat: 'unset' | 'international' | 'national';
	placeholder: string;
	required: boolean;
	disabled: boolean;
	readonly: boolean;
	autocomplete: AutocompleteChoice;
	name: string;
	id: string;
	size: number | null;
	className: string;
	ariaInvalid: 'unset' | 'true' | 'false';
	validateProps: boolean;

	// `options`.
	passOptions: boolean;
	autoPlaceholder: boolean;
	spaces: boolean;
	lockCountry: boolean;
	allowedCountries: CountryCode[];
	validateOn: ValidateOnChoice;
	raise: 'input' | 'blur' | 'submit';
	clear: 'input' | 'blur';
	unfixableOnInput: boolean;
	nativeValidation: 'off' | 'true' | 'fn';
	nativeMessage: string;

	// Playground setup.
	count: number;
	inForm: boolean;
	noValidate: boolean;
	inlineOptions: boolean;
	countryPicker: boolean;
}

export const DEFAULT_CONFIG: PlaygroundConfig = {
	initialValue: '',
	initialCountry: '',
	defaultCountry: '',
	initialFormat: 'international',
	placeholderFormat: 'unset',
	placeholder: '',
	required: false,
	disabled: false,
	readonly: false,
	autocomplete: 'unset',
	name: '',
	id: '',
	size: null,
	className: '',
	ariaInvalid: 'unset',
	validateProps: false,
	passOptions: true,
	autoPlaceholder: true,
	spaces: true,
	lockCountry: false,
	allowedCountries: [],
	validateOn: 'unset',
	raise: 'blur',
	clear: 'input',
	unfixableOnInput: false,
	nativeValidation: 'off',
	nativeMessage: 'Bad phone number: {error}',
	count: 1,
	inForm: false,
	noValidate: false,
	inlineOptions: false,
	countryPicker: true
};

/** The `options` object the config describes. */
export const buildOptions = (cfg: PlaygroundConfig): TelInputOptions => {
	const options: TelInputOptions = {
		autoPlaceholder: cfg.autoPlaceholder,
		spaces: cfg.spaces,
		lockCountry: cfg.lockCountry
	};
	if (cfg.allowedCountries.length) options.allowedCountries = [...cfg.allowedCountries];
	if (cfg.validateOn === 'custom') {
		options.validateOn = {
			raise: cfg.raise,
			clear: cfg.clear,
			unfixableOnInput: cfg.unfixableOnInput
		};
	} else if (cfg.validateOn !== 'unset') {
		options.validateOn = cfg.validateOn;
	}
	if (cfg.nativeValidation === 'true') options.nativeValidation = true;
	if (cfg.nativeValidation === 'fn') {
		const template = cfg.nativeMessage;
		options.nativeValidation = (error: Exclude<ValidationError, null>) =>
			template.replaceAll('{error}', error);
	}
	return options;
};

/** The plain props (everything but the bound ones, `options` and callbacks). */
export const buildProps = (cfg: PlaygroundConfig): Record<string, unknown> => {
	const props: Record<string, unknown> = {
		initialFormat: cfg.initialFormat,
		required: cfg.required,
		disabled: cfg.disabled,
		readonly: cfg.readonly,
		validateProps: cfg.validateProps
	};
	if (cfg.defaultCountry) props.defaultCountry = cfg.defaultCountry;
	if (cfg.placeholderFormat !== 'unset') props.placeholderFormat = cfg.placeholderFormat;
	if (cfg.placeholder) props.placeholder = cfg.placeholder;
	if (cfg.autocomplete !== 'unset') props.autocomplete = cfg.autocomplete;
	if (cfg.name) props.name = cfg.name;
	if (cfg.id) props.id = cfg.id;
	if (typeof cfg.size === 'number' && cfg.size > 0) props.size = cfg.size;
	if (cfg.className) props.class = cfg.className;
	if (cfg.ariaInvalid !== 'unset') props['aria-invalid'] = cfg.ariaInvalid === 'true';
	return props;
};

/** Merge a stored or shared config over the defaults, keeping only known keys of the right type. */
export const sanitizeConfig = (raw: unknown): PlaygroundConfig => {
	const cfg: PlaygroundConfig = { ...DEFAULT_CONFIG, allowedCountries: [] };
	if (!raw || typeof raw !== 'object') return cfg;
	const source = raw as Record<string, unknown>;
	const target = cfg as unknown as Record<string, unknown>;
	for (const key of Object.keys(DEFAULT_CONFIG) as (keyof PlaygroundConfig)[]) {
		if (!(key in source)) continue;
		const value = source[key];
		const fallback = DEFAULT_CONFIG[key];
		if (Array.isArray(fallback)) {
			if (Array.isArray(value)) target[key] = value.filter((v) => typeof v === 'string');
		} else if (fallback === null) {
			if (value === null || typeof value === 'number') target[key] = value;
		} else if (typeof value === typeof fallback) {
			target[key] = value;
		}
	}
	cfg.count = Math.min(3, Math.max(1, Math.round(cfg.count)));
	return cfg;
};

const toBase64Url = (text: string) =>
	btoa(String.fromCharCode(...new TextEncoder().encode(text)))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replace(/=+$/, '');

const fromBase64Url = (encoded: string) => {
	const binary = atob(encoded.replaceAll('-', '+').replaceAll('_', '/'));
	return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
};

/** Only the keys that differ from the defaults, so shared links stay short. */
const diffFromDefaults = (cfg: PlaygroundConfig) =>
	Object.fromEntries(
		Object.entries(cfg).filter(
			([key, value]) =>
				JSON.stringify(value) !==
				JSON.stringify(DEFAULT_CONFIG[key as keyof PlaygroundConfig])
		)
	);

export const encodeConfig = (cfg: PlaygroundConfig) =>
	toBase64Url(JSON.stringify(diffFromDefaults(cfg)));

export const decodeConfig = (encoded: string): PlaygroundConfig | null => {
	try {
		return sanitizeConfig(JSON.parse(fromBase64Url(encoded)));
	} catch {
		return null;
	}
};

export const STORAGE_KEY = 'svelte-tel-input:playground';

export const saveConfig = (cfg: PlaygroundConfig) => {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(diffFromDefaults(cfg)));
	} catch {
		// Storage can be full or disabled: the playground works without it.
	}
};

export const loadConfig = (): PlaygroundConfig | null => {
	try {
		const stored = localStorage.getItem(STORAGE_KEY);
		return stored ? sanitizeConfig(JSON.parse(stored)) : null;
	} catch {
		return null;
	}
};

const literal = (value: unknown): string => {
	if (typeof value === 'string') return `'${value.replaceAll("'", "\\'")}'`;
	if (Array.isArray(value)) return `[${value.map(literal).join(', ')}]`;
	if (value && typeof value === 'object') {
		return `{ ${Object.entries(value)
			.map(([k, v]) => `${k}: ${literal(v)}`)
			.join(', ')} }`;
	}
	return String(value);
};

/** `<TelInput … />` markup for the config: bindings, non-default props and options. */
export const generateSnippet = (cfg: PlaygroundConfig): string => {
	const lines = [
		'bind:value',
		'bind:country',
		'bind:valid',
		'bind:validity',
		'bind:validationError',
		'bind:detailedValue',
		'bind:customError'
	];
	const props = buildProps(cfg);
	for (const [key, value] of Object.entries(props)) {
		if (key === 'initialFormat' && value === 'international') continue;
		if (value === false && key !== 'aria-invalid') continue;
		if (value === true && key !== 'aria-invalid') lines.push(key);
		else if (typeof value === 'string') lines.push(`${key}="${value}"`);
		else lines.push(`${key}={${literal(value)}}`);
	}
	if (cfg.passOptions) {
		const options: Record<string, unknown> = {};
		if (!cfg.autoPlaceholder) options.autoPlaceholder = false;
		if (!cfg.spaces) options.spaces = false;
		if (cfg.lockCountry) options.lockCountry = true;
		if (cfg.allowedCountries.length) options.allowedCountries = cfg.allowedCountries;
		if (cfg.validateOn === 'custom') {
			options.validateOn = {
				raise: cfg.raise,
				clear: cfg.clear,
				...(cfg.unfixableOnInput ? { unfixableOnInput: true } : {})
			};
		} else if (cfg.validateOn !== 'unset') options.validateOn = cfg.validateOn;
		if (cfg.nativeValidation === 'true') options.nativeValidation = true;
		const entries = Object.entries(options).map(([k, v]) => `${k}: ${literal(v)}`);
		if (cfg.nativeValidation === 'fn') {
			entries.push(
				`nativeValidation: (error) => \`${cfg.nativeMessage.replaceAll('{error}', '${error}')}\``
			);
		}
		if (entries.length) lines.push(`options={{\n\t\t${entries.join(',\n\t\t')}\n\t}}`);
	}
	lines.push('onValueChange={(value, details) => {}}');
	return `<TelInput\n\t${lines.join('\n\t')}\n/>`;
};

/** Regional-indicator flag emoji for an ISO 3166-1 alpha-2 code. */
export const flagOf = (iso2: string) =>
	String.fromCodePoint(...[...iso2.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));

export const EU_COUNTRIES: CountryCode[] = [
	'AT',
	'BE',
	'BG',
	'HR',
	'CY',
	'CZ',
	'DK',
	'EE',
	'FI',
	'FR',
	'DE',
	'GR',
	'HU',
	'IE',
	'IT',
	'LV',
	'LT',
	'LU',
	'MT',
	'NL',
	'PL',
	'PT',
	'RO',
	'SK',
	'SI',
	'ES',
	'SE'
];

export const NANP_SAMPLE: CountryCode[] = ['US', 'CA', 'PR', 'JM', 'BS', 'DO'];

/** Values to set from outside, as a parent would. */
export const VALUE_PRESETS: { label: string; value: string }[] = [
	{ label: 'empty', value: '' },
	{ label: 'US', value: '+12015550123' },
	{ label: 'CA', value: '+15062345678' },
	{ label: 'GB', value: '+447400123456' },
	{ label: 'DE', value: '+4915123456789' },
	{ label: 'HU', value: '+36201234567' },
	{ label: 'BR', value: '+5511961234567' },
	{ label: 'non-geo +800', value: '+80012345678' },
	{ label: 'invalid +1999', value: '+1999' },
	{ label: 'too long', value: '+3620123456789012' },
	{ label: 'national (no +)', value: '06201234567' },
	{ label: 'letters', value: 'abc' },
	{ label: 'unknown +999', value: '+9991234567' }
];

/** Text to copy and paste (or insert as paste / drop / autofill). */
export const PASTE_SAMPLES: { label: string; text: string }[] = [
	{ label: 'ext. 45', text: '+36 20 123 4567 ext. 45' },
	{ label: 'x45', text: '+1 201 555 0123 x45' },
	{ label: '#45', text: '+1 201-555-0123 #45' },
	{ label: ';ext=45', text: '+12015550123;ext=45' },
	{ label: 'tel: URI', text: 'tel:+12015550123' },
	{ label: 'HU trunk 06', text: '06 20 123 4567' },
	{ label: 'HU national', text: '20 123 4567' },
	{ label: '00 prefix', text: '0036 20 123 4567' },
	{ label: 'US formatted', text: '(201) 555-0123' },
	{ label: 'arabic digits', text: '+٣٦٢٠١٢٣٤٥٦٧' },
	{ label: 'fullwidth', text: '＋３６２０１２３４５６７' },
	{ label: 'over-long', text: '+36 20 123 4567 8901 2345' },
	{ label: 'with letters', text: '+36 20 CALL NOW' },
	{ label: 'spaces only', text: '   ' }
];
