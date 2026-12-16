# Hex spell review

Open **Magic & equipment → Pending reviews**. The same page contains the 110 elf proposals, all 31 provisional hex spell conversions, 97 hex-dependent abilities and two remaining geomancy spells. It opens with all reviews. Optionally filter by **Spell drafts** or **Ability reviews**, then choose a group such as **Hex spell drafts** or **Hex-dependent abilities**. The latter need a keep, rewrite, replace or delete decision.

Every hex has a proposed spell name, tradition, level, casting time, components, range, duration, effect and appropriate slot scaling or cantrip upgrades. Drafting notes explain changes from the original, including costs, cooldown removal and balance restrictions. These are proposals, not V.'s approvals. The complete original hex and all its upgrades are retained in a collapsed comparison beneath each proposal.

No proposal joins the character spell picker or ordinary spell lists. The original hex system and its existing character behavior remain available while the replacement rules are reviewed. Retiring active hexes, changing their consumers and approving spells are later decisions.

## Affected abilities

The build currently derives **97 dependency reviews** from **34 source entries**. These include base classes and subclasses, Hex casting, Elf's Outcast house descendant, Gnome's Magical gift, Shadowling's Hex experiment survivor, the Omen Elf Hexer's current abilities, and the shared hex casting/feat-upgrade rule. There are no current background rules that use hexes.

Named choices are separated where practical; each includes its granting feature's introduction and a complete-feature comparison when needed. Indirect feature grants, such as Hexer's Extra trait, remain visible. Class progression tables that grant an affected feature are included with their level context.

Source entries show **★ Hex review** with links for each affected ability. Every review links back to its original owner and displays its exact current rules. These abilities remain in their normal locations. The review asks which grants, tier prerequisites, upgrades, resources, costs, sacrifice benefits and action interactions should survive.

The inventory scans current `.yaml` and `.yml` rules. Technical automation labels, historical source notes and interface instructions are excluded. Arcane hex and Evil hex are existing ordinary curse spells, not members of the separate minor/major/greater hex system. Hex Dagger is a weapon name. Occultist's Hex casting only downcasts spells; Spellblade's hex maneuver is an example label; Shadow's Personal hex grants only a cantrip. The Warmage amulet and Charmwright chime explicitly exclude player hex use. None of those names/exclusions is treated as a dependency.

## Authoring

Edit each hex's `spell_review` mapping in `data/draft-spells/hex-magic.yaml`. Its `conversion`, `decision` and `questions` stay beside the original rules. `odnd/reviews/hex_review.py` validates these proposed spell fields and derives review cards without adding normal spells or fabricating author verdicts.

Dependency cards are generated from their owning abilities on each build; they are not second maintained rule definitions. Edit the original ability when implementing a reviewed decision, then rebuild. A changed ability that no longer depends on hexes leaves the generated inventory automatically. For a decision to retain a dependency temporarily, keep its existing rules and track the decision with the author until the active migration is requested.

## Open mechanical questions

Each draft has specific questions. The main source gaps are the impossible Paralysis cooldown (`1d12 >101`), conflicting casting times on Decoy/Savat/Ward, Doom's minute/hour discrepancy and surface/creature targeting, Syndr's 10/15-foot cone, and the missing lifetimes/targets on runes. Decoy lacks base HP and a defined action/resource budget; Savat does not define the lifetime or units for arbitrary range/area/duration dice. Lifesight's permanent HP and permanent darkvision purchases are offered for feature review rather than automatically carried into a repeatable spell.

Original text remains unchanged. Proposed fixes are labelled and must be accepted or replaced before promotion.
