# Shared Contextual Mechanics Implementation Plan

> **For agentic workers:** Implement the independent source organization, shared resolver and sheet integration tasks in parallel with test-first checks. Obtain a fresh whole-change review, then build and run both complete suites before the authorized commit/push.

**Goal:** Make familiar contextual mechanics composable from YAML without content-name handlers, and remove the oversized central migration document.

**Architecture:** Keep new entry mechanics inline beside their prose. Automatically discover existing-source migration declarations in a structured directory. Compile validated context predicates and effects into a pure shared roll/damage resolver consumed by the character sheet. Content names identify sources and never select executable behavior.

**Tech Stack:** Existing Python/YAML compiler and browser JavaScript; no dependencies.

**Spec:** The user's standing un-hardcoding request and latest clarification: advantage, damage multiplication, target restrictions and level gates are existing game concepts that should combine without code edits for each feat. Door-basher is a test example only, never added to game data.

## Constraints and decisions

- Start from main af3984d; preserve unrelated untracked files, published prose, source IDs, saved answers, backups and resource spending.
- The user delegated the implementation approach and authorized pushing. Complete this larger batch without another permission gate.
- Do not pretend prose-only mechanics were already executable. Keep action costs, durations, limited-use entitlements and unresolved rule interpretations explicit.
- Use one shared context rule shape: `contextRules: [{label?, when?, match, effects}]`. `when` uses existing source/choice prerequisites; `match` uses boolean `all/any/not` and typed field predicates (`field` with `equals`, `in`, `minimum`, or `maximum`).
- Context fields cover roll kind/ability/skill/tags, attack mode, target kind/magical/attended/size/types/distance/tags, and actor level/ability scores. Unknown facts yield pending requirements, not false nonmagical assumptions.
- Effects cover advantage/disadvantage, flat roll bonuses, typed flat damage bonuses and total-damage multipliers. Declare multiplier scope explicitly. The resolver applies outgoing damage before target reductions; incoming HP handling is unchanged.
- Do not invent advantage/disadvantage cancellation or multiplier stacking. Conflicting modes/multiple multipliers require an explicit table ruling.
- Roll UI gathers only facts needed by relevant owned rules. It must use the resolver for real rolls, retain fatigue behavior, and offer damage resolution from an entered normal damage total.
- Source providers include active declared features/feats/backgrounds, current conditions and equipped/attuned items. Pure resolution does not spend resources or mutate saves.
- Prove an unfamiliar inline feat combines advantage, x2 total damage, object/nonmagical restriction and a level-six magical-target expansion without registration or source-name code. It exists only in tests.

## Review focus

- Missing boolean facts, false versus absent values, nested any/not and mixed known/unknown predicates.
- No modifier leakage from inactive/removed sources, unequipped/unattuned items or unknown/free-text conditions.
- Every actual sheet roll path carries its kind/ability/skill/weapon context; existing fatigue and overrides remain intact.
- Damage bonus type and multiplication order are visible; source scope and conflicting multipliers are explicit.
- Source split is semantically identical before new migrations, and any newly added domain file is discovered without manifest registration.

## Tasks

- [x] Observe failing modular-source tests, implement discovery and split all existing records without semantic changes.
- [x] Observe failing shared resolver/schema tests; implement typed predicates, pending facts, d20 modes and outgoing damage resolution.
- [x] Integrate context declarations into compilation/projection and active-source collection, preserving source and selection ownership.
- [x] Integrate the sheet's roll and damage controls with focused UI regressions.
- [x] Migrate a substantial set of clear existing feat, ancestry, background, condition and item rules; preserve remaining passive mechanics.
- [x] Restore Bard Martial skill's suppressed training picker with a source regression.
- [x] Verify unknown inline content, level scaling and removal/restoration; document the authoring path and remaining boundaries.
- [x] Obtain independent review, resolve findings, run final build and complete suites, then commit/push.

## Evidence and rulings

- The user clarified that shared game concepts should compose in data. This superseded a migration focused mainly on combined spell grants; those audits remain useful future work. The larger batch instead ships the contextual runtime, its real sheet integration, 26 contextual source migrations, 13 further basic feat declarations and the Bard picker correction.
- Six discovery tests were observed failing before recursive loading. The original 257 rules were split into 36 files with exact canonical compiled parity before new migrations (SHA256 86b4cf7ed2237c8285aade9a9cbca1f312bdacafb800910d1eaf984042492667).
- Schema, resolver, projection, published-source and sheet regressions were observed failing before implementation. The unfamiliar barrier fixture is test-only and changes no catalog content. Source tests confirm Demolisher's instance binding and the restored Bard picker.
- Fresh engine and source reviewers found an overbroad unarmed match, missing base-item contextual inheritance and case-sensitive semantic tokens. Each was reproduced by a failing regression and corrected. Semantic matching preserves opaque IDs and raw saves; base rules survive inactive magic powers. Both reviewers report no unresolved findings.
- Ruling: retain explicit table decisions for opposing roll modes and multiple damage multipliers, because the inspected source does not establish a general stacking/cancellation policy.
- Ruling: outgoing damage starts from an entered normal total and ends before target reductions. This makes the new operations executable without inventing target HP, dice-only multiplication or separate-instance damage rules.
- Final modular/portable build succeeds. Complete suites pass: 308 Python tests in 654.418 seconds and 658 JavaScript tests in 494.283 seconds, zero failures. Source equivalence, syntax, published-source regressions and whitespace checks pass. Both fresh reviewers report no unresolved findings.
- Commit/push follows the user's existing authorization on main. Unrelated launchers, monster-import files and task tooling are excluded.
