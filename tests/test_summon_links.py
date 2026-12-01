"""A spell owns its summon statblocks and can reference shared monsters."""
from pathlib import Path
import tempfile
import unittest
import yaml
from compiler import compile_data

class EmbeddedSummonTests(unittest.TestCase):
    def compile(self, summons, monsters=None):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            spell = {"name": "Summon imp", "group": "Occult", "effect": "Keep the spell rules", "summons": summons}
            (root / "spells.yaml").write_text(yaml.safe_dump({"section": "spells", "entries": [spell]}, sort_keys=False), encoding="utf-8")
            if monsters:
                (root / "monsters.yaml").write_text(yaml.safe_dump({"section": "monsters", "entries": monsters}), encoding="utf-8")
            return {section["key"]: section for section in compile_data(root)}

    def test_embedded_statblock_becomes_a_normal_monster_and_existing_reader_reference(self):
        sections = self.compile([{"monster": {"name": "Imp", "group": "Spell servants", "hp": "3d4 + casting bonus", "ac": "9 + casting bonus"}, "notes": "Use this casting's bonus"}])
        spell = sections["spells"]["entries"][0]
        monster = sections["monsters"]["entries"][0]
        self.assertEqual(spell["details"]["effect"], "Keep the spell rules")
        self.assertEqual(spell["details"]["summons"], [{"monster": "Imp", "notes": "Use this casting's bonus"}])
        self.assertEqual((monster["name"], monster["group"], monster["source"]), ("Imp", "Spell servants", "spells.yaml"))
        self.assertEqual(monster["details"], {"hp": "3d4 + casting bonus", "ac": "9 + casting bonus"})

    def test_shared_name_reference_uses_existing_monster(self):
        sections = self.compile([{"monster": "Imp"}], [{"name": "Imp", "hp": "10"}])
        self.assertEqual(len(sections["monsters"]["entries"]), 1)

    def test_referenced_name_must_identify_one_monster_across_groups(self):
        monsters = [{"name": "Servant", "group": "Fire"}, {"name": "servant", "group": "Ice"}]
        self.assertEqual(len(self.compile([], monsters)["monsters"]["entries"]), 2)
        with self.assertRaisesRegex(ValueError, "spells.yaml:.*ambiguous.*Servant"):
            self.compile([{"monster": "Servant"}], monsters)

    def test_dangling_duplicate_and_invalid_embedded_summons_fail_with_source(self):
        for summons, monsters, message in [
            ([{"monster": "Missing"}], None, "Unknown monster"),
            ([{"monster": {"name": "Imp"}}, {"monster": "Imp"}], None, "duplicate"),
            ([{"monster": {"name": "Imp"}}], [{"name": "Imp"}], "duplicate"),
            ([{"monster": {"hp": "10"}}], None, "name"),
        ]:
            with self.subTest(summons=summons), self.assertRaisesRegex(ValueError, "spells.yaml:.*" + message):
                self.compile(summons, monsters)

if __name__ == "__main__":
    unittest.main()
