# Ability score methods

Author instruction: provide Point buy and other ability-score methods. The author approved Manual, 27-point buy (scores 8–15; costs 0, 1, 2, 3, 4, 5, 7, 9), the standard array 15/14/13/12/10/8, and six rolls of 4d6 dropping the lowest die. These are base scores, before ancestry and feature bonuses.

The implementation uses the existing Abilities step, native select controls and an explicit **Use these base scores** action. A separate proposal preserves current base scores while changing methods, assigning a pool or rerolling. Unique pool-slot identifiers distinguish equal values. Pending work and applied-score provenance live in the character's builder state and use the existing save, backup and interrupted-draft routes. Manual characters acquire no new fields until a method is selected.

The canonical values live in `data/rules-config.yaml`; the browser consumes compiled configuration. Frozen engine fixtures continue to omit the optional generation block. Focused UI tests use different costs, scores and dice so ordinary author edits do not turn into test failures. No additional generation rules or migration layer are introduced.

Implementation and verification sequence:

1. Validate optional configuration and record approved author data.
2. Exercise pure proposal math, pool identity, dice evidence and invalid proposals with controlled inputs.
3. Check actual builder selection/apply/cancel and save/recovery/backup behavior, including spent HP and rest dice.
4. Verify hosted and portable script order and native keyboard controls, then publish the tested revision and check CI/deployment.

The prerequisite fix reuses the equipment module's weapon-training predicate for ordinary weapons. Defensive and shield profiles keep the complete equipment calculation. Controlled equivalence cases preserve named, group, untrained and Throw requirements. In a real Chrome engine probe with four Fighter feat choices, derivation dropped from 1.25–1.43 seconds to 91–116 ms; opening the builder dropped from 2.28–2.48 seconds to 196–258 ms. These measurements exclude layout and network work and are not a universal latency guarantee.

A confirmed blur regression replaced a pressed navigation button or incoming Tab field before native focus/click transfer completed. The controller now captures the value immediately and defers the refresh until the gesture completes. A completed button action consumes the refresh. Cancel, save and restart clear pending work; keyboard/select changes still refresh.

Verification before publication: 173 focused JavaScript cases and 48 Python configuration/build/publication cases passed. Native hosted checks exercised all four methods, invalid spending, explicit application, distinct equal-valued roll slots, reload recovery with the same dice and assignments, native Tab and first-click navigation, and a 390px layout without horizontal page overflow. Final integrated CI and deployed acceptance are recorded separately by revision.
