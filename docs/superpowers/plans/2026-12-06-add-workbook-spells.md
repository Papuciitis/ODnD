# Add missing workbook spells

The user requests that the spreadsheet spells and cantrips absent from the normal site spell list be added using the current readable YAML format. Import the 117 unrepresented source entries, including the 15 unresolved possible counterparts as distinct author-named spells. Preserve current spells and their reviews. Keep missing source rules visibly incomplete rather than inventing them.

1. Author five new spell collections grouped by tradition and, for Oath, level range. Preserve literal rule text, levels, tags, higher-level rules, passives and structured named upgrade choices. Retain workbook provenance on each spell.
2. Resolve printed creature references through canonical `summon_links`; preserve spell-specific modifications and never embed or invent base profiles.
3. Keep the existing comparisons against independent current counterparts. In worksheet coverage, link newly added workbook spells directly and avoid creating identical self-comparisons. Possible counterparts remain unresolved.
4. Independently reconcile every imported rule word and number against all supplied cells, validate YAML/native upgrades, current catalogs, spell availability and existing calculations. Tests use synthetic engine scenarios or current declarations rather than a fixed authored inventory.
5. Append source ambiguities, import notes and patch notes. Keep the supplied original workbook outside the site. Commit and push on main, then verify the complete deployment and live spell list.
