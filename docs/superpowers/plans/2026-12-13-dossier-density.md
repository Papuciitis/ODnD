# Dossier Density Correction Plan

**Goal:** Correct the shared long-scroll regression without changing game text or the approved green identity.
**Evidence:** At a 1280px viewport, Bursting Claw Globe's overview is1837px tall and its combat column is297px, producing a2256px statblock. Rooted Ocular Overseer's columns are already balanced (2689/2663px), so moving every trait unconditionally would worsen other profiles.
**Approach:** Route dominant trait prose into the wide column when its text exceeds the rest of the ordinary combat content. Include casting and additional rules in that comparison; retain existing balanced profiles. Reduce repeated rule spacing modestly. No per-creature exceptions, collapsed gameplay or data changes.

- [x] Add failing coverage for trait-heavy and casting-heavy profiles, preserving complete source text and immutability.
- [x] Implement content-aware trait placement and tighter shared spacing.
- [x] Verify representative profiles at matching desktop widths, phone widths, summon cards and editor previews; run relevant tests/build/site validation and independent review.
- [x] Push the checked correction to main under the user's existing publishing instruction and verify deployment.
