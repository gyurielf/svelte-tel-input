---
'svelte-tel-input': patch
---

fix: correct caret position after deleting a selection, a word (Ctrl/Alt+Backspace) or to line start, and after typing at the start. On mobile keyboards where Backspace can't be intercepted, deleting a space now deletes the preceding digit instead of getting stuck.
