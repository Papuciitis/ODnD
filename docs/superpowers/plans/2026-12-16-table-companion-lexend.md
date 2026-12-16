# Table companion and Lexend

**Approved design:** Implement the selected Table companion homepage and the supplied typography settings: Lexend, 18px main text, 1.3 reading line spacing, zero letter spacing, 28px desktop side margins, 6px directory row padding and visible entry counts. The user explicitly reaffirmed Lexend as their classroom worksheet preference. Keep the existing green palette and monster dossier layout.

**Scope:** Apply Lexend consistently to the compendium, rule previews, character sheet/builder and printable/offline reading. Replace the former font payloads with embedded Latin and Latin-ext Lexend variable fonts, retaining source URLs, checksums and the full OFL license. Preserve narrower secondary labels and comfortable touch controls. Widen the desktop shell to 1440px with the chosen gutters; use smaller margins and stacked columns on phones.

**Homepage:** Four quick collection tiles (Classes, Spells, Monsters, Rules), a real global rule search, and the complete unboxed three-group directory with aligned counts. Quick tiles lazily open an inline collection preview with actual entry links, Close and Browse all; individual entries reuse the existing rules popup. Initial home rendering still uses only manifest counts. The font demonstration paragraph, sample glyphs and design controls stay out of the product.

- [x] Isolate on current origin/main and preserve unrelated edits in the main checkout.
- [x] Add failing behavioral checks for quick collections, lazy loading, full rule previews, search and asynchronous cancellation.
- [x] Implement the homepage with keyboard, modified-click and ordinary directory navigation.
- [x] Bundle licensed Lexend fonts and apply the chosen typography to compendium and character styles.
- [x] Run reader/presentation checks; build and validate actual hosted and portable outputs; inspect desktop, phone, popup and sheet views.
- [ ] Independent review, commit, push main and verify published deployment.

**Pre-integration evidence:** New behavior failed before implementation, then passed. Reader, monster view and rule presentation suites passed 204/204. Actual build/site validation passed (13 sections, 2,565 entries). Browser checks confirmed embedded Lexend at 18px/23.4px reading line height, homepage counts/collection loading, full spell popup and Actions-first monster dossier. Sheet and menu checked at 320/360/640/760px with scroll width equal to viewport client width after narrow HP/Inspiration fixes. Homepage and monster dossier fit at 320px. Review findings for Search contrast and inherited arrow styling were fixed and visually rechecked. The browser permits only HTTP/HTTPS, so direct file:// inspection was blocked; portable output was checked by the build validator and embedded-font contract instead.

**Integration:** Combine the finished audit main revision before final verification and push. Preserve review-origin filtering, the prepareForPrint hook, character draft recovery and staged publication assets/tests. Font/client contract: docs/typography.md.
