# FOR AI 
# IMPORTANT

For tabletop UI work, read [ai_tabletop_design.md](ai_tabletop_design.md) first.
It records V and Nauris's desktop slate layout, compendium placement and health-display decisions.

## Authoring priorities before version 1

- This is a tabletop RPG compendium with a useful character client. Human-readable rules and authoring take priority over exhaustive simulation.
- Write player-facing rules directly. Omit repeated Vara/Varis attribution and conversion labels from rules, equipment names, spell references and interface help. Keep project branding and original source evidence where they serve a purpose.
- N is the intended audience for editing the data without programming knowledge; V is a programmer. Keep author-facing rules, numbers and choices straightforward. The compiler, character builder and tabletop implementation may be more complex, with clear modules and explanations.
- Remove repeated author bookkeeping where the build can derive it. Moving a program into nested YAML is not by itself a readability improvement. Keep a feature or option's supported mechanics beside its own printed rules when the source structure permits it.
- Keep an entry's rules, straightforward mechanical fields and choices together in its source YAML. Creature statblocks belong in canonical monster-family YAML; spells and pending spell reviews reference them only through `summon_links`. Keep control, duration, costs, selection, material alterations and higher-level modifications in the spell. Generate indexes and client metadata during the build instead of maintaining duplicate authoring registries.
- Simple stat effects such as AC, Block and Bulk belong with the rule or item that provides them.
- Open-ended exceptions may use player-selected options, free text, notes and table adjustments. Do not build a universal rules engine to enforce every interpretation.
- Preserving pre-version-1 saves, historical IDs, aliases and migrations is not a requirement. Do not add compatibility machinery for them.
- Preserve authored game rules and numeric values while reorganizing data or simplifying the client. Record ambiguous rules rather than inventing a ruling.

## Cleanup stop condition

The final planned authoring cleanup is the fixed 225-declaration inventory and five prose-filtered target menus described in `docs/superpowers/specs/2026-12-02-authoring-cleanup-finish-design.md`. Once verified and delivered, stop the cleanup programme. Two existing Fighter Hex training III occurrence selectors, player-managed exceptional rules, shared engine operations and recorded author questions are accepted boundaries. Do not turn these into another automatic cleanup queue. Further refactors, compatibility removal, new mechanics or tabletop integration require a separate user request; concrete regressions in authorized work should still be fixed.

## Source locations

- Tests separate engine contracts from authored content. Fixed names, counts and numerical examples belong to `tests/fixtures/engine-inputs.zip` or small synthetic fixtures, loaded with `tests.fixture_data` and `tests/helpers/compiled-assets.cjs`. These test inputs are outside the published rules and do not update automatically after game edits. Live checks compile the actual `data/` and validate current inventories, source exports, declarations and links. Valid author additions, removals and renames must not require changing old test examples. Never restore deleted live abilities to satisfy tests. Build browser fixture assets with `python -m tests.build_browser_fixture` before Node tests; keep live and fixture catalog, metadata and configuration bundles separate.

- Synthetic Python rule tests use `FixtureTestCase` and `compile_fixture_data` to isolate their configuration as well as their catalog. Browser behavior tests identify choices by their IDs or accessible names and read configurable page sizes from the controls. Keep positional assertions for tests of ordering itself. Reuse `tests/helpers/render-dom.cjs` for simple injected render trees; see `tests/fixtures/README.md` for the fixture policy. Expected calculations remain explicit against controlled inputs.

- Python implementation lives under `odnd/`: `catalog/` compiles collections and shared definitions, `character/` derives character mechanics, `sources/` reads authoring formats, `monsters/` handles creature references and evidence, and `reviews/` builds review metadata. Build from the repository root with `python -m odnd.build`, or use the root CMD launcher. Tests and import scripts use these package paths; there are no root-level Python module aliases.

- Spells use V's entry format in their existing collections: bare tradition and level, tag arrays, local `upgrades.meta` / `items`, and `summon_links` to canonical creatures. Do not embed monster definitions or base statblocks in spell effects/helper fields. See `docs/spell-yaml.md`. V's annotated template is documentation under `docs/examples/`, outside published data.
- Classes use `data/classes/<class>/base.yaml`, with each subclass in the same folder in its own YAML. Existing archetype groups link them; no includes or registration files are needed.
- Each creature, including spell summons and pending-review creatures, has one current definition in a named family file under `data/monsters/`. Keep orcs, gnolls and goblins separate. Preserve printed spell profiles and differing converted reference values together on that creature without inventing a ruling.
- The manual browses those creature families; encounter themes are optional independent filters. Do not use import-origin labels as the primary source organization.
- Original monster imports and snapshots are reference evidence under `reference/monsters/`, outside published rules. Importers stage proposals and must not overwrite the authored family files. Do not recreate the retired `custom.yaml` replacement layer.
- Family exports must preserve untouched peers, authored value types, source evidence and named summon references. Browser backups are separate from repository source files.

If modifying the data in /data, you must note your changes in data_tweaks_report.md
The modification must not delete previous entries.

If some data in /data contains game rules that appear nonsensical, or whose correction would alter the rules of the item, then do not touch it. Instead,
make a note of it in ai_data_design_points_of_interest.md.

If you make changes that are not part of the prompt, note them in ai_minor_modifications.md
Do not destroy prior entries.

IF THIS LINE IS FOLLOWED BY A NOTE, IT IS MADE BY THE ORIGINAL AUTHOR AND INTENDED FOR THE NEXT AI RUN. AFTER THE RUN, REMOVE THE NOTE.
