# Training choices and sight-source integration

This continues the [daily-actions release](2026-12-17-daily-actions.md), whose tested runtime was main `c0b5b2` and prototype/installed `dd607c3`. The user requested clearer proficiency choices, automatic languages, and a check of missing background, feat and other training grants. The separate tabletop walls, movement, lighting and individual-vision feature continues on its feature branch.

## Calculation repair

The audit reproduced missing background training with the current catalog: Apprentice Alchemist omitted its tools, Arena Fighter offered no named-weapon choice, and Bounty Hunter omitted armour, crossbows and Investigation. All 116 backgrounds had printed training fields but no executable direct training declarations; 115 were positive and one explicitly granted none.

Source-local annotations now express fixed grants and legal owned choices. Catalog-backed weapon/tool choices retain canonical names, source filters and single-item scope. Conditional fixed training rows support alternatives such as both shield categories without granting unselected branches. Existing per-choice controls handle mixed and bundled choices; there is no universal prose interpreter.

Ten ancestry roots also receive their missing source-owned choices: eight language names, five tool selections and two weapon-group selections. Existing skill budgets, fixed Dwarf/Goblin training, Relic's mixed selector and selected trait grants remain separate, preventing duplicate awards. Languages are entered choices, not invented named grants.

The author clarified five source cases: Prisoner allows two mixed skill/language picks after Survival; Runaway grants one alternative total, including its stated bundles; Sewer Rat grants Thieves' tools plus three skills; Miner grants Pick, Two-Handed Pickaxe and War Pick; Recluse's Disguise option means Disguise Kit. Only those five printed training fields were clarified. Woodsman's unchanged Simple axes wording is bound to the current Hand-Axe and Woodsman's Axe, alongside Simple bows; this avoids granting entire arm groups or Pickaxe. Review that small binding if the current simple-axe inventory changes.

Existing feat controls passed for armour/weapon training, Worldly languages, tool Expertise, Bard training and Elf Noble-Line choices. This repair does not claim that every free-form ability or tool-expertise rank is simulated. Source-owned literal names without a catalog item remain literal grants rather than fabricated items or aliases.

## Chooser and language display

The sheet shows weapon category/range/family context and armour groups. Current training is listed first; a whole group counts as covered only when every member is covered. Other options stay enabled and muted, with a cancellable confirmation before adding a custom exception. The custom picker does not consume pending builder choices.

Current language grants appear beside a separate custom field. Source removal reverses derived grants while retaining custom text and dormant answers. Tool coverage recognises the existing trailing expertise label without changing its stored/displayed wording or inventing a numeric rank. Existing source choice instructions may appear alongside selected training; the actual predicates exclude those instructions.

## Sight and light source groundwork

The shared character API now projects explicit selected sight/light declarations. Equipment, quantity, attunement, prerequisites and source-choice gates remain active. Repeated borrowed occurrences stay distinct; repeated traversal of the same occurrence does not stack twice. Ordinary grants use MAX, while printed extensions and gain-or-extend records apply once per owned occurrence.

Ten YAML sources provide 28 records. Torch keeps its printed 20-foot radius without an invented dim band. Votive Gem preserves its printed bright/dim distances and level increases. A stable manual activation identity spans mutually exclusive range tiers; source loss still removes eligibility. Unknown/perfect ranges, unsupported modalities and temporary effects remain unresolved, constrained or available for explicit activation. Knowing a spell does not cast it or run a fuel clock.

This main change provides metadata and the shared interpreter. It does not deliver the tabletop mask, walls, movement tools, light controls or party tags. Those require separate prototype projection, permission, performance and installed-runtime acceptance.

## Verification

The coordinator merged UI `fd50fa6`, tool-coverage fix `71c41b9`, source projection `801934c`, selector `f0b3acc`, declarations `3c91424`, Woodsman binding `542bcc7` and final component handoff `3d9f101`. The complete code integration `d40e60b` passed an independent spec-compliance and quality review with no findings.

Fresh combined fixture/current builds validated 13 sections/2,470 entries/10 pages and 13 sections/2,565 entries/10 pages. Current-site validation passed. All 1,576 local CJS cases passed with zero failures, cancellations or skips. Component Python checks cover strict schemas, real YAML-loader scalars, annotation merging, source gates and choice budgets. The engine fixture ZIP was not refreshed from live data.

All nine Windows launcher cases passed in 13.995 seconds, and all three Windows-specific publication cases passed in 1.035 seconds with no skips. The launcher log retains an environment-path warning for the temporary linked/renamed checkout; the case passed, and no path or deadline change was made.

All 15 current-data calculation cases passed. An independent 13-case published/source-byte-matched probe checked background-to-feat armour tiers, later class rebasing, acquisition history, source loss/regain and custom retention. Existing Brute/Giant death-save capacity remained four; removing the source clamped four marks to three, while regaining capacity did not restore lost marks. A synthetic compiled case separately preserved existing HP and death-slot bonuses while adding training annotations.

Isolated Chromium checks covered category paths, current/custom ordering, confirmation Cancel/Accept, first-click and keyboard focus, language/ancestry/background selections, source changes, mixed choices, Save/reload and 390px layout. Hosted/portable sight-source checks exercised selected finite sight, removal, temporary availability and Votive range/activation identity. Tests used disposable or namespaced fixture storage, with hooks, keys, tabs and local servers removed afterward; these are not physical-device or assistive-technology claims.

Exact pushed CI, deployment and installed-feature acceptance are recorded after their respective gates. The [test map](../testing.md) identifies the automated checks and their limits.

## Pushed main release acceptance

Exact main `b4b79d871cfe518ec7218870ceb1dd9286cb147f` passed [Engine regressions 50144995289](https://github.com/Papuciitis/ODnD/actions/runs/50144995289), attempt 1: 883 Python tests with 12 platform skips and 1,576 CJS cases with zero failures, cancellations or skips. [Pages 50144995161](https://github.com/Papuciitis/ODnD/actions/runs/50144995161) succeeded. At acceptance the primary checkout was clean at that commit; all 69 current files matched an independently built fresh reference. Historical output files are not treated as current files.

Actual public HTTPS bytes match the released source and generated inputs: `catalog-86d2006e7e4a`, `client-ad208af04512`. Deployed source-API checks passed for selected Dwarf sight and removal, inactive Lifesight, Votive bands/stable activation identity and depleted Torch eligibility. An independent project Playwright smoke ran the actual public page in a fresh owned headless Chrome 158 context: background grants, separate derived/custom languages, tool expertise, muted enabled exceptions, real confirmation Cancel/Accept, persistence/reload, focus and 390px layout passed. All 27 observed asset bindings passed integrity checks, including 26 raw source/CSS Git bindings; page, console and request errors were zero. The test browser closed without using a personal profile. A final QA manifest-property typo was corrected against captured evidence; its original harness failure is retained, and no product failure was diagnosed.

Separate browser-provider limitation: an earlier owned in-app-browser test tab became blocked after opening its native confirmation. Subsequent documented control attempts failed, and the coordinator's current IAB inventory is empty. That tab's fixture prefix is `codex.hosted-training.b4.20261217.`; canonical writes had been redirected, but final snapshot comparison and prefix-only cleanup could not be verified. No personal browser profile or broad storage cleanup was attempted. This limitation is distinct from the completed fresh-context deployed smoke and from earlier local UI acceptance.

The tabletop feature remains a separate release. Main provides its source metadata/interpreter and does not by itself establish installed wall, light, vision-mask or shared-tag acceptance.
