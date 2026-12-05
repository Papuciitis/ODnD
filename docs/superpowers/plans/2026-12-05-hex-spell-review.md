# Hex spell review implementation plan

> **For agentic workers:** Execute this plan in the current session. Steps use checkbox syntax for tracking.

**Goal:** Draft all 31 hexes as spells in Pending spell reviews and flag every current rule that depends on the hex system.

**Architecture:** Keep proposals in `spell_review` beside each original hex. A focused compiler pass derives review copies and dependency cards from current rules, so abilities remain in their original locations. Reuse the existing pending-review renderer and filters, adding links between source abilities and their reviews.

**Tech stack:** Python, YAML, existing vanilla JavaScript reader.

**Spec:** The user's December 5 request: follow the established geomancy review workflow, convert every hex provisionally, and collect/mark affected abilities for keep/change/delete decisions without integrating proposals.

## Constraints and decisions

- Preserve original rules and character behavior while proposals await review.
- Proposed tradition, level, scaling and replacement costs are editorial drafts, never author approvals.
- Preserve complete original upgrades for comparison; identify unresolved source contradictions.
- Scan `.yaml` and `.yml`, including ancestry traits, feats, classes, backgrounds, NPC abilities and items. Ignore bookkeeping and ordinary spells whose own names contain hex.
- Generate review cards from original abilities, retaining owner and feature context. Link indirect grants to their hex-dependent feature too.
- Work in the existing dirty workspace without committing or disturbing unrelated changes.

## Review focus

All 31 hexes; `.yml` ancestry rules; indirect feature grants; ordinary curse spell false positives; unchanged character spell inventory.

### Task 1: Review compilation and proposals

- [x] Add failing coverage and isolation tests in `tests/test_hex_review.py`.
- [x] Add `hex_review.py` with `apply_hex_review(sections)`, called after geomancy annotation and before identity attachment in `compiler.py`.
- [x] Author a complete `spell_review` proposal on each hex in `data/draft-spells/hex-magic.yaml`; keep original mechanics intact.
- [x] Generate original-ability review cards with keep/change/delete questions and source links; verify the focused tests.

### Task 2: Reader and delivery

- [x] Extend the review renderer with source links, dependency labels and review stars in original entries.
- [x] Add renderer checks for links, readable original abilities, and no fabricated author verdicts.
- [x] Update the review documentation and append the required data report and mechanical questions.
- [x] Build, run affected Python/JavaScript checks, and inspect the generated catalog and rendered review UI.

## Verification

- Build succeeds with 130 pending reviews: 31 hex spell drafts, 97 ability reviews and 2 existing geomancy entries.
- 3 new hex inventory/isolation tests, 56 existing geomancy tests and 93 reader/character-spell tests pass.
- Browser checks confirm proposed rules, original-source links, source stars, readable ability text and the group filter showing exactly 31 spell drafts.
- Independent review confirmed all original hex rules match HEAD, every source/review link resolves, and character metadata is identical with the review pass disabled. Its three false-positive findings were fixed and covered by the final tests.
- Broader parallel suite runs were stopped after severe resource contention; no full-suite pass is claimed.
