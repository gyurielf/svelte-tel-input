# svelte-tel-input

## 4.3.5

### Patch Changes

- chore: update dependencies (libphonenumber-js 1.13.17), migrate tooling to SvelteKit 3 (`#lib` subpath imports, config moved to `vite.config.ts`) ([#286](https://github.com/gyurielf/svelte-tel-input/pull/286))

## 4.3.4
### Patch Changes



- update deps ([#283](https://github.com/gyurielf/svelte-tel-input/pull/283))

## 4.3.3
### Patch Changes



- chore: update deps and llms.txt ([#281](https://github.com/gyurielf/svelte-tel-input/pull/281))

## 4.3.2
### Patch Changes



- chore: improve bundling and dependency posture ([#278](https://github.com/gyurielf/svelte-tel-input/pull/278))
  
  - Add `"sideEffects": ["*.css"]` so bundlers can tree-shake modules that
    consumers don't use (e.g. the unicode-flags data) instead of conservatively
    retaining everything the assets barrel touches.
  - Loosen the `libphonenumber-js` dependency to `^1.13.7` so consumers can dedupe
    to a single copy and pick up patch fixes, instead of being pinned to an exact
    version.


- fix: an empty field no longer reports `COUNTRY_NOT_ALLOWED` ([#278](https://github.com/gyurielf/svelte-tel-input/pull/278))
  
  `getValidationError` now short-circuits on an empty value before evaluating the
  `lockCountry` / `allowedCountries` constraints. Previously, a blank input with a
  preselected country outside `allowedCountries` (or conflicting under
  `lockCountry`) was flagged `COUNTRY_NOT_ALLOWED`, and a non-required blank field
  was marked invalid. An empty field now resolves to `REQUIRED` (when `required`)
  or valid.


- docs: correct the JSDoc on `allowedCountries` to reference the real ([#278](https://github.com/gyurielf/svelte-tel-input/pull/278))
  `validationError` value `'COUNTRY_NOT_ALLOWED'` (was the lowercase
  `'country_not_allowed'`, which never matches).

## 4.3.1
### Patch Changes



- Fix calling-code leak that dropped a typed digit for single-digit dial-code countries. In a US field (and other NANP / `+7` countries), typing repeated leading digits — e.g. `1`, `1`, `1` — appeared stuck on a single digit because libphonenumber consumed the leading digit (equal to the country calling code) as the code itself. Typed national digits are now preserved in the display for all selected countries. ([#276](https://github.com/gyurielf/svelte-tel-input/pull/276))

## 4.3.0
### Minor Changes



- Performance and developer-experience improvements: ([#274](https://github.com/gyurielf/svelte-tel-input/pull/274))
  
  - **O(1) country lookups**: country resolution by ISO 3166-1 alpha-2 code now uses a prebuilt `Map` index instead of a linear scan over the full country list. This path runs on every keystroke.
  - **New `getCountryByIso2` utility**: a simple, type-safe `getCountryByIso2(iso2)` is now exported from both `svelte-tel-input` and `svelte-tel-input/utils`, replacing the stringly-typed `getCountry({ field, value })` for the common case.
  - **New opt-in `validateProps` prop**: runtime prop type-checking is now controlled by the `validateProps` prop (default `false`), so the checks add nothing to production bundles. Enable it (e.g. during development) to get descriptive `TypeError`s on malformed props.
  - **Updated `libphonenumber-js`** from `1.12.42` to `1.13.6`, bringing the latest phone-number metadata for several regions.
  - **Smaller bundle**: switched to the `libphonenumber-js/max/es6` entry point (added in 1.13.0), trimming roughly 3.8–4.1 KB gzipped from consumer bundles.

## 4.2.0
### Minor Changes



- feat: placeholderFormat option ([#272](https://github.com/gyurielf/svelte-tel-input/pull/272))

## 4.1.1
### Patch Changes



- imp: national parse quality improvement ([#270](https://github.com/gyurielf/svelte-tel-input/pull/270))



- docs: update initialFormat documentation ([#270](https://github.com/gyurielf/svelte-tel-input/pull/270))

## 4.1.0
### Minor Changes



- feat: initial format ([#268](https://github.com/gyurielf/svelte-tel-input/pull/268))
  
  Now we have option to show international (default) or national format of the phone number on initial render.
  Then we let the user to type any format.

## 4.0.2
### Patch Changes



- chore: og and favicon change ([#262](https://github.com/gyurielf/svelte-tel-input/pull/262))



- chore: cleanup ([#262](https://github.com/gyurielf/svelte-tel-input/pull/262))

## 4.0.1
### Patch Changes



- fix: lockCountry behavior ([#260](https://github.com/gyurielf/svelte-tel-input/pull/260))

## 4.0.0
### Major Changes



- breaking: refactor ([#258](https://github.com/gyurielf/svelte-tel-input/pull/258))
  
  The library has been fully rewritten from scratch using **Svelte 5** and its runes-based reactivity system (`$state`, `$derived`, `$effect`, `$props`, `$bindable`). The Svelte 4 options API is no longer supported.
  
  ### Breaking changes
  
  - Requires **Svelte 5** as a peer dependency.
  - All event props have been renamed to callbacks (`on:valueChange` → `onValueChange`, etc.) in line with the Svelte 5 event model.
  - The component no longer uses `createEventDispatcher`. Bind to the callback props directly.
  - Several deprecated types have been removed from the public API: `CountrySelectEvents`, `PhoneNumberError`, `PhoneNumberParseError`, `PhoneType`, and `TelInputValidity`.
  
  ### New features
  
  - Full SSR / SSG compatibility with no hydration mismatches.
  - `detailedValue` now includes a granular `validationError` field instead of a generic boolean.
  - New `validateOn` option (`'input' | 'blur' | 'always'`) to control when validation is triggered.
  - New `lockCountry` option to prevent automatic country switching from dial-code detection.
  - New `allowedCountries` option to restrict valid countries.
  - Imperative `api` object (`bind:this`) with `checkValidity()` and `reset()` methods.
  - `defaultCountry` prop for resetting to a specific country.
  - Prop type guards throw descriptive `TypeError` messages on incorrect usage.
  
  and much more...

### Patch Changes



- chore: update deps ([#250](https://github.com/gyurielf/svelte-tel-input/pull/250))



- feat: differentiate isValid and isPhoneValid ([#250](https://github.com/gyurielf/svelte-tel-input/pull/250))



- chore: test job & cleanup ([#258](https://github.com/gyurielf/svelte-tel-input/pull/258))



- chore: extend docs according to changes ([#250](https://github.com/gyurielf/svelte-tel-input/pull/250))



- fix: no more brackets and hyphens in the parsed number ([#258](https://github.com/gyurielf/svelte-tel-input/pull/258))



- chore: cleanup ([#250](https://github.com/gyurielf/svelte-tel-input/pull/250))



- fix: country change behavior ([#250](https://github.com/gyurielf/svelte-tel-input/pull/250))



- chore: tweak component jsdoc ([#253](https://github.com/gyurielf/svelte-tel-input/pull/253))

## 4.0.0-next.4
### Patch Changes



- fix: no more brackets and hyphens in the parsed number

## 4.0.0-next.3
### Patch Changes



- chore: test job & cleanup

## 4.0.0-next.2
### Patch Changes



- chore: tweak component jsdoc ([#253](https://github.com/gyurielf/svelte-tel-input/pull/253))

## 4.0.0-next.1
### Patch Changes



- chore: update deps ([#250](https://github.com/gyurielf/svelte-tel-input/pull/250))



- feat: differentiate isValid and isPhoneValid ([#250](https://github.com/gyurielf/svelte-tel-input/pull/250))



- chore: extend docs according to changes ([#250](https://github.com/gyurielf/svelte-tel-input/pull/250))



- chore: cleanup ([#250](https://github.com/gyurielf/svelte-tel-input/pull/250))



- fix: country change behavior ([#250](https://github.com/gyurielf/svelte-tel-input/pull/250))

## 4.0.0-next.0
### Major Changes



- breaking: refactor ([#249](https://github.com/gyurielf/svelte-tel-input/pull/249))
  
  The library has been fully rewritten from scratch using **Svelte 5** and its runes-based reactivity system (`$state`, `$derived`, `$effect`, `$props`, `$bindable`). The Svelte 4 options API is no longer supported.
  
  ### Breaking changes
  
  - Requires **Svelte 5** as a peer dependency.
  - All event props have been renamed to callbacks (`on:valueChange` → `onValueChange`, etc.) in line with the Svelte 5 event model.
  - The component no longer uses `createEventDispatcher`. Bind to the callback props directly.
  - Several deprecated types have been removed from the public API: `CountrySelectEvents`, `PhoneNumberError`, `PhoneNumberParseError`, `PhoneType`, and `TelInputValidity`.
  
  ### New features
  
  - Full SSR / SSG compatibility with no hydration mismatches.
  - `detailedValue` now includes a granular `validationError` field instead of a generic boolean.
  - New `validateOn` option (`'input' | 'blur' | 'always'`) to control when validation is triggered.
  - New `lockCountry` option to prevent automatic country switching from dial-code detection.
  - New `allowedCountries` option to restrict valid countries.
  - Imperative `api` object (`bind:this`) with `checkValidity()` and `reset()` methods.
  - `defaultCountry` prop for resetting to a specific country.
  - Prop type guards throw descriptive `TypeError` messages on incorrect usage.
  
  and much more...

## 3.6.1
### Patch Changes



- fix: cursor position ([#246](https://github.com/gyurielf/svelte-tel-input/pull/246))

## 3.6.0
### Minor Changes



- feat: option to disallow detecting and changing country from e164 number ([#240](https://github.com/gyurielf/svelte-tel-input/pull/240))

## 3.5.2
### Patch Changes



- fix: support svelte v5 as peer dependency ([#233](https://github.com/gyurielf/svelte-tel-input/pull/233))

## 3.5.1
### Patch Changes



- fix: Allow for `undefined` as a value for country making the input easier to consume in reusable components. ([#228](https://github.com/gyurielf/svelte-tel-input/pull/228))

## 3.5.0
### Minor Changes



- Add `$restProps` ([#222](https://github.com/gyurielf/svelte-tel-input/pull/222))



- Add `el` prop to allow for binding to underlying `<input>` element ([#222](https://github.com/gyurielf/svelte-tel-input/pull/222))

## 3.4.1
### Patch Changes



- fix: updateValue second param should be optional ([#218](https://github.com/gyurielf/svelte-tel-input/pull/218))

## 3.4.0
### Minor Changes



- feat: introduce `updateValue` method which allows you to update value from outside. ([#216](https://github.com/gyurielf/svelte-tel-input/pull/216))

## 3.3.9

### Patch Changes

-   Not ignore placeholder if country is falsie ([#213](https://github.com/gyurielf/svelte-tel-input/pull/213))

-   packaging: abide closer to svelte spec ([#211](https://github.com/gyurielf/svelte-tel-input/pull/211))

## 3.3.8

### Patch Changes

-   fix: allow using yarn classic in all workspaces ([#209](https://github.com/gyurielf/svelte-tel-input/pull/209))

## 3.3.7

### Patch Changes

-   chore: allow yarn classic engine ([#207](https://github.com/gyurielf/svelte-tel-input/pull/207))

## 3.3.6

### Patch Changes

-   fix: country parse happened too early ([#203](https://github.com/gyurielf/svelte-tel-input/pull/203))

-   chore: update deps ([#203](https://github.com/gyurielf/svelte-tel-input/pull/203))

## 3.3.5

### Patch Changes

-   fix: import of examplePhoneNumbers ([#201](https://github.com/gyurielf/svelte-tel-input/pull/201))

## 3.3.4

### Patch Changes

-   fix: asserted json import workaround ([#197](https://github.com/gyurielf/svelte-tel-input/pull/197))

-   chore: update deps ([#197](https://github.com/gyurielf/svelte-tel-input/pull/197))

## 3.3.3

### Patch Changes

-   fix: parsing and formatting input value ([#194](https://github.com/gyurielf/svelte-tel-input/pull/194))

-   chore: update dev deps ([#194](https://github.com/gyurielf/svelte-tel-input/pull/194))

## 3.3.2

### Patch Changes

-   feat: generate unique id for the input by default ([#190](https://github.com/gyurielf/svelte-tel-input/pull/190))

-   fix: simplify parsing, remove onmount ([#190](https://github.com/gyurielf/svelte-tel-input/pull/190))

-   fix: improve a11y with new props like name, size, readonly etc.. ([#190](https://github.com/gyurielf/svelte-tel-input/pull/190))

-   fix: add `assert { type: 'json' }` for placeholders json import assertion, experimentally (needs at least node 17). ([#190](https://github.com/gyurielf/svelte-tel-input/pull/190))

## 3.3.1

### Patch Changes

-   chore: update dependencies ([#188](https://github.com/gyurielf/svelte-tel-input/pull/188))

-   chore: extend readme with the new features and example links ([#188](https://github.com/gyurielf/svelte-tel-input/pull/188))

## 3.3.0

### Minor Changes

-   feat: introduce `international format` ([#186](https://github.com/gyurielf/svelte-tel-input/pull/186))

### Patch Changes

-   fix: package.json for backward compatibility ([#186](https://github.com/gyurielf/svelte-tel-input/pull/186))

-   fix: optimize code performance ([#186](https://github.com/gyurielf/svelte-tel-input/pull/186))

-   chore: shrink package size, rename, concat files and folders ([#186](https://github.com/gyurielf/svelte-tel-input/pull/186))

## 3.2.2

### Patch Changes

-   fix: license, package.json of the package ([#181](https://github.com/gyurielf/svelte-tel-input/pull/181))

-   chore: update devdeps ([#181](https://github.com/gyurielf/svelte-tel-input/pull/181))

## 3.2.1

### Patch Changes

-   fix: readme and license ([#179](https://github.com/gyurielf/svelte-tel-input/pull/179))

## 3.2.0

### Minor Changes

-   feat: support svelte 4 ([#172](https://github.com/gyurielf/svelte-tel-input/pull/172))

## 3.1.0

### Minor Changes

-   feat: value can be reseted without country reset ([#165](https://github.com/gyurielf/svelte-tel-input/pull/165))

    -   In order to reset `value` and/or `country` from outside (you must pass (or set if you binded) `null` for the property) have some side-effects:

        -   Reseting the `value` will set (keep the `country` as is):
            -   `detailedValue` to `null`
            -   dispatch `updateDetailedValue` event
        -   Reseting the `country` will set:
            -   `value` to `null`
            -   `detailedValue` to `null`
            -   `valid` to `true` if `invalidateOnCountryChange` config option is false (_@default false_). Otherwise it will be `false`.
            -   and dispatch `updateValid`, `updateValue` `updateDetailedValue` events
        -   Reseting both `value` and `country` will set:
            -   `valid` to `true`
            -   `detailedValue` to `null`;

## 3.0.1

### Patch Changes

-   chore: update readme with advanced example REPL ([#162](https://github.com/gyurielf/svelte-tel-input/pull/162))

-   fix: auto country update after manual country change ([#162](https://github.com/gyurielf/svelte-tel-input/pull/162))

## 3.0.0

### Major Changes

-   breaking: rename `parsedTelInput` property: ([#156](https://github.com/gyurielf/svelte-tel-input/pull/156))
    `parsedTelInput` is `detailedValue` from now.

    ```diff
    -<TelInput bind:parsedTelInput ... />;
    +<TelInput bind:detailedValue ... />;
    ```

    breaking: rename dispatched events:
    `parseInput` is splitted to two (`updateValue` and `updateDetailedValue` ) event.
    `valid` is `updateValid` from now.

    ```diff
    -<TelInput on:parseInput={...} on:valid={...} ... />;
    +<TelInput on:updateValue={...} on:updateDetailedValue={...} on:updateValid={...} on:updateCountry={...} ... />;
    ```

    breaking: rename `NormalizedTelNumber` type to `DetailedValue`:

    ```diff
    -import type { NormalizedTelNumber } from 'svelte-tel-input/types';
    +import type { DetailedValue } from 'svelte-tel-input/types';
    ```

    feat: new event added: `updateCountry`

    ```html
    <TelInput on:updateCountry="{...}" ... />;
    ```

    feat: now the component is fully supports the event driven behavior. So you don't have to bind properties.

    ```diff
    -<TelInput bind:value ... />;
    +<TelInput value={yourValue} ... />;
    ```

## 2.1.1

### Patch Changes

-   fix: US flag is now more representative ([#154](https://github.com/gyurielf/svelte-tel-input/pull/154))

## 2.1.0

### Minor Changes

-   feat: support event driven behavior ([#150](https://github.com/gyurielf/svelte-tel-input/pull/150))

## 2.0.1

### Patch Changes

-   fix: component export ([#147](https://github.com/gyurielf/svelte-tel-input/pull/147))

## 2.0.0

### Major Changes

-   breaking: switch from default to named export to export TelInput component. Use named import in the future. From now Svelte >= 3.58.0 is required. ([#143](https://github.com/gyurielf/svelte-tel-input/pull/143))

### Minor Changes

-   feat: space config option added, it will enable or disable spaces in the input field. ([#143](https://github.com/gyurielf/svelte-tel-input/pull/143))

-   feat: autoPlaceholder feature added, it generates placeholder for each country. ([#143](https://github.com/gyurielf/svelte-tel-input/pull/143))

### Patch Changes

-   chore: update deps, re-generate package-lock.json ([#143](https://github.com/gyurielf/svelte-tel-input/pull/143))

-   feat: added options panel to example page to be able to try out config opts. ([#143](https://github.com/gyurielf/svelte-tel-input/pull/143))

## 1.3.2

### Patch Changes

-   chore: export ParseError class ([#141](https://github.com/gyurielf/svelte-tel-input/pull/141))

## 1.3.1

### Patch Changes

-   chore: extend method exports ([#139](https://github.com/gyurielf/svelte-tel-input/pull/139))

## 1.3.0

### Minor Changes

-   fix: validation on select all and delete ([#137](https://github.com/gyurielf/svelte-tel-input/pull/137))

## 1.2.0

### Minor Changes

-   fix: improved validation ([#132](https://github.com/gyurielf/svelte-tel-input/pull/132))

## 1.1.3

### Patch Changes

-   fix: make parsedTelInput prop optional ([#129](https://github.com/gyurielf/svelte-tel-input/pull/129))

## 1.1.2

### Patch Changes

-   feat: seo improvement and deps update ([#127](https://github.com/gyurielf/svelte-tel-input/pull/127))

-   fix: prevent commit to the main branch ([#127](https://github.com/gyurielf/svelte-tel-input/pull/127))

## 1.1.1

### Patch Changes

-   fix: advanced input handleSelect method fix ([#125](https://github.com/gyurielf/svelte-tel-input/pull/125))

-   fix: modify style export in package.json and in post-build.js ([#125](https://github.com/gyurielf/svelte-tel-input/pull/125))

-   fix: set flags assets import relative in flags.css ([#125](https://github.com/gyurielf/svelte-tel-input/pull/125))

## 1.1.0

### Minor Changes

-   feat: vitests and e2e (playwright) added ([#123](https://github.com/gyurielf/svelte-tel-input/pull/123))

-   chore: remove unnecessary dependencies ([#123](https://github.com/gyurielf/svelte-tel-input/pull/123))

## 1.0.2

### Patch Changes

-   chore: extend REPL example ([#119](https://github.com/gyurielf/svelte-tel-input/pull/119))

-   chore: polish readme ([#119](https://github.com/gyurielf/svelte-tel-input/pull/119))

-   chore: update dependencies ([#119](https://github.com/gyurielf/svelte-tel-input/pull/119))

## 1.0.1

### Patch Changes

-   fix: remove types field right before packaging ([#116](https://github.com/gyurielf/svelte-tel-input/pull/116))

## 1.0.0

### Major Changes

-   feat: prevent typing non-tel input characters into the input field. ([#108](https://github.com/gyurielf/svelte-tel-input/pull/108))

-   fix: now you can use value prop as a single entry ([#108](https://github.com/gyurielf/svelte-tel-input/pull/108))

-   feat: support monorepos ([#108](https://github.com/gyurielf/svelte-tel-input/pull/108))

-   feat: sanitize pasted E164 number ([#108](https://github.com/gyurielf/svelte-tel-input/pull/108))

-   feat: switch country automatically if the pasted/entered phone number contains a valid country calling code ([#108](https://github.com/gyurielf/svelte-tel-input/pull/108))

-   fix: clear input on manual country change ([#108](https://github.com/gyurielf/svelte-tel-input/pull/108))

### Minor Changes

-   chore: tweak types ([#108](https://github.com/gyurielf/svelte-tel-input/pull/108))

## 0.14.2

### Patch Changes

-   update something ([#105](https://github.com/gyurielf/svelte-tel-input/pull/105))

## 0.14.1

### Patch Changes

-   chore: export tests ([#100](https://github.com/gyurielf/svelte-tel-input/pull/100))

## 0.14.0

### Minor Changes

-   Prevent circular import ([#98](https://github.com/gyurielf/svelte-tel-input/pull/98))

## 0.13.1

### Patch Changes

-   chore: simplify part one ([#94](https://github.com/gyurielf/svelte-tel-input/pull/94))

## 0.13.0

### Minor Changes

-   Simplify structure ([#91](https://github.com/gyurielf/svelte-tel-input/pull/91))

## 0.12.0

### Minor Changes

-   feat: Update exports to make the package as simple to use as possible. ([#85](https://github.com/gyurielf/svelte-tel-input/pull/85))

## 0.11.1

### Patch Changes

-   Update readme and prepare to 1.0 ([#79](https://github.com/gyurielf/svelte-tel-input/pull/79))

## 0.11.0

### Minor Changes

-   feat: dark mode, example page enhancemet ([#76](https://github.com/gyurielf/svelte-tel-input/pull/76))

## 0.10.0

### Minor Changes

-   refactor: components and views ([#74](https://github.com/gyurielf/svelte-tel-input/pull/74))

## 0.9.0

### Minor Changes

-   feat: masking/formatting and parsing extends ([#72](https://github.com/gyurielf/svelte-tel-input/pull/72))

## 0.8.0

### Minor Changes

-   feat: example improvements, extend functionality ([#70](https://github.com/gyurielf/svelte-tel-input/pull/70))

## 0.7.0

### Minor Changes

-   feat: example page payload feature, parsing improvements" ([#68](https://github.com/gyurielf/svelte-tel-input/pull/68))

## 0.6.5

### Patch Changes

-   fix: add changeset ([#61](https://github.com/gyurielf/svelte-tel-input/pull/61))

## 0.6.4

### Patch Changes

-   chore: update to vite 3 ([#58](https://github.com/gyurielf/svelte-tel-input/pull/58))

## 0.6.3

### Patch Changes

-   update dependencies ([#56](https://github.com/gyurielf/svelte-tel-input/pull/56))

## 0.6.2

### Patch Changes

-   Update readme & update packages ([#54](https://github.com/gyurielf/svelte-tel-input/pull/54))

## 0.6.1

### Patch Changes

-   Readme update ([#52](https://github.com/gyurielf/svelte-tel-input/pull/52))

## 0.6.0

### Minor Changes

-   feat: example page preparations & extend functionality (part 1) ([#50](https://github.com/gyurielf/svelte-tel-input/pull/50))

## 0.5.1

### Patch Changes

-   chore: update packages and resolve breaking changes ([#46](https://github.com/gyurielf/svelte-tel-input/pull/46))

## 0.5.0

### Minor Changes

-   feat: prepare github pages deployment ([#43](https://github.com/gyurielf/svelte-tel-input/pull/43))

*   feat: implement selects and input ([#43](https://github.com/gyurielf/svelte-tel-input/pull/43))

-   feat: basic stores created ([#43](https://github.com/gyurielf/svelte-tel-input/pull/43))

## 0.4.2

### Patch Changes

-   fix: fix readme ([#41](https://github.com/gyurielf/svelte-tel-input/pull/41))

## 0.4.1

### Patch Changes

-   fix: readme fix ([#39](https://github.com/gyurielf/svelte-tel-input/pull/39))

## 0.4.0

### Minor Changes

-   fix: rework ci

### Patch Changes

-   fix: minor ci fix ([#34](https://github.com/gyurielf/svelte-tel-input/pull/34))

*   fix: fix ci again ([#35](https://github.com/gyurielf/svelte-tel-input/pull/35))

-   fix: last ci fix for today ([#36](https://github.com/gyurielf/svelte-tel-input/pull/36))

*   fix: ci fixxx ([#33](https://github.com/gyurielf/svelte-tel-input/pull/33))

-   something 1 ([#37](https://github.com/gyurielf/svelte-tel-input/pull/37))

*   fix: ci extend 321 ([#32](https://github.com/gyurielf/svelte-tel-input/pull/32))

## 0.3.2

### Patch Changes

-   feat: add MIT license ([#29](https://github.com/gyurielf/svelte-tel-input/pull/29))

*   fix: fix readme deps ([#29](https://github.com/gyurielf/svelte-tel-input/pull/29))

## 0.3.1

### Patch Changes

-   fix: lets check with different folder structure ([#25](https://github.com/gyurielf/svelte-tel-input/pull/25))

## 0.3.0

### Minor Changes

-   fix: ci modifications ([#22](https://github.com/gyurielf/svelte-tel-input/pull/22))

## 0.2.0

### Minor Changes

-   remove unused packages, cleanup, fix ci ([#19](https://github.com/gyurielf/svelte-tel-input/pull/19))

*   fix: another CI fix ([#20](https://github.com/gyurielf/svelte-tel-input/pull/20))

## 0.1.0

### Minor Changes

-   test_1

### Patch Changes

-   szo

*   test 2

-   test3
