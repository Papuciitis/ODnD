# Hexes, sacrifices and selected targets

These operations extend [character automation](character-automation.md). The supported controls for Hex casting, Mana-refusal, the three Meta-break feats, Great warrior, Offensive magic, Stable magic, Violent magic, Toxomancy and Extra cantrip upgrade are declared beside their owning feat rules. Meta-break targets are optional player records.

## Hex bundles and conditional choices

A `hex` choice declares `tier: minor`, `major` or `greater`. `grantSpell` supplies its casting attribute and resource boundary just as for a spell choice. Hex casting keeps its existing bundle and tier answer keys. Its optional Dexterity/Wisdom choice defaults to Wisdom for old saves; individual costs, cooldowns and components remain governed by each hex.

Select options can have `when` conditions. A tier gate can use:

```yaml
knownCountDifference:
  left: {hexTier: minor}
  right: {hexTier: major}
  minimum: 2
  excludeSource: true
```

Counts use unique known entry IDs after removing the current source's rows. An independently known copy still counts. `countByChoice: {choice: bundle, counts: {minor2: 2, minor-ability: 1}, default: 0}` derives a follow-up count from the active bundle. Missing or unavailable bundles do not grant picks. Referenced choices must be fixed single selections; unknown options and dependency cycles fail compilation.

The legacy gate view is not acquisition-chronological. Mutually dependent imported tier choices can fail to reach a stable result and remain inactive with the existing warning. Their answers remain stored. Do not repair such histories by granting extra hexes automatically.

The shared rule to upgrade known hexes whenever a feat is gained remains manual. Historical saves do not consistently record when spells were learned, and the source does not specify whether a hex learned from that feat receives the same event's upgrade. An automatic future implementation needs explicit event ownership and a policy for unknown histories.

## Historical sacrifice decisions

`knownOnly: true` restricts a spell choice to currently known rows. Sacrificed rows remain eligible as provenance; dropping them from their own picker would make the sacrifice repeatedly activate and deactivate.

Presence conditions use `{choice: sacrificed-upgrades, minimumSelected: 1}`. The string answer `"0"` counts as a valid selection. A historical numeric answer can supply a count:

```yaml
countFrom:
  choice: sacrificed-upgrades
  offset: 1
  minimum: 1
  maximum: 4
```

The reference must identify a fixed, single select field with numeric option IDs. It reads the active recorded answer, never the character's current spell upgrades. Missing answers contribute zero before the offset; declarations separately gate benefits on valid sacrifice answers.

Selected `sacrificedSpells` effects add entry IDs to the existing sacrifice plan. They retain spell rows and learning-budget accounting while blocking casting and upgrade selection. Mana-refusal's benefits and sacrifice effects require its valid cantrip and historical-count answers; the extra rest dice also require an active level-one spell sacrifice. Removing the source deactivates its effects; restoring it reactivates valid saved decisions. Resource spending is preserved, and no irreversible ledger is introduced.

The ally-save reaction and bonus to saves **against spells** remain manual. The latter is not a spell-save DC bonus or a general save bonus.

## Owned targets and modifiers

An `owned-target` choice declares `scope: sources` or `scope: spells`. Its optional `filter` tests native upgrade metadata: `upgradeable-cantrip`, `upgradeable-hex` or `upgradeable-spell`. The last accepts any native progression with selectable options, including leveled spells with authored upgrade lists. Cantrip-only and hex-only filters retain their respective scopes. Filters can be one of these strings or nested nonempty `all`/`any` expressions.

Without a filter, the player can choose an actual owned target in that scope. Eligibility involving damage, duration, concentration, attack rolls, saving throws or rest costs is a player decision. The client does not search the target's prose for those concepts. Great warrior, Stable magic, Violent magic and Offensive magic ask the player to confirm the printed condition for their chosen target before its modifiers apply. Toxomancy can target any known spell or cantrip, including a utility spell; its separate printed prerequisite still applies.

Source targets retain historical feature IDs, selected option IDs, spell entry IDs and `custom:<id>` references. `targetable: false` excludes a source from these pickers without replacing its passive effects or older controls. Custom IDs and literal text are not rewritten as rule aliases.

Use a second owned-target choice with `includeChoices: [spell-target]` to record a confirmation for that exact selected target. Give it a label stating the printed condition, and point the modifier's `targetChoice` at this confirmation. A `when` condition can show the appropriate confirmation for a selected mode. Changing the target or mode deactivates an unrelated confirmation while retaining the stored answer; effects cannot transfer to another target. The lower-level `targetMatches` condition accepts only the native upgrade capabilities above.

`spellModifiers` rows name `targetChoice`, optional `when`, numeric `attack`/`save`, and literal `notes` strings. They apply only to active selected targets. Validated modifier rows travel with the derived specification, including metadata-only class/option definitions. Known-entry count predicates require the full planning context and cannot be used in sheet modifier conditions or feat prerequisites.

Extra cantrip upgrade uses an owned spell target filtered to `upgradeable-cantrip` and an ordinary `grants` row. Fixed hex and mixed grants use the corresponding native-upgrade predicates. An `all` filter needs at least one arm guaranteeing native upgrade eligibility; every `any` arm must guarantee it. Upgrade eligibility excludes sacrificed spells. A picker with no eligible native target does not force an impossible choice.

The field's `count` is the number of spell selections. The grant's `count` is the number of native upgrade picks for each selected spell. Field `repeat: true` allows selecting the same target again; the spell's own option repeat limits still apply. Open-ended Meta-break, More upgrades and all-known-spell alterations use player records.

Casting-attribute choices can combine `includeCastingAbilities`, explicit `includeCombatAbility`, and `fallbackAbilities`. The fallback applies only when the permitted casting-attribute set is empty.

Great warrior records its printed two extra uses at no rest-dice cost after the player confirms that the source deals damage and either costs rest dice or has uses per rest/long rest. Offensive magic keeps its spell-and-cantrip scope and applies the selected +1 attack, save DC or both only to the confirmed target. Stable magic and Violent magic attach their existing literal notes to the confirmed spell; Toxomancy attaches its poison-damage note to the selected spell. Duration units, chance changes, damage rolls, component removal, poison-to-acid conversion and actual use counters remain table-managed where noted.
