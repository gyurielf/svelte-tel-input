---
'svelte-tel-input': minor
---

fix: `validateTelInput` now applies the same rules, in the same order, as `<TelInput>`. Country restrictions (`allowedCountries`) are checked before number validity, so a number from a disallowed country is reported as `COUNTRY_NOT_ALLOWED` on both client and server. Whitespace-only input counts as empty (`null`, or `REQUIRED` when required) instead of `INVALID`.

feat: `validateTelInput` accepts `lockCountry` (together with `country`) to mirror a locked-country form on the server.
