# ODnD logo source

`v-original.jpeg` preserves the supplied artwork. The selected full-resolution `odnd-logo-master.png` retains the gold open book, central circle/spine and original six dice. `odnd-icon-master.png` is the matching book-only favicon design. The user canceled adding a d3. Earlier unselected generations are not site assets.

The built-in image-generation tool edited the supplied image. Final web files are `web/branding/odnd-logo.png` at 256 px and `web/branding/odnd-icon.png` at 64 px; deterministic resizing preserves the selected design and transparency. The build hashes the files for normal pages and embeds them in portable HTML.

Final main-logo prompt:

> Final precise logo edit: REMOVE the RIGHTMOST SEVENTH rounded triangular die (the d3) entirely. Keep ONLY the original SIX dice: d20,d12,d8,d10,d6,d4. Space those six evenly in one centered row under the open book, with the row fitting the book width. Exactly SIX dice total, no seventhobject. Keep the existing clean gold open-book shape, dark charcoal outlines and central O over its vertical spine. The book pages must remain fully opaque, solid uniform flat gold #b99a5c: absolutely NO white glints, NO cloudy patches, NO translucent stains, NO highlights, NO textures, NO shading. Charcoal shapes likewise flat #404040, and white facet lines only on the six dice. Preserve the recognizable sourcebook anddice geometry and gold/charcoal palette. True transparent background ONLY outside thelogoandbetween separate objects. Centered compact flat production-ready logo, no text, no decorations.

Final icon prompt:

> Create the small favicon/icon variant of this EXACT logo. Keep ONLY the open gold book with its bold charcoal outlines and the O circle crossed by the book's central vertical spine. Remove the entire dice row and crop tightly to the book with about5%transparent padding. Preserve sourcebook geometry and symbol. Simplify the curves only as necessary to stay very crisp and readable at32px. Fill the book pages with a solid flat opaque gold #b99a5c and outlines solid opaque charcoal #404040. Absolutely no white marks, holes or transparency inside the gold, no gradients, texture, shadows, glow or highlights. Flat clean logo icon only, perfectly centered, no dice, no text, no decoration. True transparent background outside the book.
