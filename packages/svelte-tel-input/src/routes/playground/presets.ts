// Dev-only playground presets: how two in-house apps ("mw" and "aw") configure <TelInput>.
// Both go through one shared wrapper component, so every preset starts from its defaults.
import { sanitizeConfig, type PlaygroundConfig } from './config.js';

export interface Preset {
	id: string;
	label: string;
	/** Where this setup is used, in short. */
	usedIn: string[];
	/** What the app does around the field, and what to try. */
	notes: string;
	config: Partial<PlaygroundConfig>;
}

/**
 * What the shared wrapper always passes: country bound and starting at US,
 * `defaultCountry: 'US'`, `initialFormat: 'national'`, and only
 * `{ lockCountry, validateOn }` in `options`, with `validateOn: 'always'`.
 * It renders its own country dropdown and turns `disabled` on while saving.
 */
export const WRAPPER_DEFAULTS: Partial<PlaygroundConfig> = {
	initialCountry: 'US',
	defaultCountry: 'US',
	initialFormat: 'national',
	validateOn: 'always',
	countryPicker: true
};

const SAVE_NOTE =
	'On save the app re-checks the value with parse() and shows its own "required" / "invalid format" message: press checkValidity() to mimic it.';

export const PRESETS: Preset[] = [
	{
		id: 'locked-required',
		label: 'Locked US · required',
		usedIn: [
			'mw signup: contact details',
			'mw signup: representative details',
			'aw prospect (business): contact details',
			'aw prospect (business): representative details'
		],
		notes: `Country locked to US. Typing +44… keeps US and gives COUNTRY_NOT_ALLOWED (here parse() gets 'US' as the country). ${SAVE_NOTE}`,
		config: { lockCountry: true, required: true, id: 'phone-number' }
	},
	{
		id: 'locked-optional',
		label: 'Locked US · optional',
		usedIn: ['aw prospect (individual): contact details'],
		notes: 'Same as the locked signup field, but empty is allowed.',
		config: { lockCountry: true, id: 'phone-number' }
	},
	{
		id: 'edit-required',
		label: 'Edit form · required',
		usedIn: [
			'mw profile',
			'mw settings → users: edit',
			'mw account settings: contact information',
			'aw users: edit',
			'aw group form: contact information'
		],
		notes: `Starts with the stored E.164 number, shown in national format. Clear it to see REQUIRED right away ('always' timing). ${SAVE_NOTE}`,
		config: { required: true, initialValue: '+12015550123' }
	},
	{
		id: 'edit-optional',
		label: 'Edit form · optional',
		usedIn: [
			'mw account settings: basic information',
			'mw account settings: billing information',
			'aw group form: basic information',
			'aw group form: billing information'
		],
		notes: 'Optional number, prefilled. In aw the parent only binds isValid (no validity callback) and reads it on save.',
		config: { initialValue: '+12015550123' }
	},
	{
		id: 'edit-foreign',
		label: 'Edit form · stored non-US number',
		usedIn: ['any mw / aw edit form whose stored number is not from the US'],
		notes: 'The wrapper binds country starting at US, while the stored value is Hungarian. Check which country wins, what the field shows, and whether value is kept or cleared on mount.',
		config: { required: true, initialValue: '+36201234567' }
	},
	{
		id: 'public-billing',
		label: 'Public payment link · billing',
		usedIn: ['mw public payment link: billing address'],
		notes: "A public page for payers (the wrapper's compact look, same props). Optional and empty, any country: a good place to try paste and autofill.",
		config: {}
	},
	{
		id: 'form-builder',
		label: 'Form builder phone field',
		usedIn: ['mw custom fields: phone', 'mw form items: phone'],
		notes: `"required" comes from the form definition. The custom-field version calls checkValidity() and reset() through the wrapper; the form-item one calls reset() and re-checks with parse(value). ${SAVE_NOTE}`,
		config: { required: true }
	},
	{
		id: 'wrapper-eager',
		label: 'Wrapper on v5 default timing',
		usedIn: ['what any mw / aw field would do if the wrapper stopped forcing "always"'],
		notes: "The wrapper sets validateOn: 'always' explicitly, so the new 'eager' default doesn't change these apps. This preset shows what they would get with 'eager'. Note: the wrapper's validateOn type only allows 'always' | 'blur' | 'input'.",
		config: { required: true, validateOn: 'eager' }
	}
];

/** The full config a preset describes: playground defaults, then the wrapper, then the preset. */
export const presetConfig = (preset: Preset): PlaygroundConfig =>
	sanitizeConfig({ ...WRAPPER_DEFAULTS, ...preset.config });

/** The preset the config matches exactly, if any. */
export const matchPreset = (cfg: PlaygroundConfig): Preset | undefined =>
	PRESETS.find((preset) => JSON.stringify(presetConfig(preset)) === JSON.stringify(cfg));
