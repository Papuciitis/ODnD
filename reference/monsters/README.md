# Monster import reference

Edit published creature rules in [the family collections](../../data/monsters). Spell-owned creatures stay in the spell or review source that defines them.

- `collections/` preserves the previously converted collections and their old source paths. It includes the former browser replacement collection for historical comparison.
- `source/` preserves the original checked-in import snapshots, research, transcripts, and indexes. Paths inside historical evidence refer to the layout in use when that evidence was recorded.

Chronica and Tarta import commands read this evidence and write review files under `monster-import/`. Use `--check` to compare with the archived conversion without writing. Review proposed changes and apply the relevant rules directly to the owning family YAML.
