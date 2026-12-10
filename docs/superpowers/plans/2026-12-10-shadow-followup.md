# Shadow follow-up and publishing plan

**Goal:** Apply V's supplied Shadow request, restore the selected historical Shadowwarp version, enforce fixed archetype stages, and remove the full regression suite from the publication gate.

**Architecture:** Keep human rules and adjacent mechanics in native YAML. Derive archetype placement from its class's selection slots independently of feature progression. Publish one validated live build; run engine/client regressions in a separate code-triggered workflow. Catalogue checks derive expectations from authored content, while stable mechanics examples retain test-owned inputs.

**Evidence:** Baseline `22286755f8ea7718b1f48d6b9fa11342baa1a342`; `odnd-dev-feedback (2).json`; historical review reconstruction and exact recovered Shadowwarp in `.task-tools/shadow-followup-2026-12-10/`.

## Author decisions

- Shadow is the level-4 Rogue archetype; its features still progress at Rogue levels 4, 5 and 6.
- Remove the redundant level fields that break the normal reader layout. Keep the existing rules, choices and calculated effects.
- Restore the third historical review preview: existing `occult_shadowwarp`, with its 500-foot warp, dark sigil and refund mechanic, plus the confirmed slot-level ranges. Do not retain the recently invented three-mode combination.
- Leave Engineer and Smuggler's ambiguous stage placement for separate review. Preserve their current earliest eligible slot until resolved.
- Content additions/removals must not require changing hard-coded inventory counts. Fast publishing must retain structural validation; full regressions remain available independently.
- Keep exact original sources and the incoming export outside the site. Work on main and publish without leaving pending edits.

## Work

- [x] Clean Shadow's source and confirm one feature/list owner at each intended progression point, cumulative trait picks and unchanged spell/stat grants.
- [x] Restore the recovered Shadowwarp exactly and update its current documentation/comparisons. Archive the superseded source.
- [x] Implement fixed archetype-stage eligibility with synthetic regressions for exact slots and multiclass levels; retain unresolved source timing for review.
- [x] Apply the fast publication workflow and source-derived built-site checker. Keep full tests as independent code/config/test checks and manual dispatch.
- [x] Audit every live catalogue test entry point for fixed content counts and document the existing fixture/content distinction.
- [x] Review, run focused checks and a real build/check, archive evidence, push main, measure deployment and verify published files. Published `746a4bf` in 107.736 seconds from push-command start; all 56 checked live files match. Full implementation regressions run separately.
