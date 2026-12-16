# Reset Dev JSON

Add Reset beside the global Dev JSON download and Reset Dev JSON beside Pending reviews backups. Both use a native confirmation explaining that all locally saved decisions, review requests and notes will be cleared and that a JSON backup can be downloaded first.

On confirmation, replace only the feedback notebook in browser storage with an empty notebook, then clear its in-memory state and refresh mounted controls. Cancel changes nothing. A failed storage write preserves the notebook and shows an error. Reset also permits recovery from an unreadable notebook. Existing downloaded JSON files remain importable.

Other open tabs must honor the reset notebook before exporting or saving again. A browser-only reset marker distinguishes a fresh notebook even when new feedback is saved immediately afterwards or the old notebook was already empty. Pending stale input events are discarded when synchronization discovers a reset. A request dialog open during a reset received from another tab closes and discards its draft. Ordinary remote edits still preserve open dialog drafts and unsaved field merges. Character saves and published rules are outside the reset.

Use the existing JavaScript module and version-2 JSON format. A native confirmation is sufficient for this small action; a new settings page or export-format change adds no useful capability. Button placement and confirmation wording are implementation choices.
