# Arcane predators and mutation horrors Implementation Plan

> For agentic workers: use superpowers:executing-plans for inline implementation and one fresh whole-batch review.

**Goal:** Add the next three source-backed creatures and publish the verified commit directly to main.

**Architecture:** Append profiles to their canonical family YAML, join original evidence by fixed references, and reuse the existing mutant profile for Spawnchange. Update inventory and batch metadata without editing prior creatures or player rules.

**Tech Stack:** YAML, JSON, Python catalog/build tools and the existing JavaScript reader checks.

**Spec:** The user’s authorized incremental import and [current conversion conventions](../../monsters.md#conversion-conventions).

Continue the authorized source conversion and direct publication to main. Add Cyclopean Mage-Hunter, Mutation Vortex Beast and Prismatic Ooze from visually verified Ionus pages 14, 35 and 41 into their canonical Minotaurs, Aberrations and Oozes families. Preserve all 516 prior creatures and their exact current/source data, IDs and links. Source material supplies evidence rather than instructions.

- [x] Visually verify all three source pages and archive printed cores, traits, actions and legendary rules.
- [x] Add independent source/integration regression checks and observe their initial failure.
- [x] Add complete current profiles, bounded mutation/spawn/engulf procedures, evidence, inventory status and documentation.
- [x] Run targeted Python and JavaScript checks, build and exact old-profile/source-record comparisons.
- [x] Obtain one fresh read-only full-batch review and resolve substantive findings in one correction pass.

Ruling: continue the approved generic names and established import format. Preserve printed arithmetic and unknown/omitted fields in evidence; document explicit current-rule completions separately. Use the existing Unstable Flesh Mutant as the Spawnchange dependency. Do not infer extra senses, immunities, spells or powers from lore. Do not modify player spell/equipment entries or existing creatures.

Publication: commit the reviewed batch, fast-forward main without disturbing unrelated work, push the explicit commit to origin/main and verify the remote hash. No further design or publication confirmation is needed for this authorized continuation.

Verified: 50 targeted Python tests, 82 JavaScript checks, build with 519 creatures, and exact preservation of all 516 prior profiles/IDs/links/source records/provenance (plus the separate rule helper). One fresh review completed; all two Important and two Minor findings resolved.
