# Human-readable, self-contained content correction

V's current instruction supersedes the earlier emphasis on saved-reference compatibility and comprehensive client automation. This is a tabletop RPG under development: sources should be understandable and editable together, and exceptional choices may remain player-recorded.

## Approach

Keep the useful existing reader, character sheet and simple stat calculations. Move authored mechanics beside their owning content, embed spell-specific summon definitions in spell YAML, and generate browser indexes at build time. Remove the mandatory identity registry and migration machinery. Use compact current-content references internally. Replace open-ended extra-upgrade enforcement with ordinary optional text records and table adjustments.

Duplicating rules into ever more sidecars or implementing a complete simulator would work against the author's priorities. Deleting straightforward calculations would discard useful functionality. The chosen correction keeps simple operations and removes the authoring and compatibility burden.

## Scope and ownership

- Reference worker: compact nested references, optional source IDs, automatic build references; remove authored identity registry/registration, aliases and pre-1.0 migration code. Own reference modules, compiler identity integration and focused tests.
- Content worker: inline authored automation and spell summons in owning YAML, with generic compiler support and migration checks. Coordinate compiler edits with the reference worker; root handles class profile colocation.
- Choice worker: replace arbitrary extra-upgrade targeting with player records using existing ordinary controls; remove unused enforcement paths when safe. Root integrates its source edits after colocation.
- Root: class profile colocation, authoring documentation, integration, independent review, final build and complete relevant suites, authorized commit/push.

## Checks

- [x] New content builds without registration or additional identity files; generated nested IDs are readable rather than recursively escaped JSON.
- [x] Rules, supported mechanics and spell-specific creatures live in their owning source YAML. Compiled browser indexes are generated.
- [x] Open-ended upgrade feats can be recorded or handled at the table without proving every target or propagating every effect.
- [x] Authored prose, source numbers, current compendium links and ordinary stat calculations remain correct.
- [x] Remove superseded authoring/compatibility code and update current guidance; retain historical reports as history.
- [x] Obtain independent review, build and run the complete appropriate suites.

## Progress

- Read V's updated priorities and FOR_AI.md; audited current compiler, declarations, summon links and identity consumers.
- Explicitly removed the prior save-preservation constraint from current project guidance. Existing personal files/browser storage are outside the source cleanup.
- Colocated 331 client declarations in 181 owners and all 12 base-class profiles; original readable rules are unchanged. Replaced six open-ended upgrade/Meta-break selectors with optional records and removed their automatic target-discovery system and old benefit backend.
- Removed the authored reference registry, registration command and alias migration. Current references are generated automatically; nested feature IDs are short paths instead of recursively quoted JSON.
- Added direct numeric armor/shield fields and verified all 30 published defense profiles calculate identically. Review caught inherited magic-field and reader-layout regressions; both have observed failing/passing checks.
- All 18 spell-specific creature blocks and both existing review maps now live with their 13 owning spells/review entries; generated browser entries retain the current reader/editor interfaces. Workbook imports now stage editorial output outside published data.
- Final verification: modular/portable build passed; all 325 Python tests and 748 JavaScript tests passed. Catalog parity preserves all 1,930 entries and readable rules, with the intended armor field presentation and builder source locator changes. All 30 armor/shield calculations are identical. Independent review findings are resolved.
