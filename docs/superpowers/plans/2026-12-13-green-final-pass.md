# Green Style Final Pass

**Goal:** Finish the approved sleek green field dossier style across every page type and verify phone, tablet and desktop layouts.

**Approach:** Reuse the established palette, embedded Literata/Source Sans 3 fonts and section hierarchy. Update shared root tokens so navigation, dialogs and remaining directories match. Extend existing reference contexts to search, design notes and pending reviews; keep review warnings distinct. Apply green release bands to patch notes and consistent 44px builder action buttons. Correct the confirmed pale-on-pale magic-item Save changes button through CSS specificity.

**Constraints:** Preserve all rules/data, character logic/storage, editor behavior, URLs, portable build, print visibility and semantic warning/danger colors. Changes stay in web presentation files plus route-context tests. No dependencies or redesign.

- [x] Extend existing route-context regression; observe failure then implement search/design/review contexts.
- [x] Complete shared tokens, review surfaces, primary button contrast, patch notes and sheet builder controls.
- [x] Build and validate site; run relevant reader, review, item, monster and sheet tests.
- [x] Inspect all 13 section indexes and representative detail/complex views at 390px; inspect dense content at 320px, tablet and desktop. Check search, patch notes, editors, character tabs and portable pages.
- [x] Independent final diff review; fix any concrete regression.
- [ ] Commit, fast-forward main, push and verify published deployment.

**Initial evidence:** All 13 section indexes fit at 390px without page overflow. Pending reviews, design notes and the monster directory still use older root fonts. Magic-item Save changes has paper background with near-white text due reference button overrides. Patch notes omit the approved hierarchy. Sheet equipment and unfinished-choice actions lack consistent touch styling.

**Validation:** Route-context test failed on missing reference context, then passed after the route additions. All 391 relevant reader, browse, item, monster, review, rule-presentation and character tests passed. Build and site validation passed: 13 sections, 2,588 entries, 10 generated pages. `git diff --check` passed.

**Browser evidence:** All 13 indexes at 320/390px and 13 representative detail pages at 320/390/768px had no page overflow. Covered Wizard with all 10 chapters expanded, Create Skeleton with summon content, Bursting Claw Globe, Many Dudes dwarf builder, Geochemical Golem, items, feats, ancestry, backgrounds, conditions, weapon rules and design notes. Search, patch notes and portable design/patch-note pages matched fonts and palette. All four hosted/portable retired review redirects reached Pending reviews.

**Sheet evidence:** Five tabs at 320/390/640/768/1280px, including a long saved character name, fit without page overflow. Name persisted after reload. Equipment builder Add to pack/Add and equip measured 44px at 320/390/768px; Show more equipment measured at least 44px. Add and equip worked in the isolated local draft. Magic-item Save changes measured 44px and white text on dark green.

**Independent review:** No blockers. Primary/hover specificity, screen-only builder controls, semantic warnings/danger, unchanged embedded fonts/licences, game data and state logic confirmed. Review was source-only; rendered verification was performed separately in the browser.
