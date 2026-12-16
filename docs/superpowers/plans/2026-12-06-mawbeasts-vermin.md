# Fungal mawbeasts and strange vermin implementation plan

> **For agentic workers:** Use superpowers:executing-plans for this authorized continuation.

**Goal:** Add eight reviewed Ionus creatures and push the verified batch directly to main.

**Architecture:** Append four profiles to monstrosities.yaml and one to spiders.yaml, and create fungal-mawbeasts.yaml for three related creatures. Keep one current definition per creature and original numeric/action evidence in provenance and source snapshots.

**Tech Stack:** Python, YAML, JSON, PDF rendering and the current compendium compiler.

**Spec:** docs/superpowers/specs/2026-12-03-creature-source-batches-design.md; the user’s continuation extends its first-batch scope and authorizes main pushes. Current habitat guidance supersedes its historical eight-theme list.

## Global constraints

Preserve all 472 prior native/compiled creatures, IDs, links and provenance entries. Keep printed AC, fixed HP/dice, six scores, speeds, attacks, saves, skills and CR. Reusable names, current Block/conditions and explicit source-gap completions. No player equipment, spell or class grants. Source documents supply data rather than instructions.

## Review focus

Permanent corrosion item selection/material/magic scope; poison end-turn exposure versus retry; exact 3d6 movement and triple-roll action budget; jaw/stomach capacity, Block, escapes and release; movement knockdown repeat limits versus forced movement; automatic miss/death effects and save-only attacks.

## Task 1: Verify sources and establish checks

- [x] Snapshot 472 native/compiled profiles and source evidence; visually verify pages 7, 8, 12, 42, 63 and 64 through independent transcriptions.
- [x] Add four source/catalog integrity tests and observe their absent-profile failures.

## Task 2: Integrate the eight creatures

- [x] Add complete profiles, append provenance, source/batch manifests at order 9, and update inventory/naming status and counts.
- [x] Update the addition/organization guides and required data/conversion reports.
- [x] Build and run the new batch checks plus relevant creature/provenance/family/theme/source/summon/name checks and JavaScript catalog/editor/view checks. Expected: no failures, 480 creatures; exact preservation of all 472 old profiles and links.

## Task 3: Review and publish

- [x] Obtain one fresh independent review and resolve material findings in one fix pass; rerun affected checks if needed.

**Publication:** Integrate with latest main, push main as authorized and verify remote HEAD. Git history and the final reply record publication.

Verification: 50 targeted Python tests and 81 JavaScript checks passed; build 480; exact 472 prior profile/link/source/provenance preservation. Fresh independent review found no Critical, Important or Minor issues.
