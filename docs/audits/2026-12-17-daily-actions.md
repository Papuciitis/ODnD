# Daily actions and death saves

This continuation starts from main `9bb40bd` (tested runtime `af8038a`) and prototype/installed `9c60d30`. The [previous workflow release](2026-12-17-import-workflows.md) closed its four findings. A fresh ledger review found no original runtime finding still open; author decisions, coverage limits and the completed cleanup remain separate from this pass.

## Confirmed daily-workflow findings

| Case | Reproduction | Repair contract |
| --- | --- | --- |
| Equipment quantity and the next action | Change quantity, then press Edit. Blur replaces the pressed control; quantity saves, but the first activation disappears. | Preserve the incoming action and keyboard focus while updating quantity and derived values. |
| Multiclass quick spells | Pin a usable spell owned by an active secondary caster. The pin saves, but its main-sheet quick action is absent. | Include active casting owners while continuing to exclude inactive class rows. |
| Linked tabletop resource push | Start an HP push, edit notes or another saved sheet while references load, then finish the push. The earlier saved container overwrites newer text. | Apply the intended resource changes to the latest linked record and preserve unrelated saved work through the complete push/pull path. Recheck session, link and resource ownership after waiting. |
| Exported creature build | Export an unchanged Many Dudes creature, import its YAML, then use Edit build. Update is disabled as though the creature had freeform changes. | Stamp the exported recipe with the existing fingerprint. Preserve the consumer's protection for genuinely edited imports. |
| Optional summon statblock failure | Load a summoning spell successfully, then follow its full-entry link while the monster section fails to download. The reader hides the spell's own rules. | Show the available primary rules and missing-statblock fallback on an ordinary optional download failure. Preserve primary errors, version-update handling and request freshness. |

## Requested character improvements

- Explicit in-app death-save rolls record the outcome. The author approved total 10+ as success, natural 1 as two failures, and natural 20 as restoring 1 HP and clearing both counters. Manual dots remain available. Automatic results use the retained d20 face, the displayed modified total and the current derived slot capacity.
- Death-save slot grants and reductions are checked against the authored abilities and their active choices. Gaining, losing and combining them must update the visible capacity and counter bounds.
- Equipment can be deleted from its normal view without opening its editor.
- Weapons, armour and tools display current derived proficiencies with category/group/item pickers and custom additions. Picker values use the existing equipment training vocabulary. Languages remains a notes field. Computed grants disappear with their source; independently added custom training survives that change. Never copy computed grants into custom notes.

The tabletop's existing full-character-sheet link receives the character behavior. Its free-form dice box has no death-save intent; this pass introduces no new compact death-save projection or campaign command.

## Verification

The coordinator merged tested commits `121f9a2` (creature export), `87078ad` (optional summon load) and `b3acf5b` (character controls, death saves, slot bindings and proficiencies). Independent reviewers accepted the exact production hashes and the source-level Knight/Devotee gates.

Fresh combined fixture/live builds passed 13 sections/2,470 entries/10 pages and 13 sections/2,565 entries/10 pages. All 1,519 CJS cases passed with zero failures, cancellations or skips, and all 14 configuration tests passed. The character component also passed 352 affected CJS cases and 70 current-compiled slot assertions. Picker checks preserve the offered choices while replacing quadratic catalog scans with linear work; unsupported compound labels that did not train their own item are excluded.

Native isolated character checks verified natural 1, natural 20, ordinary success, slot gain/loss and counter clamping, first-click quantity/Edit, direct Delete focus, category/item/tool grants, custom additions after class loss, Cancel, save/reload and 390px layout. Roll controls, Delete and selects remained usable touch targets. Disposable state and hooks were restored; no app console errors were captured. Secondary-caster pinning has controlled coverage rather than an additional native claim.

The reader component passed 166 reader cases, its focused failure/strictness/retry checks and a fresh live build. A real Chromium fault on only the linked monster download retained the spell's own content; a version-update fault kept the reload route, and reload recovered the statblock. Creature YAML round trips cover unsaved and saved exports plus preserved freeform changes.

Main is pushed as `c0b5b238bcf59c940eea73f6257c2713066897e6`. [Exact CI 50119851352](https://github.com/Papuciitis/ODnD/actions/runs/50119851352), attempt 1, passed 849 Python cases with 12 platform skips and all 1,519 CJS cases with zero failures, cancellations or skips. [Pages 50119851567](https://github.com/Papuciitis/ODnD/actions/runs/50119851567) passed. Actual HTTPS module bodies matched the tested hashes; current versions were `catalog-eba39e3252bc` / `client-9c04cd92bb7b`.

Released HTTPS character checks repeated death-save outcomes, slot gain/loss, proficiency additions, quantity/Edit, direct Delete and reload. Disposable sheet/draft state was restored. Reader checks retained Animate Skull's available rules during an optional monster-fetch fault and recovered its statblock after reload. The real Many Dudes YAML download, public file chooser import and Edit build/Update flow retained the imported identity and numeric adjustment. Its isolated hosted test used per-tab fixture storage, rather than personal persistent storage. No page errors were captured.

The primary checkout remained clean at the exact main revision and matched all 68 fresh current output files; historical generated extras were retained. The [test map](../testing.md) distinguishes controlled rules/ordering checks from real browser and deployment evidence.

## Stable tabletop and installed acceptance

The prototype sync is pushed as `dd607c3f595a64dc27aceea9c9b70c053c33aeee`, containing exact main `c0b5b2` and the real resource-pipeline repair. [Exact prototype CI 50122088762](https://github.com/Papuciitis/ODnD/actions/runs/50122088762) passed 856 Python cases with 18 platform skips, all 1,531 CJS and 231 tabletop cases, the build, Cloudflare dry run and five browser scripts. Local affected tests, current-rule contracts and built browser checks also passed. Compact shared death-save checks use the released helper/config without introducing a second rule implementation.

The installed checkout fast-forwarded cleanly to that exact prototype revision. Its first publication encountered an access-denied second rename; rollback was checked and a serial traced retry succeeded with three unchanged snapshots. The original failure and successful retry are recorded separately. No publication code changed and the rename cause is unconfirmed. The normal launcher then passed.

The coordinator independently matched all 96 current files to a fresh absent-output reference, 87 served HTTP resources and 63 canonical Git assets, checked the exact main ancestor and both remote refs, and verified the 22 compact helpers and 11-source health fingerprint. The published death-save configuration exactly matched the approved source YAML. Installed versions were `catalog-ae0e86affc90` / `client-5d5f38ebad5c`; the fingerprint remained `51ccbde896763d134644eb891f7c9c423665215d7caedbb6572f6854aa9b0059` because backend sources were unchanged.

Fresh desktop/390px public and served-helper probes passed layout, helper order, configuration and ordinary/natural-one/natural-twenty outcomes at variable slot capacities, with no room/WebSocket access, storage writes or page errors. No development-save migration or preservation pass was added.

## Subsequent tabletop scope

The linked-resource repair is checkpointed separately with real push/pull and condition-sync interleavings. Its tests inspect outgoing server patches as well as final local/server resources, including unchanged Block, notes, inventory, death saves and other characters.

During this pass the user additionally requested route previews, GM-drawn walls/shapes, wall-blocked normal vision, inventory/free lighting and source-derived senses, with smooth client/server performance. The user approved individual vision with shared static reported-location tags/pings, allowing teammates to see a marker without revealing its target or tracking hidden movement. That larger prototype feature proceeds on a separate feature branch and is not claimed as delivered by the character/reader release above.
