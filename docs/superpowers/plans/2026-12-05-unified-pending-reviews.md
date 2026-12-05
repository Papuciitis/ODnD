# Unify Pending reviews

The author wants one review page for elf proposals, hex conversions, hex-dependent abilities and the remaining geomancy spells. Retire the separate public elf reference and quick list; keep their original extraction documents in the repository.

1. Cover the shared Monster manual navigation, review-kind classification and hosted/offline redirects with regression tests.
2. Link the manual to the unfiltered Pending reviews page. Classify hex dependencies as ability reviews while preserving their existing source and decision display.
3. Replace both old elf pages with small redirects to the same Pending reviews route; retain source documents outside the published site and update author-facing directions.
4. Build and verify navigation, redirects, all 240 unique review records and unchanged compiled rules/character metadata. Obtain an independent code review.
5. Commit and push directly to main, then check deployment and a clean working tree.

No rules are promoted, removed or changed. Filters remain optional within the single page. The 232-entry historical extraction is reference evidence; only the selected 110 proposals belong in the current review queue.

## Verification

- Regression tests first reproduced the split navigation, hex dependency classification and four old hosted/offline pages.
- All 110 compendium-reader tests and 23 Python build, archival-document, elf-review and hex-review tests passed after implementation.
- The site builds with 240 unique review names; the complete compiled catalog and character metadata exactly match the pre-change snapshot.
- Both retired URLs resolve to the unfiltered Pending reviews route under the repository prefix and beside a portable offline index.
- Independent code review found no issues and approved pushing. Live deployment is checked after the main push.
