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
- Weapons, armour and tools display current derived proficiencies with category/group/item pickers and custom additions. Picker values use the existing equipment training vocabulary. Languages remains a notes field. Computed grants must not be copied into custom notes and survive after their source is removed; independently added custom training must survive that change.

The tabletop's existing full-character-sheet link receives the character behavior. Its free-form dice box has no death-save intent; this pass introduces no new compact death-save projection or campaign command.

## Verification

The coordinator merged tested commits `121f9a2` (creature export), `87078ad` (optional summon load) and `b3acf5b` (character controls, death saves, slot bindings and proficiencies). Independent reviewers accepted the exact production hashes and the source-level Knight/Devotee gates.

Fresh combined fixture/live builds passed 13 sections/2,470 entries/10 pages and 13 sections/2,565 entries/10 pages. All 1,519 CJS cases passed with zero failures, cancellations or skips, and all 14 configuration tests passed. The character component also passed 352 affected CJS cases and 70 current-compiled slot assertions. Picker checks preserve the offered choices while replacing quadratic catalog scans with linear work; unsupported compound labels that did not train their own item are excluded.

Native isolated character checks verified natural 1, natural 20, ordinary success, slot gain/loss and counter clamping, first-click quantity/Edit, direct Delete focus, category/item/tool grants, custom additions after class loss, Cancel, save/reload and 390px layout. Roll controls, Delete and selects remained usable touch targets. Disposable state and hooks were restored; no app console errors were captured. Secondary-caster pinning has controlled coverage rather than an additional native claim.

The reader component passed 166 reader cases, its focused failure/strictness/retry checks and a fresh live build. A real Chromium fault on only the linked monster download retained the spell's own content; a version-update fault kept the reload route, and reload recovered the statblock. Creature YAML round trips cover unsaved and saved exports plus preserved freeform changes.

Exact CI/deployment revisions and current installed acceptance will be recorded after their gates. The [test map](../testing.md) distinguishes controlled rules/ordering checks from real browser and deployment evidence.

## Subsequent tabletop scope

The linked-resource repair is checkpointed separately with real push/pull and condition-sync interleavings. Its tests inspect outgoing server patches as well as final local/server resources, including unchanged Block, notes, inventory, death saves and other characters.

During this pass the user additionally requested route previews, GM-drawn walls/shapes, wall-blocked normal vision, inventory/free lighting and source-derived senses, with smooth client/server performance. That larger prototype feature is a separate planned implementation and is not claimed as delivered by the character/reader release above.
