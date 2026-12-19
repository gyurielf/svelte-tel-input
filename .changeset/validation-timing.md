---
'svelte-tel-input': major
---

feat!: phone-aware validation timing, `'eager'` by default.

**Breaking: the default `validateOn` is now `'eager'`** (was `'always'`). Errors no longer appear from the first digit. To keep the old behaviour, pass `options={{ validateOn: 'always' }}`.

With `'eager'` (the new default):

- Typing a partial number never shows an error. Only errors more typing can't fix appear while typing: `TOO_LONG`, `INVALID_COUNTRY`, `COUNTRY_NOT_ALLOWED`, and any error once the number has its maximum length (the input rejects further digits, so e.g. a full-length number with a non-existent area code is flagged on its last digit).
- Blur shows what's left. A paste, drop or autofill counts as a finished entry and is judged like a blur.
- A shown error stays, and its code updates, while the user fixes the number. It clears on the keystroke that makes the number valid. Emptying the field (by the user or a parent `country` change) removes it without flagging `REQUIRED` before the first submit.
- `REQUIRED` appears after the first submit (`api.checkValidity()` or a native form submit), not when tabbing through an empty field. After the first submit it may also appear on blur.
- Parent changes to `value` / `country` and the initial `value` don't raise errors before the field is touched (first blur or check). `api.reset()` returns the field to untouched and not submitted.

Because of that, **`valid` and `validationError` are what the field shows**, not the live result: a half-typed number has `valid === true` until blur. Gate a submit button on the new bindable, read-only **`validity`** prop (`{ valid, error }`, new `TelInputValidity` type), which is always live and includes `REQUIRED`.

Also:

- `validateOn` accepts `'blur'` (errors appear and clear on blur), `'submit'` (errors appear on submit, then behave like `'eager'`'s) and a `{ raise, clear, unfixableOnInput }` object (new `ValidationTiming` type). `'always'` and `'input'` are unchanged.
- `onValidityChange` fires only when the shown `(valid, error)` pair changes, plus on every `api.checkValidity()` and `api.reset()`, instead of on every keystroke.
- Changing `allowedCountries`, `lockCountry` or `required` re-validates the field.
- New `api.getValidity()`: the live result without showing it.
- New bindable `customError` prop for errors from outside the component (e.g. the server). It marks the field invalid immediately and clears on the next edit.
- Native forms: the browser's `invalid` event (form submit) counts as a check, a native form reset resets the field, and the new opt-in `nativeValidation` option mirrors the live result into the input's custom validity, so a native submit is blocked while the number is invalid.
