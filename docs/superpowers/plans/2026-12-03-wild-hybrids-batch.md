# Wild hybrids and ambush predators implementation plan

> **For agentic workers:** Use superpowers:executing-plans for this approved continuation.

**Goal:** Add the next 14 reviewed source creatures and push the verified batch to main.

**Architecture:** Append complete profiles to existing monstrosities.yaml and sharks.yaml. Keep printed numerical evidence, original names and explicit conversion rulings in provenance and source snapshots; use the approved generic names and existing themes.

**Tech Stack:** Python, YAML, JSON and the current static compendium compiler.

**Spec:** docs/superpowers/specs/2026-12-03-creature-source-batches-design.md supplies the established conversion and naming conventions. The user’s continuation extends its first-batch scope to these 14 queued profiles and explicitly authorizes pushing to main.

## Global constraints

Preserve every existing profile and its links. Retain source AC, fixed HP, scores, speeds, printed bonuses and CR. Record contradictory source arithmetic without silently normalizing it. Use current conditions and Block; fill only missing procedures with identified, bounded conversions. Keep one canonical definition per creature and add no player grants.

## Review focus

Swallow and grapple capacities, escape and release; repeated or automatic damage and Block; riders and recovery with current conditions; source resistance qualifiers; native peer preservation and source-number retention.

## Execution

- [x] Snapshot all 419 canonical and compiled profiles; independently check eight Volume I and six Volume V blocks.
- [x] Add source retention/catalog integration tests and observe missing-profile failures.
- [x] Append 14 profiles, archive evidence, mark the inventory/naming map and append author reports. Batch order 5: Wild hybrids and ambush predators.
- [x] Build and run relevant Python/browser checks; verify exact preservation of all 419 peers.
- [x] Obtain one independent review, resolve material findings and rerun affected checks.
- [x] Commit and push main; verify remote HEAD and report the batch.
