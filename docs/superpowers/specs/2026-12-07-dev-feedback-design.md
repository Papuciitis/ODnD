# Entry review requests and Dev JSON

The requested interaction is a small development feature on the compendium. Every individual entry, including a Pending reviews entry, has a **Bring into review** checkbox. Checking it opens a dialog with an optional note. **Save request** records the check and note; Cancel or Escape discards the dialog changes. Unchecking clears the request while keeping its note available to edit later. An **Edit note** action reopens a saved request.

A small **Dev JSON** button at the top right downloads the complete current browser notebook from any compendium page. The existing Pending reviews backup action downloads the same complete payload. Existing review decisions and notes continue working. Requests survive navigation and reopening through the current localStorage notebook; unavailable storage still permits an export and displays a warning.

## Approach

Extend the existing feedback module and version its JSON to 2, keeping the original review `records` and adding a separate `requests` array. Read existing version-1 notebooks and imports so current decisions and notes remain available. A separate notebook would duplicate persistence and import/export handling; treating a request as a review decision would mix unrelated actions and fail to identify its collection. Reusing the module is the implementation choice.

Each request records `section`, `entryId`, `source`, `group`, `name`, boolean `requested`, and plain-text `notes`. Collection and ID identify the target; source, group and name make the file readable and locate the authored file. False requests record explicit clearing. Notes remain literal text, including newlines and Unicode.

The checkbox does not change published rules or create shared review cards immediately. When an author supplies an export to apply, its `records` merge into the existing published decisions and active requests become review-only questions pointing at their current entries, with the supplied note. No Python compiler or game data changes are needed for this browser/export feature. The application guide documents that future handoff, including reopening resolved reviews and matching exact IDs before labels.

The dialog uses native dialog focus and Escape behavior; controls remain keyboard accessible, fit mobile screens and are hidden in print. Game rules, tree views, calculations and frozen engine fixtures stay unchanged. Work remains on main and is pushed and deployment-checked, following the user's standing instructions.
