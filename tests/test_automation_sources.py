"""Character mechanics are authored beside the entry they describe."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data
from copy import deepcopy
from pathlib import Path
import tempfile
import unittest
import yaml
from odnd.character.character_rules import compile_character_rules


class InlineAutomationTests(FixtureTestCase):
    def compile(self, rules):
        document = {"section": "classes", "entries": [{
            "name": "Local fighter", "group": "Base class",
            "sections": [{"heading": "Local training", "body": "At 1st level, choose one:\n* First - A local option."}],
            "automation_rules": rules,
        }]}
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "classes.yaml"
            source.write_text(yaml.safe_dump(document, sort_keys=False), encoding="utf-8")
            catalog = compile_data(Path(directory))
            return catalog, compile_character_rules(catalog)

    def test_relative_option_declaration_drives_the_existing_character_engine(self):
        catalog, metadata = self.compile([{
            "feature": "Local training", "level": 1,
            "group": "Choose features", "option": "First",
            "mechanics": {"effects": [{"add": {"restDice": 2}}]},
        }])
        cls = metadata["classes"][0]
        option = cls["features"][0]["choices"][0]["options"][0]
        self.assertEqual(metadata["automation"]["sources"][option["id"]]["effects"], [{"add": {"restDice": 2}}])
        entry = next(s for s in catalog if s["key"] == "classes")["entries"][0]
        self.assertNotIn("automation_rules", entry["details"])
        self.assertEqual(entry["details"]["sections"][0]["body"], "At 1st level, choose one:\n* First - A local option.")

    def test_invalid_relative_rules_report_the_owning_source(self):
        good = {"feature": "Local training", "mechanics": {"effects": [{"add": {"restDice": 1}}]}}
        for rules, message in [
            ([good, deepcopy(good)], "duplicate"),
            ([{**good, "entry": ["classes", "Base class", "Other"]}], "entry"),
            ([{**good, "mechanics": {"execute": "unsupported"}}], "unsupported"),
            ({"feature": "Local training"}, "list"),
        ]:
            with self.subTest(rules=rules), self.assertRaisesRegex(ValueError, "classes.yaml:.*" + message):
                self.compile(rules)

    def test_missing_local_feature_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "target must resolve once"):
            self.compile([{"feature": "Missing", "mechanics": {"effects": [{"add": {"restDice": 1}}]}}])

if __name__ == "__main__":
    unittest.main()
