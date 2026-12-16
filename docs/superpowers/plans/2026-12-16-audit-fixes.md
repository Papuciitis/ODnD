# Audit repairs — 16 December 2026

Implement all eleven functional findings and the keyboard-focus finding from [the audit](../../audits/2026-12-16-full-system-audit.md), as explicitly requested by the user. Prioritize supported-workflow crashes and lost edits, preserve authored rules, and add focused regressions before implementation.

## Ownership and sequence

1. Character core agent: F01 manual-sheet crash first, then F05 independent spell routes, F06 Throw prerequisites, F08 single alternative ancestry training. Own rules/prerequisites and any necessary source-local declaration.
2. Builder agent: F03 invalid class-clear transition and F04 initial hosted loading first, then F07 complete multiclass Review and U01 keyboard focus. Own builder, sheet controller and associated event/state tests.
3. Compendium agent: F02 stale-tab item saves first, then F09 action deduplication and F10 publication review inventory. Own item/monster presentation and publication checker tests.
4. Parent: F11 restorable tabletop backups in the independent prototype checkout; coordinate interfaces, review all changes, update release notes and run integrated validation.

Agents edit disjoint files and report any required overlap before changing another owner's file. Production rule text and numeric values remain unchanged. Preserve manual/table rulings, incomplete-build saving, independent prototype scope, and the fixture/live test separation in FOR_AI.md. No deployment or remote publication is included.

## Verification

- Observe focused regressions fail for their intended reason, then pass after repair.
- Run stable fixture preparation, complete Python and Node suites, live build and publication validation after integration.
- Run the independent tabletop test suite, including backup service and HTTP round trips.
- Check the current class/level smoke matrix and appropriate saved-sheet flows.
- Review keyboard focus with the event harness and attempt real browser verification; report any browser tooling limit accurately.
- Record per-finding implementation and final results in a repair report. Keep the original audit as dated evidence.
