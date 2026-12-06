# Polish published spell wording

The user requests a complete editorial pass over confirmed spells: correct spelling, use titles such as "Oath of Redemption", remove accidental sentence/paragraph breaks and AI commentary embedded in ability text, and record genuine rule ambiguities without inventing rulings.

Scope is the 568 current ordinary spell and cantrip entries in the compiled Spells collection. Magic-rule chapters and legacy hex conversion proposals are separate. Preserve pending-review proposals, original spreadsheet evidence and real missing-source/TODO review notes. Originals of the 35 owning YAML files are backed up outside the published site under `reference/spells/before-editorial-cleanup-2026-12-06/`.

1. Review every scoped entry and its upgrades. Apply consistent title case, obvious spelling/grammar corrections and readable literal rule paragraphs/lists. Keep IDs, costs, numeric values, targeting, conditions, timing and upgrade permissions unchanged.
2. Remove only clearly editorial/AI implementation commentary from player rules; retain actual mechanics and source evidence. Collect substantive ambiguities in `ai_data_design_points_of_interest.md` rather than making game-design changes.
3. Update current structured spell-name references, including pending comparisons and summon spell references, to the new display titles. Historical source and test fixtures remain original evidence.
4. Reconcile all reviewed IDs against the baseline inventory. Independently audit numeric/operator and structural invariants, generated upgrade/casting behavior, references, current compilation and browser presentation.
5. Append the data-change report and patch notes, commit and push on main, then verify the complete deployment and published spell data. No pending project edits should remain.
