# Remove rejected proposals

**Request:** Remove all rejected proposals accumulated so far. The user identified three visibly rejected cards still present in Pending reviews.

**Baseline:** `2883a2af0da4d3f1cb473955c24694fea19134bd`. Work and publish on main as requested in this chat.

**Scope:** Active review collections and publication filtering. Rejected proposals are distinct from their existing source creature rules and ordinary current spells. Applied feedback remains evidence and suppresses generated rejected spreadsheet comparisons. Original historical hex rule fields move outside published data.

- [x] Reproduce the three visible source-marked rejection cards and identify all active proposals rejected by source or stored feedback.
- [x] Reproduce missing filtering with synthetic tests, then fix source-only rejection filtering, related-link pruning and explicit More review reopening.
- [x] Remove 45 rejected proposal records and two questions whose targets are rejected, noncurrent hex drafts. Verify every retained source record is unchanged.
- [x] Preserve original hex rule fields outside the site and document the removals.
- [x] Independently review and run focused source/publication checks. All 16 targeted tests pass, including the corrected inventory contract.

Release procedure: commit and push main after local focused checks and source review. Let the publishing workflow perform the actual build and publication validation, then verify the hosted queue has no rejected proposals and the working tree is clean. This avoids repeating the slow local full build.
