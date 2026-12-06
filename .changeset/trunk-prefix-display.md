---
'svelte-tel-input': patch
---

fix: national numbers typed with a trunk prefix keep the leading `0` while typing (GB, DE, FR, AU, JP, …), and Guernsey/Jersey/Isle of Man mobiles are no longer rewritten into a different landline number. A complete GB national number now displays as `07947 123456` instead of `7947 123456`; the stored E.164 value is unchanged.
