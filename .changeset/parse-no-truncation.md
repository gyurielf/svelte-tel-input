---
'svelte-tel-input': patch
---

fix: `parse`, `normalizeToE164` and `validateTelInput` no longer silently drop extra trailing digits. Over-long input is now reported as invalid (`TOO_LONG`) instead of being truncated to a different, valid number.
