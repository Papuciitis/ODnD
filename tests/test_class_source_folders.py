"""Class folders expose authoring sources and carry local subclass mechanics."""

from pathlib import Path
import tempfile
import unittest

from odnd.character.character_rules import compile_character_rules
from odnd.catalog.compiler import compile_data


ROOT = Path(__file__).resolve().parents[1]


class ClassSourceFolderTests(unittest.TestCase):
    def test_existing_rules_and_supplements_share_their_owners_source(self):
        catalog = compile_data(ROOT / "data")
        classes = next(section["entries"] for section in catalog if section["key"] == "classes")
        by_name = {entry["name"]: entry["source"] for entry in classes}

        for name, source in (
            ("Class overview", "classes/overview.yaml"),
            ("Alchemist", "classes/alchemist/base.yaml"),
            ("Powder-keeper", "classes/alchemist/powder-keeper.yaml"),
            ("Occultist", "classes/occultist/base.yaml"),
            ("Occultist ritual options", "classes/occultist/base.yaml"),
            ("Spellblade", "classes/occultist/spellblade.yaml"),
            ("Spellblade art and exploit options", "classes/occultist/spellblade.yaml"),
        ):
            with self.subTest(entry=name):
                self.assertEqual(by_name[name], source)

    def test_nested_unregistered_subclass_links_to_its_base_and_compiles_its_local_option(self):
        with tempfile.TemporaryDirectory() as directory:
            data = Path(directory)
            folder = data / "classes" / "glasswright"
            folder.mkdir(parents=True)
            (folder / "base.yaml").write_text(
                """section: classes
entries:
- name: Glasswright
  group: Base class
  description: A maker who works with enchanted glass.
""",
                encoding="utf-8",
            )
            (folder / "dawn-glazier.yaml").write_text(
                """section: classes
entries:
- name: Dawn glazier
  group: Glasswright archetypes
  sections:
  - heading: Workshop practice
    body: |
      At 1st level, choose one:
      * Tempered panes - Temper glass as part of your rest.
  automation_rules:
  - feature: Workshop practice
    level: 1
    group: Choose features
    option: Tempered panes
    mechanics:
      effects:
      - add:
          restDice: 2
""",
                encoding="utf-8",
            )
            catalog = compile_data(data)

        classes = next(section["entries"] for section in catalog if section["key"] == "classes")
        self.assertEqual(
            {entry["name"]: entry["source"] for entry in classes},
            {
                "Glasswright": "classes/glasswright/base.yaml",
                "Dawn glazier": "classes/glasswright/dawn-glazier.yaml",
            },
        )

        metadata = compile_character_rules(catalog)
        (base,) = metadata["classes"]
        (subclass,) = metadata["archetypes"]
        self.assertEqual((base["name"], subclass["name"], subclass["className"]),
                         ("Glasswright", "Dawn glazier", "Glasswright"))
        (feature,) = subclass["features"]
        (choice,) = feature["choices"]
        (option,) = choice["options"]
        self.assertEqual(option["name"], "Tempered panes")
        self.assertEqual(metadata["automation"]["sources"][option["id"]]["effects"],
                         [{"add": {"restDice": 2}}])
