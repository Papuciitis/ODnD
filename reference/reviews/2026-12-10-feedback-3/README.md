# Feedback export 3

`odnd-dev-feedback.json` is the untouched version-2 incoming export. It contains fourteen records: three approvals, eight rejections, one More review and two undecided entries. `before-pending-review-feedback.json` preserves the old decisions. `feedback-merge.json` records the exact merge from 372 to 382 records, retaining all 368 records absent from the incoming export.

The three approvals publish Wind-slice Art as Oath 3 and add Fighter Overcome Fear and Druid Cloudvision. The Frostsworn rejection explicitly removes the active imported worksheet blessing while retaining the original site spell unchanged. Aether Collapse and the piercing Living Wraps weapon remain proposals; Branchgold remains undecided. Original creature abilities are unchanged.

`source-backups.json` identifies seven byte-exact originals under `reference/rules/before-feedback-3-2026-12-10/`. The build, disposition, class-engine, browser and independent review reports document verification. No engine, browser implementation or tests needed changes.

Overcome Fear's conditional Shaken advantage uses native automation. Its Terrified damage dice are applied at the table. Cloudvision's special vision and once-per-character limit also remain table rules because the saved ASI groups are independent. Wind-slice Art's proficiency-based upgrade allowance remains a printed rule; the existing spell engine does not count qualifying weapon groups. These limits are documented rather than represented as implemented calculations.
