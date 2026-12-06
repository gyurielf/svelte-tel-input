---
'svelte-tel-input': minor
---

feat: new optional `onReject` callback, fired with a `RejectDetail` (`{ reason: 'TOO_LONG', source: 'key', rejected }`) when a typed digit is refused because the number is already at its maximum length. The `RejectDetail` type is exported from `svelte-tel-input/types`.
