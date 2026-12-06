# Spreadsheet spell review implementation plan

User request: inspect every spell in the supplied workbook, compare spells shared with the site in Pending reviews, and allow Approved, Rejected, More review and written notes.

The current site uses a static catalog. Keep the original workbook and complete spell-row extraction under `reference/spells/workbook/`, outside published pages. Derive overlap cards against the current spell catalog at build time, with explicitly inspected title aliases. Show both full versions without promoting either. Publish a coverage inventory including rows with no current match and incomplete rows. Existing hex and ability reviews stay on the same page.

Review decisions and notes save locally in the browser. Checkboxes allow a single decision or none. JSON export/import permits backups and sharing. Explain this scope on the page; changing a checkbox does not change the game rules.

- [x] Add synthetic compiler tests for exact, punctuation, renamed and multiple matches; source-only and incomplete rows; source preservation; live edits and missing optional evidence.
- [x] Implement source import and deterministic overlap generation with a complete row inventory. Keep creature references as evidence, without adding monster definitions.
- [x] Add synthetic browser tests and implement local decisions, notes and backup transfer.
- [x] Render full workbook/current versions, coverage inventory, existing-review links and feedback controls in hosted and portable builds.
- [x] Verify current authored rule inventories and calculations are unchanged, run appropriate Python/browser/build checks and independent review.
- [ ] Commit on main, push and verify successful deployment and live review assets.

Test examples use invented rules. Current-data checks derive expectations from the imported rows and current catalog; valid future spell edits must not require updating fixed counts or test names.
