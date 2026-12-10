# Editing Fighter skills

Edit `data/classes/fighter/base.yaml`, under **Fighting Skills → skills**. Each skill's printed rule, actual sheet bonuses and child skills live in the same entry. The 10 December tree, including Overcome Fear and Combat Momentum, has 87 skills under Weapon training, Armor training, Survival training and Tactics training. Other classes and subclasses use the same local bonuses with their existing list structures; see [editing class abilities](class-ability-authoring.md).

Overcome Fear is a direct child of Survival training. Its save advantage uses the `against shaken` roll circumstance. While Terrified, add its penalty dice as a bonus to melee and thrown damage at the table; the existing damage roller cannot add conditional dice, and the original d20 penalty still applies.

Combat Momentum is a sibling of Power attack under Weapon training. After moving at least 20 feet on your turn, add 1d6 to weapon damage for the rest of that turn. Movement tracking and the conditional damage die are resolved at the table.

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

`children` are the skills that require this skill. Adding or moving an entry here changes the prerequisites in both the compendium tree and the character builder. Keep crafting/item lists inside their original `rules` block rather than turning them into skills. The otherwise unnamed nested invisible-target benefit now has its own entry under Heightened awareness.

Keep the section name `Fighting Skills`: the existing level grants, feats and subclasses refer to it. Fighter starts with two picks, gains one per further Fighter level, and keeps its additional class-improvement grants. This allowance was confirmed for the remake.

## Ordinary bonuses

An unconditional bonus is a short mapping:

```yaml
- name: Tactical preparation
  rules: |-
    Your rest dice maximum is increased by 1.
  bonuses:
    restDice: 1
```

Current Fighter examples use `armorBulkReduction`, `armorSlowReduction`, `skillBonuses` and `saveBonuses`. Weight shifting reduces Bulk by one; it does not reduce Block. The full supported vocabulary is in [the effect reference](character-automation-reference.md).

Equipment-dependent bonuses use a list of conditions. Current examples use `armor`, `medium-or-heavy-armor`, `armor-at-zero-bulk`, `shield-at-zero-bulk`, `no-weapons-or-shield` and `weapons-or-shield`. Self-defence training has two rows for its two cases. Zero-Bulk conditions check equipment Bulk after flat Bulk reductions. Strength's separate mitigation of the AC penalty does not make equipment Bulk zero. Unsupported fields or conditions produce a build error naming the affected skill.

Weight training uses `armorBulkStrength: 2` to treat the Strength score as two higher for armor's Bulk AC penalty. Extended weight training adds another two. These effects leave the actual ability score, attacks, saves and armor Slow unchanged. Apply the printed carrying-capacity benefit at the table.

## Weapon and roll choices

Weapon training keeps its weapon-group choice and `weaponGroupProficiency` effect in its own `automation`. The selected group's trained attacks gain the proficiency adjustment to hit and to Block DC. It grants no proficiency or damage bonus. Weapon expertise either expands that original choice to two distinct groups or adds `weaponGroupBlockDC` to the group selected for its DC benefit. In DC mode, select your existing Weapon training group. Changing mode removes the former benefit while retaining saved answers.

Sharpshooting uses `rangedBlockDC: 2` for ranged and thrown attacks. High ground and Heightened awareness use the existing [contextual roll rules](character-context-rules.md). The roll dialog asks for relevant elevation, condition or Cartography facts; these bonuses only apply when those facts match.

Custom fitting and Armor specialization modify an individual armor set. Their costs and effects remain printed rules to apply to that item. Do not add a blanket character bonus that would modify every equipped set. Reactions, critical triggers, maneuvers and other rules without a supported declaration likewise retain their complete printed text.

The author removed the arcane ward and Vital strike branches, including both Hex training III entries, on 6 December 2026. The snapshots below preserve that older content as reference evidence. Advanced `automation` controls use the existing [choices and grants fields](character-automation.md). A wholly new kind of automatic mechanic can still require engine support; ordinary supported numeric changes do not require AI or code edits.

## Rebuild and restore

Run `Open-ODnD.cmd` or `python -m odnd.build`, then refresh the page. Check the tree and an affected character. Generated files under `site/` are build output; the class YAML remains the source.

The complete old source is preserved at [reference/classes/fighter-before-local-skills-2026-12-05.yaml](../reference/classes/fighter-before-local-skills-2026-12-05.yaml). Its companion text file records the original commit and SHA-256. It is outside `data/`, is not loaded by the compiler and does not appear on the site.

The immediately preceding `intro`/`skills` layout, before names were separated from rules, is also preserved at [reference/classes/before-local-abilities-2026-12-05/fighter/base.yaml](../reference/classes/before-local-abilities-2026-12-05/fighter/base.yaml). That snapshot's manifest verifies its original bytes.

The source immediately before the remake is [before-remake.yaml](../reference/classes/fighter-remake-2026-12-10/before-remake.yaml). V's complete concept, including the retired tree alongside the preview, is [v-concept.yaml](../reference/classes/fighter-remake-2026-12-10/v-concept.yaml). Their companion manifest records revisions and SHA-256 hashes. These files are outside published data.

To restore a previous source, copy the chosen backup over `data/classes/fighter/base.yaml` and rebuild. This restores only Fighter. Keep a copy of any newer Fighter edits first.
