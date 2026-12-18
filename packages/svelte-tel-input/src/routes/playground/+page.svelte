<script lang="ts">
	// Dev-only, hand-driven playground for <TelInput>, running against live source.
	// Never published: svelte-package only ships src/lib.
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { TelInput } from '#lib/index.js';
	import { countries, examplePhoneNumbers } from '#lib/assets/index.js';
	import { getCountryByIso2, parse } from '#lib/utils/index.js';
	import { validateTelInput } from '#lib/validators/index.js';
	import type {
		CountryCode,
		DetailedValue,
		RejectDetail,
		TelInputValidity,
		ValidationError
	} from '#lib/types/index.js';
	import Controls from './Controls.svelte';
	import EventLog, { type LogEntry, type LogKind } from './EventLog.svelte';
	import {
		DEFAULT_CONFIG,
		PASTE_SAMPLES,
		VALUE_PRESETS,
		buildOptions,
		buildProps,
		decodeConfig,
		encodeConfig,
		flagOf,
		generateSnippet,
		loadConfig,
		sanitizeConfig,
		saveConfig,
		type PlaygroundConfig
	} from './config.js';
	import { presetConfig, type Preset } from './presets.js';

	type Api = {
		checkValidity: () => { valid: boolean; error: ValidationError };
		getValidity: () => TelInputValidity;
		reset: (o?: { country?: boolean }) => void;
	};
	type SimType = 'insertText' | 'insertFromPaste' | 'insertFromDrop' | 'insertReplacementText';

	/** What the DOM says, read after each event (the component doesn't expose these). */
	interface DomSnapshot {
		text: string;
		selStart: number | null;
		selEnd: number | null;
		ariaInvalid: string | null;
		placeholder: string;
		id: string;
		validationMessage: string;
		customError: boolean;
		valueMissing: boolean;
		invalid: boolean;
		userInvalid: boolean | null;
	}

	interface Instance {
		// Bound to <TelInput>.
		value: string;
		country: CountryCode | null | undefined;
		valid: boolean | undefined;
		validationError: ValidationError | undefined;
		validity: TelInputValidity | undefined;
		detailedValue: Readonly<Partial<DetailedValue> | null> | undefined;
		customError: string | null | undefined;
		el: HTMLInputElement | undefined;
		ref: { api: Api } | undefined;
		// Playground state.
		externalValue: string;
		customErrorDraft: string;
		simText: string;
		simType: SimType;
		simReplaceAll: boolean;
		lastApi: string;
		dom: DomSnapshot | null;
	}

	// ---------- config ----------

	const fromUrl = page.url.searchParams.get('c');
	let cfg = $state<PlaygroundConfig>(
		(fromUrl ? decodeConfig(fromUrl) : null) ?? loadConfig() ?? sanitizeConfig({})
	);

	$effect(() => {
		saveConfig($state.snapshot(cfg) as PlaygroundConfig);
	});

	const options = $derived(buildOptions(cfg));
	const plainProps = $derived(buildProps(cfg));
	const snippet = $derived(generateSnippet(cfg));

	/** A new object each time `dep` changes, to test identity-only option changes. */
	const freshOptions = (dep: unknown) => {
		void dep;
		return { ...options };
	};

	const propsFor = (i: number) => {
		const props = { ...plainProps };
		if (cfg.count > 1) {
			if (typeof props.id === 'string') props.id = `${props.id}-${i}`;
			if (typeof props.name === 'string') props.name = `${props.name}-${i}`;
		}
		return props;
	};

	// ---------- instances ----------

	const makeInstance = (): Instance => ({
		value: cfg.initialValue,
		country: cfg.initialCountry || null,
		valid: true,
		validationError: null,
		validity: undefined,
		detailedValue: null,
		customError: null,
		el: undefined,
		ref: undefined,
		externalValue: '',
		customErrorDraft: 'This number is already registered',
		simText: '+36 20 123 4567 ext. 45',
		simType: 'insertFromPaste',
		simReplaceAll: false,
		lastApi: '',
		dom: null
	});

	let instances = $state<Instance[]>(
		untrack(() => Array.from({ length: cfg.count }, makeInstance))
	);
	let mountKey = $state(0);

	$effect(() => {
		const n = cfg.count;
		untrack(() => {
			while (instances.length < n) instances.push(makeInstance());
			if (instances.length > n) instances.length = n;
		});
	});

	const remount = () => {
		instances = Array.from({ length: cfg.count }, makeInstance);
		mountKey++;
		record(
			-1,
			'api',
			'remount',
			`value=${fmt(cfg.initialValue)} country=${fmt(cfg.initialCountry || null)}`
		);
	};

	const applyPreset = (preset: Preset) => {
		cfg = presetConfig(preset);
		remount();
		record(-1, 'api', 'preset', preset.label);
	};

	const resetAll = () => {
		cfg = sanitizeConfig({});
		remount();
	};

	// ---------- log ----------

	let log = $state<LogEntry[]>([]);
	let paused = $state(false);
	let logStart = performance.now();
	let nextId = 0;

	const fmt = (v: unknown): string => {
		if (v === undefined) return 'undefined';
		if (typeof v === 'function') return 'ƒ';
		try {
			return JSON.stringify(v);
		} catch {
			return String(v);
		}
	};

	const brief = (d: Readonly<Partial<DetailedValue> | null> | undefined) =>
		d
			? fmt({
					e164: d.e164,
					countryCode: d.countryCode,
					isValid: d.isValid,
					isPossible: d.isPossible,
					validationError: d.validationError
				})
			: fmt(d);

	// Callbacks fire inside the component's effects: never let the log become a dependency.
	const record = (instance: number, kind: LogKind, name: string, detail = '') =>
		untrack(() => {
			scheduleRefresh();
			if (paused) return;
			log.unshift({
				id: nextId++,
				t: Math.round(performance.now() - logStart),
				instance,
				kind,
				name,
				detail
			});
			if (log.length > 500) log.length = 500;
		});

	const clearLog = () => {
		log = [];
		logStart = performance.now();
	};

	// ---------- DOM snapshot ----------

	const matches = (el: Element, selector: string): boolean | null => {
		try {
			return el.matches(selector);
		} catch {
			return null; // selector not supported by this browser
		}
	};

	let refreshQueued = false;
	const scheduleRefresh = () => {
		if (refreshQueued || typeof window === 'undefined') return;
		refreshQueued = true;
		requestAnimationFrame(() => {
			refreshQueued = false;
			for (const inst of instances) {
				const el = inst.el;
				if (!el) {
					inst.dom = null;
					continue;
				}
				const next: DomSnapshot = {
					text: el.value,
					selStart: el.selectionStart,
					selEnd: el.selectionEnd,
					ariaInvalid: el.getAttribute('aria-invalid'),
					placeholder: el.placeholder,
					id: el.id,
					validationMessage: el.validationMessage,
					customError: el.validity.customError,
					valueMissing: el.validity.valueMissing,
					invalid: matches(el, ':invalid') ?? false,
					userInvalid: matches(el, ':user-invalid')
				};
				if (JSON.stringify(next) !== JSON.stringify(inst.dom)) inst.dom = next;
			}
		});
	};

	$effect(() => {
		// Re-read the DOM whenever bound state or config changes.
		for (const inst of instances) {
			void [inst.value, inst.country, inst.valid, inst.validationError, inst.customError];
			void inst.validity;
			void inst.el;
		}
		void $state.snapshot(cfg);
		void mountKey;
		scheduleRefresh();
	});

	onMount(() => {
		// The shared config is now in localStorage: drop `?c=` so a reload keeps later edits.
		if (fromUrl) goto(resolve('/playground'), { state: {}, shallow: true, replace: true });
		document.addEventListener('selectionchange', scheduleRefresh);
		return () => document.removeEventListener('selectionchange', scheduleRefresh);
	});

	// ---------- actions ----------

	const exampleFor = (iso2: CountryCode | null | undefined) => {
		if (!iso2) return null;
		const national = examplePhoneNumbers[iso2];
		const country = getCountryByIso2(iso2);
		return national && country ? `+${country.dialCode}${national}` : null;
	};

	const setValue = (i: number, value: string) => {
		record(i, 'external', 'set value', fmt(value));
		instances[i].value = value;
	};

	const setCountry = (i: number, country: CountryCode | null) => {
		record(i, 'external', 'set country', fmt(country));
		instances[i].country = country;
	};

	const callApi = (i: number, name: string, run: (api: Api) => unknown) => {
		const api = instances[i].ref?.api;
		if (!api) return;
		const result = run(api);
		instances[i].lastApi = `${name} → ${fmt(result)}`;
		record(i, 'api', name, fmt(result));
	};

	const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

	/** Insert text the way the browser would: beforeinput, change the value, input. */
	const insert = (i: number, text: string, inputType: SimType, replaceAll: boolean) => {
		const el = instances[i].el;
		if (!el) return false;
		el.focus();
		if (replaceAll) el.setSelectionRange(0, el.value.length);
		const data =
			inputType === 'insertText' || inputType === 'insertReplacementText' ? text : null;
		const before = new InputEvent('beforeinput', {
			inputType,
			data,
			bubbles: true,
			cancelable: true,
			composed: true
		});
		if (!el.dispatchEvent(before)) {
			record(i, 'dom', 'simulated beforeinput cancelled', `${inputType} ${fmt(text)}`);
			return false;
		}
		const start = el.selectionStart ?? el.value.length;
		const end = el.selectionEnd ?? start;
		el.value = el.value.slice(0, start) + text + el.value.slice(end);
		el.setSelectionRange(start + text.length, start + text.length);
		el.dispatchEvent(
			new InputEvent('input', { inputType, data, bubbles: true, composed: true })
		);
		return true;
	};

	const simulate = (i: number) => {
		const inst = instances[i];
		record(i, 'external', `simulate ${inst.simType}`, fmt(inst.simText));
		insert(i, inst.simText, inst.simType, inst.simReplaceAll);
	};

	const typeSlowly = async (i: number) => {
		const inst = instances[i];
		record(i, 'external', 'type char by char', fmt(inst.simText));
		if (inst.simReplaceAll) insert(i, '', 'insertText', true);
		for (const char of inst.simText) {
			insert(i, char, 'insertText', false);
			await delay(40);
		}
	};

	// ---------- theme (kept out of the config, so share links don't carry it) ----------

	type Theme = 'auto' | 'light' | 'dark';
	const THEME_KEY = 'svelte-tel-input:playground-theme';
	const storedTheme = localStorage.getItem(THEME_KEY);
	let theme = $state<Theme>(
		storedTheme === 'light' || storedTheme === 'dark' ? storedTheme : 'auto'
	);
	$effect(() => {
		localStorage.setItem(THEME_KEY, theme);
	});

	let copiedLabel = $state('');
	const copy = async (label: string, text: string) => {
		await navigator.clipboard.writeText(text);
		copiedLabel = label;
		setTimeout(() => {
			if (copiedLabel === label) copiedLabel = '';
		}, 1200);
	};

	const shareLink = () =>
		`${page.url.origin}${page.url.pathname}?c=${encodeConfig($state.snapshot(cfg) as PlaygroundConfig)}`;

	const formSummary = (form: HTMLFormElement) =>
		fmt(Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v)])));

	// ---------- cross-checks ----------

	const crossCheck = (inst: Instance) => {
		try {
			const parsed = parse(inst.value, inst.country ?? null);
			const validator = validateTelInput(inst.value, {
				required: cfg.required,
				allowedCountries: cfg.allowedCountries.length ? cfg.allowedCountries : undefined,
				country: inst.country ?? null
			});
			return {
				parse: `isValid=${parsed.isValid} error=${fmt(parsed.validationError)} e164=${fmt(parsed.e164)}`,
				validateTelInput: fmt(validator),
				differs: validator !== (inst.validity?.error ?? null)
			};
		} catch (err) {
			return { parse: `threw ${String(err)}`, validateTelInput: '—', differs: true };
		}
	};

	const TRY = [
		'Type a number digit by digit, then backspace through the spaces: caret and value.',
		'Type "+1", "+44", "+36" with no country: onCountryChange fires on the full dial code only.',
		'Turn on lockCountry, select HU, type +1 201 555 0123: COUNTRY_NOT_ALLOWED.',
		'Keep typing past the max length: onReject TOO_LONG (key), value unchanged.',
		'Simulate a paste of "+36 20 123 4567 ext. 45": onReject EXTENSION, number kept.',
		'Paste an over-long number at the end vs. in the middle (move the caret first).',
		'Simulate insertReplacementText (autofill): judged like a blur.',
		'For each validateOn mode: type an invalid number, blur, fix it, then api.checkValidity().',
		'required + empty: REQUIRED appears only after checkValidity() (except always / input).',
		'Set customError, then type: it clears. Set it, then reset(): it clears.',
		'nativeValidation + form: Submit blocks with the message, :user-invalid matches, invalid event is logged.',
		'Native reset button: the field and state reset like api.reset().',
		'Change allowedCountries / required while a number is in: it re-validates.',
		'"New options object" on: no extra onValidityChange per keystroke.',
		'Set value from outside with initialFormat national, then remount.',
		'Change the country picker with a number in: the value is cleared.',
		'disabled / readonly: typing, paste and onReject are ignored.',
		'Two or three instances: type in one, the others must not change (plan 014).',
		'Toggle spaces with a number in: the display re-formats.'
	];
</script>

<svelte:head>
	<title>TelInput playground</title>
</svelte:head>

{#snippet field(inst: Instance, i: number)}
	<div class="field-row">
		{#if cfg.countryPicker}
			<select
				aria-label="Country for instance {i}"
				bind:value={inst.country}
				onchange={() => record(i, 'external', 'country picker', fmt(inst.country))}
			>
				<option value={null}>🌐 no country</option>
				{#each countries as c (c.iso2)}
					<option value={c.iso2}>{flagOf(c.iso2)} {c.iso2} +{c.dialCode}</option>
				{/each}
			</select>
		{/if}
		<TelInput
			{...propsFor(i)}
			data-testid="pg-input-{i}"
			options={cfg.passOptions
				? cfg.inlineOptions
					? freshOptions(inst.value)
					: options
				: undefined}
			bind:value={inst.value}
			bind:country={inst.country}
			bind:valid={inst.valid}
			bind:validationError={inst.validationError}
			bind:validity={inst.validity}
			bind:detailedValue={inst.detailedValue}
			bind:customError={inst.customError}
			bind:el={inst.el}
			bind:this={inst.ref}
			onLoad={() => record(i, 'callback', 'onLoad')}
			onValueChange={(value, details) =>
				record(i, 'callback', 'onValueChange', `${fmt(value)} ${brief(details)}`)}
			onCountryChange={(country) => record(i, 'callback', 'onCountryChange', fmt(country))}
			onValidityChange={(valid, error) =>
				record(i, 'callback', 'onValidityChange', `valid=${valid} error=${fmt(error)}`)}
			onError={(error) => record(i, 'callback', 'onError', fmt(error))}
			onReject={(detail: RejectDetail) => record(i, 'callback', 'onReject', fmt(detail))}
			onbeforeinput={(e) =>
				record(
					i,
					'dom',
					'beforeinput',
					`${e.inputType} data=${fmt(e.data)} sel=${e.currentTarget.selectionStart}-${e.currentTarget.selectionEnd}`
				)}
			oninput={(e) =>
				record(
					i,
					'dom',
					'input',
					`${(e as unknown as InputEvent).inputType} → ${fmt(e.currentTarget.value)} caret=${e.currentTarget.selectionStart}`
				)}
			onkeydown={(e) =>
				record(
					i,
					'dom',
					'keydown',
					`${e.key}${e.ctrlKey || e.metaKey ? ' +mod' : ''}${e.altKey ? ' +alt' : ''}${e.shiftKey ? ' +shift' : ''}`
				)}
			onpaste={(e) => record(i, 'dom', 'paste', fmt(e.clipboardData?.getData('text')))}
			ondrop={(e) => record(i, 'dom', 'drop', fmt(e.dataTransfer?.getData('text')))}
			oncompositionstart={() => record(i, 'dom', 'compositionstart')}
			oncompositionend={(e) => record(i, 'dom', 'compositionend', fmt(e.data))}
			onfocus={() => record(i, 'dom', 'focus')}
			onblur={() => record(i, 'dom', 'blur')}
			oninvalid={(e) =>
				record(
					i,
					'dom',
					'invalid',
					fmt((e.currentTarget as HTMLInputElement).validationMessage)
				)}
		/>
	</div>
	{#if inst.customError}
		<p class="error" role="alert">customError: {inst.customError}</p>
	{:else if inst.validationError}
		<p class="error">validationError: {inst.validationError}</p>
	{/if}
{/snippet}

{#snippet stateRow(label: string, value: unknown, title = '')}
	<tr>
		<th {title}>{label}</th>
		<td>
			{#key fmt(value)}
				<code class="flash">{fmt(value)}</code>
			{/key}
		</td>
	</tr>
{/snippet}

<div class="pg" data-theme={theme}>
	<header>
		<h1>TelInput playground</h1>
		<span class="muted">live source · dev only</span>
		<span class="spacer"></span>
		<div class="theme" role="radiogroup" aria-label="Theme">
			{#each ['auto', 'light', 'dark'] as const as option (option)}
				<label class:active={theme === option}>
					<input type="radio" name="pg-theme" value={option} bind:group={theme} />
					{option === 'auto' ? '◐ auto' : option === 'light' ? '☀ light' : '☾ dark'}
				</label>
			{/each}
		</div>
		<a href={resolve('/harness')}>harness</a>
		<button type="button" onclick={() => copy('share', shareLink())}>
			{copiedLabel === 'share' ? 'link copied' : 'copy share link'}
		</button>
	</header>

	<div class="layout">
		<aside class="col controls-col">
			<Controls
				bind:cfg
				onRemount={remount}
				onResetAll={resetAll}
				onApplyPreset={applyPreset}
			/>
		</aside>

		<main class="col">
			<details class="card">
				<summary>Things to try</summary>
				<ol class="try">
					{#each TRY as item (item)}<li>{item}</li>{/each}
				</ol>
			</details>

			{#key mountKey}
				{#each instances as inst, i (i)}
					{@const check = crossCheck(inst)}
					<section class="card instance">
						<h2>
							Instance #{i}
							{#if inst.dom}<small class="muted">id="{inst.dom.id}"</small>{/if}
						</h2>

						{#if inst.dom}<label class="field-label" for={inst.dom.id}>
								Phone number
							</label>{/if}
						{#if cfg.inForm}
							<form
								novalidate={cfg.noValidate}
								onsubmit={(e) => {
									e.preventDefault();
									record(i, 'form', 'submit', formSummary(e.currentTarget));
								}}
								onreset={() => record(i, 'form', 'reset')}
							>
								{@render field(inst, i)}
								<div class="buttons">
									<button type="submit">Submit</button>
									<button type="reset">Native reset</button>
									<button
										type="button"
										onclick={(e) =>
											record(
												i,
												'form',
												'form.checkValidity()',
												fmt(e.currentTarget.form?.checkValidity())
											)}
									>
										form.checkValidity()
									</button>
									<button
										type="button"
										onclick={(e) =>
											record(
												i,
												'form',
												'form.reportValidity()',
												fmt(e.currentTarget.form?.reportValidity())
											)}
									>
										form.reportValidity()
									</button>
								</div>
							</form>
						{:else}
							{@render field(inst, i)}
						{/if}

						{#if inst.dom}
							{@const { text, selStart, selEnd } = inst.dom}
							{@const s = selStart ?? text.length}
							{@const e = selEnd ?? s}
							<p class="caret" title="el.value with the caret / selection">
								<span class="muted">caret {selStart}–{selEnd}</span>
								<code>
									{text.slice(0, s)}{#if s === e}<span class="bar"
										></span>{:else}<mark>
											{text.slice(s, e)}
										</mark>{/if}{text.slice(e)}
								</code>
							</p>
						{/if}

						<div class="tools">
							<div class="tool">
								<h3>API</h3>
								<div class="buttons">
									<button
										type="button"
										onclick={() =>
											callApi(i, 'checkValidity()', (a) => a.checkValidity())}
									>
										checkValidity()
									</button>
									<button
										type="button"
										onclick={() =>
											callApi(i, 'getValidity()', (a) => a.getValidity())}
									>
										getValidity()
									</button>
									<button
										type="button"
										onclick={() => callApi(i, 'reset()', (a) => a.reset())}
									>
										reset()
									</button>
									<button
										type="button"
										onclick={() =>
											callApi(i, 'reset({ country: true })', (a) =>
												a.reset({ country: true })
											)}
									>
										reset(&#123; country: true &#125;)
									</button>
									<button type="button" onclick={() => inst.el?.focus()}>
										el.focus()
									</button>
									<button type="button" onclick={() => inst.el?.select()}>
										el.select()
									</button>
									<button type="button" onclick={() => inst.el?.blur()}>
										el.blur()
									</button>
								</div>
								{#if inst.lastApi}<p class="result">
										<code>{inst.lastApi}</code>
									</p>{/if}
							</div>

							<div class="tool">
								<h3>Outside changes</h3>
								<div class="inline">
									<input
										type="text"
										aria-label="Value to set from outside"
										placeholder="value"
										bind:value={inst.externalValue}
									/>
									<button
										type="button"
										onclick={() => setValue(i, inst.externalValue)}
									>
										set value
									</button>
								</div>
								<div class="buttons small">
									{#if exampleFor(inst.country)}
										<button
											type="button"
											onclick={() =>
												setValue(i, exampleFor(inst.country) ?? '')}
										>
											example for {inst.country}
										</button>
									{/if}
									{#each VALUE_PRESETS as preset (preset.label)}
										<button
											type="button"
											title={preset.value}
											onclick={() => setValue(i, preset.value)}
										>
											{preset.label}
										</button>
									{/each}
								</div>
								<div class="buttons small">
									<button type="button" onclick={() => setCountry(i, null)}>
										country = null
									</button>
									{#each ['US', 'GB', 'DE', 'HU', 'BR'] as const as iso2 (iso2)}
										<button type="button" onclick={() => setCountry(i, iso2)}>
											country = {iso2}
										</button>
									{/each}
								</div>
								<div class="inline">
									<input
										type="text"
										aria-label="Custom error message"
										bind:value={inst.customErrorDraft}
									/>
									<button
										type="button"
										onclick={() => {
											record(
												i,
												'external',
												'set customError',
												fmt(inst.customErrorDraft)
											);
											inst.customError = inst.customErrorDraft;
										}}
									>
										set customError
									</button>
									<button
										type="button"
										onclick={() => {
											record(i, 'external', 'clear customError');
											inst.customError = null;
										}}
									>
										clear
									</button>
								</div>
							</div>

							<div class="tool">
								<h3>Simulated edit</h3>
								<div class="inline">
									<input
										type="text"
										aria-label="Text to insert"
										bind:value={inst.simText}
									/>
									<select aria-label="Input type" bind:value={inst.simType}>
										<option value="insertText">insertText (typing)</option>
										<option value="insertFromPaste">insertFromPaste</option>
										<option value="insertFromDrop">insertFromDrop</option>
										<option value="insertReplacementText">
											insertReplacementText (autofill)
										</option>
									</select>
								</div>
								<div class="inline">
									<label class="check">
										<input type="checkbox" bind:checked={inst.simReplaceAll} /> replace
										all
									</label>
									<button type="button" onclick={() => simulate(i)}>
										insert at caret
									</button>
									<button type="button" onclick={() => typeSlowly(i)}>
										type char by char
									</button>
								</div>
								<p class="muted small-text">
									Synthetic events (isTrusted = false). For real paste use the
									clipboard chips below.
								</p>
								<div class="buttons small">
									{#each PASTE_SAMPLES as sample (sample.label)}
										<button
											type="button"
											title="Copy “{sample.text}”; shift-click to load into the simulated edit"
											onclick={(e) => {
												if (e.shiftKey) inst.simText = sample.text;
												else copy(sample.label, sample.text);
											}}
										>
											{copiedLabel === sample.label ? 'copied' : sample.label}
										</button>
									{/each}
								</div>
							</div>
						</div>

						<div class="state">
							<table>
								<tbody>
									{@render stateRow('value', inst.value)}
									{@render stateRow('country', inst.country)}
									{@render stateRow(
										'valid',
										inst.valid,
										'shown validity (timed by validateOn)'
									)}
									{@render stateRow(
										'validationError',
										inst.validationError,
										'shown error'
									)}
									{@render stateRow('validity', inst.validity, 'live result')}
									{@render stateRow('customError', inst.customError)}
									{#if inst.dom}
										{@render stateRow('el.value', inst.dom.text)}
										{@render stateRow('aria-invalid', inst.dom.ariaInvalid)}
										{@render stateRow('placeholder', inst.dom.placeholder)}
										{@render stateRow(
											'validationMessage',
											inst.dom.validationMessage
										)}
										{@render stateRow(
											'validity flags',
											{
												customError: inst.dom.customError,
												valueMissing: inst.dom.valueMissing
											},
											'el.validity'
										)}
										{@render stateRow(':invalid / :user-invalid', [
											inst.dom.invalid,
											inst.dom.userInvalid
										])}
									{/if}
									{@render stateRow('parse(value, country)', check.parse)}
									<tr class:differs={check.differs}>
										<th title="compared with validity.error">
											validateTelInput
										</th>
										<td>
											<code>{check.validateTelInput}</code>{check.differs
												? ' ≠ validity.error'
												: ''}
										</td>
									</tr>
								</tbody>
							</table>
							<details>
								<summary>detailedValue</summary>
								<pre>{JSON.stringify(inst.detailedValue, null, 2)}</pre>
							</details>
						</div>
					</section>
				{/each}
			{/key}
		</main>

		<aside class="col side-col">
			<section class="card">
				<h2>Event log</h2>
				<EventLog entries={log} bind:paused onClear={clearLog} />
			</section>
			<section class="card">
				<h2>
					Snippet
					<button type="button" onclick={() => copy('snippet', snippet)}>
						{copiedLabel === 'snippet' ? 'copied' : 'copy'}
					</button>
				</h2>
				<pre class="snippet">{snippet}</pre>
				{#if JSON.stringify(cfg) !== JSON.stringify(DEFAULT_CONFIG)}
					<p class="muted small-text">Config is saved in localStorage.</p>
				{/if}
			</section>
		</aside>
	</div>
</div>

<style>
	:global(body) {
		margin: 0;
	}
	.pg :global(*),
	.pg :global(*::before),
	.pg :global(*::after) {
		box-sizing: border-box;
	}
	.pg {
		--bg: #fff;
		--fg: #1b1f24;
		--card: #f7f8fa;
		--border: #d9dde3;
		--muted: #66707c;
		--accent: #2f7de1;
		--danger: #d1372b;
		color-scheme: light;
		--mono: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
		background: var(--bg);
		color: var(--fg);
		font-family:
			system-ui,
			-apple-system,
			'Segoe UI',
			sans-serif;
		font-size: 0.875rem;
		min-height: 100vh;
	}
	.pg[data-theme='dark'] {
		--bg: #111418;
		--fg: #e6e9ed;
		--card: #191d23;
		--border: #2e343d;
		--muted: #8f99a5;
		--accent: #5b9cf0;
		--danger: #f0675c;
		color-scheme: dark;
	}
	@media (prefers-color-scheme: dark) {
		.pg[data-theme='auto'] {
			--bg: #111418;
			--fg: #e6e9ed;
			--card: #191d23;
			--border: #2e343d;
			--muted: #8f99a5;
			--accent: #5b9cf0;
			--danger: #f0675c;
			color-scheme: dark;
		}
		:global(html:has(.pg[data-theme='auto'])) {
			background: #111418;
			color-scheme: dark;
		}
	}
	/* The page behind the playground (overscroll, short pages) follows the theme too. */
	:global(html:has(.pg[data-theme='dark'])) {
		background: #111418;
		color-scheme: dark;
	}
	:global(html:has(.pg[data-theme='light'])) {
		background: #fff;
		color-scheme: light;
	}
	.theme {
		display: inline-flex;
		border: 1px solid var(--border);
		border-radius: 6px;
		overflow: hidden;
	}
	.theme label {
		padding: 0.25rem 0.5rem;
		cursor: pointer;
		font-size: 0.75rem;
		color: var(--muted);
	}
	.theme label + label {
		border-left: 1px solid var(--border);
	}
	.theme label.active {
		background: var(--card);
		color: var(--fg);
		font-weight: 600;
	}
	.theme label:has(input:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	.theme input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
	.pg :global(input),
	.pg :global(select),
	.pg :global(button) {
		font: inherit;
		color: inherit;
		background: var(--bg);
		border: 1px solid var(--border);
		border-radius: 4px;
		padding: 0.25rem 0.5rem;
	}
	.pg :global(button) {
		cursor: pointer;
		background: var(--card);
	}
	.pg :global(button:hover),
	.pg :global(button:focus-visible) {
		border-color: var(--accent);
	}
	.pg :global(input[type='checkbox']),
	.pg :global(input[type='radio']) {
		padding: 0;
	}
	.pg :global(code),
	.pg :global(pre) {
		font-family: var(--mono);
		font-size: 0.75rem;
	}
	header {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.5rem 1rem;
		border-bottom: 1px solid var(--border);
	}
	h1 {
		font-size: 1rem;
		margin: 0;
	}
	h2 {
		font-size: 0.875rem;
		margin: 0 0 0.5rem;
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	h3 {
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--muted);
		margin: 0 0 0.25rem;
	}
	a {
		color: var(--accent);
	}
	.spacer {
		flex: 1;
	}
	.muted {
		color: var(--muted);
	}
	.small-text {
		font-size: 0.75rem;
		margin: 0.25rem 0;
	}
	.layout {
		display: grid;
		grid-template-columns: 20rem minmax(0, 1fr) 26rem;
		gap: 1rem;
		padding: 1rem;
		align-items: start;
	}
	@media (max-width: 1200px) {
		.layout {
			grid-template-columns: 18rem minmax(0, 1fr);
		}
		.side-col {
			grid-column: 1 / -1;
		}
	}
	@media (max-width: 800px) {
		.layout {
			grid-template-columns: 1fr;
		}
	}
	.col {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		min-width: 0;
	}
	.controls-col,
	.side-col {
		position: sticky;
		top: 1rem;
		max-height: calc(100vh - 2rem);
		overflow: auto;
	}
	@media (max-width: 1200px) {
		.side-col {
			position: static;
			max-height: none;
		}
	}
	.card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 0.75rem;
	}
	.try {
		margin: 0.5rem 0 0;
		padding-left: 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}
	.field-label {
		display: block;
		font-weight: 600;
		margin-bottom: 0.25rem;
	}
	.field-row {
		display: flex;
		gap: 0.5rem;
	}
	.field-row select {
		max-width: 9rem;
	}
	.field-row :global(input[type='tel']) {
		flex: 1;
		font-size: 1.25rem;
		padding: 0.5rem 0.75rem;
		min-width: 0;
	}
	.field-row :global(input[type='tel'][aria-invalid='true']) {
		border-color: var(--danger);
		outline-color: var(--danger);
		box-shadow: 0 0 0 1px var(--danger);
	}
	.field-row :global(input[type='tel']:disabled) {
		opacity: 0.5;
	}
	.error {
		color: var(--danger);
		margin: 0.25rem 0 0;
		font-size: 0.75rem;
	}
	form .buttons {
		margin-top: 0.5rem;
	}
	.caret {
		display: flex;
		gap: 0.5rem;
		align-items: center;
		margin: 0.5rem 0;
	}
	.caret code {
		white-space: pre;
		font-size: 1rem;
	}
	.bar {
		display: inline-block;
		width: 2px;
		height: 1.1em;
		vertical-align: text-bottom;
		background: var(--accent);
	}
	mark {
		background: color-mix(in srgb, var(--accent) 35%, transparent);
		color: inherit;
	}
	.tools {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
		gap: 0.75rem;
		margin: 0.75rem 0;
	}
	.tool {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		border: 1px solid var(--border);
		border-radius: 6px;
		padding: 0.5rem;
		background: var(--bg);
	}
	.buttons,
	.inline {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		align-items: center;
	}
	.inline input[type='text'] {
		flex: 1;
		min-width: 8rem;
	}
	.buttons.small button {
		font-size: 0.75rem;
		padding: 0 0.25rem;
	}
	label.check {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
	}
	.result {
		margin: 0;
	}
	.state table {
		width: 100%;
		border-collapse: collapse;
	}
	.state th {
		text-align: left;
		font-weight: 500;
		color: var(--muted);
		width: 11rem;
		vertical-align: top;
		padding: 0.25rem 0.5rem 0.25rem 0;
	}
	.state td {
		padding: 0.25rem 0;
		word-break: break-all;
	}
	.state tr + tr {
		border-top: 1px solid var(--border);
	}
	tr.differs td {
		color: var(--danger);
	}
	.state pre,
	.snippet {
		margin: 0.25rem 0 0;
		padding: 0.5rem;
		background: var(--bg);
		border: 1px solid var(--border);
		border-radius: 6px;
		overflow: auto;
		max-height: 24rem;
	}
	.flash {
		animation: flash 0.8s ease-out;
		border-radius: 2px;
	}
	@keyframes flash {
		from {
			background: color-mix(in srgb, var(--accent) 40%, transparent);
		}
		to {
			background: transparent;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.flash {
			animation: none;
		}
	}
</style>
