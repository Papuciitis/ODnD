"""Contextual mechanics compile with the same inline authoring path as passives."""

from tests.fixture_data import FixtureTestCase
from copy import deepcopy
import json
import unittest
from odnd.character.character_automation import apply, mechanics


def rule(**changes):
    return {"match": {"field": "roll.kind", "equals": "attack"},
            "effects": {"advantage": True}, **changes}


class ContextAutomationTests(FixtureTestCase):
    def test_context_rules_validate_choice_and_level_gates(self):
        value = mechanics({"choices": [{"key": "element", "label": "Element", "type": "select",
                                         "options": [{"id": "fire", "name": "Fire"}]}],
                           "contextRules": [rule(when={"all": [{"choice": "element", "includes": "fire"},
                                                              {"level": 6, "basis": "character"}]})]}, "new source")
        self.assertEqual(value["contextRules"][0]["effects"], {"advantage": True})
        self.assertEqual(value["contextRules"][0]["when"]["all"][1]["level"], 6)

    def test_invalid_context_rule_conditions_fail_with_source_label(self):
        for condition in ({"choice": "absent", "includes": "fire"}, {"unknown": True}):
            with self.subTest(condition=condition), self.assertRaisesRegex(ValueError, "new source"):
                mechanics({"contextRules": [rule(when=condition)]}, "new source")

    def test_inline_condition_and_equipment_sources_register_context_without_fake_features(self):
        for section in ("conditions", "items", "magic-items"):
            entry = {"name": "Unregistered source", "group": "Fixtures", "entryId": json.dumps([section, "Fixtures", "Unregistered source"], separators=(",", ":")),
                     "details": {}, "automation": mechanics({"contextRules": [rule()]}, "new source")}
            metadata = {"classes": [], "archetypes": [], "races": []}
            apply(metadata, [{"key": section, "entries": [deepcopy(entry)]}])
            self.assertEqual(metadata["automation"]["sources"][entry["entryId"]]["contextRules"][0]["effects"], {"advantage": True})
            self.assertEqual(metadata["classes"], [])

    def test_condition_and_item_roots_reject_unconsumed_character_effects(self):
        for section in ("conditions", "items", "magic-items"):
            entry = {"name": "Invalid source", "group": "Fixtures", "entryId": json.dumps([section, "Fixtures", "Invalid source"], separators=(",", ":")),
                     "details": {}, "automation": mechanics({"effects": [{"add": {"hpFlat": 10}}]}, "new source")}
            with self.subTest(section=section), self.assertRaisesRegex(ValueError, "context"):
                apply({"classes": [], "archetypes": [], "races": []}, [{"key": section, "entries": [entry]}])


if __name__ == "__main__":
    unittest.main()
