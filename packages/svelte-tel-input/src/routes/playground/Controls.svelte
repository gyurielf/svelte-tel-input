<script lang="ts">
	import { countries } from '#lib/assets/index.js';
	import type { CountryCode } from '#lib/types/index.js';
	import {
		DEFAULT_CONFIG,
		EU_COUNTRIES,
		NANP_SAMPLE,
		flagOf,
		type PlaygroundConfig
	} from './config.js';
	import { PRESETS, matchPreset, type Preset } from './presets.js';

	let {
		cfg = $bindable(),
		onRemount,
		onResetAll,
		onApplyPreset
	}: {
		cfg: PlaygroundConfig;
		onRemount: () => void;
		onResetAll: () => void;
		onApplyPreset: (preset: Preset) => void;
	} = $props();

	// The last preset applied, kept to show "modified" once the config drifts from it.
	let lastPreset = $state<Preset | undefined>(undefined);
	const activePreset = $derived(matchPreset(cfg));
	const shownPreset = $derived(activePreset ?? lastPreset);

	const applyPreset = (preset: Preset) => {
		lastPreset = preset;
		onApplyPreset(preset);
	};

	let countrySearch = $state('');
	const filteredCountries = $derived.by(() => {
		const q = countrySearch.trim().toLowerCase();
		if (!q) return countries;
		return countries.filter(
			(c) =>
				c.name.toLowerCase().includes(q) ||
				c.iso2.toLowerCase() === q ||
				c.dialCode.startsWith(q.replace(/^\+/, ''))
		);
	});

	const toggleAllowed = (iso2: CountryCode, on: boolean) => {
		const next = cfg.allowedCountries.filter((c) => c !== iso2);
		if (on) next.push(iso2);
		cfg.allowedCountries = next;
	};

	const isChanged = (key: keyof PlaygroundConfig) =>
		JSON.stringify(cfg[key]) !== JSON.stringify(DEFAULT_CONFIG[key]);
</script>

{#snippet countryOptions(emptyLabel: string)}
	<option value="">{emptyLabel}</option>
	{#each countries as c (c.iso2)}
		<option value={c.iso2}>{flagOf(c.iso2)} {c.iso2} +{c.dialCode} {c.name}</option>
	{/each}
{/snippet}

<div class="controls">
	<fieldset>
		<legend>Presets <small>(mw / aw usage)</small></legend>
		<div class="presets">
			{#each PRESETS as preset (preset.id)}
				<button
					type="button"
					class="preset"
					class:active={activePreset?.id === preset.id}
					aria-pressed={activePreset?.id === preset.id}
					onclick={() => applyPreset(preset)}
				>
					{preset.label}
				</button>
			{/each}
		</div>
		{#if shownPreset}
			<div class="preset-info">
				<strong>
					{shownPreset.label}
					{#if activePreset?.id !== shownPreset.id}<span class="modified">
							modified
						</span>{/if}
				</strong>
				<ul>
					{#each shownPreset.usedIn as place (place)}<li>{place}</li>{/each}
				</ul>
				<p>{shownPreset.notes}</p>
			</div>
		{/if}
		<p class="hint">
			All presets start from the shared wrapper's defaults: country US (bound),
			<code>defaultCountry: 'US'</code>, <code>initialFormat: 'national'</code>,
			<code>validateOn: 'always'</code>. Applying one replaces the whole config and remounts.
		</p>
	</fieldset>

	<fieldset>
		<legend>Mount <small>(applied on remount)</small></legend>
		<label class:changed={isChanged('initialValue')}>
			start <code>value</code>
			<input type="text" bind:value={cfg.initialValue} placeholder="'' (empty)" />
		</label>
		<label class:changed={isChanged('initialCountry')}>
			start <code>country</code>
			<select bind:value={cfg.initialCountry}>
				{@render countryOptions('null')}
			</select>
		</label>
		<label class:changed={isChanged('initialFormat')}>
			<code>initialFormat</code>
			<select bind:value={cfg.initialFormat}>
				<option value="international">international</option>
				<option value="national">national</option>
			</select>
		</label>
		<label class="check" class:changed={isChanged('validateProps')}>
			<input type="checkbox" bind:checked={cfg.validateProps} />
			<code>validateProps</code>
		</label>
		<p class="hint">
			<code>initialFormat</code> also applies to later outside <code>value</code> changes.
			Binding <code>undefined</code> to <code>country</code> crashes today (plan 009), so it is
			not offered.
		</p>
		<button type="button" class="primary" onclick={onRemount}>Remount</button>
	</fieldset>

	<fieldset>
		<legend>Setup</legend>
		<label class:changed={isChanged('count')}>
			instances
			<select bind:value={cfg.count}>
				<option value={1}>1</option>
				<option value={2}>2</option>
				<option value={3}>3</option>
			</select>
		</label>
		<label class="check" class:changed={isChanged('countryPicker')}>
			<input type="checkbox" bind:checked={cfg.countryPicker} />
			country picker <code>&lt;select bind:value=&#123;country&#125;&gt;</code>
		</label>
		<label class="check" class:changed={isChanged('inForm')}>
			<input type="checkbox" bind:checked={cfg.inForm} />
			wrap in native <code>&lt;form&gt;</code>
		</label>
		<label class="check indent" class:changed={isChanged('noValidate')}>
			<input type="checkbox" bind:checked={cfg.noValidate} disabled={!cfg.inForm} />
			<code>novalidate</code>
		</label>
		<label class="check" class:changed={isChanged('passOptions')}>
			<input type="checkbox" bind:checked={cfg.passOptions} />
			pass <code>options</code> (off = prop omitted, defaults)
		</label>
		<label class="check" class:changed={isChanged('inlineOptions')}>
			<input type="checkbox" bind:checked={cfg.inlineOptions} disabled={!cfg.passOptions} />
			new <code>options</code> object on every value change
		</label>
	</fieldset>

	<fieldset>
		<legend>Props</legend>
		<label class:changed={isChanged('defaultCountry')}>
			<code>defaultCountry</code>
			<select bind:value={cfg.defaultCountry}>
				{@render countryOptions('unset (null)')}
			</select>
		</label>
		<label class:changed={isChanged('placeholderFormat')}>
			<code>placeholderFormat</code>
			<select bind:value={cfg.placeholderFormat}>
				<option value="unset">unset (falls back to initialFormat)</option>
				<option value="international">international</option>
				<option value="national">national</option>
			</select>
		</label>
		<label class:changed={isChanged('placeholder')}>
			<code>placeholder</code>
			<input type="text" bind:value={cfg.placeholder} placeholder="unset" />
		</label>
		<div class="row">
			<label class="check" class:changed={isChanged('required')}>
				<input type="checkbox" bind:checked={cfg.required} /> <code>required</code>
			</label>
			<label class="check" class:changed={isChanged('disabled')}>
				<input type="checkbox" bind:checked={cfg.disabled} /> <code>disabled</code>
			</label>
			<label class="check" class:changed={isChanged('readonly')}>
				<input type="checkbox" bind:checked={cfg.readonly} /> <code>readonly</code>
			</label>
		</div>
		<label class:changed={isChanged('autocomplete')}>
			<code>autocomplete</code>
			<select bind:value={cfg.autocomplete}>
				<option value="unset">unset (null)</option>
				<option value="off">off</option>
				<option value="tel">tel</option>
				<option value="tel-national">tel-national</option>
				<option value="tel-country-code">tel-country-code</option>
				<option value="tel-local">tel-local</option>
			</select>
		</label>
		<label class:changed={isChanged('ariaInvalid')}>
			<code>aria-invalid</code> override
			<select bind:value={cfg.ariaInvalid}>
				<option value="unset">unset (component decides)</option>
				<option value="true">true</option>
				<option value="false">false</option>
			</select>
		</label>
		<div class="row">
			<label class:changed={isChanged('name')}>
				<code>name</code>
				<input type="text" bind:value={cfg.name} placeholder="unset" />
			</label>
			<label class:changed={isChanged('id')}>
				<code>id</code>
				<input type="text" bind:value={cfg.id} placeholder="generated" />
			</label>
		</div>
		<div class="row">
			<label class:changed={isChanged('size')}>
				<code>size</code>
				<input type="number" min="1" bind:value={cfg.size} placeholder="unset" />
			</label>
			<label class:changed={isChanged('className')}>
				<code>class</code>
				<input type="text" bind:value={cfg.className} placeholder="tel" />
			</label>
		</div>
		<p class="hint">
			With more than one instance, <code>id</code> and <code>name</code> get a <code>-N</code> suffix.
		</p>
	</fieldset>

	<fieldset>
		<legend><code>options</code></legend>
		<div class="row">
			<label class="check" class:changed={isChanged('autoPlaceholder')}>
				<input type="checkbox" bind:checked={cfg.autoPlaceholder} />
				<code>autoPlaceholder</code>
			</label>
			<label class="check" class:changed={isChanged('spaces')}>
				<input type="checkbox" bind:checked={cfg.spaces} /> <code>spaces</code>
			</label>
			<label class="check" class:changed={isChanged('lockCountry')}>
				<input type="checkbox" bind:checked={cfg.lockCountry} /> <code>lockCountry</code>
			</label>
		</div>

		<div class="group" class:changed={isChanged('validateOn')}>
			<span class="group-title"><code>validateOn</code></span>
			<div class="radios">
				{#each ['unset', 'eager', 'blur', 'submit', 'always', 'input', 'custom'] as const as mode (mode)}
					<label class="check">
						<input type="radio" bind:group={cfg.validateOn} value={mode} />
						{mode === 'unset' ? 'unset (eager)' : mode}
					</label>
				{/each}
			</div>
			{#if cfg.validateOn === 'custom'}
				<div class="row indent">
					<label>
						<code>raise</code>
						<select bind:value={cfg.raise}>
							<option value="input">input</option>
							<option value="blur">blur</option>
							<option value="submit">submit</option>
						</select>
					</label>
					<label>
						<code>clear</code>
						<select bind:value={cfg.clear}>
							<option value="input">input</option>
							<option value="blur">blur</option>
						</select>
					</label>
				</div>
				<label class="check indent">
					<input type="checkbox" bind:checked={cfg.unfixableOnInput} />
					<code>unfixableOnInput</code>
				</label>
			{/if}
		</div>

		<div class="group" class:changed={isChanged('nativeValidation')}>
			<span class="group-title"><code>nativeValidation</code></span>
			<div class="radios">
				<label class="check">
					<input type="radio" bind:group={cfg.nativeValidation} value="off" /> off
				</label>
				<label class="check">
					<input type="radio" bind:group={cfg.nativeValidation} value="true" /> true
				</label>
				<label class="check">
					<input type="radio" bind:group={cfg.nativeValidation} value="fn" /> function
				</label>
			</div>
			{#if cfg.nativeValidation === 'fn'}
				<label class="indent">
					message (<code>{'{error}'}</code> is replaced)
					<input type="text" bind:value={cfg.nativeMessage} />
				</label>
			{/if}
		</div>

		<div class="group" class:changed={isChanged('allowedCountries')}>
			<span class="group-title">
				<code>allowedCountries</code>
				{cfg.allowedCountries.length ? `(${cfg.allowedCountries.length})` : '(all)'}
			</span>
			<div class="row">
				<button type="button" onclick={() => (cfg.allowedCountries = [])}>all</button>
				<button type="button" onclick={() => (cfg.allowedCountries = ['HU'])}>HU</button>
				<button type="button" onclick={() => (cfg.allowedCountries = ['US', 'CA'])}>
					US+CA
				</button>
				<button type="button" onclick={() => (cfg.allowedCountries = [...NANP_SAMPLE])}>
					NANP
				</button>
				<button type="button" onclick={() => (cfg.allowedCountries = [...EU_COUNTRIES])}>
					EU
				</button>
			</div>
			{#if cfg.allowedCountries.length}
				<p class="chips">
					{#each cfg.allowedCountries as iso2 (iso2)}
						<button
							type="button"
							class="chip"
							onclick={() => toggleAllowed(iso2, false)}
						>
							{flagOf(iso2)}
							{iso2} ✕
						</button>
					{/each}
				</p>
			{/if}
			<input
				type="search"
				aria-label="Search countries"
				placeholder="search name, ISO2 or +dial"
				bind:value={countrySearch}
			/>
			<div class="country-list">
				{#each filteredCountries as c (c.iso2)}
					<label class="check">
						<input
							type="checkbox"
							checked={cfg.allowedCountries.includes(c.iso2)}
							onchange={(e) => toggleAllowed(c.iso2, e.currentTarget.checked)}
						/>
						{flagOf(c.iso2)}
						{c.iso2} +{c.dialCode}
						<small>{c.name}</small>
					</label>
				{/each}
			</div>
		</div>
	</fieldset>

	<button type="button" onclick={onResetAll}>Reset playground to defaults</button>
</div>

<style>
	.controls {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	fieldset {
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 0.5rem 0.75rem 0.75rem;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	legend {
		font-weight: 600;
		padding: 0 0.25rem;
	}
	label {
		display: block;
		font-size: 0.875rem;
		border-left: 3px solid transparent;
		padding-left: 0.25rem;
	}
	label > input:not([type='checkbox'], [type='radio']),
	label > select {
		display: block;
		width: 100%;
		margin-top: 0.25rem;
	}
	label.check > input {
		margin: 0 0.25rem 0 0;
		vertical-align: middle;
	}
	.changed {
		border-left-color: var(--accent);
	}
	.group {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		border-left: 3px solid transparent;
		padding-left: 0.25rem;
	}
	.group-title {
		font-size: 0.875rem;
		font-weight: 600;
	}
	.row > label:not(.check) {
		flex: 1;
		min-width: 0;
	}
	.row,
	.radios {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
		align-items: end;
	}
	.indent {
		margin-left: 1rem;
	}
	.hint {
		margin: 0;
		font-size: 0.75rem;
		color: var(--muted);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		margin: 0;
	}
	.chip {
		font-size: 0.75rem;
		padding: 0 0.25rem;
	}
	.country-list {
		max-height: 12rem;
		overflow: auto;
		border: 1px solid var(--border);
		border-radius: 6px;
		padding: 0.25rem;
	}
	.country-list small {
		color: var(--muted);
	}
	.primary {
		align-self: flex-start;
	}
	.presets {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
	}
	.preset {
		font-size: 0.75rem;
		text-align: left;
	}
	.preset.active {
		border-color: var(--accent);
		background: color-mix(in srgb, var(--accent) 18%, var(--card));
		font-weight: 600;
	}
	.preset-info {
		font-size: 0.75rem;
		border-left: 3px solid var(--accent);
		padding-left: 0.5rem;
	}
	.preset-info ul {
		margin: 0.25rem 0;
		padding-left: 1rem;
		color: var(--muted);
	}
	.preset-info p {
		margin: 0;
	}
	.modified {
		font-weight: 400;
		color: var(--muted);
		margin-left: 0.25rem;
	}
</style>
