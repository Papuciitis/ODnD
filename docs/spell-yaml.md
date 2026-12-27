# Editing spells

Find the spell in `data/spells/` or `data/draft-spells/`. Edit its rules and upgrades there; edit any creature profile in its family file under `data/monsters/`, then rebuild. A new spell needs an entry in an existing collection or a new file with the same `section` and `entries` wrapper. No code change or registration step is needed for these supported fields.

The added Excel entries live in `data/spells/workbook-*.yaml`, grouped by tradition and, for Oath, level range. They are normal spell-list entries. Edit their rules directly in those YAML files. `source_workbook` records the original file, sheet and row for comparison; it does not supply or override their current rules. The original workbook remains under `reference/spells/workbook/`, outside the site. Missing source effects and the copied Jackal TODO are marked with `draft_note` rather than invented rules.

A workbook spell with a nonempty `draft_note` also appears in Pending reviews with that note shown openly. Missing effects use the missing-source status; copied placeholders retain their existing possible-counterpart review. Complete the source rules in the owning YAML and clear the draft note when resolved. An independent version comparison can remain pending afterward. No duplicate review file is needed.

This is an illustrative entry, not an added game rule:

```yaml
section: spells
entries:
  - name: Example spell
    id: arcane_example_spell
    group: arcane
    lvl: 0
    types: [Evocation, Cantrip]
    casting: Action
    components: Verbal, somatic
    duration: Instantaneous
    range: 30 feet
    effect: Put the full printed spell rule here.
    upgrades:
      meta:
        name: Upgrades
        id: upgrades
        desc: At 2nd, 5th, 8th, and 11th level, choose one upgrade.
      items:
        - name: First improvement
          id: improvement
          desc: Put this improvement's complete rule here.
          type: multi-2
```

`group` is `arcane`, `mystic`, `oath` or `occult`; `lvl` is the printed spell level, with zero for cantrips. The browser derives its cantrip/spell shelves from these fields. `types` contains the spell's actual schools and other printed tags. The global minor/major/greater hex system is retired: its former source entries are review-only cards, not a fifth spell tradition. Shadow's named hex-casting technique instead learns ordinary cantrips; see [editing Shadow](shadow-authoring.md).

Leave fields absent when the rule does not supply them. Optional `area`, `higher_levels`, costs, notes and other existing spell fields stay beside `effect`. Spell-slot improvements belong in `higher_levels`; existing Call order retains its equivalent prose-only upgrades section. Keep the actual timing and range wording.

## Upgrades

`upgrades` works on cantrips and leveled spells. Keep the spell's actual `lvl`; an upgrade list does not make it a cantrip. `meta.name` is the heading, and `meta.desc` is the introduction. Keep character-level instructions and automatic improvements there. Character-level pick schedules are derived from that introduction, so retain its complete wording when editing. An automatic improvement section can have `items: []`. Spell-slot improvements stay in `higher_levels`.

An upgrade can be chosen once by default, so its rule need not repeat “cannot be taken more than once.” State repeat permission or a cap when it applies. If a list explicitly makes repetition its default, retain that instruction and give each affected item's `type` the matching repeat permission.

Component headers should include requirements already stated by the spell, including a focus, held weapon, blood or consumed material. Keep requirements specific to a mode or upgrade qualified as such. Do not turn another version's material into a new cost, or invent an item, price or consumption rule to fill an unexplained “special” field. Missing source requirements stay in Pending reviews.

When a spell's effect explicitly gives its casting time, range, duration or cost, keep the corresponding header consistent with that prose. An unclear alternate mode or copied component list needs a review question. Capitalize named bullet labels and wrap just the label in `<b>...</b>`; ordinary `name` fields are already headings and need no markup. Write the GM parenthetical as `(Subject to the GM.)`.

Explicit character-level lists support both ordinal and plain numbers with `level` or `lvl`. A printed instruction to pick one upgrade when learning the spell grants one choice while that spell is known, including when learned at a later level. This does not grant another pick at each later level. Creature-specific choice menus, such as the eidolon's forms and later improvements, retain their printed granting rules in the spell. Lesser Eidolon also has a checkbox preview on its canonical creature card; those choices do not change the caster's statistics.

For upgrades unlocked by a skill bonus, add `meta.unlock` beside the printed introduction. Seanse of prayer uses its original rule:

```yaml
    upgrades:
      meta:
        name: Upgrades
        id: upgrades
        desc: 'Choose an upgrade once you reach a +7, +10, and +13 bonus to religion:'
        unlock:
          skill: Religion
          bonuses: [7, 10, 13]
      items:
        # Keep the spell's existing named upgrade items here.
```

Each threshold grants one choice. Use a configured skill name and an increasing list of distinct bonuses. The client checks the current total skill bonus, including the linked ability, proficiency/expertise and additional bonuses. Saved picks remain available when a threshold becomes active again. Choose these upgrades in **Spells → Spell upgrades** in the builder; the sheet shows selected upgrade rules with the spell.

Each item has a short `name` and its complete `desc`. The picker and sheet show the rule text as well as the title. Choose the item's repeat permission explicitly:

| Type | Meaning |
| --- | --- |
| `solo`, or omitted | Take once. |
| `multi` | Take again whenever another pick is available. |
| `multi-3` | Take at most three times. Replace 3 with the printed cap. |

An optional `prerequisite_set` lists other item IDs that must already be held in this list. All listed prerequisites are required. An optional `exclusivity_set` lists items that prevent taking this particular option. These two items can be added after `improvement` in the example above:

```yaml
        - name: Advanced improvement
          id: advanced
          desc: Full rule, including the requirement and restriction.
          prerequisite_set: [improvement]
          exclusivity_set: [alternative]
        - name: Alternative improvement
          id: alternative
          desc: Full alternative rule, which prevents choosing Advanced improvement afterward.
```

Restrictions apply in the direction written. If A excludes B but B does not exclude A, a player may take A then B; B prevents any further A. To prohibit both acquisition orders, each item must list the other. The client remembers the order of current picks, including extra picks from other features. Removing an earlier prerequisite deactivates dependent picks; after buying it again, reselect those dependent picks.

Keep IDs short and on their own lines. Spell IDs identify entries; list IDs are local to the spell, and item IDs are local to the list. IDs can be omitted and generated during the build. When an item has an explicit ID, use that ID in its local references. A unique item name also works when that target has no explicit ID. There is no separate registry or requirement to preserve old saves.

Supported fixed `effects` can accompany an item, as Ward's death-save bonus does. Complex attacks, transformations and table judgments can remain readable descriptions; writing an upgrade does not require automating all of its consequences. An item without a description is skipped with a source warning. Repair the source rather than relying on an empty option.

## Creatures

Every creature definition belongs in its canonical family file under `data/monsters/`, including creatures used by just one spell. For example, a creature entry in `monsters/constructs.yaml` could contain:

```yaml
- name: Example servant
  ac: '12'
  hp: '2d6 + casting bonus'
  actions:
    - name: Strike
      description: Full attack rule.
```

Reference the creature from the spell through `summon_links`. The short form uses a unique current creature name or ID; the mapping form can retain a label or notes on that particular link:

```yaml
    summon_links:
      - Example servant
      - monster: Another existing creature
        label: Alternative form
        notes: Spell-specific instructions for this creature.
```

Keep the spell's command rules, costs, duration, material choices and higher-level alterations in its effect or other rule fields. Move the creature's base statistics out of those fields. Existing differing spell and converted-reference profiles are clearly labelled together on the canonical creature. A partial source profile may keep missing statistics unspecified; do not invent values to complete a videogame-style block.

Pending spell reviews use the same links. The compiler rejects the retired `summons` property and nested monster mappings in spell links. Unknown, ambiguous and duplicate targets produce source-local errors. No second source definition, registration file or generated-data edit is needed.

V's original annotated [spell example](examples/spell_yaml_examples.yaml) is preserved as a reference. It includes placeholders and an intentionally broken option, so it lives outside published `data/`.

## User-requested source spell drafts

Place new proposals in a file under `data/spell-review/` with `section: geomancy-review` and `review_kind: source-spell` on each entry. A user-requested `review.status: draft` may be prepared before V. comments; leave author-review, verdict and response fields absent until the author supplies them. The exemption applies only to source-spell drafts; existing review workflows retain their author-feedback requirement. A draft does not publish an active spell or grant it to a creature or character.

Each `review.conversion` requires `name`, `magic_class` (Arcane, Mystic, Oath or Occult), string `level` (0–6, or explicitly `Unspecified` for an incomplete pending proposal), `casting`, `components`, `range`, `duration` and `effect`. Include the proposed spell type/school in displayed `design_notes`; the review conversion format has no separate `types` field. Optional `higher_levels` and `upgrades` retain full proposed rules. `upgrades` accepts ordinary prose or the same native `meta`/`items` structure as a normal spell, with names and rule text kept separate. An unspecified review level does not make an incomplete draft a playable spell. Distinguish source mechanics from the proposed conversion, spell out current Block/save/condition and cost procedures, and keep source names in metadata when the draft uses an invented title. See the [Cursecaster draft guide](cursecaster-spells-and-review.md).

## Checkboxes for learned effects

For a spell with a choice of effects, set `effect_choices: true` next to the printed effect. Each top-level bullet starts with a distinct name in `<b>…</b>`. Keep the instructions below that name indented. Ordinary paragraphs before and after the list still apply to the whole spell.

```yaml
effect_choices: true
effect: |-
  Choose one form when you learn the spell.

  * <b>Lantern</b> - Light a point on a wall.
    * The light moves with the wall.
  * <b>Beacon</b> - Mark a doorway.

  Both forms last one minute.
```

The reader provides temporary checkboxes. Characters keep selections on individual spell rows. Creatures use the exact spell name and group under `spell_references`. For example, the Magical Guard starts with Pillar Resonance.

```yaml
spell_references:
- name: Geomancy
  group: Arcane spells
  known_effects: [Pillar Resonance]
```

Use the printed choice names, including capitalization. Update creature references if you rename one. The build rejects duplicate headings and invalid creature selections. Other spells keep their usual lists. Keep selection limits in the spell text. The checkboxes record which effects a character or creature knows. They do not spend a slot or enforce a casting modifier.
