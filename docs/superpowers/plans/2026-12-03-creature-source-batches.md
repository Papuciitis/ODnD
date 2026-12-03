# Creature source batches implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Replace character and setting names with reusable creature titles, and integrate the first nine complete urban creature profiles.

**Architecture:** Keep active profiles in existing creature-family YAML and original evidence in provenance. A source manifest records naming, numerical retention, conversion choices and the first addition batch; the inventory tracks queued sources.

**Tech Stack:** Python, YAML, JSON, existing compiler and static compendium.

**Spec:** docs/superpowers/specs/2026-12-03-creature-source-batches-design.md

## Global Constraints

- Preserve existing family peers and authored native values.
- Visible combat text uses generic names and current Vara conditions, Block and action rules.
- Original source identities and numbers remain in evidence.
- Replication is bounded and points to one canonical offspring profile.
- No new player spells or class grants.

## Review Focus

- The two interleaved drone statblocks must not swap scores, senses or challenge.
- Source arithmetic inconsistencies must be retained as evidence, not silently normalized.
- Offspring must have a finite lifetime/population and no recursive replication.
- Source guild, character and setting titles must stay out of visible combat text.
- Existing family peers and spell links must survive the additions.

### Task 1: Revise names across the inventory

- [x] Read independent naming proposals, resolve collisions against existing creatures and all candidates, and retain source names separately.
- [x] Update the source inventory/report and record generic family proposals.

### Task 2: Add the nine urban profiles

Files: existing aberrations, constructs, fiends, monstrosities, oozes and undead YAML; provenance archive; reference/monsters/source/urban-creature-batch-2026-12-03.json; tests/test_urban_creature_batch.py.

- [x] Write and run integrity checks for complete canonical profiles, source value retention, correct drone columns and neutral combat names; observe missing-profile failures.
- [x] Author the profiles, bounded replacement abilities, offspring and source evidence. Append data_tweaks_report.md and conversion questions as needed.
- [x] Run the new integrity checks and existing monster checks; build the compendium.

### Task 3: Review and deliver the first step

- [x] Inspect a review package with an independent reviewer, address material findings and verify again when changes require it.
- [x] Record all nine as added and leave the remaining mechanics-backed, preview and lore candidates in their explicit queue.
- [x] Report the added batch, naming changes, verification and remaining source gaps.
