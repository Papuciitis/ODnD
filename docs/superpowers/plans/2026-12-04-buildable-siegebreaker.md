# Buildable Siegebreaker iteration

User correction: the existing Siegebreaker should demonstrate something the dwarf builder can make, including Iron Stance and STR 20. Extend the existing prototype rather than maintaining a special fixed sheet.

Implementation decisions: +2 boost slots, with 1/2/4 slots at Recruit/Trained/Veteran and a score cap of 20. Boosts default to unspent, persist in recipes, normalize on tier changes, and apply before all derived stats and CR facts. Iron Stance is a Trained/Veteran signature referencing the current source creature's trait. A normal editable recipe demonstrates Veteran, axe, breastplate, shield, STR 20 and Iron Stance. Its other numbers follow the builder's existing rules rather than copying the original imported profile.

- [x] Add failing engine and UI tests for reachability, cap/budget, derived stats, source-backed stance and editable recipe.
- [x] Add readable YAML budgets, signature reference and recipe.
- [x] Implement normalization, derivation and score controls; preserve unboosted legacy recipes.
- [x] Verify save/export/reopen and caster/DEX effects, independent review, build and appropriate regression suites.

Release: push main and verify the published iteration after integration checks.
