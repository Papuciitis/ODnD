# Elven ability review pages

**Goal:** Publish the extracted ability list on the website, accessible from the Monster manual, and push the documents and page to main.

**Approach:** Render the two existing Markdown review documents at build time into standalone pages using the site's styles. The detailed page uses native expandable entries. Source names link to current monster pages; the quick index and full reference link to each other. Include both hosted and portable copies. No creature data or rules change.

- [x] Confirm missing-page and missing-navigation checks fail.
- [x] Add the focused document renderer, page template, build output and manual link.
- [x] Check formatting, nested variants, escaping, source links and portable output; inspect desktop/mobile.
- [x] Commit only the review documents and this page change; preserve unrelated pending notes; integrate and push to main.

Validation: 3 renderer tests, 11 build tests and 79 reader tests pass. Desktop and 390px mobile inspected; keyboard expansion, nested Parry versions and source-monster navigation verified. Independent review found no issues. All 232 entries and existing creature rules are preserved.
