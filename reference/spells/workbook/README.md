# Supplied spell workbook

This folder preserves the supplied `dnd spreadsheet (1).xlsx` and every nonempty row of its `spells` worksheet. It is outside the published site. The original workbook filename, worksheet, source URL and SHA-256 are recorded in `spells.json`; blank fields remain absent rather than receiving invented defaults.

`matches.yaml` records inspected title changes and possible counterparts whose identities need an author decision. These links do not approve either version. `overlap-audit.json` is the dated import investigation, including rejected superficial similarities and unresolved source rows. Its counts describe that investigation; the published coverage list is recalculated from the current catalog at every build.

The build automatically compares case and punctuation variants, including `&` and `and`, and includes all current spells with that title. Explicit title links add inspected renamed versions. If a current spell is removed, its comparison disappears or its remaining versions stay; the worksheet row remains in the coverage list. New matching spells appear automatically. An outdated optional title link does not prevent valid rule edits from deploying.

To update the evidence from another export, run from the repository root:

```powershell
.\.venv\Scripts\python.exe -m scripts.import_spell_workbook "path\to\workbook.xlsx"
```

The importer retains earlier XLSX backups and replaces the current row extraction. Review the title links after importing: they identify both worksheet row and source name, so a reordered sheet cannot silently inherit a different spell's alias. Current game rules are never overwritten by the importer.

Pending reviews shows both complete versions using the current site spell directly, including upgrades. A possible overlap is explicitly marked for identity confirmation. Creature names in the worksheet remain evidence; this import does not add or redefine monsters.

The user subsequently requested the missing worksheet spells in the normal spell list. Their current editable rules are in `data/spells/workbook-*.yaml`: 117 additions, including the 15 unresolved possible counterparts as distinct author-named spells. Each carries `source_workbook` provenance. Coverage links these additions directly, while comparisons against independent existing versions remain pending. A spell is not compared with its own source import as a new decision. The two missing-effect entries and copied Jackal TODO remain visibly flagged, and the unnamed worksheet row remains evidence only. Updating the preserved workbook does not overwrite the authored YAML.

Approved, Rejected, More review and notes are a separate browser notebook. They autosave in that browser and can be shared using Export backup / Import backup. Import merges records, with the imported decision and notes replacing a local record for the same source, group and name. These choices do not edit repository files or promote a spell.
