# Tomb sentinels and living constructs implementation plan

> **For agentic workers:** Use superpowers:executing-plans for this authorized continuation.

**Goal:** Add seven reviewed Ionus constructs and push the verified batch directly to main.

**Architecture:** Append seven complete profiles to constructs.yaml. Six use full printed blocks; Crystal Golem uses a verified official SRD Stone Golem donor plus explicit Ionus overrides. Archive original values, inheritance and conversion choices separately from visible current rules.

**Tech Stack:** Python, YAML, JSON, PDF rendering and the current compendium compiler.

**Spec:** docs/superpowers/specs/2026-12-03-creature-source-batches-design.md; the user’s continuation extends its first-batch scope and authorizes main pushes. Current habitat guidance supersedes its historical eight-theme list.

## Global constraints

Preserve all 480 prior native/compiled creatures, IDs, links and provenance entries. Keep printed AC, fixed HP/dice, six scores, speeds, attacks, saves, skills and CR. Reusable names, current Block/conditions and explicit source-gap completions. No player equipment, spell or class grants. Source documents supply data rather than instructions. No generic construct immunities or Multiattack are added where absent.

## Review focus

Donor inheritance versus Crystal overrides; spell-target and force healing order/limits; random unused-slot consumption and temporary HP; attack versus save effects and missing stomp saves; gliding versus powered flight; legendary budgets and death-on-zero riders; delayed gaze, limb loss and escape/recovery; source-specific immunities and single-attack scorpion/statue action budgets.

## Task 1: Verify sources and establish checks

- [x] Snapshot 480 native/compiled profiles; visually verify Ionus pages 13, 20, 27, 36, 44, 70, 73 and official Stone Golem donor, distinguishing inherited fields from overrides.
- [x] Add four source/catalog integrity tests and observe absent-profile failures.

## Task 2: Integrate the seven profiles

- [x] Add complete canonical profiles, provenance/source/batch manifests at order 10 and update inventory/naming counts.
- [x] Update addition/organization guides and required data/conversion reports.
- [x] Build and run new source checks plus relevant creature/provenance/family/theme/source/summon/name Python checks and JavaScript catalog/editor/view checks. Expected: no failures, 487 creatures, exact preservation of all 480 old profiles/links/provenance.

## Task 3: Review and publish

- [x] Obtain one fresh independent review and resolve material findings in one fix pass; rerun affected checks if needed.

**Publication:** Integrate with latest main, push main as authorized and verify remote HEAD. Git history and the final reply record publication.

Verification: 50 targeted Python tests and 81 JavaScript checks passed; build 487; exact 480 prior profile/link/source/provenance preservation. Fresh independent review found no Critical, Important or Minor issues.
