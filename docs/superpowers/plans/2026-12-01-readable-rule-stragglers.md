# Readable rule stragglers implementation plan

> **For agentic workers:** Use the existing-source audit, focused behavior tests and one independent whole-batch review. Keep source edits sequential where tasks share files.

**Goal:** Remove the remaining duplicated name-based choice and passive-rule tables while keeping the rules useful to authors and players.

**Architecture:** Reuse inline `automation` / `automation_rules`, ordinary choices, fixed effects and fixed list grants. Generate current metadata from that source. Record exceptional spell alterations and GM decisions with optional player fields rather than implementing a general rules interpreter.

**Tech stack:** Python/PyYAML compiler, plain JavaScript client, unittest and Node tests.

**Spec:** The author's current instructions, `FOR_AI.md`, and `docs/content-authoring.md`. Audit details and before snapshots are in `.task-tools/remaining-*-audit.md` and `.task-tools/stragglers-before-*.json`.

## Global constraints

- This is a tabletop RPG compendium with a useful character client. Human-readable rules and authoring take priority over exhaustive simulation.
- Keep an entry's rules, straightforward mechanical fields, choices and spell-specific summons together in its source YAML. Generate indexes and client metadata during the build instead of maintaining duplicate authoring registries.
- Open-ended exceptions may use player-selected options, free text, notes and table adjustments. Do not build a universal rules engine to enforce every interpretation.
- Preserving pre-version-1 saves, historical IDs, aliases and migrations is not a requirement. Do not add compatibility machinery for them.
- Preserve authored game rules and numeric values while reorganizing data or simplifying the client. Record ambiguous rules rather than inventing a ruling.
- Append data changes to `data_tweaks_report.md`. Leave existing personal files and unrelated untracked directories untouched.

## Review focus

- Renamed/copied content must retain its declared controls/effects without registration or another code edit.
- Ordinary fixed grants must work for native and explicitly borrowed choices and disappear when their source is inactive.
- The six list-wide progressions must not depend on selecting the last option; Martial artist distinguishes Monk and character levels.
- Manual cypher/Parody/mastery records must not accidentally grant ordinary level-based spell upgrades or duplicate learned spells.
- Generated Occultist ASI pairs must reuse their original option mechanics without four authored copies or losing pair completion.

## Task 1: Ordinary class-list allowances

**Files:** `character_rules.py`, `character_automation.py`, owning `data/draft-classes/*.yaml`, focused compiler/progression/shared-selection tests.

**Interface:** Option-level `baseGrants` produces the existing `option.choiceGrants` metadata so borrowed follow-ups remain reachable. Feature-level `baseGrants` retains `target.additionalGrants`. Runtime list operations remain unchanged.

- [x] Pin a renamed synthetic option's native and borrowed fixed-list allowance, plus source removal.
- [x] Pin the six published list-wide allowances without selecting the final option: Brewer 1/2/3 at class 4/5/6; Guardian 1/2/3 at 7/8/9; Bannerlord 2/3 at 10/12; Weapon master 2/3 at 8/9; Schemer 1/2 at 5/7; Martial artist base2, +2 at Monk6, independently +1 at character7.
- [x] Move the 18 ordinary option links and five feature links into the owning entry using existing fixed-grant declarations. Move the three associated `grantsFeat` increments too.
- [x] Fix the six incorrect last-option gates using feature-level schedules; preserve the printed rule and distinguish both Martial artist level bases with existing conditions.
- [x] Delete only the replaced named tables and run the focused compiler, progression and borrowed-choice checks.

## Task 2: Remaining feature choice fallbacks

**Files:** `web/character-feats.js`, `character_rules.py`, `character_automation.py`, owning feat/ancestry/class YAML, progression and declaration tests.

**Interface:** `CharacterAutomation.specification/project` remains the single ordinary control path. Generated current Occultist option copies may reference the original option's `automationId`; this is current derived data, not save compatibility.

- [x] Pin a renamed declared feature and all four Occultist mark/reward acquisition sites before removing fallback discovery.
- [x] Declare Bolt-stacking; seven ancestry grants; Bard Extra proficiencies and Jack of all trades; Bounty hunter's player-chosen qualifying cantrip/hex; Parody, Cantrip mastery and cryptic cypher records; the six remaining Occultist marks/rewards.
- [x] Preserve straightforward spell learning, ability choices, resistance/expertise and native printed option lists. Use manual costs for Enchanted birth; its two-dice-per-level alternative must not become the shared one-die resource.
- [x] Keep cross-spell alterations, insight upgrades, GM skill classifications and typed bonus damage as explicit player records. Do not silently substitute normal progression for cyphers.
- [x] Let Occultist generated pairs reuse original declarations and remove redundant repeated authored mechanics where safe.
- [x] Remove named discovery sets, fallback `choiceModel` tags, duplicated effect/spell branches and dead helpers. Keep generic current-choice ownership and useful native list rendering.
- [x] Run focused choice/UI/casting checks, including Sorcerer's separate Arcane intuition and source removal.

## Task 3: Passive effects and ordinary resource amounts

**Files:** `web/character-effects.js`, `web/character-rules.js`, `character_automation.py`, owning ancestry/class/background YAML and relevant effect/rest/resource tests.

**Interface:** Existing fixed effects and class-owned resource totals replace the duplicate name/prose path. A small allowance for an effect the runtime already understands is acceptable; no general formula or event interpreter.

- [x] Pin source-backed numeric behavior for the six active registry gaps: Noble-line Persuasion; Relic fading spark, air-dependence, interference and Armored core; Monk Strength training.
- [x] Pin the ordinary rest-die and Metamagic amounts identified by the audit, including negative values and owner-class pools. Capture before/at threshold checks where amounts vary.
- [x] Put supported values beside their source rules. Keep fractional/ambiguous benefits as player records or existing warnings, without rounding into a new ruling.
- [x] Remove the duplicate passive registry and replace the old lookup-specific tests with actual declared character calculations. Delete dead rules and duplicated note prose.
- [x] Remove named/prose resource parsing once each active case has a declared value or an explicit player boundary; retain generic arithmetic, manual base values and class ownership.

## Task 4: Explicit spell-upgrade grants and native values

**Files:** `web/character-rules.js`, `web/character-automation.js`, `character_rules.py`, `character_automation.py`, `compiler.py`, owning class/spell YAML and focused progression/declaration tests.

**Interface:** Reuse the existing owned-target-to-native-group grant operation. Finite eligible cantrip/hex/mixed target filters remain ordinary predicates. A structured native upgrade option can carry its own readable text, finite repeat cap and supported fixed effects; published `details.upgrades` stays a readable string for current readers.

- [x] Pin the 19 fixed grant sources and the false permanent Arcanist grant in `.task-tools/remaining-spell-upgrades-audit.md`; preserve counts per target, independent/repeated targets, class-level schedules, source withdrawal and sacrificed-target exclusion.
- [x] Add only the finite hex/mixed eligibility predicates needed by the existing grant path. If needed, allow a validated local occurrence to disambiguate the two identically named Fighter options, without renaming either printed rule.
- [x] Move fixed grants to their owning rules. Use optional records for the five all-known-spell clauses; do not model future learning or acquisition history. The Arcanist casting-time option must not grant a permanent upgrade.
- [x] Remove the feature-prose upgrade scanner, universal loop, Graymage `spellUpgradeText` injection and old synthetic-ID retention path.
- [x] Put Wotan's repeat cap5, Shielding rune's repeat cap2 and Ward's selected +1 death-save bonus/further +1 at character9 beside the respective option text. Reuse existing effect/condition validation and projection; do not create a spell transformation engine. Compile a readable upgrades string so existing readers/prerequisites retain their contracts.
- [x] Test renamed native upgrade content, finite caps, Ward source/selection removal and level9 boundary, and unaffected ordinary string-form spells. Preserve all printed upgrade text and unconverted source forms.

## Task 5: Integration, review and delivery

- [x] Compare all readable catalog entries against the captured baseline; preserve rules, source evidence, names and numeric balance. Record intentional client corrections and manual boundaries.
- [x] Review remaining named adapters and classify concrete stragglers in `docs/automation-remaining-work.md`; do not call generic arithmetic or UI labels hardcoding.
- [x] Update current authoring guides, patch notes and the append-only data report. Remove stale registration advice.
- [x] Obtain independent source/code review and resolve meaningful findings.
- [x] Build and run the full Python and JavaScript suites once the batch is integrated. Inspect actual results before claiming success.
- [x] Commit and push using the existing authorization; verify the remote commit and tracked working tree.

## Decisions and progress

- Baseline `0b4f266` passed its build, 325 Python tests and 748 JavaScript tests in this conversation. The new branch starts from that unchanged tracked state.
- Work is on `codex/readable-rule-stragglers`; existing personal imports and local helper files remain outside staging.
- The audits identified six clear list-wide allowance defects; these are behavior corrections to match the printed source, not rule edits.
- Complex list-shape parsing will be evaluated separately from ordinary grant relocation. A smaller source declaration or player record is preferable to a universal structure/eligibility interpreter.

- Pre-flight ruling: implement choices before passive-registry removal. They share owner YAML and a declared effect suppresses the old choice path; ordering prevents controls disappearing during migration. Static class grants resolve before borrowed option snapshots.
- Added the three source-owned story confirmations to the choice task: Craftsmanship, Veil-magic and Righteousness. Ordinary confirmation text replaces four code-enforced enums/name maps, without a new fact engine.
- The spell-grant audit found 25 actual scanner matches, including one casting-time option incorrectly granted permanently. Explicit existing grants and player records replace that inference as part of this batch.
- Independent review corrected distinct/untrained Bard training, Shaman Religion branches, native upgrade acquisition levels and unsupported hidden native notes. A follow-up withdrawal regression was resolved by reusing the existing current-owner answer storage for native spell picks. Final independent Ward and repeated Disruption probes, including builder replacement and backup round trips, are clear. No history or migration schema was introduced.
- Final verification: modular/portable build, all 333 Python tests and all 794 JavaScript tests pass. Catalog comparison preserves all 1,930 entries' readable rules, names, source evidence and original numeric values. Remaining concrete adapters are listed in `docs/automation-remaining-work.md`.
