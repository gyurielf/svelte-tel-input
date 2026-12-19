<script lang="ts">
	// Dev-only e2e harness. Driven by query params, see plans/002 "Harness contract".
	// Never published: svelte-package only ships src/lib.
	import { page } from '$app/state';
	import { TelInput } from '#lib/index.js';

	type HarnessEvent = {
		name: 'value' | 'country' | 'validity' | 'error' | 'load' | 'reject' | 'submit';
		args: unknown[];
	};
	type Instance = Record<string, unknown>;
	type TelInputRef = {
		api: {
			reset: (o?: { country?: boolean }) => void;
			checkValidity: () => unknown;
			getValidity: () => unknown;
		};
	};

	// TelInput's own fallbacks for its bindable props. A bound key that is absent from
	// `props` (and not listed in `undef`) starts at this value, which is what the
	// component would see if the parent didn't pass it. Binding a plain `undefined`
	// to a prop with a fallback throws `props_invalid_value` (plan 009), so only
	// `undef` passes `undefined` through, on purpose.
	const BOUND_FALLBACKS: Instance = {
		value: '',
		country: null,
		valid: true,
		validationError: null,
		detailedValue: null,
		// No fallback in TelInput (read-only live result): `undefined` binds fine.
		validity: undefined
	};
	const BOUND = Object.keys(BOUND_FALLBACKS);

	const params = page.url.searchParams;
	const initialProps: Instance = JSON.parse(params.get('props') ?? '{}');
	const count = Number(params.get('count') ?? 1);
	const undef = (params.get('undef') ?? '').split(',').filter(Boolean);
	// `form=1`: wrap each instance in a native <form> (submit is recorded, never sent).
	const inForm = params.get('form') === '1';

	const instances: Instance[] = $state(
		Array.from({ length: count }, () => {
			const inst: Instance = { ...initialProps };
			for (const key of BOUND) {
				if (!(key in inst) && !undef.includes(key)) inst[key] = BOUND_FALLBACKS[key];
			}
			for (const name of undef) inst[name] = undefined;
			return inst;
		})
	);
	const events: HarnessEvent[][] = $state(Array.from({ length: count }, () => []));
	const checkResults: unknown[] = $state(Array.from({ length: count }, () => null));
	const patches: string[] = $state(Array.from({ length: count }, () => '{}'));
	const refs: (TelInputRef | undefined)[] = $state(
		Array.from({ length: count }, () => undefined)
	);

	const restOf = (inst: Instance) =>
		Object.fromEntries(Object.entries(inst).filter(([key]) => !BOUND.includes(key)));

	const record = (i: number, name: HarnessEvent['name'], args: unknown[]) => {
		events[i].push({ name, args: JSON.parse(JSON.stringify(args) ?? '[]') });
	};

	const apply = (i: number) => {
		const obj: Instance = JSON.parse(patches[i]);
		const inst = instances[i];
		for (const key of Object.keys(obj)) {
			inst[key] = obj[key] === '__undefined__' ? undefined : obj[key];
		}
	};

	const stateOf = (inst: Instance) =>
		JSON.stringify({
			value: inst.value,
			country: inst.country,
			valid: inst.valid,
			validationError: inst.validationError,
			detailedValue: inst.detailedValue,
			validity: inst.validity
		});
</script>

{#snippet field(inst: Instance, i: number)}
	<TelInput
		{...restOf(inst)}
		data-testid={`tel-input-${i}`}
		bind:value={inst.value as string}
		bind:country={inst.country as never}
		bind:valid={inst.valid as boolean}
		bind:validationError={inst.validationError as never}
		bind:detailedValue={inst.detailedValue as never}
		bind:validity={inst.validity as never}
		bind:this={refs[i]}
		onValueChange={(...args) => record(i, 'value', args)}
		onCountryChange={(...args) => record(i, 'country', args)}
		onValidityChange={(...args) => record(i, 'validity', args)}
		onError={(...args) => record(i, 'error', args)}
		onReject={(...args) => record(i, 'reject', args)}
		onLoad={() => record(i, 'load', [])}
	/>
{/snippet}

{#each instances as inst, i (i)}
	<section>
		{#if inForm}
			<form
				data-testid={`form-${i}`}
				onsubmit={(e) => {
					e.preventDefault();
					record(i, 'submit', []);
				}}
			>
				{@render field(inst, i)}
				<button type="submit" data-testid={`submit-${i}`}>submit</button>
				<button type="reset" data-testid={`form-reset-${i}`}>form reset</button>
			</form>
		{:else}
			{@render field(inst, i)}
		{/if}
		<pre data-testid={`state-${i}`}>{stateOf(inst)}</pre>
		<pre data-testid={`events-${i}`}>{JSON.stringify(events[i])}</pre>
		<textarea data-testid={`patch-${i}`} aria-label={`patch ${i}`} bind:value={patches[i]}
		></textarea>
		<button type="button" data-testid={`apply-${i}`} onclick={() => apply(i)}>apply</button>
		<button type="button" data-testid={`reset-${i}`} onclick={() => refs[i]?.api.reset()}>
			reset
		</button>
		<button
			type="button"
			data-testid={`reset-country-${i}`}
			onclick={() => refs[i]?.api.reset({ country: true })}
		>
			reset country
		</button>
		<button
			type="button"
			data-testid={`check-${i}`}
			onclick={() => (checkResults[i] = refs[i]?.api.checkValidity() ?? null)}
		>
			check
		</button>
		<button type="button" data-testid={`clear-events-${i}`} onclick={() => (events[i] = [])}>
			clear events
		</button>
		<pre data-testid={`check-result-${i}`}>{JSON.stringify(checkResults[i])}</pre>
		<button
			type="button"
			data-testid={`get-validity-${i}`}
			onclick={() => (checkResults[i] = refs[i]?.api.getValidity() ?? null)}
		>
			get validity
		</button>
	</section>
{/each}
