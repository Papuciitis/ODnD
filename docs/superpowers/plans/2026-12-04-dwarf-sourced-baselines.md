# Sourced dwarf baselines correction

> **For agentic workers:** Use superpowers:executing-plans for this corrective iteration.

**Goal:** Fulfil the original request to build upon actual 5e and published dwarf statblocks, replacing the invented role arrays and automatic tier score increases.

**Architecture:** Each job has three readable source baselines in the existing dwarf YAML. Keep printed scores, hit dice, proficiency, skills and attack counts beside their named source. Generic NPC donors receive current dwarf ability bonuses; already-dwarf donors retain printed totals without another ancestry bonus. Current selected ancestry traits, equipment and spells determine the resulting creature, whose CR is recalculated. The page exposes the donor and adaptations.

**Tech stack:** Existing YAML, Python compiler, vanilla JavaScript and Node tests. No dependencies.

**Spec:** Original user request and correction; docs/superpowers/specs/2026-12-04-dwarf-builder-design.md, superseding its invented numeric defaults.

## Constraints and review focus

- Preserve existing source creatures and current race/equipment/spell rules.
- Source CR is reference evidence only; never reuse it as the built creature's estimate.
- Do not infer or subtract unspecified subrace bonuses from existing dwarf statblocks.
- Effective NPC level is an explicit adaptation: printed caster level, otherwise hit-dice count, for rest dice and Fortitude. Retain the source proficiency separately.
- Retain editable Siegebreaker STR 20, score slots, save/reopen/export and readable YAML.

## Steps

- [x] Pin source-based numeric and no-double-ancestry cases with failing tests.
- [x] Add sourced per-job baselines; remove synthetic tier numeric progression. Update derivation and expose source/adaptation details in the page.
- [x] Verify source skills, reload action economy, finite magic, boosts and persistence; update old numeric assertions where the sourced baselines change results.
- [x] Document comparison and conversion decisions, record data changes, independently review, run build and regression suites.

Verification: 547 Python tests passed. The full JavaScript run passed 969 of 976; all seven failures were unavailable Windows Store Python aliases in this worktree. Those seven passed when rerun with the existing VARA_TEST_PYTHON setting pointing to the project venv. The 135 focused builder/reader/CR checks also passed before the additional source-CR independence regression, which passed in the full run. Two read-only reviews checked source accuracy and implementation. Browser preview could not attach; live reader behavior and saving were checked by the reader tests.

Release: push main and verify published assets and CI.
