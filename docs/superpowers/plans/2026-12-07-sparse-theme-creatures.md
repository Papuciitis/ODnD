# Creatures for sparse encounter themes

> For agentic workers: execute inline, with independent private source/draft research and one final whole-batch review.

**Goal:** Add a substantial next batch of researched creature adaptations, prioritizing the least-populated current encounter themes, and publish to main.

**Architecture:** Count the live compiled catalogue, then choose from the remaining supplied-source candidates. Keep each complete profile in its canonical family, with historical numbers/source evidence in the archive and explicit ODnD conversions. Use existing spells where appropriate and readable ability lists. Existing authoring and the user's repeated conversion/push instructions settle routine design choices without another approval step.

**Tech stack:** Canonical YAML, JSON provenance/source inventory, Python compiler/build, JavaScript reader/editor.

**Spec:** The user requests the next batch, choosing by least-populated theme. Prior instructions require online origin checks, generic names, authored missing mechanics, existing compendium spells and pushes to main.

## Baseline and selection

Base f7e6126. Current manual: 570 creatures. Tundra & taiga has 12; Grasslands & savannas and Jungles have 21 each. Other current theme counts are higher. Theme counts overlap and are independent of creature families. Select 15 queued profiles, starting with Frostfang Werewolf, Devil Dog and Ice Devil, then source-supported jungle and open-country candidates. Do not assign a habitat merely to increase its count; refine proposed names/themes when evidence warrants it.

The current spell catalogue has 603 active spells and 509 pending review entries after separate workbook work. Preserve those and all old creature profiles/source records exactly.

- [x] Research each selected source block and online origin/ecology; preserve numerical evidence and record any original-edition limitations.
- [x] Write focused failing checks for the batch's real rules and provenance interfaces, keeping historical engine fixtures independent of live authorship.
- [x] Add 15 complete profiles, current Block/conditions/rests/turn budgets, bounded controls and any existing-spell references; use bullet menus where helpful.
- [x] Update batch/provenance/source inventory/naming docs and append mandatory data/design reports.
- [x] Build, verify old-profile/spell/review preservation and live source/editor checks; obtain one fresh whole-batch review and resolve material findings.

## Verification

Final build: 585 creatures, 603 active spells and 509 pending reviews. Exact comparisons preserve all 570 old compiled profiles and archive records, plus 571 native objects including the conversion helper. All 15 new inventory/name/family/source joins pass. Legacy numerical evidence is not labelled as 5e. The 14 current spell references preserve their complete published details.

One fresh whole-batch review found missing current-creature linkage, an incompatible Darkness effect, incomplete local spell-save/feedback outcomes and swallow escape/interior procedures. These and the source-guide discrepancies were reproduced as failing checks and corrected in one pass. Two documented caster limits were also reproduced as missing from the native profile and printed beside its casting rules. All ten focused checks pass. The 45 targeted Python tests pass after rule corrections; the final build and 193 JavaScript reader/editor/catalog checks also pass after the final encounter-label update. The historical engine corpus is untouched.

Final coverage is Tundra & taiga 12→16, Grasslands & savannas 21→23 and Jungles 21→27. The fourth cold-theme contributor is the forest hunter's independently documented subarctic-pine range; no cold defense or alternate statistics are inferred. Challenge estimates remain provisional. The full guide records local rulings for incomplete existing spell wording without editing active spells.

Publication: commit the reviewed batch, integrate incoming main changes, fast-forward the clean main checkout when possible, push the explicit commit to origin/main and verify its remote hash. No force push.
