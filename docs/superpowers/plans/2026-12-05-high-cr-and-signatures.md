# High CR and signature feedback correction

User request: powerful dwarf builds must retain a visible approximate CR. Explain why removing selected signatures may leave the displayed CR unchanged.

Root cause: the comparison table ends at CR10, and any offense/defense beyond its last center returns a null overall rating. A legal mage Fireball routine crosses this boundary. Signatures already enter weapon/spell damage or typed self-damage when used; conditional defenses remain unpriced, and rounded bands conceal smaller numeric differences.

Continue each upper metric using its final two declared comparison centers. Preserve existing in-range results, nearest-band tie behavior, invalid/overflow rejection and immutable custom tables. Produce whole-number CR continuation, a wider range, low confidence and an explicit extrapolation label. No official high-level calibration is claimed.

Expose comparison damage and equivalent HP beside the rating. For each selected numeric signature, compare the same build with that single signature removed and show its actual modeled impact; label unchanged rounded bands and unpriced/situational effects. Preserve ordinary saved/exported monster statistics and include the extrapolated status in saved estimate text.

- [x] Failing boundary, monotonicity/custom-table and reader/save/signature regressions.
- [x] Minimal estimator and estimate-panel fix; no creature/spell/race rule changes.
- [x] Focused verification, normal/portable build and independent review.
- [ ] Publish to main and verify CI plus exact hosted assets.

Regression tests observed failing before the estimator/panel fixes. Focused suite: 162 tests pass; normal/portable build succeeds. Independent review found no material issues. Existing donor, ancestry, magic and equipment data remain unchanged. The combination checks now also require numeric CRs for every legal magic set and loadout.
