---
'svelte-tel-input': minor
---

feat: an over-long paste, drop or autofill into the middle of a number is now refused as a whole instead of silently dropping the number's last digits; one at the end is still trimmed, and both now fire `onReject` (`source: 'paste' | 'drop' | 'autofill'`). A pasted extension (`ext. 45`, `x45`, `#45`, `;ext=45`) is cut at its marker instead of merging into the number, and fires `onReject` with the new reason `'EXTENSION'`.
