# ODnD compendium and character sheet

This feature branch also contains an isolated [tabletop prototype](docs/tabletop-prototype.md).
Open `Open-ODnD-Tabletop.cmd` to try it locally. It is not linked from the main
compendium, and the prototype workflow does not deploy to GitHub Pages.

A rules reference and editable character sheet for [ODnD (OpenDND)](https://github.com/Papuciitis/ODnD). One YAML catalog builds both a hosted website that loads rules by section and portable pages that work directly from disk.

Start with [Authoring tabletop content](docs/content-authoring.md). Keep readable rules and straightforward stat fields together in their owning YAML. Spells use `summon_links` to creature definitions in monster-family files. The build generates browser indexes and character metadata.

[Spell YAML](docs/spell-yaml.md) follows V's self-contained format: tradition and level, tag lists, named upgrades with their own rules, and `summon_links` to canonical creature profiles.

[Pending reviews](https://papuciitis.github.io/ODnD/index.html#section=geomancy-review) includes complete spreadsheet/current-spell comparisons, a coverage list for every supplied worksheet row, and author questions about current rules. Choose **Rule questions** to see what is unclear beside the full current rule and its source link. Use Approved, Rejected or More review and add notes. Feedback autosaves in that browser; Export backup / Import backup shares it between people or browsers. It does not change published rules. The original workbook and inspected title matches are kept [outside the site](reference/spells/workbook/README.md).

Excel spells missing from the site have been added to the normal spell list in `data/spells/workbook-*.yaml`. Edit their readable rules, passives and upgrades there; the workbook backup is reference evidence. Existing alternative versions stay in Pending reviews. Incomplete source entries display a draft note.

The applied author feedback now publishes approved spell versions and removes completed or rejected reviews from the queue. Remaining cards show shared author notes alongside personal browser feedback. See [applying review feedback](docs/review-feedback.md) for the current decision file, original export and authoring workflow.

Optional client choices and effects use `automation:` beside their rule or option; class-list layouts can sit beside their feature too. Base-class casting and progression use `class_mechanics:` beside that class's sections. Open-ended exceptions can use player records and table adjustments. Start with the short [bonuses and choices examples](docs/character-automation.md); the [technical field reference](docs/character-automation-reference.md) and [class fields](docs/character-class-profiles.md) cover less common declarations.

Shared skills, ability math, magic traditions and ordinary calculation parameters come from `data/rules-config.yaml`. Item-specific numbers belong on the item. See [Shared rule definitions](docs/shared-rule-definitions.md).

Before version 1, preserving older saves and renamed references is not a requirement. References are generated from current content; authors maintain no separate identity files or registration step. See [Current content references](docs/stable-rule-identities.md).

## Open locally on Windows

Double-click **Open-ODnD.cmd** in the repository folder. It builds the site and opens `site/character.html` in your default browser, preserving the existing local page location and its saves. Use **Rules compendium** in the sheet to read the rules, or open `site/index.html` directly. Keep the generated folders together. Run the launcher again after editing source files, then refresh any other open tabs.

**Open-ODnD-Tabletop.cmd** opens the separately installed tabletop prototype. It finds a prototype in this checkout's `.task-tools/tabletop-prototype/` folder, or an installation selected with `ODND_TABLETOP_PROJECT`; the older `VARA_TABLETOP_PROJECT` override and existing `Documents\Vara-DnD` locations still work. Run `.\Open-ODnD-Tabletop.cmd --locate` to print the selected script without starting it.

The root pages work both on a website and directly from disk. Over HTTP they request external assets and JSON data by section. On a local file URL, the loader includes `site/data/portable-catalog.js` instead, without fetching JSON or moving the page. Optional standalone copies at `site/offline/index.html` and `site/offline/character.html` embed their rules and assets; keep those two pages together when sharing them separately.

Hosted pages recover stale section URLs after deployment when their loaded rules remain compatible. Otherwise they offer **Reload latest rules**, preserving open work until you choose to update. The sheet saves pending edits first and keeps unfinished builders open. See [Catalog updates](docs/catalog-updates.md) for recovery limits and portable-page behavior.

The launcher reuses the repository's `.venv` when available. On the first run it creates that environment with Python 3.12 or newer and installs the pinned dependencies in `requirements.txt`; dependency installation needs internet access. It tries the Python launcher (`py -3.12`, then `py -3` for a newer version), then Python on PATH, then the Codex bundled Python runtime under your user profile. Microsoft Store `WindowsApps` aliases are skipped. If Python is missing, install it from [python.org](https://www.python.org/downloads/windows/) with the Python launcher or PATH option enabled, then retry. An error leaves the launcher window open with the reason.

To validate a build without opening a browser, run from PowerShell:

```powershell
.\scripts\open-local.ps1 -NoBrowser
```

## One working copy

Workbook creature imports are staging material: `python scripts/import_monsters.py "path/to/dnd spreadsheet.xlsx"` writes `monster-import/workbook/monsters.yaml` and `summon-references.json` for review. Place a creature in its canonical monster-family file and reference it from the spell through `summon_links`. Importing does not update the published YAML by default.

On this machine, **Documents\Vara-DnD** is the canonical Git repository. The Codex app folder **Documents\ChatGPT\Vara DnD** is a Windows directory junction pointing to that same repository. Editing either path edits the same files. The junction is a machine-local arrangement; Git does not store it, and another computer only needs an ordinary clone.

The tracked sources are `data/` for the rules, `web/` for the interface, and `odnd/` for the Python build and character calculations. Generated `site/`, local `.venv/`, and Python caches are ignored by Git. Edit the sources rather than `site/`, because rebuilding replaces the generated pages and data. Character saves live in the browser, outside this repository.

## Repository folders

| Folder or file | Purpose |
| --- | --- |
| `data/` | Editable game rules and their local stat effects. |
| `web/` | Compendium, character sheet and browser interface. |
| `odnd/catalog/` | YAML compilation, shared rule definitions and content links. |
| `odnd/character/` | Character calculations, choices, training, actions and class mechanics. |
| `odnd/sources/` | Readers for class, race, background, feat, spell and item YAML formats. |
| `odnd/monsters/` | Creature names, themes, source evidence and provenance. |
| `odnd/reviews/` | Elf, hex and geomancy review metadata and retired-page redirects. |
| `odnd/build.py` | Static-site build, run with `python -m odnd.build` from the repository root. |
| `scripts/` | Windows opening helper, creature importers and other command-line tools. |
| `scripts/excel/` | Standalone Excel workbook scripts; the former `testest` is `material-traceability.ts`. |
| `docs/` | Authoring and technical guides, including [source coverage](docs/coverage.md). |
| `reference/` | Original evidence, imports and backups outside the published site. |
| `tests/` | Python and browser regression checks. |

The launchers, README, patch notes, AI instructions, AI findings, minor-change notes and data-change report stay at the root for easy access. The Python package runs directly from this checkout; no package installation step is needed.

## How rules reach the pages

1. **YAML:** `data/` holds the authoritative rule text, tables, ordinary stat fields and canonical creature families.
2. **Compiler:** `odnd/catalog/compiler.py` validates and combines the collections. `odnd/character/character_rules.py` derives builder metadata from that same catalog; `odnd/character/character_automation.py` and `odnd/character/class_mechanics.py` validate declarations and resolve their source entries, choices and tables.
3. **Build:** `odnd/build.py` writes `site/data/catalog-manifest.json`, a versioned JSON file for each section, and a separate builder metadata JSON file. Styles, scripts, and JSON payloads have content hashes in their filenames.
4. **Reader and builder:** the hosted reader requests a section when it is needed; **Search all rules** loads the full catalog. The character sheet loads its builder metadata separately. Direct disk use of the root pages loads the generated portable catalog script, which supplies the same catalog and metadata. The optional standalone pages embed the catalog, metadata, styles, and scripts.

Both outputs use the same rule definitions. The JSON and HTML are generated views of YAML.

## Use and back up characters

The main sheet groups health and Block separately, with prominent current/max HP and compact secondary pools. Desktop puts ability scores in a side column; phones place attacks after health and defence and keep bottom tabs in reach. Base scores, training, pool maximums and recovery controls expand when needed. Gear is grouped into compact equipment rows; search your pack and expand an item to adjust quantity, equipment or attunement.

Open **More**, then **New character**, to create a separate draft. The flow shows the stages relevant to that character:

1. **Ancestry:** identity, level, ancestry and background.
2. **Class:** starting class, multiclass levels, level order and each class's available archetypes.
3. **Abilities:** base scores and ancestry allocations.
4. **Features:** a compact list of required choices, one selection panel and one rule preview. Passive rules are in a folded reference section.
5. **Spells:** eligible class spells and cantrips, searchable cards, level filters, a rules preview, selected-spell chips and preparation controls.
6. **Feats:** eligible feat and ability-improvement choices, including Human's level-one bonus feat. Full feat browsing remains in the compendium.
7. **Equipment:** find, preview and equip gear.
8. **Review:** check the resulting character and save. Spell and feat stages are omitted when there are no relevant grants.

Feats and some ancestry traits open **Finish this feat** / **Feature choices** after selection. Choose their actual targets, ability bonuses, training and spell grants. Review links unfinished details back to their task and selected option. Task navigation shows required follow-ups beside completed parent picks, and **Next unfinished choice** includes those details. You can still save an unfinished character and return later. Extra feature picks return to the relevant feature list; extra spell-list upgrades appear under **Spells → Cantrip & hex upgrades**. Level grants and extra grants share the same upgrade pool and repeat limits. The sheet shows selected and automatic improvements beside the spell, and keeps named spell grants separate from the class learning allowance. See [the complete feat and progression audit](docs/character-feat-support.md) for supported effects and manual rule handling.

Occultist **Mark & Reward** is a paired choice. Select both, then complete the reward's resistance, damage-type, expertise or restricted-feat choices. A saved damage type is permanent. GM-dependent skill marks have explicit classification controls; the unresolved healing-mark wording remains a table rule.

The Equipment stage has **Catalog** and **Your equipment** views, each with a compact list and one detail pane. Search and category filters keep the catalog manageable. Select an owned row to change equipment, attunement, quantity, grip or training without expanding every item.

Use **Add and equip** to wear an armor or wield a shield immediately, or **Add to pack** to carry it. The Equipment stage shows live AC, speed and Block values. Expand **AC calculation & armor properties**, or **Armor & AC breakdown** on the saved sheet, to see the actual armor, Dexterity contribution, Bulk/Strength penalty, enchantments and active bonuses. Fixed armor-dependent class, ancestry and feat bonuses follow equip/unequip changes. Armor does not refill spent Block when equipped; use Start combat or the appropriate rest. Shield actions show their costs and durations; resistance still uses the damage controls when it applies.

The builder works on a separate draft. **Cancel** discards its changes; nothing is applied to the saved character before **Save character**. Reopen **Edit build** to change choices or raise the level and select newly available features. Existing manual characters remain manual until you open **Build character** and save its changes. Fighter's fighting skills include two starting picks, one per later level and the class improvement bonuses. Tree upgrades unlock after their prerequisite is selected. Other recurring class choices and supported extra archetype grants expand the earlier picker. Existing choices retain their saved identities; lowering a level temporarily deactivates later selections, and restoring it makes them available again.

Interrupted builder drafts are kept separately on this device. After a reload, choose **Resume**, **Discard** or **Later**; you can also open **More → Interrupted drafts**. Resume opens a recovered copy, so an existing saved character is not overwritten. Saving that copy or cancelling clears its recovery snapshot. Recovery keeps up to eight drafts, with 512 KiB per snapshot and 2 MiB total; it never evicts another draft automatically. If storage is unavailable or full, keep the editor open until you save or export your work.

Use the character picker to keep multiple characters. Saved-sheet edits autosave in the current browser on the current device. Storage depends on the page location and browser profile: a hosted page, a local file, a moved file, or another device may have separate saves. There is no account or automatic cross-device sync. Clearing browser data can remove saves.

Open **More** for **Save backup** and **Load backup**. Save backup downloads the selected character as JSON; keep backups outside the repository. Load backup moves a character between page locations, browsers, or devices, including an optional move to a standalone copy. The launcher keeps the existing `site/character.html` location, so this update does not require moving local saves. Backups include a format version and rules fingerprint. Invalid or unsupported backups leave the current character intact; a different rules fingerprint prompts a rules review. If the browser cannot save, keep the page open and use Save backup to preserve your work.

Builder-enabled characters automatically apply supported fixed passive modifiers from their race, class and selected features. Equipped armor and shields calculate AC, movement and Block values; equipped weapons supply attacks from the character's abilities, training and weapon properties. Base scores and manual extra bonuses remain editable, and manual attacks can accompany generated attacks. Conditional abilities, active powers, additional spell costs and effects, unresolved rules and nested upgrades with unimplemented prerequisites remain readable rules to apply manually.

The **Spells** tab initializes class casting resources from the class rules. Wizard, Sorcerer and Druid use their distinct printed slot tables; Occultist uses a shared pool whose slots have one casting level. Cleric tracks each full slot's remaining spell levels separately. Set **Maximum full-slot level** from your table's ruling before using Cleric slots: the imported source supplies slot counts but does not specify that maximum. Bard casting spends existing rest dice, and Sorcerer gains Metamagic points from level 4.

Class capacities update with level and supported feature choices while preserving spent uses. Reviewed fixed bonuses, including the Occultist slot reward, Court mage, Oathspeaker and Wildmage slot increases, apply automatically. Separate archetype casting systems, such as Graymage, Evoker and arcane focus pools, still need manual trackers. The builder limits base class spell selections to its list, learning level and allowance. Bard's learning cap is half Bard level rounded up; its casting cap is half total character level rounded up. Wizard's class-granted spellbook count is not a maximum on copied spells; use extra selections on the Spells page for copied or feature-granted spells. Wizard preparation is selectable, with its missing numeric preparation count left for an author ruling.

Multiclass builds record the class taken at each character level. Features, archetypes and spell learning use that class's levels; HP uses its hit die. Standard secondary classes grant reduced starting proficiencies and no new saving throws. Rest dice retain separate class die sizes and counters, including bonuses from the selected features. See [multiclass rules and current boundaries](docs/character-multiclass.md).

On the main sheet, **Spell actions** shows simple readied attack spells. **Quick action on main sheet** pins or hides other known spells. Choose **Casting level / resource**, then **Cast spell** to spend that resource. Standard slots spend one slot of the selected level; Occultist casts at its shared pool level; Cleric reduces the selected full slot by the chosen level; Bard spends that many rest dice. Cantrips use no slot. Simple spell attacks roll an attack check; resolve damage, saves, components, extra costs, cooldowns and scaling using the full spell rules. The Spells page provides the same casting controls for utility and complex spells. Manual slots and custom spells remain available.

See [Patch notes](PATCH_NOTES.md) for the change history. The build publishes the same notes at `patch-notes.html`, linked from both pages. Add new dated entries to the top of that file as changes are made, and append unresolved source-rule questions to `ai_data_design_points_of_interest.md`.

Existing characters with manual spell slots or custom resources keep those trackers until you choose **Use class slots**. Activation carries over spending from unambiguous matching slot rows and retains the manual trackers separately. Cleric's aggregate rows and unmatched custom resources require a manual review of spent uses. **Use manual trackers** switches automatic class tracking off without deleting its spending history.

Recovery follows each source. A long rest restores Occultist slots, Cleric full slots and Sorcerer Metamagic points. The imported Wizard, Sorcerer and Druid rules do not state a general long-rest slot reset, so their slot recovery remains manual. Use **Restore 1** only when the relevant recovery rule allows it; distributed Druid recovery, Wizard Arcane recovery and rolled Metamagic recovery still need the player to resolve the rule shown under **Spell recovery rules**.

Rest-dice maximum defaults to one die per character level plus active ancestry, background, class, feature and feat modifiers. The sheet shows each contribution. Changing a maximum keeps remaining dice; creating a new character fills its starting pool. Table adjustments and a manual base override are available under Rest dice. Source-defined sacrifice or benefit choices are recorded in the selected feat's details. Oaths of might checks the chosen oath and a Broken oath condition; temporary night-only dice remain separate from the permanent maximum.

Death saves use clickable success and failure dots. Clicking a dot sets that track to its count; clicking the highest filled dot again removes one mark. The number of dots follows active death-save-slot modifiers.

Automatic HP starts with the maximum class hit die plus the Constitution modifier and other applicable modifiers at level 1. Later levels add a recorded hit-die roll or the fixed average, plus the Constitution modifier and applicable modifiers. Missing recorded rolls use the average with a warning. **Manual HP** remains available. Changes to maximum health preserve existing wounds rather than healing the character.

Automatic damage passes through **Arcane Health → Temp HP → HP**; manual pool targeting is also available. Healing uses the selected pool and applies the Diseased healing reduction. Spending Block uses Temp Block first. Combat start raises remaining Block to the armor, shield and supported feature floor; rest restores Block and applies the established Fatigue recovery. Unspecified HP recovery during rest, generic rest-dice recovery, ability costs and expiring effects still need the player to apply the relevant rule.

## Use the compendium

The compendium index groups sections by use. Choose a section or use **Search all rules** to find a name or phrase. The class overview links each base class and expands its archetypes. Races start as an expandable list for comparison; races, feats and backgrounds can switch between **Pages** and **Expandable list**. Entry pages offer **Previous** and **Next** within their own group and item category.

Use **Results per page** to show 24, 50, 100 or **All** matches in paginated lists and global search. Bookmarks retain the selected list size along with filters and sorting.

Items are organized into Weapons, Armor & shields, Items, Consumables, Materials, and Special plants & fungi. The Weapons view can expand training type, melee/ranged use, and weapon family, or switch to ordinary pages. These are display categories; source groups and saved item references stay unchanged.

The reader's spell filter offers four classes of magic: Arcane, Oath, Occult and Mystic, each including spells and cantrips. Select level 0 for cantrips. Hexes and magic references remain accessible through separate links. Default reader order is class of magic, numeric level, then name; explicit level and alphabetical orders remain available. The sheet's spell picker and saved spell list retain numeric level order, and saved spells can be filtered by level. Named catalogs, feature choices and upgrade lists use alphabetical order within their groups. Subclasses sort by level, then A–Z within each level. Feature progression stays in level order; monsters default to Challenge order. Search defaults to relevance. Display changes preserve preparations and rule links.

Open a result to read its stats and expand the features you need. The address of an entry can be bookmarked. The monster manual starts with creature families, with compact parchment statblocks and expandable rows. Combine family, creature type, exact or ranged CR, optional encounter theme and text filters; unknown CR stays separate from CR 0. Add, edit or duplicate statblocks in the reader, then export their complete owning family file. Spell-specific statblocks also live in their monster-family file; spells and reviews link through `summon_links`. Original and reconstructed numerical evidence stays in collapsed source notes. See [monster editing](docs/monsters.md).

**Monster manual → Many Dudes — Dwarf builder** opens the dwarf NPC prototype. Choose training, job, gear and ancestry traits, inspect the live sheet and provisional CR range, then save a personal creature or export its resolved YAML. [Builder guide and research](docs/many-dudes.md).

## Rules sources

The YAML is the sole rules source used by the site. The original Git rules take precedence wherever they define the same item, spell, class feature, or condition as the Google Sites draft. A distinct feature can modify a general rule when its text specifies how. Imported references use the current names and mechanics. Entries identify unresolved source gaps where a cost, effect, or other ruling still needs an author decision.

The workbook review adds 20 creature reference drafts and links 11 existing spells to them through 15 summon references. Workbook variants do not replace current spell mechanics or statistics. Existing backgrounds were reconciled without overwriting their YAML definitions. That workbook import did not change cantrips.

See [the coverage comparison](docs/coverage.md) for counts and source reconciliation, [rules review decisions](docs/rules-review.md) for unresolved mechanics and balance topics, and [the workbook source review](docs/workbook-source-review.md) for import provenance and variant differences. The original sources are [varisvconsulting/open-dnd at 6a4053a](https://github.com/varisvconsulting/open-dnd/tree/6a4053a7c6bbff82cce60334cab715f8b092682f/data) and the [D&D 5e+ draft](https://sites.google.com/view/dnd5plus/home).

The normal Arcane, Oath, Occult and Mystic lists and character spell picker include author-approved review spells and the imported workbook spells. **Pending reviews** is the single review page, linked from both Spells and the Monster manual. It brings together elf proposals, hex spell drafts, hex-dependent abilities, geomancy proposals, spreadsheet comparisons, incomplete sources and rule questions. It opens with all current reviews; kind, group and status filters are optional. Both former elf reference URLs redirect there. Their original extraction documents remain under `docs/`, outside the published site.

The two geomancy entries are a new Bloomguard draft with provisional Mystic 5 classification, and Geochemical Golem, restored for V.'s renewed full review. Across the original 156 geomancy review entries, 35 are approved, 117 rejected, two resolved duplicates and two pending. Everything in that original batch still lacking a current author review was rejected. Historical comments, prior spell text and complete outcome history are preserved outside the active catalog. Current verdicts, proposed wording, creature blocks and recovered source references live with the pending spell in its `data/geomancy-review/source-*.yaml` file. See [spell review and editing](docs/geomancy-spell-review.md).

The November 30 author update (`995991b`) adds **Mystic seal** and **Soul strike**, renames **Call of the banshee** to **Banshee visage** with action casting and revised sonic effects, and removes duplicated statblocks from **Animate skull** and **Create skeleton** while retaining their canonical monster links. The 35 approvals and two-entry pending queue are unchanged.

For the restored golem review, open **Magic & equipment > Pending reviews** and search **Geochemical Golem** or its **Alchemical Golem** alias. The **Geochemical Golem builder** opens the existing clickable infusion picker: select up to four of the twelve materials to see the live cost, selected properties, AC and melee previews. It uses the same converted creature builder as the Monster manual. Expand **Original rules and full material reference** below it for the original spell, mixing rules and all twelve effects, prices and appearance descriptions; original creature statistics are on the linked monster from PDF pages 61-62. Those legacy rules remain distinct from the converted builder; the original minimum-cost and material-price ambiguity is still for V. to resolve. The entry remains pending and is not added to normal spell lists.

## Edit and rebuild

| Content | Files under `data/` |
| --- | --- |
| Base classes | `classes/<class>/base.yaml` |
| Subclasses and their additional options | `classes/<class>/<subclass>.yaml` |
| Spells and hexes | `spells/arcane_cantrips.yaml`, `spells/geomancy-approved.yaml`, `draft-spells/` |
| Weapons, properties, and maneuver notation | `weapons.yaml` |
| Races, feats, and conditions | `races.yml`, `feats.yaml`, `conditions.yaml` |
| Backgrounds, equipment, additional feats and conditions, core rules | `draft-reference/` |
| Spell-specific summoned creatures | `monsters/<family>.yaml`; spells reference them through `summon_links` |
| Creature families and their current statblocks | `monsters/<family>.yaml`, such as `orcs.yaml`, `gnolls.yaml`, `goblins.yaml` and `dragons.yaml` |
| Pending spell sources, current review decisions, proposed conversions and recovered references | `geomancy-review/` |
| Prototype maneuver design | `maneuver-notes.yaml` |

Start with [the class-folder guide](data/classes/README.md) or [creature source organization](docs/monster-organization.md). A subclass's existing class-specific group links it to its base class; no file include or registration is needed. A creature has one active definition in its family file; spells and pending reviews use `summon_links`. Original monster imports are reference material under `reference/monsters/`, outside the published rules. Import commands stage proposed data for review.

All compendium content uses ordinary [source collections](docs/source-collections.md). A file can contain one collection or a list of related collections. New class, subclass and creature files need no loader registration. Keep creature themes and [feat requirements](docs/character-prerequisites.md) beside their own rules.

## Campaign magic items

**Magic items** is a separate collection containing all 300 items from the campaign workbook plus later source additions. Browse seven reviewed categories: weapons/ammunition, armor/shields, wearables/jewelry, staves/wands/rods, scrolls, potions/consumables, and miscellaneous. Combine category, rarity, item type, and text filters, including category-word searches. The character sheet's equipment picker offers the same magic categories. The displayed description contains the converted rules; original 5e text, source cells and conversion notes remain separate comparisons. Open an item and expand **Edit this item** to adjust its category or rules.

The [document and character-sheet additions](docs/document-sheet-additions.md) describe the December source batch, generic creature roles, crafted equipment and renamed functional drinks.

The six editable rarity files, original workbook, source snapshot, and shared conversion conventions are tracked under `data/magic-items/`. Page edits save in the current browser. Open **Item tools** for backup import/export. Within an item's editor, **Source tools** contains **Export source file** for replacing that item's complete source collection and committing the edited rules. Rebuild after changing a source file. See [magic item conversion and editing](docs/magic-items.md) for the workflow and automation limits.

The Windows launcher handles rebuilding. For a manual build with Python 3.12 or newer, run from the repository root:

```sh
python -m pip install -r requirements.txt
python -m odnd.build
```

Refresh the open pages after rebuilding. To add an entry collection, put a `.yaml` or `.yml` file under `data/` with a `section` key and an `entries` list. Each entry needs a `name` and can have a `group`, stats and rule text. Use `sections` with `heading` and `body` for long entries. A table uses `columns` and `rows`. The valid section keys are listed in `odnd/catalog/compiler.py`. Keep an entry's optional client fields with its rules, and use `summon_links` for spell creature references. Build directly after editing; pre-version-1 references may change when content is renamed or reorganized.

Builds generate and validate a sibling staging directory before replacing `site/`. A publication journal lets the next build recover an interrupted replacement. Existing extra files and preview pages are preserved. Windows replacement uses two directory renames with a brief interval between them; it does not change the character page's saved-data location.

To inspect obsolete generated assets, run `python -m odnd.clean_site`. This defaults to a dry run and a seven-day grace period. Review its output, then use `python -m odnd.clean_site --apply` to remove those assets. Cleanup retains HTML, extra files, current references and dependencies used by nested preview pages. It refuses source directories, linked output trees and an unfinished publication journal. See [performance measurements](docs/performance/README.md) for optional payload and rendering reports.

## Update and contribute with Git

Open PowerShell in the canonical folder:

```powershell
Set-Location "$env:USERPROFILE\Documents\Vara-DnD"
git status
git branch --show-current
git pull --ff-only
```

Commit or stash unfinished work before pulling or changing branches. `git pull --ff-only` updates the current branch; it does not switch branches. The character sheet was merged in PR #2 at `d7090bc`, character automation in PR #3 at `f7869b2`, the compendium data and monster foundation in PR #4 at `419fc5b`, the character presentation update in PR #5 at `57f4d99`, and casting resources and ordering in PR #6 at `5002bf2`.

For an ordinary rules/content change, create a branch, edit the owning `data/` files, rebuild and validate the current publication:

```powershell
git switch -c codex/my-rule-change
.\scripts\open-local.ps1 -NoBrowser
.\.venv\Scripts\python.exe -m odnd.check_site
git diff --check
git diff
```

Changes to the engine, interface, compiler or tests also need the full regression checks. These use separate stable engine inputs so correct live-content edits do not rewrite their examples:

```powershell
.\.venv\Scripts\python.exe -m tests.build_browser_fixture
.\.venv\Scripts\python.exe -m unittest discover -s tests
node --test tests/*.test.cjs
```

The JavaScript checks use Node 24. Build the actual site and prepare the separate engine test inputs before running them. Mechanics and named rendering examples use frozen test-owned YAML compiled by the current engine; live integration checks read the actual built catalog and independently compare it with the current YAML. See [test input policy](tests/fixtures/README.md). Valid changes to names, rules, options, bonuses and collection membership do not require editing these examples. Broken YAML, unsupported declarations and dangling references still fail.

Use controlled catalogs for picker ordering, filtering, pagination and calculation tests. Keep fixed expected results against those fixtures; do not make a test silently skip when live content is absent. Live-catalog checks must derive membership from current source declarations and allow additions, removals and renames. Do not copy deleted abilities back into `data/` or refresh the fixed corpus merely to make author edits pass. Documentation counts describe the current snapshot and are not a test contract.

Synthetic rule tests also isolate their configuration with `FixtureTestCase` and `compile_fixture_data`. Browser behavior checks find named choices by identity and read selectable page sizes from the controls. Simple creature render checks share a browser-element fixture so those mocks stay consistent. Keep explicit numerical answers for controlled calculation examples; the [fixture policy](tests/fixtures/README.md) explains these boundaries.

Add the specific source files you changed with `git add`, commit them with `git commit -m "Describe the change"`, and publish your branch with `git push -u origin HEAD`. Open a pull request for review. Generated `site/` and character backups do not belong in commits.

## GitHub Pages

The phone addresses are [the character sheet on GitHub Pages](https://papuciitis.github.io/ODnD/character.html) and the [compendium alongside it](https://papuciitis.github.io/ODnD/). Pages updates after changes reach `main` and its deployment succeeds. Publishing a feature branch alone does not update the hosted page.

Select **GitHub Actions** under the repository's Pages settings. **Build and deploy rules** installs Python 3.12, runs the small publication-validator tests, builds the current site once and validates its data, links and assets. A successful run uploads a downloadable **vara-dnd-site** artifact containing the root pages, generated data and assets, and optional standalone copies. Extract the whole artifact and open `character.html` or `index.html` for direct disk use. Alternatively, the two pages in `offline/` can be used on their own. Keep the root pages, `assets/`, and `data/` together for either direct disk use or HTTP hosting. Pages deployment is limited to `main`; pull requests are validated without deployment.

**Engine and browser regressions** runs the full Python and Node 24 suites independently for implementation changes. Ordinary content YAML edits use the fast publication workflow; shared `data/rules-config.yaml` changes also run regressions. Pages does not wait for that separate full-suite result. See [deployment checks](docs/deployment.md) for workflow triggers and verification details.
