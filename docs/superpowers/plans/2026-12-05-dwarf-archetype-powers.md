# Distinct dwarf archetypes and powers

User correction: numerical baselines alone did not fulfil the builder request. The same four shared signatures did not make distinct magical archetypes. Prove a compositional model with dwarf powers before expanding to roughly 200 elf combinations.

Keep the current sourced bodies and boost slots. Expose Ring mage, Brew priest and Firecracker alongside martial guards/scouts. Each ability is defined once beside its source, cost, prerequisites and supported numeric facts. Martial signatures are distinct from selected magic. Casters choose 3/5/7 magic options by tier, sharing actual slot pools; innate Firecracker abilities retain their own recharge and self-damage rules. Current catalog spells replace imported spell mechanics explicitly. Named source NPCs produce generic creatures.

The shared CreatureAbilities resolver renders selected actions and chooses one legal three-round routine, with exact slot levels, finite uses, one primary action per round, a bounded optional recovery-first routine, and at most one reserved Shield reaction. Half-save/automatic accuracy and self-inclusive damage feed the existing provisional CR estimator. Control/support remain visible and flagged rather than converted to invented HP/DPR. No universal prose interpreter or player-class progression is added.

- [x] Research actual source powers and current spell counterparts independently.
- [x] Add failing tests and bounded shared ability/CR helpers.
- [x] Integrate readable source data, archetype permissions, magic choices and shared resources into ManyDudes.
- [x] Render meaningful archetype/magic controls and starter examples; preserve save/export/reopen and STR 20 Siegebreaker.
- [x] Check each available archetype/tier, every power, gear prerequisites, state changes and resource interactions; obtain independent review.
- [ ] Build, publish to main and verify exact deployment and live controls.

Source/native boundaries: Ring Mage comes from Hjalmar's published stages; Brew novice/priest use explicit SRD Acolyte/Priest adaptations, Veteran uses actual Cleric of the Brew. Firecracker uses its single published body at Trained/Veteran, with source sorcery/alchemy intentionally unresolved. Its wave hits itself and its fire resistance applies only to the fire portion. Brew's burp gains no invented repeat save; its rally helps only effects that already permit repeated saves. Cleanse's contradictory save header remains noted. Source CR is reference only.


Verification: 177 focused helper/CR/core/reader tests pass, including all 2,723 legal magic selections and 387 legal loadouts across the 14 available archetype/tier pairs. Source/helper and core/CR review completed independently. Corrected misleading Block DC on explicitly unblockable attacks; Forgefathers Blessing remains a paid support action that restores ordinary Block, without an invented temporary-Block grant. Full suites and release are recorded below when complete. Visual browser inspection was stopped by the computer-use tool because it could not verify the active Windows browser URL; no further UI input was made.

Final local checks: all 551 Python tests and 1,017 JavaScript tests pass. Normal, repository-prefix and portable builds pass. Final focused run: 177 tests pass. No remaining material review findings.
