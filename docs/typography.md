# Lexend typography

The selected Table companion design uses Lexend throughout the compendium and character client. Nauris chose it as the font he also uses for student worksheets. The setting is a reading preference, without a claim that one typeface is best for every dyslexic reader.

## Font bundle

Both `web/styles.css` and `web/character.css` begin with the same two embedded `@font-face` declarations. Family: `Lexend`; style: `normal`; variable weight range: `400 700`; display: `swap`. Both include their original Google Fonts unicode ranges, source URLs, checksums and the complete SIL Open Font License 1.1. The build hashes these stylesheets for hosted pages and embeds them directly in portable HTML. No external font request is required.

| Subset | Original WOFF2 | SHA-256 |
| --- | --- | --- |
| Latin-ext | `https://fonts.gstatic.com/s/lexend/v26/wlpwgwvFAVdoq2_v9aQU4Wc.woff2` | `b5d815d42066da25e5894bdfe47a415e1f79ef436486e3f843b475806d2e613c` |
| Latin | `https://fonts.gstatic.com/s/lexend/v26/wlpwgwvFAVdoq2_v-6QU.woff2` | `b7e7538f59bff1812841d7627f8e49e70fe86438f9f7b397a028c0d05301c874` |

CSS source: `https://fonts.googleapis.com/css2?family=Lexend:wght@400..700&display=swap`. License source: `https://raw.githubusercontent.com/google/fonts/main/ofl/lexend/OFL.txt`. Copyright 2018 The Lexend Project Authors; reserved font name “RevReading Lexend”.

## Reusable settings

`--sans`, `--serif` and the monster dossier's `--monster-serif` all resolve to `"Lexend", "Segoe UI", system-ui, sans-serif`. The aliases retain existing component selectors while providing one reading family. Monospace source/code labels may retain the system monospace stack.

- Main reading text: 18px (`1rem`) with line height 1.3, or 23.4px. Character rule descriptions and compendium prose follow this value. Smaller secondary labels remain proportional; headings retain their hierarchy.
- Letter spacing: zero. Weights 400–700 distinguish ordinary text, labels and headings.
- Desktop shell: maximum 1440px with 28px side gutters. Compendium gutters reduce to 16px through 610px; character gutters reduce to 16px through 640px.
- Home title: 1.78rem; section labels: .94rem; link labels: 1rem. Directory rows use 6px vertical padding with 40px minimum height on desktop and at least 44px on phones.
- Home directory: three bordered groups with tinted headings and person, ring and book emblems; two columns below 700px and one below 610px. Compact section links navigate directly to their collection pages. Counts use tabular numbers. The former four quick-access tiles and descriptive tagline were removed following V's refinement.
- Keep 44px touch targets for buttons, selects and key navigation controls; compact typography must not shrink their activation area.

The character print layout retains its existing compact 10pt base while using Lexend; the 18px setting applies to on-screen reading.

Other clients can reuse the embedded font declaration block and these family/reading tokens without importing the entire compendium stylesheet.
