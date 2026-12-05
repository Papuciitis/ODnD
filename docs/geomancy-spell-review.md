# Pending reviews

The shared **Pending reviews** page contains the [110 elf ability proposals](../data/ability-review/elves.yaml), [31 hex spell drafts and 97 affected abilities](hex-spell-review.md). The geomancy portion still has two entries for V.'s attention: **Bloomguard**, now a new provisional Mystic 5 draft, and **Geochemical Golem**, restored for renewed review with its interactive material-infusion builder and complete original reference. **Alchemical Golem** is a search alias for that same pending entry. Approved spells are ordinary spell data. Rejected and resolved geomancy sources no longer appear in the review queue.

The approved and rejected Geomancy outcomes follow author commit `9f07ce5`. Its latest `review` comments, including comments inside `conversion` and the `revirew` typo on Dunedash, take precedence over older `final-answer` comments, AI statuses and proposal notes. A comment is interpreted by its text; its presence alone is not approval. The November 30 cleanup in author commit `995991b` removes the remaining annotated source copies without changing those outcomes. V.'s subsequent November 30 request, relayed by Nauris, restores the Golem's clickable builder and full original reference for review; the earlier instruction to leave that project until last remains a historical project note rather than the current review request.

## Current state

| Outcome across the original inventory | Entries |
| --- | ---: |
| Approved and incorporated into normal spells | 35 |
| Rejected and removed from review | 117 |
| Resolved by an approved spell | 2 |
| Still pending | 2 |
| Total original sources | 156 |

The latest pass resolved the previous 49-entry queue with eleven approvals, 36 rejections and two entries retained for review. Of those 36 rejections, seven have explicit new rejection comments, thirteen decision records have no current author review, and sixteen original entries never received a review. The current instruction rejects everything still lacking review, so there is no unreviewed or missing-description queue. This includes the index-only **Earth's Guidance** and **Stone's Embrace**. **Temblor** now has an explicit rejection.

## Approved spells

The Spells section contains 477 catalog entries, including these 35 author approvals. The approved spells use the ordinary Arcane, Oath, Occult and Mystic groups, appear in normal spell browsing and the character spell picker, and follow the existing class rules for learning and preparation. The two additional November 30 spells, Mystic seal and Soul strike, belong to the regular Mystic collection and do not change the Geomancy approval history below.

| Original source name | Current spell | Class of magic | Level | Applied author changes |
| --- | --- | --- | --- | --- |
| Bloomheal | Bloomheal | Mystic | 4 | Kept healing and two-minute limb regrowth; added the authored below-half-HP undead alternative: Constitution save, Maimed and Hobbled for 2d4 + 1 rounds and 4d6 necrotic damage on failure, half damage on success. |
| Blossom Shield | Thornmantle | Occult | 1 | Kept the edited Thornmantle; slot 2 lasts 10 minutes and slot 4 removes concentration. Added the shared spell-AC stacking reminder. |
| Boulder Blast | Siege Stone | Oath | 3 | Kept the approved Siege Stone conversion; a successful block halves damage rather than reducing it to zero. |
| Breeze Whisper | Breeze Whisper | Mystic | 0 (cantrip) | Approved the audible air-route message and one reply, up to 25 words each at 120 feet, with known recipient voice and indistinguishable non-delivery. No upgrade schedule was added. |
| Crystal Mirror | Malefic Mirror | Occult | 5 | Approved reflection of only the directly targeted subeffect, such as one bolt of a multi-target spell. Retained the reaction, area-spell exclusion, original caster values and level ceiling of 4, or 5 with slot 6. |
| Crystal Prison | Crystal Prison | Arcane | 5 | Approved the breakable Snared cage and escape rules, plus the option to remove damage and increase the DC by 3. Retained the sixth-slot 5d6/60-HP upgrade. |
| Crystal Shard | Crystal Shard | Mystic | 3 | Added the original shard body as Mystic 3: AC 15, 10 HP, single-target spell redirection into a 15-foot half-effect cone. Retained the source upcasting. |
| Crystalize | Crystal Blight | Occult | 2 | Promoted the approved Crystal Blight conversion. |
| Drumbeat of the Ancients | Rebuke thy Name | Oath | 1 | Renamed to Rebuke thy Name: one hearing target within 30 feet addressed by kind/name, +2 DC for its actual name, extra stun on a roll of 5 or less, and the requested range/target scaling. |
| Dunedash | Dunedash | Occult | 3 | Applied the replacement sand-whirlwind polymorph: 60-foot flight, authored turn/round damage triggers for 2d8 + casting bonus, nonmagical-damage immunity, restricted actions and 2d8 temporary health. Retained the original sixth-slot upcast. |
| Earth's Echo | One with the land | Mystic | 3 | Promoted the edited One with the land, including restricted ordinary senses, terrain/cavern sensing and the specified 500/750/1000/5000-foot ranges. |
| Earth's Grasp | Earthen Bonds | Oath | 1 | Promoted Earthen Bonds; slot 3 removes concentration. Release now refers to the spell ending so that upcast use still works. |
| Gemstone Keenness | Gemstone Keenness | Oath | 1 | Retained the consumed 5 gp gem; slot 3 removes concentration, while recasting ends the earlier effect. |
| Gemstone's Glee | Votive Gem | Oath | 0 (cantrip) | Promoted Votive Gem with the added spellcasting-focus use and approved upgrades. Did not add attunement. |
| Geomantic Ascendancy | Geomantic Ascendancy | Mystic | 6 | Approved the rewritten half-elemental effect: earth/water elemental speech, nonmagical-weapon immunity, authored resistances and elemental typing, swim 60/burrow 20, Constitution-total breathing limit, 60-foot tremorsense/aurasight and forced-exit damage. Corrected the permitted spelling typo. |
| Geomantic Pulse | Geomantic Awareness | Mystic | 1 | Renamed to Geomantic Awareness; the ritual explicitly consumes its spell slot. |
| Geomorph's Vision | Landmemory | Mystic | 2 | Promoted Landmemory at level 2 with the edited history limits and sixth-slot wording. |
| Geomorpher's Compass | Compass | Mystic | 1 | Renamed to Compass; ranges jump at slots 1, 3 and 5 to 100, 1000 and 5000 miles. No extra intermediate tier was invented. |
| Granite Gaze | Granite Gaze | Mystic | 1 | Promoted the approved conversion with continuous touch required to see through the material. |
| Greenery's Grasp | Grasping Green | Mystic | 2 | Promoted the approved Grasping Green conversion. |
| Highland's Rise | Raise Highland | Mystic | 5 | Approved natural-land reshaping with safe displacement and the current 500-gold mountain-rock Focus. The sixth slot permits a 200-foot area and height. |
| Leaf Armor | Barkskin | Mystic | 1 | Promoted Barkskin as Mystic rather than Oath; added the shared spell-AC stacking reminder. |
| Lithoresonance | Lithoresonance | Mystic | 1 | Kept the edited Noise stone playback. Crystal resonance now gives its containing/attached structure +1 saves and resistance to damage. |
| Monolith's Mercy | Bestow Comfort | Oath | 1 | Rebuilt as Bestow Comfort: 1d3 + casting bonus temporary HP, allies within 20 feet, at most casting bonus + 1 allies (minimum 2), lasting 10 minutes. Retained unamended source upcasting. |
| Petrified Smite | Binding Smite | Oath | 2 | Promoted Binding Smite with the edited +1d8 damage and +1 minute per higher slot. |
| Quake Hammer | Quake Hammer | Oath | 2 | Moved to Oath 2, with 3d6 + casting bonus damage, one-round loose-ground dust and double structural damage. Higher-slot wording now starts above its new base level. |
| Rampart of Rubble | Stoneshell | Oath | 2 | Promoted Stoneshell with the edited shell-replenishment interaction for larger temporary-health grants. Preserved the authored minimum-dice discrepancy and added the AC stacking reminder. |
| Rockplica | Clay Simulacra | Occult | 4 | Approved the reviewed iteration: one-third-maximum-health cost, consumed clay and 500-gold silver, half of remaining resource pools, no resource recovery, independent turns, unlimited command range, level-3 spell ceiling and 1/3/7-day durations. |
| Rockrise | Rockrise | Mystic | 3 | Made the approved attached stone extension permanent. Retained its 5-foot-cube base size, AC 10 + casting bonus, HP 10 times (character level + casting bonus), minimum 10, and adjacent-cube upcasting. |
| Rocky Resilience | Seal of protection | Oath | 5 | Promoted Seal of protection as Oath 5, retaining +3 AC, +3 temporary Block and the approved highest-spell-AC wording. |
| Seismic Echo | Seismic Echo | Mystic | 4 | Applied Mystic 4, 4d8 damage and the added focus/staff/polearm requirement. Retained the 500-gold obsidian, 20-foot area, prone/half-damage save, difficult terrain, 600-foot echo and repeatable bonus-action tremor. |
| Stone's Immunity | Stoneskin | Mystic | 3 | Promoted Stoneskin as Mystic 3 with +3 block checks, the edited physical nonmagical attack immunity, movement penalties and authored material component. |
| Stone's Simphony | Brethren unite | Oath | 4 | Applied the authored rename; self and five willing hearing companions gain advantage until the end of the next turn, with added radius and targets on higher slots. |
| Terran Traverse | Earthwalk | Mystic | 3 | Promoted Earthwalk, retaining concentration as V. requested. |
| Wind Slash | Wind Slash | Mystic | 0 (cantrip) | Upgrades now occur at character levels 2, 6 and 10. Focus wording specifies staff/wand; the added upgrade pushes an unblocked hit 5 feet. |

The authoritative wording is in [data/spells/geomancy-approved.yaml](../data/spells/geomancy-approved.yaml). It includes the approved renames, classes, levels, components, effects, targeting and upcasting. Obsolete AI design notes and answered approval questions are excluded from normal spell text. **Crystal Prison** is the newly approved Arcane 5 spell; the collection now includes all four traditions.

Current approved conversion text also takes precedence over historical proposed additions. The old follow-up's larger-target Crystal Prison upcast and sixth-slot two-round Brethren unite duration are absent from the currently approved conversions and were not imported.

### Preserved wording

Author approval does not silently settle an incomplete rule. The following wording remains visible in the spell text and is recorded for author follow-up in [ai_data_design_points_of_interest.md](../ai_data_design_points_of_interest.md).

| Spell | Wording retained for review |
| --- | --- |
| Stoneshell | The authored temporary-health roll is `3d6 + casting bonus (min 3d8 + 1.)`; its different minimum die size was preserved. |
| Landmemory | The sixth-slot history limit is increased by 10,000 years without specifying the base to which that increase is added. |
| Crystal Shard | The redirected spell's effect is halved; attacks, saves, healing and concentration interactions are not fully specified. |
| Rebuke thy Name | Additional stun on a saving-throw roll of 5 or lower does not specify a natural roll versus final total. |
| Dunedash | The damage triggers retain “your rounds” and other creatures' turn starts. Its original upcast starts at slot 6 and adds d10 damage; no new slot-4/5 scaling was invented. |
| Bloomheal | The new undead alternative coexists with the willing-living-creature opening; its willingness and concentration interaction are not further specified. |
| Crystal Prison | The no-damage option increases “the DC” by 3 without separately identifying the initial save and subsequent escape check. |
| Malefic Mirror | Targeted subeffects are eligible, but grouping multiple bolts assigned to the same target remains unspecified. |
| Seismic Echo | The source's only upcast references slot 9, outside the current slot range. It is preserved; no slot-5/6 replacement or separate difficult-terrain lifetime was invented. The added focus does not remove the source obsidian cost. |
| Rockrise | Permanent duration is approved; no additional ordinary-terrain or dispelling rule was supplied. |
| Geomantic Ascendancy | The authored damage categories and “constitution total in rounds” breathing limit are preserved. |

## What remains to review

Open **Magic & equipment > Pending reviews**, or follow **Pending reviews** from Spells or the Monster manual. The page opens with all current reviews, including elf proposals, hexes and the two remaining geomancy entries. Optional kind, status, group, proposed magic class, source level, search and display filters combine. **Ability reviews** includes both elf proposals and hex-dependent abilities and omits spell-only controls. Original source text, author comments, proposed conversions, recovered references and open questions remain separate. Search **Geochemical Golem** or **Alchemical Golem** to open its interactive builder. The complete legacy source is collapsed below the builder under **Original rules and full material reference**.

**Bloomguard** has a completed author description reincorporated into a new draft. **Mystic 5 is provisional**, not an approved class or level. The draft retains the staff/wand/polearm/stick focus, natural substrate, 3d4-round growth, directed 5-foot cubes, DC 17 bonus-action check, rest-die shaping, GM-directed unattended growth, 200 HP, AC 0, failed saves, nonmagical resistance, regeneration 20 and 1d3+1-round reconnection attempt. Its stable period lasts eight hours before deterioration begins; immediate disappearance was not added. Open questions cover its classification, growth limits, control distance, segment HP, regeneration, reconnection, shaped functions and eventual decline. No concentration requirement or upcast progression was invented. It remains outside normal spell lists.

**Geochemical Golem** opens the same clickable material-infusion builder used by its converted Monster manual entry. The material picker starts open. Select or clear the checkboxes for any of the twelve materials, up to four at once; the existing builder updates its cost, selected properties, AC and melee previews. This reuses the current converted creature's behavior and rules. The heading includes **Alchemical Golem** as an alias; this does not rename the source or create a second entry.

Expand **Original rules and full material reference** beneath the builder to compare the original fifth-level spell, upcasting, basic and advanced infusion-combination rules, all twelve material effects/prices and full appearance descriptions from PDF pages 61-62 of *The Tarta Guide*. The original creature statistics, traits and actions are preserved in the linked Geochemical Golem's source notes.

The reference labels **original legacy rules** separately from the converted builder. Its original AC 16, 80 HP and STR 18 statblock is preserved rather than replaced with the converted creature's Block values, extra activation rulings or DC 14 checks. The source consumes a mixture worth at least 1,000 gold but separately describes summed selected material prices and third/fourth-element surcharges; their relationship is unresolved. Both statements remain visible: the existing builder's displayed cost does not settle that original ambiguity. Appearance descriptions supply visual variation, not additional mechanics. This remains a needs-design review; no Golemancy spell, archetype or monster is newly approved or added to normal spell lists.

**Clay Simulacra**, formerly Rockplica, is now approved Occult 4. The latest approval supersedes the old request for an iteration and the old proposal labels. **Earth's Eyes** remains resolved by **One with the land**, and **Nature's Grasp** by **Grasping Green**; neither duplicate returns to the review queue.

## Source and history

The original inventory contained 156 entries: 154 bodies and two index-only titles, from the user-provided `draft2.pdf`. Source page references remain attached to the pending records.

| Snapshot | Preserved material |
| --- | --- |
| [2026-11-30 author update and full Golem restoration](archives/author-spell-update-2026-11-30.json) | Author push `995991b`, the consumed test-policy note, removed annotated copies, the previous Golem decision, and the recovered original spell, statistics, material effects, prices and appearances with source provenance. The Golem remains a review project. |
| [2026-11-29 author-review archive](archives/geomancy-review-2026-11-29.json) | Author commit `9f07ce5`: the exact author YAML and its 33 decision records, the previous 49 original and annotated pending entries, their index, the previous 24 approved normal spells, this pass's decisions and cumulative outcomes for all 156 sources. |
| [2026-11-28 author-review archive](archives/geomancy-review-2026-11-28.json) | The first promotion batch: all 156 originals, all 156 annotated snapshots, 140 earlier decisions, 37 author responses and the then-current outcomes, recording author commit `2e3e332` and merge commit `8cf9b66`. |
| [Archived follow-up `5aaa2bc`](archives/geomancy-review-followup-5aaa2bc.yaml) | An immutable intermediate author file. Its comments and proposed mechanics are historical; newer reviews and approved current conversions determine the active result. |

These archives sit outside `data/` and are not loaded into the compendium or search. They preserve earlier requests without reviving superseded approvals, rejections or separate projects.

The YAML under `data/geomancy-review/` contains the two pending spell records, each with `summon_links` to canonical family creatures and its current decisions, proposed specifications, spell/material references and builder target in `review`. Its `source-index.json` describes Bloomguard and Geochemical Golem; complete earlier inventories and historical review comments remain in the immutable November 28 and 29 archives. The compiler derives the browser's review metadata and resolves its creature links from these entries. There is no separate decisions file to maintain.

## Editing

Edit [Bloomguard](../data/geomancy-review/source-55-60.yaml) or [Geochemical Golem](../data/geomancy-review/source-61-67.yaml) directly. The entry's `review` mapping holds `status`, `decision`, `conversion`, reference evidence and optional builder configuration. A current author comment uses the `review` field inside that mapping or its `conversion`; this preserves the existing verdict format. The November 29 import also recognizes Dunedash's misspelled `revirew` as an author comment; use the regular spelling for new work.

The Golem's `review.builder` uses `kind: monster-infusions` and targets Geochemical Golem in `monsters/earth-elementals.yaml` by source, group and name. Edit the creature and its twelve material options in that canonical family file. Each build supplies the derived monster profile to both readers; no second monster definition is needed. Change `builder.target` only when intentionally choosing a different creature for the comparison.

An older `final-answer` may describe a previous iteration rather than the latest verdict. Bloomguard's completed `final-answer` supplies its draft mechanics while the newer `review` asks to reevaluate them. A field name, AI status or comment's presence never approves a spell automatically. Keep the exact author comments and distinguish approved wording from proposed choices and unresolved questions. Historical source-collection comments remain in the archives; a current decision no longer depends on a separate annotated snapshot.

Append data edits to `data_tweaks_report.md` and unresolved mechanical wording to `ai_data_design_points_of_interest.md`, then rebuild. Further promotions require an author decision. The renewed Golem request restores the complete system for review; it does not approve a conversion, resolve its legacy cost ambiguities or authorize adding it to the ordinary spell lists.

V.'s numerical spell-AC stacking rule remains in **Traditions of magic** and directly relevant spells. Only the largest applicable numerical spell AC bonus applies, while the spells' other effects remain. Ordinary armor, shields, class rules, base-AC formulas and printed creature statblocks retain their existing calculations.
