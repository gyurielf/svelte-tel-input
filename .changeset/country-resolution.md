---
'svelte-tel-input': patch
---

fix: `detailedValue.countryCode` (and `parse().countryCode`) no longer falls back to the selected country for international input with a different calling code. For example, a half-typed `+44…` while HU is selected now reports `null`. Valid numbers that belong to no country (e.g. `+800` freephone) are rejected with `COUNTRY_NOT_ALLOWED` when `allowedCountries` or `lockCountry` is active, in both the component and `validateTelInput`.
