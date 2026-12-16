"""Generic nonspell entries can own statblocks and reference shared monsters."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data
from pathlib import Path
import tempfile
import unittest
import yaml


class EmbeddedSummonTests(FixtureTestCase):
    def compile(self, summons, monsters=None):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            owner = {"name": "Summon imp", "group": "Occult", "effect": "Keep the spell rules", "summons": summons}
            (root / "spells.yaml").write_text(yaml.safe_dump({"section": "rules", "entries": [owner]}, sort_keys=False), encoding="utf-8")
            if monsters:
                (root / "monsters.yaml").write_text(yaml.safe_dump({"section": "monsters", "entries": monsters}), encoding="utf-8")
            return {section["key"]: section for section in compile_data(root)}

    def test_embedded_statblock_becomes_a_normal_monster_and_existing_reader_reference(self):
        sections = self.compile([{"monster": {"name": "Imp", "group": "Spell servants", "hp": "3d4 + casting bonus", "ac": "9 + casting bonus"}, "notes": "Use this casting's bonus"}])
        owner = sections["rules"]["entries"][0]
        monster = sections["monsters"]["entries"][0]
        self.assertEqual(owner["details"]["effect"], "Keep the spell rules")
        self.assertEqual(owner["details"]["summons"], [{"monster": "Imp", "notes": "Use this casting's bonus"}])
        self.assertEqual((monster["name"], monster["group"], monster["source"]), ("Imp", "Spell servants", "spells.yaml"))
        self.assertEqual(monster["details"], {"hp": "3d4 + casting bonus", "ac": "9 + casting bonus"})

    def test_shared_name_reference_uses_existing_monster(self):
        sections = self.compile([{"monster": "Imp"}], [{"name": "Imp", "hp": "10"}])
        self.assertEqual(len(sections["monsters"]["entries"]), 1)

    def test_nested_embedded_statblock_matches_the_equivalent_flat_entry(self):
        for group in (None, "Spell servants"):
            with self.subTest(group=group):
                flat = {"name": "Moth", "hp": "3d4 + casting bonus", "ac": "9 + casting bonus", "encounter_theme": "Airships"}
                nested = {"name": "Moth", "details": {"hp": flat["hp"], "ac": flat["ac"], "encounter_theme": flat["encounter_theme"]}}
                if group is not None:
                    flat["group"] = nested["group"] = group
                expected = self.compile([{"monster": flat, "notes": "Use this casting's bonus"}])
                actual = self.compile([{"monster": nested, "notes": "Use this casting's bonus"}])
                self.assertEqual(actual, expected)
                monster = actual["monsters"]["entries"][0]
                self.assertEqual(monster["group"], group or "Summoned creatures")
                self.assertEqual(monster["source"], "spells.yaml")
                self.assertEqual(monster["details"]["encounter_theme"], "Airships")

    def test_embedded_entry_shape_and_reference_fields_are_validated(self):
        block = {"name": "Moth", "details": {"hp": "9"}}
        for summons, message in [
            ([{"monster": block, "unknown": "Not a summon field"}], "unknown summon fields"),
            ([{"monster": {**block, "hp": "10"}}], "details.*flat"),
            ([{"monster": {"name": "Moth", "details": "Printed note."}}], "details must be a mapping"),
            ([{"monster": {"name": "Moth", "details": {"hp": "9", "encounter_theme": []}}}], "encounter_theme must be nonempty text"),
        ]:
            with self.subTest(message=message), self.assertRaisesRegex(ValueError, "spells.yaml:.*" + message):
                self.compile(summons)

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
