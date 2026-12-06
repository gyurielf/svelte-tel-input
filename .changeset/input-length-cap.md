---
'svelte-tel-input': patch
---

fix: typing a digit into a full-length number no longer silently drops the last digit; the keystroke is ignored instead. Fixed the length-capping loop stopping early.
