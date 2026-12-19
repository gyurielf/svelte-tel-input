<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { ParseError } from 'libphonenumber-js/max/es6';
	import { generatePlaceholder } from '#lib/utils/index.js';
	import { parsePhoneInput, toNationalFormat } from '#lib/utils/helpers.js';
	import { telInputAction } from '#lib/utils/directives/telInputAction.js';
	import { getCountryByIso2, guessCountryByPartialNumber } from '#lib/utils/countryHelpers.js';
	import {
		isFixableByTyping,
		nextShownError,
		resolveValidationPolicy,
		type ValidationEvent
	} from '#lib/utils/validationPolicy.js';
	import {
		isEffectivelyEmpty,
		resolveCountry,
		resolveValidationError
	} from '#lib/utils/validation.js';
	import type {
		CountryCode,
		TelInputOptions,
		TelInputValidity,
		Props,
		ValidationError,
		PreParsed
	} from '#lib/types/index.js';

	const defaultOptions = {
		autoPlaceholder: true,
		spaces: true,
		validateOn: 'eager'
	} satisfies TelInputOptions;

	let {
		autocomplete = null,
		class: classes = '',
		disabled = false,
		id: idProp = '',
		name = null,
		placeholder = null,
		readonly = null,
		required = null,
		size = null,
		onLoad,
		onCountryChange,
		onValidityChange,
		onValueChange,
		onError,
		onReject,
		initialFormat = 'international',
		placeholderFormat = undefined,
		value = $bindable(''),
		country = $bindable(null),
		defaultCountry = null,
		detailedValue = $bindable(null),
		valid = $bindable(true),
		validationError = $bindable<Readonly<ValidationError>>(null),
		customError = $bindable<string | null>(null),
		validity = $bindable(),
		options = defaultOptions,
		el = $bindable(undefined),
		validateProps = false,
		'aria-invalid': ariaInvalidProp = undefined,
		...rest
	}: Props = $props();

	// Runtime prop type-checking, opt-in via `validateProps`. Off by default so the
	// checks add nothing to production bundles; enable it (e.g. in development) to
	// get descriptive errors on malformed props.
	// Intentionally reads the initial value only — this is a one-time init guard.
	// svelte-ignore state_referenced_locally
	if (validateProps)
		untrack(() => {
			const badProp = (prop: string, expected: string, got: unknown): never => {
				const gotDesc =
					got !== null && typeof got === 'object'
						? Array.isArray(got)
							? 'array'
							: `object { ${Object.keys(got as object)
									.slice(0, 4)
									.join(
										', '
									)}${Object.keys(got as object).length > 4 ? ', …' : ''} }`
						: typeof got;
				throw new TypeError(
					`<TelInput> invalid prop "${prop}": expected ${expected}, but received ${gotDesc}.`
				);
			};

			if (typeof value !== 'string') badProp('value', 'string', value);
			if (country !== null && country !== undefined && typeof country !== 'string')
				badProp('country', 'CountryCode | null | undefined', country);
			if (name !== null && name !== undefined && typeof name !== 'string')
				badProp('name', 'string | null', name);
			if (
				placeholder !== null &&
				placeholder !== undefined &&
				typeof placeholder !== 'string'
			)
				badProp('placeholder', 'string | null', placeholder);
			if (disabled !== undefined && disabled !== null && typeof disabled !== 'boolean')
				badProp('disabled', 'boolean', disabled);
			if (readonly !== null && readonly !== undefined && typeof readonly !== 'boolean')
				badProp('readonly', 'boolean | null', readonly);
			if (required !== null && required !== undefined && typeof required !== 'boolean')
				badProp('required', 'boolean | null', required);
			if (size !== null && size !== undefined && typeof size !== 'number')
				badProp('size', 'number | null', size);
			if (
				options !== undefined &&
				(typeof options !== 'object' || options === null || Array.isArray(options))
			)
				badProp('options', 'TelInputOptions object', options);
			const validateOn = options?.validateOn;
			if (
				validateOn !== undefined &&
				!['always', 'input', 'blur', 'eager', 'submit'].includes(validateOn as string) &&
				!(
					typeof validateOn === 'object' &&
					validateOn !== null &&
					['input', 'blur', 'submit'].includes(validateOn.raise) &&
					['input', 'blur'].includes(validateOn.clear)
				)
			)
				badProp(
					'options.validateOn',
					"'eager' | 'blur' | 'submit' | 'always' | 'input' | { raise, clear }",
					validateOn
				);
		});

	// Fix: initialize to null so server and client start with an identical render.
	// The ID is generated only in onMount (client-only), avoiding UUID hydration mismatches.
	let generatedId = $state<string | null>(null);
	const id = $derived.by(() => (idProp && idProp.trim() ? idProp : generatedId));

	// Initialize country immediately if value exists
	const initialCountry = $derived.by(() => {
		if (country !== undefined) return country;
		if (value) {
			const { country: detectedCountry, fullDialCodeMatch } = guessCountryByPartialNumber({
				partialE164Number: value,
				currentCountryIso2: null
			});
			return fullDialCodeMatch ? detectedCountry?.iso2 || null : null;
		}
		return null;
	});

	// Apply the detected country to the mutable prop (client-only, via $effect).
	$effect(() => {
		if (country === undefined && initialCountry !== null) {
			country = initialCountry;
			// Stamp the shadow so the external country watcher doesn't treat this
			// auto-detection as an incoming change from the parent.
			_lastWrittenCountry = initialCountry;
		}
	});

	// Compute the initial formatted display value synchronously.
	// Runs on both server and client at initialization time, so SSR renders the
	// formatted number and the client's first render matches — no hydration mismatch.

	const computeInitialDisplayValue = (): string => {
		if (!value) return '';
		let effectiveCountryIso2: CountryCode | null = null;
		if (country !== undefined && country !== null) {
			effectiveCountryIso2 = country;
		} else if (country === undefined) {
			const { country: detected, fullDialCodeMatch } = guessCountryByPartialNumber({
				partialE164Number: value,
				currentCountryIso2: null
			});
			if (fullDialCodeMatch) effectiveCountryIso2 = detected?.iso2 ?? null;
		}
		const countryObj = effectiveCountryIso2
			? getCountryByIso2(effectiveCountryIso2)
			: undefined;
		try {
			const details = parsePhoneInput(value, countryObj);
			const spaces = options?.spaces ?? defaultOptions.spaces;
			if (
				initialFormat === 'national' &&
				details.formattedNumber &&
				details.countryCallingCode &&
				details.formattedNumber.startsWith(`+${details.countryCallingCode} `)
			) {
				return toNationalFormat(
					details.formattedNumber,
					details.countryCallingCode,
					spaces
				);
			}
			return spaces ? (details.formattedNumber ?? value) : value;
		} catch {
			return value;
		}
	};

	let inputValue = $state(computeInitialDisplayValue());
	let prevCountry = $state<CountryCode | null | undefined>(undefined);
	$effect(() => {
		// Initialize once (we don't want to mirror country forever; we want "previous")
		if (prevCountry === undefined) prevCountry = country;
	});

	//Shadow trackers — record every value this component writes internally so the
	//external-change watchers below can distinguish "we set it" vs "parent set it".
	//Plain let (not $state) because they are only ever read inside untrack(), never
	//as reactive dependencies.
	//Initialized to the incoming prop values so the first render never false-fires.
	let _lastWrittenValue: string = value;
	let _lastWrittenCountry: CountryCode | null | undefined = untrack(() => country);

	// The country the current number belongs to (`resolveCountry`), set by every
	// parse and cleared with the value. Blur and the live `validity` read it, so
	// they judge the number exactly like typing did. `null` for a number with no
	// country (`+800`) or an incomplete calling code.
	let _resolvedCountry = $state<CountryCode | null>(null);

	// When true, `handleParsePhoneNumber` and the spaces-effect will display the
	// national (dial-code-stripped) format.  Starts as `true` when
	// `initialFormat='national'` and is cleared the first time the user types.
	let _showNationalFormat = untrack(() => initialFormat === 'national');

	// True after the first blur or `checkValidity()`, false again after `reset()`.
	// Programmatic changes never touch. Read by the validation policy.
	let _touched = false;
	// True after the first `checkValidity()` (or native submit), false again after `reset()`.
	let _submitted = false;

	// Last (valid, error) reported to onValidityChange; null = report the next one
	// whatever it is (nothing reported yet, or after reset / checkValidity).
	let _lastReportedValidity: { valid: boolean; error: ValidationError } | null = null;

	// The component's own reference to its <input>. `el` mirrors it for the parent,
	// but an unbound `el` is reset to the parent's value whenever the parent
	// re-passes its props, so internal code must not read `el`.
	let inputNode = $state<HTMLInputElement | undefined>(undefined);
	$effect(() => {
		el = inputNode;
	});

	// Merge options into default opts, to be able to set just one config option.
	const combinedOptions = $derived({
		...defaultOptions,
		...options
	});

	const validationPolicy = $derived(resolveValidationPolicy(combinedOptions.validateOn));

	const handleInputAction = (value: string, preParsed?: PreParsed) => {
		if (disabled || readonly) return;
		// An external error is about the old value: the user's edit dismisses it.
		if (customError) customError = null;
		// First user keystroke exits the "initial national format" display mode.
		_showNationalFormat = false;
		// A paste, drop or autofill is a finished entry, judged like a blur.
		handleParsePhoneNumber(value, country, preParsed?.source ? 'commit' : 'input', preParsed);
	};

	const getValidationError = (
		isEmpty: boolean,
		parseValid: boolean,
		resolvedCountry: CountryCode | null | undefined,
		currentCountry: CountryCode | null | undefined = country
	): ValidationError =>
		resolveValidationError({
			isEmpty,
			isPhoneValid: parseValid,
			// The granular reason from detailedValue, when available.
			phoneError: detailedValue?.validationError ?? null,
			resolvedCountry,
			currentCountry,
			required,
			allowedCountries: combinedOptions.allowedCountries,
			lockCountry: combinedOptions.lockCountry
		});

	const applyValidity = (
		isEmpty: boolean,
		parseValid: boolean,
		resolvedCountry?: CountryCode | null,
		currentCountry: CountryCode | null | undefined = country,
		event: ValidationEvent = 'check'
	) => {
		const error = getValidationError(isEmpty, parseValid, resolvedCountry, currentCountry);
		const typing = event === 'input';
		const shown = nextShownError(validationPolicy, {
			event,
			touched: _touched,
			submitted: _submitted,
			shown: validationError,
			next: error,
			fixable: !typing || isFixableByTyping(error, inputValue, currentCountry)
		});
		if (shown !== undefined) commitValidity(shown);
	};

	// Write the shown state and report it when the (valid, error) pair changed.
	const commitValidity = (error: ValidationError) => {
		validationError = error;
		valid = error === null && !customError;
		const last = _lastReportedValidity;
		if (!last || last.valid !== valid || last.error !== error) {
			_lastReportedValidity = { valid, error };
			onValidityChange?.(valid, error);
		}
	};

	// The live result, whatever `validateOn` says (the "truth" layer).
	const liveError = $derived.by((): ValidationError => {
		if (isEffectivelyEmpty(inputValue)) return getValidationError(true, false, country);
		return getValidationError(
			false,
			detailedValue?.isPhoneValid ?? false,
			_resolvedCountry,
			country
		);
	});

	// The live result for the parent (`bind:validity`), written only when it changes.
	$effect(() => {
		const next: TelInputValidity = {
			valid: liveError === null && !customError,
			error: liveError
		};
		untrack(() => {
			if (validity?.valid !== next.valid || validity?.error !== next.error) validity = next;
		});
	});

	// `customError` changes from outside (or is cleared by an edit): update `valid`.
	let _prevCustomError: string | null | undefined = undefined;
	$effect(() => {
		const current = customError ?? null;
		untrack(() => {
			if (current === _prevCustomError) return;
			const first = _prevCustomError === undefined;
			_prevCustomError = current;
			if (first && current === null) return;
			commitValidity(validationError);
		});
	});

	// Native constraint validation (opt-in): mirror the live result into the input's
	// custom validity. REQUIRED is left to the native `required` attribute.
	let _nativeApplied = false;
	$effect(() => {
		const node = inputNode;
		const native = combinedOptions.nativeValidation;
		const error = liveError;
		const custom = customError;
		if (!node) return;
		if (!native) {
			if (_nativeApplied) node.setCustomValidity('');
			_nativeApplied = false;
			return;
		}
		_nativeApplied = true;
		node.setCustomValidity(
			custom
				? custom
				: error && error !== 'REQUIRED'
					? typeof native === 'function'
						? native(error)
						: 'Invalid phone number'
					: ''
		);
	});

	const handleBlur = (
		e: FocusEvent & {
			currentTarget: EventTarget & HTMLInputElement;
		}
	) => {
		if (!disabled && !readonly && validationPolicy.blurValidates) {
			if (inputValue === '') {
				applyValidity(true, false, country, country, 'blur');
			} else {
				applyValidity(
					false,
					detailedValue?.isPhoneValid ?? false,
					_resolvedCountry,
					country,
					'blur'
				);
			}
			_touched = true;
		}
		const { onblur } = rest;
		onblur?.(e);
	};

	// Update the internal country state and stamp the shadow tracker.
	// onCountryChange is intentionally NOT called here; it is fired explicitly
	// only when the country is auto-detected from dial-code parsing.
	const countryUpdater = (countryCode: CountryCode | null) => {
		if (countryCode !== country) {
			country = countryCode;
			_lastWrittenCountry = countryCode; // stamp — internal write
		}
		return country;
	};

	const getCountryObj = (iso2: CountryCode | null | undefined) =>
		iso2 ? getCountryByIso2(iso2) : undefined;

	const handleParsePhoneNumber = (
		rawInput: string | null,
		currCountry: CountryCode | null = null,
		event: ValidationEvent = 'check',
		preParsed?: PreParsed
	) => {
		// Country-only change: reset state unless option says to keep valid.
		if (rawInput === null && currCountry !== null) {
			if (currCountry !== prevCountry) {
				prevCountry = currCountry;
				applyValidity(true, false, currCountry, country, event);
				value = '';
				_lastWrittenValue = ''; // stamp
				inputValue = '';
				detailedValue = null;
				_resolvedCountry = null;
				onValueChange?.(value, detailedValue);
			}
			return;
		}

		// Full reset.
		if (rawInput === null) {
			applyValidity(true, false, null, country, event);
			value = '';
			_lastWrittenValue = ''; // stamp
			detailedValue = null;
			_resolvedCountry = null;
			prevCountry = currCountry;
			inputValue = '';
			countryUpdater(null);
			onCountryChange?.(null);
			onValueChange?.('', null);
			return;
		}

		// Treat input with no digits and no '+' as empty (e.g. "", whitespace-only, letters-only)
		const isEmptyInput = isEffectivelyEmpty(rawInput);
		if (isEmptyInput) {
			applyValidity(true, false, country, country, event);
			value = '';
			_lastWrittenValue = ''; // stamp
			detailedValue = null;
			_resolvedCountry = null;
			inputValue = '';
			onValueChange?.(value, detailedValue);
			return;
		}

		const startsWithPlus = rawInput.trimStart().startsWith('+');
		const selectedCountry = getCountryObj(currCountry) ?? getCountryObj(country);

		// If a country is selected, only infer+switch country from the number when user types an E.164 number (leading '+').
		const { country: numberHasCountry, fullDialCodeMatch } = startsWithPlus
			? guessCountryByPartialNumber({
					partialE164Number: rawInput,
					currentCountryIso2: currCountry
				})
			: { country: undefined, fullDialCodeMatch: false };

		// Only switch country when we have a FULL dial-code match.
		// This prevents switching on partial prefixes like "+3" while backspacing.
		if (
			!combinedOptions.lockCountry &&
			startsWithPlus &&
			fullDialCodeMatch &&
			numberHasCountry?.iso2 &&
			numberHasCountry.iso2 !== prevCountry
		) {
			countryUpdater(numberHasCountry.iso2);
			// Keep prevCountry in sync so that a subsequent external country change
			// (e.g. parent sets country='DE' again) is correctly detected as a change
			// and triggers a value reset. Without this, prevCountry would still hold
			// the last externally-written value and the reset guard would short-circuit.
			prevCountry = numberHasCountry.iso2;
			// Fire the callback only here — when the country is inferred from the
			// user's input (dial-code parsing). reset() and external prop changes
			// do NOT fire onCountryChange.
			onCountryChange?.(numberHasCountry.iso2);
		}

		// If dial code is incomplete (e.g. "+3"), keep using the currently selected country
		// so we don't bounce countries during deletions.
		// When lockCountry is enabled, always use the selected country regardless of dial code.
		const normalizerCountry = combinedOptions.lockCountry
			? selectedCountry
			: startsWithPlus && fullDialCodeMatch
				? numberHasCountry
				: selectedCountry;

		// Reuse the action's parse when it used the same country we resolved to;
		// only the dial-code country-switch path needs a re-parse.
		const canReuse =
			preParsed !== undefined && (normalizerCountry?.iso2 ?? null) === preParsed.countryIso2;
		try {
			detailedValue = canReuse
				? preParsed.detail
				: parsePhoneInput(rawInput, normalizerCountry);
		} catch (err) {
			if (err instanceof ParseError) {
				detailedValue = {
					isPhoneValid: false,
					isValid: false,
					validationError: err.message as ValidationError
				};
				onError?.(err.message);
			} else {
				throw err;
			}
		}

		const resolvedCountry = resolveCountry(
			rawInput,
			detailedValue,
			currCountry ?? country ?? null
		);
		_resolvedCountry = resolvedCountry;
		const componentValidationError = detailedValue
			? getValidationError(
					false,
					detailedValue.isPhoneValid ?? false,
					resolvedCountry,
					currCountry ?? country
				)
			: null;

		if (detailedValue && componentValidationError !== detailedValue.validationError) {
			detailedValue = {
				...detailedValue,
				isValid: componentValidationError === null && detailedValue.isPhoneValid,
				validationError: componentValidationError
			};
		}

		// `inputValue` is the displayed value (must stay in sync with the directive's formatting).
		// When `_showNationalFormat` is true (initial render, user hasn't typed yet),
		// strip the dial-code prefix so the value appears in national format.
		if (
			_showNationalFormat &&
			detailedValue?.formattedNumber &&
			detailedValue?.countryCallingCode &&
			detailedValue.formattedNumber.startsWith(`+${detailedValue.countryCallingCode} `)
		) {
			inputValue = toNationalFormat(
				detailedValue.formattedNumber,
				detailedValue.countryCallingCode,
				combinedOptions.spaces
			);
		} else {
			inputValue = combinedOptions.spaces
				? (detailedValue?.formattedNumber ?? rawInput)
				: rawInput;
		}

		// `value` is the stored value (E.164 when possible).
		value = detailedValue?.e164 ?? rawInput;
		_lastWrittenValue = value; // stamp
		onValueChange?.(value, detailedValue);

		applyValidity(
			false,
			detailedValue?.isPhoneValid ?? false,
			resolvedCountry,
			currCountry ?? country,
			event
		);
	};

	// Generate placeholder based on the autoPlaceholder option.
	// Uses initialCountry (a $derived) so SSR renders the correct placeholder even
	// when country is auto-detected from the value prop rather than explicitly provided.
	const getPlaceholder = $derived(
		combinedOptions.autoPlaceholder && initialCountry
			? generatePlaceholder(initialCountry, {
					spaces: combinedOptions.spaces,
					format: placeholderFormat ?? initialFormat
				})
			: placeholder
	);

	// Re-format displayed value when spaces option changes.
	// Also respects _showNationalFormat so the initial national rendering is preserved.
	$effect(() => {
		const spaces = combinedOptions.spaces;
		untrack(() => {
			if (inputValue !== '' && detailedValue) {
				if (
					_showNationalFormat &&
					detailedValue.formattedNumber &&
					detailedValue.countryCallingCode &&
					detailedValue.formattedNumber.startsWith(
						`+${detailedValue.countryCallingCode} `
					)
				) {
					inputValue = toNationalFormat(
						detailedValue.formattedNumber,
						detailedValue.countryCallingCode,
						spaces
					);
					return;
				}
				inputValue = spaces
					? (detailedValue.formattedNumber ?? inputValue)
					: (detailedValue.e164 ?? inputValue);
			}
		});
	});

	// Re-validate when what the rules depend on changes by content (plan 011):
	// `allowedCountries`, `lockCountry`, `required`. Keyed by value so inline option
	// objects don't re-validate on every render.
	const validationRulesKey = $derived(
		`${combinedOptions.lockCountry ? 1 : 0}|${(combinedOptions.allowedCountries ?? []).join(',')}|${required ? 1 : 0}`
	);
	let _lastValidationRulesKey = untrack(() => validationRulesKey);
	$effect(() => {
		const key = validationRulesKey;
		untrack(() => {
			if (key === _lastValidationRulesKey) return;
			_lastValidationRulesKey = key;
			if (inputValue === '') applyValidity(true, false, country, country, 'external');
			else handleParsePhoneNumber(inputValue, country ?? null, 'external');
		});
	});

	//Detect externally driven value changes (e.g. parent sets bind:value, or resets to '').
	//The shadow `_lastWrittenValue` is stamped on every internal write inside
	//handleParsePhoneNumber, so any difference here means the parent changed it.
	$effect(() => {
		const currentValue = value;
		untrack(() => {
			if (currentValue !== _lastWrittenValue) {
				// External change (parent set value): re-apply initialFormat so the
				// display respects it, just like on initial load.
				_showNationalFormat = initialFormat === 'national';
				handleParsePhoneNumber(currentValue, country ?? null, 'external');
			}
		});
	});

	// Detect externally driven country changes (e.g. parent's <select bind:value={country}>).
	// Stamps `_lastWrittenCountry` eagerly so the watcher doesn't re-fire when
	// handleParsePhoneNumber later writes country through countryUpdater.
	$effect(() => {
		const currentCountry = country;
		untrack(() => {
			if (currentCountry !== _lastWrittenCountry) {
				_lastWrittenCountry = currentCountry;
				handleParsePhoneNumber(null, currentCountry ?? null, 'external');
			}
		});
	});

	onMount(() => {
		// generatedId is null on the server; assign here so both server and client
		// agree on the initial render (null → no id attr), then the DOM gets the id after mount.
		if (!idProp?.trim()) {
			generatedId =
				'phone-input-' +
				(crypto?.randomUUID?.() ||
					new Date().getTime().toString(36) + Math.random().toString(36).slice(2));
		}
		if (value) {
			// If country is specified, use it; otherwise, use the initial country (which is figured out from value)
			const currentCountry = country || initialCountry;
			// handleParsePhoneNumber respects _showNationalFormat internally,
			// so national format is applied automatically when initialFormat='national'. Later maybe this could be optional.
			handleParsePhoneNumber(value, currentCountry, 'external');
		}
		onLoad?.();

		// A native form reset clears the field like `api.reset()`. The browser
		// restores the control's default text after the event, so re-sync after it.
		const form = inputNode?.form;
		if (!form) return;
		const onFormReset = () => {
			reset();
			setTimeout(() => {
				if (inputNode) inputNode.value = inputValue;
			});
		};
		form.addEventListener('reset', onFormReset);
		return () => form.removeEventListener('reset', onFormReset);
	});

	/**
	 * Resets the input value and validation state.
	 *
	 * @param {Object} [options] - Optional settings.
	 * @param {boolean} [options.country=false] - If true, resets the country to null; otherwise, resets to defaultCountry.
	 * @returns {void}
	 */
	const reset = ({ country: resetCountry = false }: { country?: boolean } = {}) => {
		const targetCountry = resetCountry ? null : (defaultCountry ?? null);
		_touched = false;
		_submitted = false;
		_lastReportedValidity = null;
		customError = null;
		_prevCustomError = null;
		if (!validationPolicy.legacy) {
			// Back to untouched: no error until the field is blurred or checked again.
			commitValidity(null);
		} else {
			applyValidity(true, false, targetCountry);
		}
		value = '';
		_lastWrittenValue = '';
		detailedValue = null;
		_resolvedCountry = null;
		prevCountry = targetCountry;
		inputValue = '';
		countryUpdater(targetCountry);
		onCountryChange?.(targetCountry);
		onValueChange?.('', null);
	};

	/**
	 * Checks the validity of the current input value and updates validation state.
	 *
	 * @returns {{ valid: boolean; error: ValidationError }} - The validity status and error type.
	 */
	const checkValidity = (): { valid: boolean; error: ValidationError } => {
		_touched = true;
		_submitted = true;
		_lastReportedValidity = null;
		if (inputValue === '') {
			applyValidity(true, false, country);
		} else {
			handleParsePhoneNumber(inputValue, country, 'check');
		}
		return { valid, error: validationError };
	};

	/**
	 * The live validity, whatever `validateOn` says. Reports nothing and doesn't
	 * mark the field touched. Includes `REQUIRED` for an empty required field and
	 * counts `customError` as invalid.
	 */
	const getValidity = (): TelInputValidity => ({
		valid: liveError === null && !customError,
		error: liveError
	});

	// Native `invalid` (form submit, form.checkValidity()/reportValidity()) is a check.
	const handleInvalid = (e: Event & { currentTarget: EventTarget & HTMLInputElement }) => {
		if (!disabled && !readonly) checkValidity();
		const { oninvalid } = rest;
		oninvalid?.(e);
	};

	export const api = {
		checkValidity,
		getValidity,
		reset
	};
</script>

<input
	data-testid="tel-input"
	{...rest}
	bind:this={inputNode}
	{autocomplete}
	class={classes}
	{disabled}
	{id}
	{name}
	{readonly}
	{required}
	{size}
	aria-invalid={ariaInvalidProp !== undefined ? ariaInvalidProp : valid ? undefined : true}
	placeholder={getPlaceholder}
	type="tel"
	value={inputValue}
	onblur={handleBlur}
	oninvalid={handleInvalid}
	use:telInputAction={{
		handler: handleInputAction,
		onReject: disabled || readonly ? undefined : onReject,
		spaces: combinedOptions.spaces,
		country,
		value
	}}
/>
