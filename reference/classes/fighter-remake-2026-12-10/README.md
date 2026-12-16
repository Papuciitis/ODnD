# Fighter remake source and evidence

These files are outside `data/` and are not published as game entries.

- `before-remake.yaml`: the complete Fighter source before V's new concept.
- `v-concept.yaml`: V's complete 10 December source, including the preview and retired tree.
- `ability-reviews-before.yaml`: original comparison records updated to reference the new tree.
- `manifest.json`: exact source revisions, paths and SHA-256 hashes for those three backups.
- `source-conversion.json`: all 85 source bullets mapped to their named entries, nesting, text edits and author clarifications.
- `source-mechanics.json` and `engine-support.json`: final local declarations and bounded shared engine support.
- `mechanics-audit.json`: rule-by-rule mechanics audit, printed-rule boundaries and confirmed author answers.
- `source-verification.json` and `native-verification.json`: source preservation, matching reader/builder trees and actual built character calculations.
- `updated-comparisons.json`: the pending elf comparisons updated for the remake.

Confirmed author decisions: retain existing skill allowances; both Weight shifting and Custom fitting reduce Bulk. Four remaining questions appear in the Fighter remake card in Pending reviews.

Before publishing: 68 focused Python tests and 194 focused Node tests passed, the site built, and the actual compiled character checks passed. Full tests and deployment run through GitHub Actions after pushing main. The frozen engine test archive was not changed.
