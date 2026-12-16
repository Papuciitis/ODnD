"""Guard the full workbook conversion against dropped rows and broken gear links."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT

from pathlib import Path
from collections import Counter
import importlib.util
import json
import re
import unittest
import yaml
from odnd.catalog.compiler import RulesLoader


ROOT = Path(__file__).resolve().parents[1]
EXPECTED = {"Common": 43, "Uncommon": 67, "Rare": 75, "Very Rare": 63, "Legendary": 48, "Artifact": 4}


def authored_magic_item_records():
    data_root = FIXTURE_ROOT / "data"
    for path in sorted(data_root.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in {".yaml", ".yml"}:
            continue
        document = yaml.load(path.read_text(encoding="utf-8-sig"), Loader=RulesLoader)
        for collection in document if isinstance(document, list) else [document]:
            if isinstance(collection, dict) and collection.get("section") == "magic-items":
                for entry in collection["entries"]:
                    yield path.relative_to(data_root).as_posix(), collection, entry


class MagicItemTests(FixtureTestCase):
    @classmethod
    def setUpClass(cls):
        cls.sections = {section["key"]: section for section in compile_data()}
        cls.items = cls.sections["magic-items"]["entries"]
        cls.source = json.loads((FIXTURE_ROOT / "data/magic-items/source/workbook.json").read_text(encoding="utf-8"))

    def test_named_crafted_equipment_is_only_in_the_magic_item_compendium(self):
        names = {"Weighted Battleaxe", "Emberforged Shortsword", "The Hornbreaker Mace",
                 "Warden's Breastplate", "Silverfang Dagger", "Blackstone Tower Shield",
                 "Steeltooth Pike", "Beast Fang (Greatsword)"}
        for name in names:
            with self.subTest(item=name):
                matches = [entry for entry in self.items if entry["name"] == name]
                self.assertEqual(len(matches), 1)
                self.assertFalse(any(entry["name"] == name for entry in self.sections["items"]["entries"]))
                self.assertIn(matches[0]["details"]["category"], {"weapons", "armor-shields"})

    def test_catalog_covers_every_authored_item_without_a_fixed_total(self):
        authored = Counter()
        for source, document, entry in authored_magic_item_records():
            group = (entry.get("details", entry).get("rarity", document["rarity"])
                     if "rarity" in document else entry.get("group", ""))
            authored[(source, group.strip(), entry["name"].strip())] += 1
        self.assertEqual(Counter((entry["source"], entry["group"], entry["name"])
                                 for entry in self.items), authored)
        identities = [entry["entryId"] for entry in self.items]
        self.assertTrue(all(isinstance(identity, str) and identity.strip() for identity in identities))
        self.assertEqual(len(identities), len(set(identities)), "Every item needs a unique entry reference")

    def test_every_workbook_item_has_one_conversion_and_verbatim_provenance(self):
        referenced = [entry for entry in self.items if entry["details"].get("source_ref")]
        by_id = {entry["details"].get("id"): entry for entry in referenced}
        self.assertEqual(len(by_id), len(referenced), "Every imported item needs a unique stable ID")
        self.assertNotIn(None, by_id)
        self.assertNotIn("", by_id)
        self.assertGreaterEqual(len(referenced), 300)
        by_reference = {entry['details']['source_ref']: entry for entry in referenced}
        self.assertEqual(len(by_reference), len(referenced))
        for sheet in self.source:
            rarity = sheet["name"]
            self.assertIn(rarity, EXPECTED)
            rows = sheet["rows"][1:]
            self.assertEqual(len(rows), EXPECTED[rarity])
            for row in rows:
                name_cell = next(key for key in row if re.fullmatch(r"A\d+", key))
                number = name_cell[1:]
                reference = f"Magic item generator.xlsx — {rarity}!A{number}:D{number}"
                with self.subTest(item=reference):
                    entry = by_reference[reference]
                    details = entry["details"]
                    # Current names, prices and rarity remain editable; provenance does not.
                    self.assertEqual(details["source_name"], row[name_cell])
                    self.assertEqual(details["source_rarity"], rarity)
                    self.assertEqual(details["source_price"], row.get("B" + number, ""))
                    self.assertEqual(details["source_attunement"], row.get("C" + number, ""))
                    self.assertEqual(details["original_5e"], row.get("D" + number, "No description supplied in workbook."))
                    self.assertEqual(details["source_ref"], f"Magic item generator.xlsx — {rarity}!A{number}:D{number}")
                    for field in ("desc", "conversion_notes", "type", "attunement", "rarity", "price"):
                        self.assertTrue(str(details.get(field, "")).strip(), f"Missing {field}")
                    self.assertNotRegex(details["desc"], r"\\u[0-9a-fA-F]{4}")
                    self.assertNotRegex(details["desc"].lower(), r"\b(?:refer to|use|see) (?:the )?5e\b")
                    self.assertTrue(entry["source"].startswith("magic-items/"))

    def test_base_equipment_references_exist_and_are_unambiguous(self):
        mundane = self.sections["items"]["entries"]
        for entry in self.items:
            details = entry["details"]
            if details.get("base_item"):
                with self.subTest(item=entry["name"]):
                    matches = [item for item in mundane if item["name"].casefold() == details["base_item"].casefold()]
                    self.assertEqual(len(matches), 1, details["base_item"])
            if details.get("magic_bonus") is not None:
                with self.subTest(item=entry["name"]):
                    self.assertRegex(str(details["magic_bonus"]), r"^-?\d+$")

    def test_imported_authoring_rows_keep_only_rules_and_one_evidence_reference(self):
        count = 0
        for source, document, entry in authored_magic_item_records():
            fields = entry.get('details', entry)
            if 'rarity' not in document or not fields.get('reference'):
                continue
            with self.subTest(source=source, item=entry['name']):
                count += 1
                self.assertTrue(document['rarity'])
                self.assertTrue(fields['reference'])
                self.assertFalse({'id', 'group', 'original_5e', 'conversion_notes'} & fields.keys())
                self.assertFalse(any(key.startswith('source_') for key in fields))
                self.assertIsInstance(fields.get('desc'), str)
                self.assertTrue(fields['desc'].strip())
        self.assertEqual(count, sum(bool(entry.get('magicSource', {}).get('reference')) for entry in self.items))

    def test_every_converted_item_has_a_reviewed_category(self):
        categories = {"weapons", "armor-shields", "wearables", "spellcasting", "scrolls", "consumables", "misc"}
        for entry in self.items:
            with self.subTest(item=entry["name"]):
                self.assertIn(entry["details"].get("category"), categories)
        self.assertEqual({entry["details"]["category"] for entry in self.items}, categories)

    def test_snapshot_can_be_reproduced_from_preserved_workbook(self):
        spec = importlib.util.spec_from_file_location("extract_magic", ROOT / "scripts/extract-magic-workbook.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        self.assertEqual(module.extract(FIXTURE_ROOT / "data/magic-items/source/Magic-item-generator.xlsx"), self.source)

    def test_conversion_conventions_are_in_the_rules_compendium(self):
        names = {entry["name"] for entry in self.sections["rules"]["entries"]}
        self.assertTrue({"Using converted magic items", "Magic item attunement", "Magic items and Block", "Casting and tracking item powers"} <= names)


if __name__ == "__main__":
    unittest.main()
