# FOR AI 
# IMPORTANT

## Authoring priorities before version 1

- This is a tabletop RPG compendium with a useful character client. Human-readable rules and authoring take priority over exhaustive simulation.
- N is the intended audience for editing the data without programming knowledge; V is a programmer. Keep author-facing rules, numbers and choices straightforward. The compiler, character builder and tabletop implementation may be more complex, with clear modules and explanations.
- Remove repeated author bookkeeping where the build can derive it. Moving a program into nested YAML is not by itself a readability improvement. Keep a feature or option's supported mechanics beside its own printed rules when the source structure permits it.
- Keep an entry's rules, straightforward mechanical fields, choices and spell-specific summons together in its source YAML. Generate indexes and client metadata during the build instead of maintaining duplicate authoring registries.
- Simple stat effects such as AC, Block and Bulk belong with the rule or item that provides them.
- Open-ended exceptions may use player-selected options, free text, notes and table adjustments. Do not build a universal rules engine to enforce every interpretation.
- Preserving pre-version-1 saves, historical IDs, aliases and migrations is not a requirement. Do not add compatibility machinery for them.
- Preserve authored game rules and numeric values while reorganizing data or simplifying the client. Record ambiguous rules rather than inventing a ruling.

## Cleanup stop condition

The final planned authoring cleanup is the fixed 225-declaration inventory and five prose-filtered target menus described in `docs/superpowers/specs/2026-12-02-authoring-cleanup-finish-design.md`. Once verified and delivered, stop the cleanup programme. Two existing Fighter Hex training III occurrence selectors, player-managed exceptional rules, shared engine operations and recorded author questions are accepted boundaries. Do not turn these into another automatic cleanup queue. Further refactors, compatibility removal, new mechanics or tabletop integration require a separate user request; concrete regressions in authorized work should still be fixed.

If modifying the data in /data, you must note your changes in data_tweaks_report.md
The modification must not delete previous entries.

If some data in /data contains game rules that appear nonsensical, or whose correction would alter the rules of the item, then do not touch it. Instead,
make a note of it in ai_data_design_points_of_interest.md.

If you make changes that are not part of the prompt, note them in ai_minor_modifications.md
Do not destroy prior entries.

IF THIS LINE IS FOLLOWED BY A NOTE, IT IS MADE BY THE ORIGINAL AUTHOR AND INTENDED FOR THE NEXT AI RUN. AFTER THE RUN, REMOVE THE NOTE.
