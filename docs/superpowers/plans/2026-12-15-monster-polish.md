# Monster Card Polish

**Goal:** Apply the user's Actions-first default, spell popups, clearer action typography and complete monster copy cleanup.

**Design:** Open Actions when populated, then Traits, then the first remaining populated tab. Preserve a user's tab choice during builder updates. Monster spell links open a responsive native dialog with complete current spell rules and a clear full-spell link in a new tab; preserve modified-click/new-tab behavior and the current monster/tab. Remove terminal dots from trait/property/action names. Emphasize action numeric expressions without changing text. Hide empty equipment placeholders rather than rendering an Items tab for absence.

**Copy scope:** Audit every monster family for spelling and redundant AI bookkeeping. Make localized edits, preserve IDs, fantasy names, authored mechanics/numbers/limits and useful lore. Retain necessary uncertainty warnings and archive any removed evidence. Append exact changes to data_tweaks_report.md. Preserve previous report entries.

- [x] Add RED regressions for default tabs, punctuation, numeric emphasis and empty equipment; implement shared rendering changes.
- [x] Implement and test spell popup loading, complete content, close/focus, modifier-click and missing-entry fallback.
- [x] Audit a–m and n–z monster families, inspect every proposed copy change and verify unchanged mechanics; document source changes.
- [x] Run relevant reader/monster/builder/source checks, build and validate the actual site; independent review.
- [x] Check phone/desktop cards, popup, repeated/nested spell opening, empty Items, editor/summon and builder behavior.
- [ ] Commit, push main and verify published deployment.

**Evidence:** New default/punctuation/numeric/empty-equipment tests failed before implementation, then passed. Five popup regressions cover full content, preserved route/card/tab, lazy/stale requests, nested/repeated opening, close/focus and new-tab fallbacks. Keyboard scroll-region accessibility was verified RED-to-GREEN. Final combined Node suites passed 304/304; publication/source/monster Python suites passed 53/53. Actual build/site validation passed (13 sections, 2,565 entries, 586 creatures). Independent review cleared UI code and all 101 localized source edits.

**Copy audit:** All 51 family files and 586 monsters were inspected; 101 field edits across 85 monsters/24 files. Before/after details are in reference/monsters/editorial-2026-12-15-audit.json; original bookkeeping evidence is archived separately. Source guards confirmed unchanged creature inventory/order, IDs, names, groups, core stats, scores, saves, defenses, material rules and normalized movement. Existing rule ambiguities remain untouched and recorded.

**Browser:** Actions default, dot-free labels and bold action values confirmed on Elven Hexblade Initiate. Devitalize popup shows full effects/upgrades with fixed header and bounded body; 320/390/768px checks had no page overflow and 44px Close targets. PageDown scrolls the focused rule region; Escape restores Devitalize focus without changing monster or Actions. Nested editor popup leaves the editor open and returns focus; portable popup also renders complete Subjugate rules. Celestial Storm Dragon has no empty Items tab.
