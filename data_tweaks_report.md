23:11:2026 edits made

data/draft-classes/alchemist.yaml - Alchemist / Sublimate - Corrected "non-sacrifices essences" to "non-sacrificed essences".
data/draft-classes/alchemist.yaml - Alchemist / Protective face-mask - Removed a duplicated "rounds" after the duration parenthesis.
data/draft-classes/alchemist.yaml - Smuggler / Warding dust - Corrected "spell of magical effect" to "spell or magical effect".
data/draft-classes/alchemist.yaml - Soulstone alchemist / Black soulgem creation - Removed the duplicated "learn" from "learn you learn".
data/draft-classes/alchemist.yaml - Soulstone alchemist / Soul dust - Added the missing "and" between the no-attacks statement and the checks statement.
data/draft-classes/alchemist.yaml - Soulstone alchemist / Profane bomb - Corrected "in cast of no AOE" to "in case of no AOE".
data/draft-reference/items.yaml - Spring box - Corrected the stray article and hyphenated "pressure-sensitive traps".
data/draft-reference/items.yaml - Wispcap - Corrected noun agreement in "mushrooms that ... glow".
data/draft-spells/lvl-2-occult-spells.yaml - Draconic sacrifice ritual - Removed a duplicated full stop after the Dragonborn effect's one-hour duration.


26:11:2026 Geomancy author review and conversion drafts

- Added data/geomancy-review/decisions.yaml with one disposition for each of V.'s 140 comments: 30 rewritten drafts, 39 merge ideas, 47 rejections and 24 needs-design records.
- Drafts use Arcane/Oath/Occult/Mystic categories and levels 0-6. Proposed mechanics, new numbers, component costs, ritual expenditure, information limits and stacking choices are explicitly marked for author approval.
- Preserved both original source collections and all 140 author comments, including the historical revidew key. The compiler now treats the annotated copies as reviews of the original 156 entries instead of duplicate spell grants. The original source bytes, 439 current spells, 160 monsters and character-builder grants are unchanged.
- Reused Varis Snared/Hobbled terminology in proposed conversions and the existing Ethereal ejection convention for Earthwalk/Geomantic Ascendancy. Source descriptions retain their original mechanics and terminology.
- Retained 14 complete entries without author comments as unreviewed and the two missing source descriptions as source-missing. No descriptions were invented for those gaps.


27:11:2026 Recovered monster compendium import

- Added 55 editable creature profiles in `data/monsters/recovered-fauna.yaml` (12), `recovered-warriors.yaml` (15), `recovered-horrors.yaml` (15) and `recovered-lore.yaml` (13). The catalogue now has 215 monsters; all 160 previously compiled monster records are preserved. The current player spell catalogue remains 439 entries.
- Converted personal NPCs into reusable enemy archetypes, retaining distinctive weapons and anatomy. Examples include Omari → Scorpionfolk Glaive Tyrant, Yudith → Battlefist Rifle Engineer, Zephyr → Boarding Rapier Skirmisher and Hecat → Elven Hexblade Initiate. Loki and Willow become two distinct clockwork panther profiles; Hands remains a stationary six-handed surgical automaton. Other mappings and all 55 source dates appear in `docs/recovered-monsters.md` and `data/monsters/source/recovered-index.json`.
- Used the user's explicit authorization to complete partial concepts and missing mechanics. Each block identifies recovered statistics, source aliases, reconstructed scores, newly supplied rules and provisional CRs. The underlying recovery is a historical chat-search extract/summary, not a verbatim transcript export. Fully completed creature concepts are marked accordingly.
- Applied current Block pools, armor/shield training and Protection. Natural armor adds no equipment Block. Corrected legacy Hecat Block to its current DEX-derived pool. Orog, Orc War Chief and Ogre War Hulk have explicit legal shield/two-handed loadouts and alternate attacks.
- Used current weapon dice, range, Reload, Longbow Overdraw, Greataxe DC+ and Greatsword DC+++. Explicit oversized source weapon dice remain documented creature exceptions. Attack riders require an unblocked strike; save-only and automatic damage cannot be Blocked. Converted incompatible condition names and thunder damage to current equivalents.
- Added explicit rest/recharge resources, current Rage/Flurry and counterspelling costs, finite spawn limits, durations and turn timing. Summons have their own independent monster profiles; no new player spell, class feature or item grant is introduced. Added the current scaling Mud Servant to its existing spell's summon links alongside the preserved fixed mud golem reference, without replacing the spell's rules.
- Retained the rejected Sprig Nip exclusion and avoided duplicating Base Orc or importing personal character-build sketches. Added catalogue/editor/rendering and conversion-integrity checks, and updated the monster guide and inventory references.


27:11:2026 Monster encounter themes and campaign-style browsing

- Added `data/monster-themes.yaml` with one reviewed primary encounter theme for each of the 215 monsters, across 15 shelves: caverns/ruins, cities/guards/outlaws, constructs/workshops, cults/mages, deserts/canyons, dragons, earth/crystal realms, eldritch nightmares, fire/storms/sky, forests/wilds, frozen wastes, infernal invasions, orc/gnoll warbands, seas/coasts and tombs/restless dead.
- The compiler attaches only editorial `encounter_theme` metadata. Monster statistics, source collections, stable IDs, original notes, targeted-edit identities and summon/spell references are preserved. Source importers and their checked-in snapshots remain unchanged. Explicit saved theme overrides take priority, including after a targeted rename.
- Replaced the source-group browsing control with a primary Theme / setting filter and a default theme-card overview. Counts and examples mix creatures across imports. Creature type, CR, search, expandable statblocks and Pages still combine with the selected theme; monster breadcrumbs, previous/next navigation and search-result labels now follow it.
- Added an editable Theme / setting field with existing-name suggestions. Older browser overrides inherit their compiled theme; unassigned custom monsters use Other encounters. Theme placements are encounter suggestions, not new habitat rules or campaign canon.
- Updated the in-compendium conversion guide's browsing instructions, the monster documentation, and assignment/filter/editor regression coverage.

27:11:2026 author-confirmed rest-dice base

- data/draft-reference/progression.yaml, Rest, long rest, and rest dice: added the author's explicit rule that the base maximum is one rest die per character level, plus ancestry/background/feat/feature modifiers. Preserved the existing rest durations and recovery reference. No class slot progressions were changed.


27:11:2026 Generic, gender-neutral monster identities

- Replaced 20 remaining named, gender-labelled or faction-specific encounter titles through targeted overrides in data/monsters/custom.yaml. All 215 creatures remain distinct, including Gray Orc Raider alongside Gray Orc and Ogrillion Club Brute alongside Ogrillion.
- Examples: Miratrin becomes Minotaur Halberd Berserker; Papaya becomes Camelfolk Pyromancer; Drion becomes Leonin Greataxe Captain; Chandruuv becomes Loxodon Warhammer Priest; Aurumathar becomes Aetherium Alloy Dragon Sovereign. Male/female labels are removed from public encounter titles. The full correspondence is in data/monsters/source/generic-name-index.json and docs/generic-monster-names.md.
- Neutralized creature-specific personal references and pronouns in playable text, including the priest's Battle Blessing label. Kept ability scores, defenses, weapons, action mechanics, spell references, CRs and all 15 encounter themes. Stable IDs, original source targets, importer output and source provenance are retained.
- Changes are isolated to monster overrides, naming documentation/index and a dedicated monster regression test. Character-sheet source, its tests, progression rules and build.py are left to the ongoing Fighter-leveling work. The shared report is append-only.

- Monster editor naming migration also updates exact legacy NPC titles in saved browser overrides and YAML exports, preserving edited statistics and deliberately chosen custom names. Added dedicated compiled-catalog/editor regression tests. No character-sheet files are modified by this pass.


28:11:2026 Mixed-system monster conversion batch

- Added 86 editable profiles: 51 Eight-attribute conversions (50 creature pages with two separate Mycolid variants), 16 other screenshot creatures, 12 monstrous-spider ages and 7 goblin profiles. The manual now contains 301 monsters; the existing 215 and all 439 current player spells are retained.
- Added legacy-creatures.yaml, legacy-spiders.yaml, goblin-variants.yaml, setting-creatures.yaml and the source/cross-system-index.json inventory. Added all profiles to the existing 15 encounter themes. Source-system names, numerical statistics, score reconstruction, provisional CRs and gap completions are retained in source panels.
- Reconstructed eight-attribute scores from its eight ratings and level-based d20 scores from modifiers; replaced old BAB, size accuracy, level-based d20 level scaling and stunt/Mana economies with explicit current actions, proficiency and bounded resources. Kept natural protection separate from equipped armor/shield Block; converted equipment to current weapon dice, Bulk, Protection, Reload and Block DC properties.
- Long legacy paralysis uses current Stunned so recovery CON saves remain legal; fixed one-turn Paralyzed effects expire automatically. Ability drain, save-or-die and unbounded possession/spawning have bounded damage, current conditions and explicit escape/recovery. Personal/geographic role titles become reusable species/equipment titles; original aliases remain in notes.
- Natural Goblin Shark, Shark-Shifting Goblin and Sharkskin Goblin are distinct. The Dogmole Juggernaut sidebar has no full source block and stays an acknowledged variant hook, not a fabricated source statblock. No player spells, class features, review spells or magic-item grants are added.
- Changes are limited to monster data/themes, monster documentation/tests and this append-only report. Character progression, sheet code and other active work remain untouched.

- Validation: isolated site build produces 301 monsters and 439 spells; the 73-test monster Python suite passed, then all 7 final conversion checks passed. All 86 additions validate and round-trip through the monster editor; the 37 JavaScript monster checks pass. Final compiled-data comparison preserves every existing monster and player spell exactly.


28:11:2026 Creature completeness and naming pass

- Added Burrow Hound Juggernaut as a separate CR 6 beast with current barding, Block, burrowing, powerful build, natural attacks, ferocity and finite frenzy. The manual now contains 302 creatures; the player spell list remains 439.
- Assigned the portal CR 12 and completed the duplicate templates with usable default bodies and CR 1/0, retaining optional model configuration and all shared-resource/control limits.
- Standardized 57 additional public titles; the 69 reviewed title overrides retain stable IDs, equipment and combat profiles. Creature references follow current titles, and old browser edits migrate default names and collection targets while preserving edited values.
- Neutralized reference labels in monster data and documentation. Renamed the setting-creature collection and updated its references.
- Fixed three historical collection checks to select the original nine source files explicitly, preserving their 160-creature assertion as later collections are added. Full portable-build and browser checks are being run for this pass.

- Final validation: all 164 Python tests pass, the complete JavaScript/browser test suite passes, and the standard site build produces 302 creatures and 439 player spells. Numerical comparison retains the previous 301 creature profiles except the three documented challenge/default completions; the player spell records are identical. All current creatures have numeric CRs, and compiled creature records use neutral reference labels. Character progression and class files are unchanged.


28:11:2026 confirmed Druid learning basis

data/draft-classes/druid.yaml - Druid / Spellcasting and cantrips - At the user's explicit direction, changed the maximum learned spell's level from half total character level to half Druid class level, rounded up. The character metadata and multiclass spell picker use the same corrected rule.


28:11:2026 declarative character automation migration

- Added data/character-automation.yaml with 38 declarations: eight explicit feat upgrade lists, More upgrades, Deep past, New tricks and 27 later-feature links to earlier choice lists. Moved the existing definitions and supported effects without rewriting their player-facing rule prose.
- Retained the existing upgrade option IDs, choice keys, source ownership compatibility mode and granted-spell IDs. Class list extensions resolve to their original compiled groups and feature-level gates.
- The compiler accepts inline automation on new feat/background/class/archetype/ancestry entries and sidecar attachments to existing features/options. Unsupported declared operations and broken references fail validation. No new feats, backgrounds, spells or archetypes were added to the player catalog.

- Final validation: the standard site build succeeds; all 182 Python checks and all 441 JavaScript checks pass. The new fixtures exercise content without registered names, repeated upgrade follow-ups, separate repeated-feat records, prerequisite tiers, nested feat grants beyond eight levels, source removal, spell casting and backup round-trips. Runtime/data source hashes remained unchanged throughout the final runs.


28:11:2026 author-approved spell promotion and pending review queue

- Applied V.'s review commit 2e3e332 (merged as 8cf9b66), including all 37 latest final-answer comments: 34 decision fields and three nested conversion fields. Latest author wording takes precedence over older AI statuses; a final-answer field does not itself mean approval.
- Added 24 approved entries to data/spells/geomancy-approved.yaml as normal Mystic, Oath or Occult spells. The complete spell catalog grows from 439 to 463 entries. These entries use existing class/level discovery and learning rules; no automatic learning or preparation is granted.
- Applied approved names, classes, levels and amendments: Votive Gem, Compass, Lithoresonance, Wind Slash, Rebuke thy Name, Gemstone Keenness, Geomantic Awareness, Granite Gaze, Barkskin, Bestow Comfort, Thornmantle, Crystal Blight, Earthen Bonds, Landmemory, Binding Smite, Stoneshell, Earthwalk, Siege Stone, One with the land, Grasping Green, Crystal Shard, Quake Hammer, Seal of protection and Stoneskin. Barkskin is Mystic; Landmemory and Quake Hammer are level 2; Seal of protection is Oath 5; Stoneskin is Mystic 3. Compass uses the specified slot 1/3/5 range jumps only. Source upcasting not replaced by an author amendment is retained.
- Removed 81 rejected entries and two resolved duplicates from both active review source collections, their indices and the decision overlay. Earth's Eyes resolves into One with the land; Nature's Grasp into Grasping Green. Only 49 pending entries remain: nine drafts, thirteen merge ideas, eleven design decisions, fourteen unreviewed descriptions and two missing descriptions. Unanswered higher drafts and Breeze Whisper remain pending; Temblor is not removed on the basis of an earlier AI rejection.
- Preserved all 156 original entries, all 156 annotated entries, all 140 pre-migration decisions including every final-answer, the full original index and all per-entry outcomes in docs/archives/geomancy-review-2026-11-28.json. This historical archive is outside the compiled data/search path. Pending original rules and source references are unchanged.
- Iterated Rockplica as a pending Occult 4 Clay Simulacra draft with the requested one-hour cast, one-day duration, unlimited range, one-third HP, restricted copied resources and spells, attribute bonuses, significant components/HP cost and multiple-copy GM clause. The exact costs, copy limits and higher-slot durations that V. did not specify are labeled provisional. Preserved Bloomguard's unfinished final-answer without inventing its ending or statistics. Both remain pending.
- Added the author's highest-numerical-spell-AC rule to Traditions of magic and reminders to 18 existing spells and three newly approved spells. Seal of protection retains its inline approved wording. Other spell effects and ordinary armor, shields, base-AC formulas and creature statistics keep their existing rules. This is a wording change, not a new temporary-spell combat engine.
- Renamed the reader section to Pending spell reviews and made all pending entries the default. Removed settled status options from the active queue, retained combined filters/search and displayed the latest author comment separately from original annotations. The compiler accepts literal root or conversion.final-answer comments as well as legacy author_response; conflicting duplicate comments fail validation. These comments remain outside active spell rules and grants.

- Final validation: the standard site build succeeds with 463 spells and 49 pending reviews; all 198 Python tests and all 447 JavaScript tests pass. Focused checks also cover both supported final-answer locations, contradictory comments, mutable pending follow-ups, archived provenance, all 24 class/level mappings and the absence of automatic spell grants. git diff --check passes.


28:11:2026 newer author reviews preserved during push preparation

- Found author commit 5aaa2bc (further review bits) after the completed promotion batch. Preserved its complete 140-record decisions.yaml, including the finished Bloomguard note, additional author responses and direct proposal edits, in docs/archives/geomancy-review-followup-5aaa2bc.yaml. This is a separate unprocessed follow-up snapshot; the active 24 promotions and 49-entry pending queue are unchanged. The next review pass must read this newer source before applying remaining decisions.
- Prepared a guarded Git Bash push helper that advances main only to that verified descendant review commit, preserves all working files, stages only this spell-review work and uses a normal push. Existing monster-test edits and local import material remain outside this commit.


29:11:2026 remaining author spell reviews and rejection of unreviewed entries

- Applied the latest author decisions from main at 9f07ce5 (decisions Git blob 8502d4c81240d449b9393be39b2be0f60c3e8db0). Current review fields at the decision or conversion level, including the author's revirew spelling, override older final-answer text, AI statuses and archived proposals. The user's latest instruction explicitly rejects entries still lacking a current review.
- Promoted eleven more spells into ordinary data/spells/geomancy-approved.yaml: Breeze Whisper (Mystic cantrip), Clay Simulacra (Occult 4), Dunedash (Occult 3), Rockrise (Mystic 3), Bloomheal (Mystic 4), Crystal Prison (Arcane 5), Raise Highland (Mystic 5), Brethren unite (Oath 4), Malefic Mirror (Occult 5), Seismic Echo (Mystic 4), and Geomantic Ascendancy (Mystic 6). The first 24 approved records are preserved exactly as parsed; 35 approvals now contribute to the 474-entry spell catalog. Existing learning and preparation rules remain in force.
- Used the author's current conversion text: Clay Simulacra's previously provisional costs/copy limits are now explicitly approved; Rockrise is permanent; Bloomheal retains its authored undead alternative; Crystal Prison retains the current damage-free +3 DC option; Malefic Mirror reflects the part targeting the caster; Geomantic Ascendancy uses the current half-elemental form. Only the explicitly permitted trivial spelling correction tremmorsense -> tremorsense was made there. Obsolete clauses from the earlier 5aaa2bc archive were not reintroduced.
- Rebuilt Dunedash from its complete new author review, and Seismic Echo from its source with the specified Mystic 4 level, 4d8 damage and focus/staff/polearm requirement. Preserved their original casting, range, duration, material costs and unamended upcasting. Incompatible or unclear old scaling is recorded in the design points rather than silently rebalanced.
- Removed 36 more entries from both active review collections and indices: seven explicit rejections, thirteen decisions without a current review, and sixteen never-reviewed or missing-description sources. Of the original 156, 35 are now approved, 117 rejected, two resolved duplicates and two still pending. No merge, unreviewed or missing-description rows remain active.
- Kept Geochemical Golem in review at the author's explicit request to defer this larger project. Added a new review-only Bloomguard draft from the now-complete author specification: directed growth, 200 HP, AC 0, regeneration 20, nonmagical damage resistance, rest-die shaping, reconnection and eight-hour decline. Mystic 5 is a provisional proposal awaiting V.; none of this pending draft enters player spell lists.
- Preserved the full 33-row author file, its exact source YAML/blob, all 49 preceding source and annotated entries, the previous 33 active decisions, the earlier 24 approved spell records and all 156 cumulative outcomes in docs/archives/geomancy-review-2026-11-29.json. Prior archives remain unchanged. The current source files and indices contain only Bloomguard and Geochemical Golem; emptied source documents were removed.
- Compiler/reader support keeps the latest root review and conversion review separate from older final-answer wording and original source annotations. Nonempty review/revirew/revidew aliases are recognized and retained as editorial metadata; contradictory same-scope aliases fail validation. Review wording never grants a spell or changes its disposition automatically. All comments remain literal text.
- Preserved the author's separate current cleanup exactly in three upstream files: the cantrip mode is Mental attack; Mindspike casts as a bonus action and no longer has the unnamed-reaction note; Arcane hex uses the printed 30-foot range and has its new repeatable 30-foot range upgrade.
- Validation: standard build produces 474 spells and two pending reviews. All 37 focused Python review/promotion checks, 53 reader checks and five character-picker/promotion checks pass. Immutable previous-history and first-24-spell hashes, the latest author digest, current verdict/spec separation, four-tradition spell discovery and rejection of every unreviewed source are covered. Breeze Whisper has no invented upgrade progression; Wind Slash retains 2/6/10.


30:11:2026 author spell push, durable catalog checks and full Golem review restoration

- Applied author commits through 995991b from local cf87035. Added the authored Mystic 5 spells Mystic seal and Soul strike. Renamed Call of the banshee to Banshee visage, adopted its action casting and revised sonic-damage rider, and retained its current higher-slot wording. Removed only the obsolete editorial reaction-trigger draft_note; no game-rule interpretation was added.
- Preserved the author's removal of the embedded Animate skull and Create skeleton statistics. Their existing related-monster links still resolve. The old statistics remain in the dated author update archive; the linked workbook variants are not silently declared exact replacements for all removed values.
- Preserved deletion of the three files in the old annotated-review collection. The two original pending spell records and decisions remain. Fixed the compiler to accept current validated author verdicts/specifications without those optional annotated copies, while still rejecting comment-free decisions, invalid metadata or conflicting comments. No deleted copies were recreated.
- At the user's new request, restored the full Geochemical Golem / Alchemical Golem system directly inside its pending review. Visually recovered original Draft2 PDF pages 61-62 and retained the complete spell and upcasting, original golem statistics/abilities/traits/actions, original combination rules, every material's price/effect and all twelve full appearance descriptions. The generic expanded reference is visible before questions/source text in page and list views. Original and converted rules are labeled separately; no converted Block, fixed DC, burrow speed or max-cost formula was substituted for original wording.
- Golem remains needs-design and outside player spells; its latest review note attributes V.'s renewed request relayed by Nauris. The preceding defer-last note is preserved as historical context. Bloomguard is unchanged and remains pending. Earlier 35 approvals and review outcome history remain unchanged.
- Implemented V.'s FOR_AI request to stop recurring manual catalog-total edits. Monster checks now compare authored source identity inventories, import indexes, initial editor profiles and uniqueness. Irrelevant player-spell totals were removed from monster tests. Review tests retain named approval/source fixtures and immutable dated history, while allowing normal spell additions/removals and optional annotation copies. No new manually maintained global total was introduced. Consumed the one-run author note after implementing it.
- Added strict generic editorial reference blocks/tables with literal text, source provenance and responsive expanded rendering. References are deep-copied review metadata, not author approval, conversion rules, ordinary spells or character grants. Schema tests cover invalid fields, table widths, types and empty content.
- Preserved incoming author game files, removed annotated content, original policy note, pre-restoration decisions, source recovery provenance and the final Golem review in docs/archives/author-spell-update-2026-11-30.json. Current build snapshot is 476 spell entries, 302 monsters and two pending reviews; these are dated report figures, not test gates. The separate hardcoded-rules audit document and unrelated local work remain untouched.

- Final validation: the rebuilt site succeeds with the complete expanded Golem reference. All 47 focused review Python checks, all 37 final source-inventory Python checks and the source-import completeness check pass; all 55 reader, five promotion and eight monster/editor JavaScript checks pass. The restored Golem check derives every material and price/effect from canonical source data, verifies appearance coverage and original statistics/actions, and confirms review-only status. Removed two redundant campaign-import total/folder assertions after confirming no pre-existing content differences; source-identity and uniqueness guards, other test bytes and local line endings are preserved. Own-change whitespace checks pass.


30:11:2026 restore the original interactive Golem configurator in review

- Corrected the earlier reference-only restoration: the pending Geochemical / Alchemical Golem entry now embeds the existing working MonsterViews infusion configurator as its primary review interface. It opens the material picker, supports the same material combinations and selection limit, and shows the original live cost, selected properties, Armor Class and melee previews. Normal Monster manual behavior and formulas are unchanged.
- Added a declarative builder binding in data/geomancy-review/decisions.yaml to the stable source/group/name of the existing Geochemical Golem profile. The compiler resolves and deep-copies that final canonical profile after overrides, reference-name normalization and automation attachment, so review controls use current source material options without a second authored statblock or a separate monster-catalog download.
- Retained all original spell/statblock/material/appearance source reference content unchanged, now collapsed below the working controls under Original rules and full material reference. The Golem remains needs-design and outside player spells; Bloomguard and all earlier spell approvals remain unchanged.
- Schema validation rejects unsupported builders, forged embedded profiles, missing or ambiguous targets and targets without material controls. The generated profile is local preview data, preserves original stable identities through public renames, and does not change author input, review status, normal monster data or character grants.
- Validation: the standard site build succeeds. All 52 focused Python review/builder checks, 58 rendered-reader checks and 17 normal monster-widget checks pass. Real checkbox interaction tests cover both review routes, default-open controls, select/unselect/reset, original costs and AC/melee previews, full selected effects, four-material limits, independent instances, source immutability and avoiding the legacy duplicate summon card/fetch. The remaining whole-catalog monster-view count assertion now uses the current input inventory length instead of a fixed total.

## 2026-12-01 - Declared passive effects and simple feat controls

- Moved 137 supported race/class/archetype passive sources and 34 simple feat definitions into character-automation.yaml. Values reproduce the existing implementation; readable rules and persistent selectors/choice keys are unchanged.
- Declared fixed modifiers, existing ability/skill choices, and repeat limits. Sources needing bespoke follow-ups or unsupported equipment predicates retain their existing handling.
- Preserved Elder blood's extra rest die at source class level 7 and Keen will's extra rest die while Insight is at expertise rank; these conditions are explicit declarations rather than lost during the passive migration.

## 2026-12-01 - Declared class casting, recurring choices and multiclass training

- Added `data/character-classes.yaml` profiles for all twelve existing base classes. Moved the six current casting models, the existing reduced secondary-class training packages, and recurring Fighter/Alchemist/Bard choice schedules out of named code maps. Readable rules and table values are unchanged.
- Casting slot counts, known spells and tabulated cantrips reference the original source headings/columns. Prose-only Occultist progression and Sorcerer's initial/ASI cantrips use explicit declarations reproducing the current values. Learning/upcasting formulas, preparation, spellbook allowances, Wizard's save-ability floor, Metamagic capacity/recovery, and Bard's rest-dice costs retain their existing behavior.
- Replaced the seven named slot-capacity bindings with validated feature/option selectors: Occultist's Reward, Court mage's per-level slots, Oathspeaker's extra full slot, and Wildmage's four Raw power grants. Their compiled identifiers remain unchanged.
- Retained manual/rolled recovery and Cleric's unresolved full-slot level rather than introducing new rules. New point pools can reference a supported capacity effect and declared recovery without registering their names. Profiles reject missing/ambiguous references and unsupported mechanics before publication.
- Validation: the standard modular/portable build, all 232 Python checks and all 475 JavaScript checks pass. Every original compiled metadata field matches the pre-migration snapshot, and 288 casting scenarios reproduce existing capacities, costs, pool IDs, recovery and saved spending. No previous rule text, table or saved character was changed.


## 2026-12-01 - Shared rule definitions and conditional equipment bonuses

- Added data/rules-config.yaml as the validated shared source for existing ability/skill definitions, magic traditions/order, default level bounds, proficiency/ability math, supported condition healing/fatigue recovery and equipment parameters. Current values reproduce the pushed implementation. No printed source rule text or tables were changed.
- Added declarations for eleven existing equipment-dependent race/class/archetype sources to data/character-automation.yaml, retaining selectors, choice IDs, current predicates, upgrade thresholds and all existing amounts. Heavy hauling uses the supported boolean ignoreArmorSlow flag; boolean contributions combine with OR. Legacy adapters are skipped for declared effects.
- Removed only Occultist's redundant maxLevel: 12 from data/character-classes.yaml so its fallback follows levels.defaultMaximum. Current compiled maximum remains 12; explicit source tables and other explicit limits still apply.
- Diseased still halves healing rounded down. Fatigue levels 6 and 7 remain unresolved rather than receiving invented penalties. Overdraw's unresolved interaction and other manual property/condition powers remain explicit. Reusable JSON definitions and matching reader summaries are published with the same configuration.
- Compatibility: all existing compiled metadata fields and original declarations match the pushed snapshot; 165 equipment scenarios match across all eleven migrated sources at levels 4, 6 and 10, with armor, shield/weapon, unarmored and exhausted-rest-dice states. Source identities and save format are unchanged.

- Final validation: the modular/portable build succeeds. Complete suites passed 239 Python and 505 JavaScript checks; the final startup-version and spell-review registry follow-up passed all 18 affected Python and 87 JavaScript checks. Startup refuses mismatched browser/manifest clients before publishing any catalog. Review filters/validation accept configured traditions without a second list. Own-change whitespace checks pass.


## 2026-12-01 - Permanent rule identities and saved-reference compatibility

- Added data/rule-identities.yaml, pinning every existing published entry and compiled feature/choice ID as an opaque permanent token. Historical ID bytes are retained; source text, rule amounts, source/choice keys and character backup version 1 are unchanged. Current source locators may change while their pinned IDs remain fixed.
- Recorded the existing editor keys for monsters without a native editor ID, preserving local overrides across later source renames/moves. Existing native magic-item and monster IDs are retained. The compiler rejects duplicate IDs, ambiguous aliases and missing active bindings unless explicitly retired.
- Added explicit alias publication, conservative character-reference normalization and a registration command for new content. Unknown references and user text remain intact. Resource conflicts retain the original records and use conservative spent/exhausted totals rather than restoring uses.
- Recorded source-qualified monster editor history and legacy native inventory references, including newly registered UUID entries. Alias validation keeps spell-review references within their original section; intermediate editor exports retain their original target history.
- Pinned 1,929 entry IDs and 2,853 generated feature/choice IDs. Repeating registration leaves the complete registry byte-for-byte unchanged. Every original compiled character metadata field and readable rule matches the pre-migration snapshot after excluding the newly published identity metadata.
- Final validation: modular and portable builds succeed; all 257 Python and 528 JavaScript tests pass. Rename/reorder, historical bookmark/editor import, repeated-choice, resource recovery and literal-answer regressions pass. Own-change whitespace checks pass; no game-rule values or existing character saves were edited.

## 2026-12-01 - Register the newly authored Earth-claw spell

- Registered Earth-claw in `data/rule-identities.yaml` with a permanent UUID reference and its existing name-based reference as an alias. The strict identity registry now accepts the spell added in author commit 7714c41; registration preserves all 1,929 prior entry IDs and all 2,853 generated feature/choice IDs.
- Preserved the authored Earth-claw movement, saves, prone condition, collision damage and higher-slot rules, and the latest Soul strike rules, exactly as supplied. No spell source text or rule values were edited.
- Added a regression that compiles both authored Mystic spells against their registered identities, checks their complete readable details against the source YAML, and preserves Soul strike's historical ID. It failed before registration and passes afterward; the registration command also validated the full catalog and character metadata.

## 2026-12-01 - Declare remaining starting feats and five spell feats

- Added seven existing-picker declarations in `data/character-automation.yaml`: Human Extra Feat, Ginasi Distant descendant, Shadowling descendant and the four Occultist feat reward copies. Preserved published wording, counts, restrictions and saved picker/nested-choice identities. Compile-only declarations retain legacy passive adapters.
- Declared complete spell choices for Innate magic, Invoke dark powers, Veil-magic, Waeld-soul and Forbidden magic, preserving existing follow-up keys and spell IDs. Innate magic retains its mental ability bonus; Invoke dark powers retains -3 maximum HP and manual psychic damage; Waeld-soul retains its two spells and rest-dice/manual casting alternatives.
- Veil-magic now follows its existing printed highest mental casting attribute instead of the legacy Wisdom default. Forbidden magic now defaults to its printed Intelligence option and can select other permitted casting attributes. No readable source text or authored rule values changed; HP, fatigue and conditional costs remain manual where required.
- Final validation: modular/portable build succeeds; 268 Python tests and 541 JavaScript tests pass. The level-two spell picker test now resolves permanent IDs through the shared identity API and explicitly includes Earth-claw. Independent review findings were fixed with regressions; no remaining actionable findings were reported.

## 2026-12-01 - Declare four training feats and three extra-spell feats

- Added seven source declarations in `data/character-automation.yaml`: Expertise, Extreme training, weapon proficiency, Worldly, and More oath/occult/mystic spells known. No published rule text, prerequisite wording or author-specified values were edited.
- Preserved existing skill/tool/weapon/language choice keys, catalog weapon-group strings, training rank/bonus behavior and free-text answers. Tool rolls, tool-check bonuses and language access remain manual where the sheet has no corresponding roll model.
- Declared half-proficiency allowances without choosing a missing rounding rule. Existing numeric rounding answers remain literal across progression changes; inactive answers and spell IDs remain stored for restoration.
- Corrected extra-spell level caps to follow each feat's printed tradition instead of the highest unrelated class casting level. Any-tradition classes qualify. The unusual Mystic Occult-casting prerequisite remains unchanged, and casting costs retain their manual path.
- Independent review also found a pre-existing runtime chronology defect: an earlier expertise choice could use a skill gained through later multiclass training. Added level-specific training snapshots and a red/green regression without changing source rules or saved answers.
- Final validation: modular/portable builds succeed; all 275 Python tests and 560 JavaScript tests pass. The independent reviewer confirmed the chronology correction and reported no remaining actionable findings. Own-change whitespace checks pass.

## 2026-12-01 - Declare hex, sacrifice and targeted feat mechanics

- Added eleven declarations in `data/character-automation.yaml`: Hex casting, Mana-refusal, the three Meta-break feats, Great warrior, Offensive magic, Stable magic, Violent magic, Toxomancy and Extra cantrip upgrade. Added `targetable: false` to the existing More upgrades declaration. No readable source text or author-specified values were edited.
- Preserved historical field/option/bundle IDs, source-qualified repeated picks and spell records. Added the source-permitted Dexterity/Wisdom hex attribute choice with a Wisdom default for existing saves. Hex costs and the unresolved every-feat upgrade entitlement remain explicit/manual.
- Moved Mana-refusal's historical count, sacrifice gating and supported passive benefits into declarations. Reactions and saves against spells remain manual; no general save/DC bonus or irreversible sacrifice ledger was added.
- Corrected Great warrior's explicit rest-die-cost candidate eligibility and printed two-free-use note. Preserved Offensive magic's existing spell/cantrip scope and Toxomancy's narrower target selector pending source clarification. Additional damage, component changes, duration/chance changes and poison-to-acid conversion retain their manual boundaries.
- Added compiler/reference validation and regression coverage for metadata-only modifiers, eligibility-only metadata, conditional targets, inactive aliases, source removal/restoration, backups and spending.
- Final validation: modular/portable builds succeed; all 284 Python tests and 594 JavaScript tests pass. The independent reviewer confirmed all three generic integration fixes and reported no remaining actionable findings. Own-change whitespace checks pass.

## 2026-12-01 - Declare proficiency exchanges, weapon groups and maneuvers

- Added seven source declarations in `data/character-automation.yaml`: Retrain, Symbiosis, Warpath, Dwarven veteran, Weapon prowess, Mastered maneuver and Weapon technique. No readable source text, prerequisites or authored numeric values were edited. Door-buster remains an explanatory example and was not added.
- Preserved historical choice keys, raw proficiency answers, catalog/profile group strings, lowercase maneuver IDs and source ownership. Retrain uses one proficiency key across its skill/weapon/text modes and requires a valid donor/recipient before applying its ability exchange. Its extra bonus may return to the donor, as before.
- Symbiosis can leave its active adaptation empty while hidden, applying no ability bonus. Warpath now projects its two saved training positions to weapon and shield proficiency, with explicit labels; historical shorthand is retained without interpreting unknown names.
- Declared Dwarven veteran's existing catalog-group filter and armor bulk reduction, Weapon prowess's trained martial canonical groups and +1 attack/damage, and the two maneuver selectors. Resolved inventory profiles now route inherited magic weapons and local/attunement group overrides correctly. Manual attacks, critical ranges, disguise checks, temporary-health timing and maneuver costs/uses retain their existing boundaries.
- Added generic active-answer inclusion, mode-dependent literal controls, positional effects, group/maneuver filters and validation. Regression checks cover unchanged keys, mode changes, incomplete slots, source removal/restoration, backups, chronological training and rule-value changes.
- Final validation: modular/portable build succeeds; all 290 Python tests and 619 JavaScript tests pass. Independent review found no unresolved production issues. The new weapon test's cross-realm expected-array fixture was normalized before the full run; documentation uses the first eligible maneuver description. Own-change whitespace checks pass.

## 2026-12-01 - Modular source data and shared contextual mechanics

- Moved the 257 original records from `data/character-automation.yaml` into 36 domain files under `data/character-automation/`; the optional legacy input is now six lines. Recursive discovery requires no per-file manifest. Before further changes, canonical compiled catalog/metadata JSON was exactly identical (SHA256 `86b4cf7ed2237c8285aade9a9cbca1f312bdacafb800910d1eaf984042492667`). No original selector or prose was lost.
- Added contextual declarations for 26 existing sources: Farsight, Shielded mind, Righteousness, Elemental sigils; Dwarven fortitude, Snout, Vampirism rejection, Lycanthropy rejection; Bounty hunter Barrier-breaker; Doomsayer, Arcane experiment, Outlander sage, Scribe, Sewer rat; Prone, Soaked, Weakened, Off-balance, Disoriented, Sickened, Confused, Poisoned, Intoxicated, distracted, clarity; and Demolisher. Existing declared passive effects are retained. Sewer rat's printed -1 HP, -1 Constitution and poison resistance are explicitly declared alongside its disease-save advantage.
- Contextual clauses now use shared operations for real roll mode/bonus and outgoing damage resolution. Elemental sigils keeps its `element` key; its melee damage addition is typed. Demolisher doubles only its own qualifying unattended Large-or-larger object/structure damage, before target resistance. Its separate unblocked-construct rider remains manual. Missing target facts are never interpreted as false/nonmagical.
- Added 13 complete basic declarations: Expanded metamagic, Grudgebearer, Extra fighting skills, Extra Ranger training, Hand to hand combat, Shield-brother, Great determination, Heavy wielding, High metabolism, Pilgrims cantrip, Bowmanship, Eviscerate and Improved sneak attack. Existing answer keys, counts, ability restrictions, repeat caps and static class-list targets are preserved. Other printed active effects remain manual.
- Completed Bard Martial skill's existing declaration with its `weapon-groups` selector and training effect. Its earlier effect-only declaration suppressed the legacy picker. The existing conditional Block rule is retained.
- Review caught an overbroad Righteousness `unarmed` match, which was removed with a failing regression. Its printed weapon attack/damage scope remains literal. Equipment inheritance now preserves mundane base context rules and gates only the magic item's own powers by attunement. No authored rule prose or numeric values were edited. Door-basher remains a test-only example and is absent from game data.
- Final validation: modular/portable build succeeds; 308 Python tests and 658 JavaScript tests pass. Independent source/discovery and runtime/UI reviews report no unresolved findings. All original 257 selectors remain; 34 unique declarations were added, with five existing definitions extended by contextual clauses and Bard's incomplete definition completed. Semantic token matching accepts case/whitespace/Unicode differences while inventory/rule IDs remain exact. Own-change whitespace checks pass.
