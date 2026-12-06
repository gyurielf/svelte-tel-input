---
'svelte-tel-input': minor
---

feat: pressing Backspace right after (or Delete right before) an auto-inserted space now deletes the adjacent digit in one keystroke, instead of only moving the caret. Desktop and mobile keyboards now behave the same. This also applies right after the dial code: Backspace at `+36 |30…` deletes the `6`.
