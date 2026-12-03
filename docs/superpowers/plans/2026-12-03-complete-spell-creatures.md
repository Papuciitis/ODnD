# Complete Spell Creatures Implementation Plan

> **For agentic workers:** Use subagent-driven-development for the independent creature families. Steps use checkbox syntax.

**Goal:** Complete the eleven requested summon creatures without changing how their spells work.

**Architecture:** Keep existing spell-facing scalars and canonical identities. Add readable standalone reference inputs and CRs, complete missing creature fields and organize powers, retaining exact printed spell profiles on each creature.

**Tech Stack:** YAML, Python unittest, JavaScript node:test, existing compiler and renderer.

**Spec:** `docs/superpowers/specs/2026-12-03-complete-spell-creatures-design.md`

## Constraints and review focus

- Spell-dependent formulas stay in their existing fields; spells, links and source archive remain exact.
- Preserve original powers and action economy; source-only omissions do not become new spell rulings.
- Keep standalone reference assumptions explicit and CRs provisional.
- Modify only the eleven selected records in four family files; keep all peers and golem configuration exact.
- Keep rules readable, without a new controller or profile-selection engine.

## Tasks

- [x] Capture the current compiled catalog, source files and provenance hash before edits.
- [x] Add and run failing completion/profile-preservation tests.
- [x] Complete constructs (Animated item, Siege golem).
- [x] Complete elementals/spider (Minor wisp, Greater elemental, Poisoned spiderling).
- [x] Complete six undead profiles.
- [x] Update obsolete partial-profile tests to the authorized completion contract.
- [x] Compare all spell definitions, links, original profiles, non-target creatures, metadata and golem before/after.
- [x] Review provisional ratings and source questions; update data report and patch notes.
- [x] Build and run affected source/browser/export checks (73 Python, 150 JavaScript).
- Delivery uses the existing CI/deployment gate; the final reply records its observed result on the pushed commit.

## Follow-up presentation correction

The later user screenshot rejects the repeated full-profile traits. The spec's presentation correction now controls: remove the twenty full copies, retain actual differences, place original text in closed source history, and verify exact spells, scalars/types, links, peers and golem configuration before delivery. This is a finite correction to the displayed statblocks, not a new cleanup programme.
