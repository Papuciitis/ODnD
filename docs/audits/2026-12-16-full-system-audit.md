# Full system audit — 16 December 2026

Implementation follow-up: [audit repairs and verification](2026-12-16-audit-fixes.md). The findings below retain the original audit evidence.

For the delivered findings, remaining verification and accepted boundaries, use the [current audit status](2026-12-17-audit-status.md).

Four agents reviewed the repository, with dedicated reviews for the character builder, character calculations, compendium and creature tools, and publication pipeline. The parent independently ran every supplied defect reproduction. This is an audit and proposed work order; production code and game rules have not been changed.

Audited commit: `e41aec62fa84dadbef4c6e3f1bdef44075f14971` on `main`. Live catalog: `catalog-c0870443d765`; client: `client-fa11536d725f`.

## Findings and recommended order

Eleven functional defects were reproduced: ten in the main project and one in the separately installed tabletop prototype. One additional focus issue was demonstrated in the DOM harness; its native browser impact still needs checking. P1 means repair next because a supported workflow crashes or user edits can be lost; P2 means an incorrect result or broken workflow under a specific condition; P3 is a usability improvement.

| Order | ID | Priority | Finding | Affected users |
| --- | --- | --- | --- | --- |
| 1 | F01 | P1 | Manual characters crash when they own a spell with upgrade choices | Manual sheets, importing and adding spells |
| 2 | F02 | P1 | Saving magic items in two tabs silently loses earlier edits | Local item authors |
| 3 | F03 | P2 | Clearing the starting class can make the draft unusable | Builder after editing per-class levels |
| 4 | F04 | P2 | Hosted reload temporarily removes feature-granted spells from the sheet | Saved ancestry/feat spell grants |
| 5 | F05 | P2 | A class-known spell suppresses its independently granted casting route | Overlapping class and feat/ancestry spells |
| 6 | F06 | P2 | Quick Throw rejects a character trained with a throwable Dagger | Feat eligibility |
| 7 | F07 | P2 | Review ignores unfinished spells for other casting classes | Multiclass casters |
| 8 | F08 | P2 | Relic's skill/tool/weapon alternative becomes a mandatory skill | Relic ancestry |
| 9 | F09 | P2 | Monster display can discard a distinct action sharing the same prose | Custom and newly authored creatures |
| 10 | F10 | P2 | Valid source-marked review rejections fail publication inventory | Review authors |
| 11 | F11 | P2 | Supported tabletop campaigns can export backups that cannot be restored | Installed tabletop prototype |
| 12 | U01 | P3 | Builder rerenders remove the focused control | Keyboard interaction; native confirmation pending |

### F01 — Manual spell sheets can crash

Evidence: [character-rules.js](../../web/character-rules.js), lines 55–59 and 350. Upgrade choice groups are created for manual sheets, then `orderedSpellChoices` receives undefined `build.choices` and dereferences it.

Reproduction: normalize a character without a build object, give it the current **Minor Telekinesis** spell, then call `Rules.derive`. It throws a `TypeError`. The underlying operation is also used while rendering, adding and importing spells.

Proposed repair: consistently supply empty choice storage for manual sheets and audit the other unguarded `build.choices` accesses in this path. Preserve manual operation; this does not require converting a sheet to builder mode. Verify manual import, save/reload and spell addition with current metadata, including a spell with upgrade choices.

### F02 — Magic-item saves overwrite other tabs

Evidence: [magic-items.js](../../web/magic-items.js), lines 71–79. `persist` replaces the entire stored override map from the tab's stale copy without a snapshot conflict check.

Reproduction: open two contexts with two original items; A edits item One, then B edits item Two. A fresh context sees original One and edited Two. Both saving tabs report no storage error. This deletes a persisted edit even though the tabs edited different items.

Proposed repair: use the existing monster editor's snapshot conflict approach, or merge edits with explicit same-item conflict handling. Apply the policy to save, reset and import. Verify different-item edits, same-item edits, reset/import against a stale tab, and storage failure. Avoid a new shared persistence framework just to fix this case.

### F03 — Clearing a starting class poisons the draft

Evidence: [character-builder.js](../../web/character-builder.js), lines 379–386. Changing the starting class rewrites class-history entries to the new value, including an empty selection.

Reproduction: choose Fighter, set its class levels to 2, then choose **Choose a class**. The history becomes `["", ""]`. Rendering and subsequent navigation throw class-history validation errors. The isolated saved character is safe, but the draft becomes unusable.

Proposed repair: handle removal as one valid state transition, or disallow the empty option after acquisition. Verify clearing, replacing, multiclass replacement, returning to Review and cancellation.

### F04 — Hosted reload hides ancestry/feat spells

Evidence: [character.js](../../web/character.js), lines 1183–1184; [character-rules.js](../../web/character-rules.js), line 685. Initial reconciliation runs before lazy saved-reference sections load. An empty spell catalog produces an empty grant plan and removes projected grant rows from the in-memory character. Loading the references does not reconcile it again.

Reproduction: save Elf/Fighter with **Arcane Intuition → Arcane Dart**, then boot the hosted lazy-loading path. The spell section loads successfully, but Arcane Dart is absent from the Spells pane. The original stored row still exists. A subsequent edit/reconcile and render restores it. This reproduction does not establish permanent loss of the underlying feature choice.

Proposed repair: finish loading required referenced sections before first reconciliation, then render. Verify ancestry grants, feat grants, a caster with no previously saved spell row, failed loads and retry. Existing lazy event tests often use empty metadata and an ordinary manual spell, missing this interaction.

### F05 — Duplicate spell identities lose casting routes

Evidence: [character-rules.js](../../web/character-rules.js), line 686. Distinct granted rows are rejected if any existing row has the same `entryId`, even when their grant IDs, casting abilities or costs differ.

Reproduction: Wizard 3 with Intelligence 16 already knows **Acid Bolt** through Wizard. Choose **Arcane Insight** and grant Acid Bolt again. The plan includes its rest-die route and manual alternative cost, but reconciliation retains only the class row. Only Wizard slot routes remain. Acquisition order changes the outcome.

Proposed repair: preserve rows by independent grant identity, or explicitly combine all source routes. Retain source, ability, preparation and cost. Verify both acquisition orders, same spell across two classes, a class plus feat, removal of only one grant and the printed alternative cost.

### F06 — Throw-property mismatch blocks Quick Throw

Evidence: [character-prerequisites.js](../../web/character-prerequisites.js), line 106; [feats.yaml](../../data/feats.yaml), line 2175. The eligibility matcher searches for `throwing` or `thrown`, while weapons use properties such as `throw 20/40`.

Reproduction: Wizard 3, Dexterity 14, proficient with Dagger. Equipment correctly produces a trained **Dagger (thrown)** attack. Quick Throw is nevertheless definitively ineligible, with no unresolved requirement.

Proposed repair: use the equipment engine's actual Throw-property semantics when finding candidate weapons. Verify named-weapon training, group training, untrained thrown weapons and a nonthrowable weapon. This is an implementation mismatch, not an author ruling.

### F07 — Review checks only the selected caster

Evidence: [character-builder.js](../../web/character-builder.js), lines 315–340; [character-rules.js](../../web/character-rules.js), near line 561. Summaries and warnings use `derived.casting` rather than all active casting classes.

Reproduction: Sorcerer 1/Druid 1 with all Sorcerer learning allowances filled and no Druid spells. Review omits missing spell/cantrip warnings until Druid becomes the selected caster. Casting capacity and chosen-spell summaries have the same single-class limitation.

Proposed repair: review each casting class using its own class view, label the summaries and warnings by class, and include independently granted spells. Continue allowing incomplete builds to save, as the current product explicitly permits; report their missing choices accurately.

### F08 — Relic training alternatives are misread

Evidence: [races.yml](../../data/races.yml), line 1225; [character-rules.js](../../web/character-rules.js), lines 486–492; [character-builder.js](../../web/character-builder.js), lines 148 and 340.

The printed rule grants **1 skill, tool, or weapon group of choice**. The prose regex interprets this as one mandatory ancestry skill. Selecting the weapon-group alternative still leaves a compulsory skill task and Review warning, encouraging an extra benefit beyond the rule.

Proposed repair: record the cross-type alternative explicitly and activate only its corresponding selection. Keep the three authored alternatives. Check similar background wording, including `background-options.yaml`'s skill/tool/weapon/shield alternatives, while keeping the fix bounded to actual supported grants.

### F09 — Monster deduplication erases separate actions

Evidence: [monster-views.js](../../web/monster-views.js), lines 174–179. One global `seen` set spans traits, actions, bonus actions, reactions, legendary actions and lair actions. The signature contains only normalized name and description.

Reproduction: author an ordinary **Strike** and a legendary **Strike** with the same description but its own `cost: 1`. Presentation removes the legendary row entirely. Extra fields such as `block_dc` are also ignored by the signature.

Proposed repair: deduplicate only complete duplicates within the same category, or target the specific known imported duplicates. Verify identical prose in an action and a legendary action/reaction, plus different cost/DC fields. A scan of all 586 currently compiled creatures found no rows shortened by this filter; this is a confirmed custom/new-content defect, not observed corruption of current published creatures.

### F10 — Review inventory disagrees with compilation

Evidence: [check_site.py](../../odnd/check_site.py), lines 89–94; [compiler.py](../../odnd/catalog/compiler.py), near line 355; [review_feedback.py](../../odnd/reviews/review_feedback.py), lines 78–86.

The compiler removes a review with inline `review.status: rejected`, including when there is no feedback file. The publication check's expected inventory only skips resolved feedback and still expects that source entry.

Reproduction: an isolated temporary review source with a rejected inline status is removed by review compilation, then `check_inventory` raises `source inventory mismatch`. No live rules or publication files are needed for the probe. The current catalog passes because it does not exercise this mismatch in its present state.

Proposed repair: derive expected inventory using the same source-rejection/reopening policy. Cover absent feedback, a blank decision, approved/rejected feedback and explicit `more-review` reopening. Keep current source rejection behavior and original evidence.

### F11 — Tabletop backups can exceed their own restore limit

This finding applies to the installed prototype at `.task-tools/tabletop-prototype`, commit `84c7759192a5d12602c324887626d5aa8c561a4a`, separately from main. Evidence: `tabletop/server/room-service.mjs`, lines 123–135, and `tabletop/shared/state.mjs`, line 7. Campaign export has no size bound, but import rejects serialized backups longer than 2,000,000 characters.

The in-memory reproduction adds 36 legal creature tokens using commands of 56,792 bytes each, below the 70,000-byte command limit. The resulting 39-token campaign exports a 2,180,375-byte ASCII JSON backup. Importing that exact export fails with **This backup is too large.** No existing campaign data is read or written.

Proposed repair: ensure every supported campaign has a restorable backup, including custom map data. If a total campaign cap remains, enforce it before accepting a mutation and preserve a usable backup path. Add export/import round-trip tests near token, statblock and map capacity limits. Do not silently truncate an export.

### U01 — Focus is lost during builder rerenders

Evidence: [character-builder.js](../../web/character-builder.js), near line 527; [character.js](../../web/character.js), lines 664–666. Ordinary changes replace the dialog body. Typing in some search fields has special preservation, but ordinary controls and stage/task changes do not.

The delegated-event harness confirms that changing ancestry disconnects the focused select without focusing its replacement. Browser-specific fallback and screen-reader announcements were not tested. Preserve focus by a stable control identity for in-place changes; deliberately focus the stage heading when navigating. Verify with a real keyboard and screen reader before treating accessibility work as complete.

## Improvements after the defect repairs

| Improvement | Evidence and purpose | Suggested scope |
| --- | --- | --- |
| Add a small integration smoke matrix | Frozen engine fixtures are useful, but manual sheets + current metadata, lazy loading + grants, and multiple casters escaped coverage | Controlled regressions for F01–F10 plus a live class/level smoke check; retain fixture/live separation |
| Make Review a dependable completion checklist | F07; parent feature picks can look complete while follow-ups remain unfinished | Per-class spell counts, pending feat details, links to the owning task, and **Next unfinished choice** including follow-ups |
| Recover interrupted builder drafts | Cancel isolation is correct, but reloading loses an unsaved draft | Optional local draft recovery with explicit Resume/Discard; keep drafts distinct from saved sheets |
| Check keyboard and mobile behavior in a real browser | U01 and failed browser attachment during this audit | New/edit/cancel/save, class changes, feature selection, narrow layout, modal focus and validation announcements |
| Benchmark review rendering | `geomancy-review.js` renders all review comparisons/feedback/contexts eagerly, unlike lazy monster cards | Measure a full review list on a phone-sized viewport before adding lazy rendering or pagination |
| Improve coverage-table keyboard access | `geomancy-review.js` near lines 264–265 omits the named focusable scroll-region treatment used near lines 109–112 | Add equivalent keyboard focus and accessible naming, then test horizontal scrolling |
| Bound local generated-output growth | This checkout has 455 files / 583.6 MB in `site/data`; 438 files / 560.5 MB are unreferenced by the current manifest. Historical preview directories also remain | A deliberate cleanup command or clean staged build, retaining only generated obsolete files and any chosen grace period; do not delete browser saves or source/reference files |
| Consider publishing successful builds as one unit | `build.py` atomically replaces each file but writes portable data/manifest before finishing every page | Stage and validate a full output before switching it into place; preserve the local character page location. Failure recovery is a code-level opportunity, not a reproduced current outage |
| Keep fast content publication while considering a code gate | `.github/workflows/pages.yml` and `tests.yml` intentionally run independently; code regressions may finish after deployment | If desired, gate implementation changes on regressions while retaining the fast content-only path; this is a workflow choice, not a broken configuration |
| Establish measured payload budgets | Builder JSON is 2.27 MB; monster JSON 6.21 MB; each standalone main page is about 12.3 MB, uncompressed | Measure loading/parse/render costs first; consider smaller builder projections or separate export evidence only if measurements justify the added complexity |
| Make current rule decisions easy to find | 115 rule-question cards and 12 spell draft notes exist; historical author notes include later resolutions | Use the current Pending reviews queue as the active view, with class-specific links for blockers; retain historical notes and already accepted manual boundaries |
| Bound unauthenticated tabletop connections | Inspection of both WebSocket adapters found sockets counted against the 32-room-connection cap before authentication, without a hello deadline | Authentication timeout or a separate bounded unauthenticated pool; assess before public hosting. No exhaustion or live-host test was performed |

The generated-output figures describe this existing local folder, including previous builds. CI starts from a clean checkout, so these numbers do not establish that the hosted deployment uploads 583.6 MB or that a user downloads unused files. Payload sizes are raw file sizes, not transfer sizes or measured latency.

## Coverage and limits

| System | Review performed | Result |
| --- | --- | --- |
| YAML catalog and shared definitions | Source parsing, duplicate detection, current identities, configuration scoping and compilation | Current build passes; F10 in source-review inventory |
| Source loaders and authoring | Class/ancestry/feat/spell/item normalization, mechanical declarations, local choices and links | Focused defects F06/F08; human-readable authoring remains the priority |
| Character builder | New/edit/cancel/save, stages, ancestry/background, abilities, multiclass history, dormant selections, feats, spell and equipment controls | F03/F07/U01; draft cancellation isolation verified |
| Character state and storage | Normalization, import/backup, partial save recovery, autosave and concurrent character saves | F01/F04; no live personal saves touched |
| Character calculations | All 12 current classes at levels 1–12, HP/rest maxima, class history and mixed hit dice | All 144 smoke cases passed; choices intentionally left incomplete |
| Casting and resources | Standard, occult, full-slot and rest-die casting; preparation, recovery, alternate costs and spending ledgers | F05/F07; documented manual costs and author rulings remain accepted |
| Equipment and combat | Training, equipped weapons, armor/shields, AC/speed/Block, attacks, checks, death saves and contextual effects | F06 intersects eligibility; no additional confirmed defect |
| Automation and progression | Prerequisite scope, choice activation, feats, shared selections, grants and source-owned effects | F05/F08; no proposal to reopen completed authoring cleanup |
| Compendium | Search/filter/routes/previews/navigation, rule and summon links, reader presentation | F09; visual layout not checked |
| Creatures and encounter tools | Monster editor, imports/backups/YAML exports, typed source records, source evidence, themes, CR and Many Dudes | F09; provisional CR and unsupported encounter simulation remain explicit limits |
| Magic items | Categories, local edits, item inheritance, backups/reset/import | F02 |
| Review workflows | Geomancy/hex/spreadsheet/rule questions, feedback merge/reset/storage and source verdict handling | F10; review-list performance and keyboard opportunities above |
| Build and distribution | Hashed assets, hosted/portable output consistency, links, source inventories, Windows launcher code/tests and tabletop locator | Live publication validator passes; local artifact-growth opportunity |
| Installed tabletop prototype | Local/Cloudflare transport, authorization/player projections, persistence/backups, linking, revisions, encounters, movement, UI code and existing tests | F11; 101 tabletop tests passed, including isolated local transport and simulated Cloudflare adapters |
| CI and test architecture | Separate publication/regression workflows, frozen fixture policy and current integration coverage | Extensive suites; integration gaps documented above |

The tabletop prototype is a separately installed application. Its launcher resolved `.task-tools/tabletop-prototype/scripts/open-tabletop.ps1`. A bounded additional review covered its core code, and its 101 existing tests passed. Its documented December 5 rules snapshot is independent of current main; this audit does not assume automatic synchronization. No personal campaign was opened or modified. No deployment, external service audit, dependency vulnerability scan, physical-phone test, visual regression or screen-reader session was performed.

The in-app browser failed to attach after repeated attempts. Native printing of previously unopened lazy monster cards remains an unverified risk: `beforeprint` opens details synchronously while body rendering depends on a later `toggle` event. Verify print preview before deciding whether this needs a fix; it is not included in the eleven confirmed functional defects.

## Rules deliberately left unchanged

- Cleric's missing full-slot maximum and Wizard's missing preparation count remain author/table decisions.
- Conditional powers, arbitrary transformations, many extra spell costs/effects and feature-specific recovery retain their documented manual handling.
- Historical `draconid`/`remnant` and other unresolved prerequisite names are not silently aliased.
- Bard learning rounding was already resolved by the author later in the notes; do not reopen it based on an older entry.
- Fresh-character HP is correct: reconciliation preserves wounds. Verified full Fighter 10/10, Wizard 6/6, Sorcerer 4/4, Cleric 6/6 and Barbarian 13/13. The initial suspected HP issue was rejected.
- Pre-version-1 save migrations and a universal rules engine are not recommended. The completed authoring cleanup remains closed.

## Validation and reproducible evidence

The [preserved probes and commands](../../reference/audits/2026-12-16/README.md) run in memory or temporary directories and do not touch browser saves. The engine defect probe deliberately exits 1 when it reproduces the three unmet intended behaviors; the other defect probes assert the observed faulty behavior and exit 0. They are dated audit evidence, separate from the automated regression suite.

| Check | Result |
| --- | --- |
| Stable browser fixture preparation | Passed |
| `python -m odnd.build` | Passed; 13 sections / 2,565 entries |
| `python -m odnd.check_site` | Passed; 13 sections / 2,565 entries / 28 HTML files in existing local output |
| Builder/manual-sheet defect probes | Reproduced F01/F03/F04/F07 and DOM focus issue |
| Engine defect probes | Reproduced F05/F06/F08; expected exit 1 |
| Compendium defect probes | Reproduced F02/F09; all 586 current monsters checked for shortened rows |
| Isolated review inventory probe | Reproduced F10 |
| In-memory tabletop backup probe | Reproduced F11 |
| Live class/level smoke | Passed 144 combinations and fresh full-HP checks |
| Full Python regressions | Passed: 784 tests; 1,196.6 seconds elapsed in this concurrent local run |
| Full Node regressions | Passed: 1,189 tests, 0 failed/skipped/cancelled; 955.1 seconds elapsed in this concurrent local run |
| Installed tabletop regressions | Passed: 101 tests, 0 failed/skipped/cancelled; 3.9 seconds elapsed |

All 2,074 existing automated tests passed. The audit probes expose cases those suites do not currently cover; a green baseline does not negate the reproduced defects. Elapsed times include concurrent local work and are not isolated performance benchmarks. Audit-document relative links and probe syntax were checked; tracked production files and rules remained unchanged.

Recommended implementation batches: **(1)** crashes, lost work and initial loading (F01–F04); **(2)** spell-source/eligibility and complete builder review (F05–F08); **(3)** creature/review correctness (F09–F10), with the independent tabletop backup repair (F11); **(4)** keyboard verification and measured usability/performance work. Each batch should add focused regressions for its concrete failures before broadening scope.
