# Character sheet and builder performance

This pass starts from `4d4327b`, including the previous weapon-prerequisite and native blur/click fixes. It checks the remaining sheet and builder workflows with disposable characters, current published data and controlled engine fixtures. No authored game rules or numeric values change.

## Measured cases

Native Chrome probes separate startup/download waits from warm actions. Profiles use mundane, spellcasting and multiclass characters with selected feats, spells and equipment. Engine probes exclude network and layout. Timings depend on the machine and concurrent work; operation counts and unchanged results provide the regression contract.

| Case | Baseline evidence | Repair / final verification |
| --- | --- | --- |
| Descriptive sheet text | Wizard 12 with 18 spells and 14 inventory rows: 25 notes keystrokes used about 1.77 seconds of script time, with 66–77 ms long tasks per key. Item notes and multiclass notes showed the same path. | Seven descriptive paths bypass immediate mechanical work; normal autosave remains. Native 11-character sequences fell from about 0.8–1.6 seconds to 36–77 ms of script, including save. Manoeuvres and attack notes fell from about 957 ms to 41/38 ms. |
| Builder navigation and armor previews | Controlled Fighter 12: navigation derived twice; armor preview derived four times. Native caster task and stage changes also showed repeated derivation. | Reuse only within the current action/render cuts counts to one and two. Isolated native builder change: Class 271→107 ms, Features 376→103 ms, armor preview 588→216 ms, Review 277→115 ms. Mutations and hypothetical equipment retain fresh calculations. |
| Prerequisite identity facts | A controlled caster derivation rebuilt the same class/ancestry/background identity set 920 times. | Reuse within its facts context cuts this to eight; a new context observes catalog changes. |
| Shield prerequisites | The same controlled case performed 64 full equipment probes for shield training. | The existing defensive-training predicate replaces those probes with the original category/Block guards preserved; total equipment calculations fall from 66 to two. |
| Spell-choice menus | Automation filters called full spell information, repeatedly classifying attack effect prose despite needing only eligibility metadata. | A lightweight metadata helper preserves live level/tradition/school filtering while the full spell-info API retains attack classification. The regression failed with 12 effect-prose reads and passed with zero. |

## Checks and boundaries

The initial focused baseline passed 153 cases. New regressions use frozen or synthetic rules, assert actual values and saved state, and check avoidable work without brittle millisecond thresholds. Native probes check the same controls and operation outcomes before and after the fixes.

After source freeze, the fixture build passed 13 sections/2,470 entries/10 pages and the live build passed 13 sections/2,565 entries/10 pages. The complete configured JavaScript suite passed **1,368 tests**, with no failures, cancellations or skips. Independent reviews compared 1,797 spell-information variants and 240 shield/profile/training combinations with the baseline; four full derived-character results remained identical.

The first full JavaScript run could not invoke Python from the new checkout: 1,358 cases passed and ten failed through the Windows `python3` alias. Setting the existing `VARA_TEST_PYTHON` override to the project's interpreter resolved this setup issue without product changes. The affected cases were:

- `a renamed inline allowance reaches the native list and the same borrowed follow-up`
- `a spell learned later grants its one learning upgrade only while known`
- `source export restores compiler-extracted item automation after rules are edited`
- `source YAML descriptions remain literal and roundtrip exact whitespace and native field types`
- `source YAML preserves trailing scalar spaces and non-LF rule characters exactly`
- `a compiled renamed override retains its original inventory identity beside typed peers and an inline summon`
- `the live monster manual includes every currently authored creature and the editor can open every statblock`
- `the compiled fixture retains converted source profiles and their evidence`
- `live canonical exports retain exact authored records and types while legacy and inline owners use their supported formats`
- `archived Chronica profiles expose six numeric ability scores with traceable reconstruction status`

## Combined browser acceptance

The actual generated snapshot (`catalog-a7c85ee972ff`, `client-b25cb78db4c2`) passed 27 sheet and 34 builder checks with no page, request or missing-file errors. All served files were bound to recorded hashes. The sheet pass included successful HP/rest spending, spell casting and learning, duplicate rejection, equipment and ability changes, conditions, focus and reload persistence. Builder checks covered every stage, feature/feat choices, spell upgrades, point-buy application, fresh armor comparisons, Review, Save and Cancel, including wounds and spent rest dice.

Three warm samples of the high-level multiclass case on this combined build gave click-to-next-frame medians of Class 65.7 ms, Features 56.5 ms, Spells 88.7 ms, Armor preview 111.4 ms and Review 59.4 ms. This is separate from the isolated-change figures above. Neither timing set is a universal guarantee.

## Release acceptance

Main code is pushed as `00358452ae862c37d6d42cfcf55810862cddd550`. [Full CI 50018842904](https://github.com/Papuciitis/ODnD/actions/runs/50018842904) passed: 840 Python cases completed with 12 platform skips, and all 1,368 JavaScript cases passed with zero failures, cancellations or skips. [Pages 50018842781](https://github.com/Papuciitis/ODnD/actions/runs/50018842781) passed.

The live manifest, character page and all six changed JavaScript assets matched the tested snapshot byte for byte. Real hosted startup, builder open/cancel/reopen and reload completed with no browser or request errors. The local main build also passed 13 sections, 2,565 entries and 28 pages, retaining existing previews.

The tabletop sync is pushed as `ab59dba685c3a4da3f0c583c454e59d8a6ed8f12`, including exact main code `0035845`. Independent review confirmed its controller preserves table fatigue behavior while adding the same descriptive fast path. Local checks passed 175 affected JavaScript cases, 148 tabletop cases, the build contract, current-rule checks, real build, Cloudflare dry run and all four browser scripts. Local publication guards detected output-tree changes; single serial retries passed without publisher changes. Retry tracing found no further delta, so the cause of the earlier guard rejections remains unconfirmed.

[Exact tabletop CI 50020674559](https://github.com/Papuciitis/ODnD/actions/runs/50020674559) passed: 847 Python cases completed with 18 platform skips, all 1,380 CJS and 148 tabletop cases passed, and the build, Cloudflare dry run and four browser scripts passed. Job status and logs were independently fetched before the installed update.

The installed tabletop fast-forwarded cleanly from `e3f5963` to exact `ab59dba`. Normal launcher build passed. All 96 current files match a fresh reference; independent verification also matched the served full character page, tabletop page, catalog, five tabletop runtime/font assets and all six changed JavaScript assets against installed files and Git blobs. The unchanged backend fingerprint matches all 11 launcher sources, so the verified server was reused.

Installed runtime is `catalog-4310b6a664b8` / `client-a4c2720e36c0`. A fresh actual-HTTP probe confirmed the metadata/defensive-training exports, dependency order and cheap metadata behavior. Public desktop/390-viewport checks passed branding, loaded fonts and layout, with no room/WebSocket/storage access or browser errors. No save-compatibility or migration pass was introduced. Both source worktrees and the installed checkout were clean at acceptance.

The final receipt update is documentation only; tested runtime revisions remain `0035845` on main and `ab59dba` on tabletop, with no additional tabletop merge required.

The initial page and optional rule-section downloads are reported separately. This pass does not introduce global caches for mutable characters or alter save compatibility, game mechanics or authoring rules.
