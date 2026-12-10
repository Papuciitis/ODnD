23:11:2026 retained fixes from the preceding recovery task

- web/character-equipment.js - Renamed magic weapons retain proficiency in their mundane base weapon; active custom weapon training overrides remain explicit.
- web/character-builder.js - Weapon proficiency choices use actual weapon families rather than magic-item rarities, including when the catalog loads later.
- tests/character-builder.test.cjs and tests/magic-equipment-profiles.test.cjs - Regression coverage for those two fixes was already present when implementation of notes.txt began.

These fixes were retained from the earlier recovery task. No additional unrelated feature changes were introduced while implementing notes.txt.

27:11:2026 character creation and spell actions

- Completed the interrupted character choice work and added the requested class spell selection, quick spell actions, upcasting and casting-resource spending.
- Created PATCH_NOTES.md and a generated patch-notes.html page, linked from the compendium and sheet. Notes are generated from the Markdown file so the published page and source history stay in sync.
- Added regression checks for class eligibility, spell costs and upcasting, UI casting controls, recurring and alternative class grants, optional mark/reward pairs, backups and build outputs.
- Appended unresolved source rules to ai_data_design_points_of_interest.md. No source game rules in data/ were changed.

27:11:2026 focused character creator and resource controls

- Replaced the growing feature wall with focused choice navigation and one rules preview; separated spell and feat selection into relevant stages.
- Added literal feat-prerequisite checks, real racial bonus-feat pickers, own-node skill descriptions, rest-dice calculations and clickable death-save dots.
- Added the requested patch-notes entry and appended the source/reference conflicts to points of interest. The only data change is the author-confirmed base rest-dice formula.

03:12:2026 delivery integration

- Preserved new upstream spell edits while delivering the authorized feat and paragraph changes. The upstream additions Stillness, Battle prayer and Lesser curse lacked the required lvl field and stopped the build. Added explicit level 2 from their level-2 Oath collection, retaining all rule wording and the existing strict compiler. Logged the separate Stillness upcast-level question without changing its rule.

06:12:2026 Fighter author-edit integration during creature delivery

- Preserved author commit c88ea413ee25ca41351120514598459fe26c7a1e, which removed Fighter's arcane ward and Vital strike branches. No Fighter source rules or engine code were changed during this integration.
- Updated tests/test_character_rules.py to remove the two retired Hex training III grants from its expected published list and verify all removed Fighter skill names are absent. Updated tests/character-progression.test.cjs to exercise saved target binding with the existing Sorcerer Arcane ascension and independent grants with a cloned, test-only pair of same-named Monk options.
- Updated tests/test_hex_review.py to require the remaining Monk dependency owner and verify Fighter no longer generates hex dependency review cards.
- Updated the two current guides docs/automation-remaining-work.md and docs/fighter-skill-authoring.md to describe the author's removal. Historical cleanup plans, specifications, inventory counts, source snapshots and FOR_AI.md remain intact.
- Verification: the two affected character-rules Python tests failed before the expectation update and passed afterward (2 tests). The retired Fighter dependency expectation failed in the delivery suite; its focused rerun passed after the update (1 test, 31.938 seconds). Both edited JavaScript cases passed with --test-name-pattern (2 tests, 0 failures, 34.074 seconds). The complete character-progression.test.cjs file passed (70 tests, 0 failures, 1,083.242 seconds). JavaScript syntax validation and git diff --check passed.

## 2026-12-10 — Archetype option test labels

The earlier full browser run passed 1,124 of 1,127 tests; three frozen-example Monk tests still expected the deliberately removed level suffix inside archetype options. Updated those assertions to check the level-4 metadata and the actual option in the correct menu. Kept selection, eligibility, level-5/6 feature unlock and reversible Disciple rest-effect checks. The exact three cases reproduced the old failure and passed after the correction; independent review cleared the change. No game rules or runtime code changed, and no live catalogue count or human-edited data expectation was added. The feedback-3 YAML application is a separate verified commit.
