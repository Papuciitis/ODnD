# Race, background and feat effects beside their rules

The user requested the same human-editable layout as the completed class rollout, with backups outside the site, preserved calculations and a direct push to main. Continue the existing approved design and implementation method.

Races already have trait-local controls; use the existing short bonuses form for fixed effects while retaining advanced controls beside their traits. Feats already use the current root/option format; simplify the remaining leading fixed add effects without changing conditional operations or duplicating rules. Backgrounds retain their named printed fields, with a rules/bonuses/automation wrapper on individual abilities. A small source adapter restores the original printed shape and aggregates those controls into the same existing background source, preserving action/resource ownership and calculations.

Keep all authored prose and numeric values. Do not infer new effects or proficiencies from prose. Background controls across abilities are validated together so their existing resource references work. Reject mixed root/local declarations and duplicate control keys; combine only adjacent, unconditional additions with disjoint fields. No shared character engine changes are intended.

- [x] Snapshot all five relevant sources outside data/, with byte hashes and restoration instructions; capture catalog and character metadata.
- [x] Add failing tests for local background bonuses/actions/context, cross-ability resources, malformed declarations, duplicate controls and backup isolation.
- [x] Implement background normalization in background_source.py and compiler.py; migrate the existing background controls and simplify race/feat fixed bonuses while preserving comments.
- [x] Document direct edits, numeric/prose consistency and restoration; append data_tweaks_report.md.
- [x] Verify full catalog/metadata parity, edited bonus behavior, focused Python/JavaScript checks and a build.
- [x] Obtain independent code review and resolve findings. Deliver directly to main, verifying remote matches and no pending edits remain.

Review focus: background action/resource ownership, conditional effects, race choice identities, feat repeat/upgrade behavior, and original backup bytes in Git.

## Additional user steering: named Fighter entries

Every Fighter skill starts with name, followed by rules without the repeated name, then bonuses/children. Extend class_skill_source.py to render the existing tree from these fields while retaining the accepted backup layout. Preserve all 102 names, relationships and controls; three existing em-dash separators become the generated ordinary spaced dash. The immediately preceding Fighter file is already byte-preserved in reference/classes/before-local-abilities-2026-12-05/fighter/base.yaml. Add regression coverage for named trees, duplicate names, bonus edits and malformed names.

## Verification

- 174 focused Python checks passed, including background, feat, race/class annotations, named Fighter tree, character mechanics, actions, contexts and references.
- 163 JavaScript reader, actual stat effects, contexts, actions, feats, starting-feat creation and Hex declaration checks passed.
- Full build succeeds. Complete catalog and character metadata preserve all 420 automatic sources, option identities, tree links, resource ownership and calculations after the stated three Fighter separator normalizations and generated selector/order/default normalization.
- All five new backup hashes match their original source bytes and their staged Git objects. All source comments remain. All 102 Fighter entries start with name; its previous file matches the existing class snapshot.
- Independent review found a text-only-background regression, fixed with a focused test. An additional regression keeps operational effect fields separate from fixed bonus merging. Final review reports no remaining important issues.
