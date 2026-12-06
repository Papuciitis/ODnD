# Editing Fighter skills

Edit `data/classes/fighter/base.yaml`, under **Fighting skills → skills**. Each skill's printed rule, actual sheet bonuses and child skills live in the same entry. Other classes and subclasses now use the same local bonuses with their existing list structures; see [editing class abilities](class-ability-authoring.md).

```yaml
- name: Armor training
  rules: |-
    Gain a +1 bonus to AC while wearing armor.
  bonuses:
  - when: armor
    ac: 1
  children:
  - name: Heavy armor training
    rules: |-
      Heavy and medium armor provides an additional instance of block at the start of combat.
    bonuses:
    - when: medium-or-heavy-armor
      armorBlock: 1
```

Each skill starts with `name` so an editor can show its name when the entry is collapsed. `rules` contains the complete rule text without repeating the name. Keep paragraphs on separate physical lines inside the literal block. The build adds the name and dash for the reader and character tree. The older combined `Skill name - Full rule` form remains accepted when restoring a backup.

`bonuses` supplies the actual supported automatic effects. To change Armor training from +1 to +2 AC, change its sentence and `ac: 1` to `ac: 2` **in this entry**. The build does not infer a numeric bonus from arbitrary prose. A skill with no bonus declaration remains usable as a printed table rule.

`children` are the skills that require this skill. Adding or moving an entry here changes the prerequisites in both the compendium tree and the character builder. Keep optional crafting/item lists inside their original `rules` block, with one leading space before their bullets, rather than turning them into skills. The existing unusual sublists retain their original interpretation.

## Ordinary bonuses

An unconditional bonus is a short mapping:

```yaml
- name: Tactical preparation
  rules: |-
    Your rest dice maximum is increased by 1.
  bonuses:
    restDice: 1
```

Other existing Fighter examples use `speed`, `armorBulkReduction`, `armorSlowReduction`, `skillBonuses`, `saveBonuses` and `reductions`. Copy an existing matching skill when adding a similar benefit. The full supported vocabulary is in [the effect reference](character-automation-reference.md).

Equipment-dependent bonuses use a list of conditions. Existing examples use `armor`, `medium-or-heavy-armor`, `shield`, `no-weapons-or-shield` and `weapons-or-shield`. Self defense training has two rows for its two cases. Keep the condition and numbers together. Unsupported fields or conditions produce a build error naming the affected skill.

The two Hex training III entries retain their existing advanced `automation` controls directly beside their own rules. Their position distinguishes them; there is no separate occurrence selector for an author to maintain. Those controls use the existing [choices and grants fields](character-automation.md). A wholly new kind of automatic mechanic can still require engine support; ordinary supported numeric changes do not require AI or code edits.

## Rebuild and restore

Run `Open-ODnD.cmd` or `python -m odnd.build`, then refresh the page. Check the tree and an affected character. Generated files under `site/` are build output; the class YAML remains the source.

The complete old source is preserved at [reference/classes/fighter-before-local-skills-2026-12-05.yaml](../reference/classes/fighter-before-local-skills-2026-12-05.yaml). Its companion text file records the original commit and SHA-256. It is outside `data/`, is not loaded by the compiler and does not appear on the site.

The immediately preceding `intro`/`skills` layout, before names were separated from rules, is also preserved at [reference/classes/before-local-abilities-2026-12-05/fighter/base.yaml](../reference/classes/before-local-abilities-2026-12-05/fighter/base.yaml). That snapshot's manifest verifies its original bytes.

To restore the previous authoring layout, copy that backup over `data/classes/fighter/base.yaml` and rebuild. This restores only Fighter; other files are unaffected. Keep a copy of any newer Fighter edits first.
