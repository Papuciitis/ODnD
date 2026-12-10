"""Declared actions validate data without registering source names."""

from tests.fixture_data import FixtureTestCase
import unittest
from odnd.character.character_actions import actions, resources


class ActionSchemaTests(FixtureTestCase):
    def test_compiler_integer_strings_normalize_without_accepting_floats_or_booleans(self):
        value = resources([{"key": "favor", "maximum": "1"}], "Compiler source")
        self.assertEqual(value[0]["maximum"], 1)
        action = {"key": "focus", "costs": [{"resource": {"kind": "restDice"}, "amount": "1"}],
                  "roll": {"match": {"field": "roll.kind", "equals": "skill"}, "effects": {"advantage": True}}}
        self.assertEqual(actions([action], "Compiler source", set())[0]["costs"][0]["amount"], 1)
        for invalid in (True, 1.0, "1.0", "01", "+1", " 1"):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                resources([{"key": "favor", "maximum": invalid}], "Compiler source")

    def test_resources_keep_explicit_recovery_and_condition(self):
        value = resources([{"key": "favor", "label": "Favor", "maximum": 2,
                            "restoreOn": ["long"], "when": {"level": 3}}], "Unknown source")
        self.assertEqual(value[0]["restoreOn"], ["long"])
        self.assertEqual(value[0]["when"], {"level": 3})

    def test_actions_validate_local_cost_reference_and_shared_roll(self):
        value = actions([{"key": "focus", "label": "Focus", "costs": [
            {"resource": {"kind": "declared", "key": "favor"}, "amount": 1},
            {"resource": {"kind": "restDice"}, "amount": 2}],
            "roll": {"match": {"field": "roll.kind", "equals": "skill"},
                     "effects": {"rollDice": [{"count": 1, "sides": 6}]}}}], "Unknown source", {"favor"})
        self.assertEqual(value[0]["roll"]["effects"]["rollDice"][0]["sign"], 1)

    def test_invalid_resources_and_costs_fail_with_source_label(self):
        for row in ({"key": "x", "maximum": True}, {"key": "x", "maximum": -1},
                    {"key": "x", "maximum": 1, "restoreOn": ["combat"]}):
            with self.subTest(row=row), self.assertRaisesRegex(ValueError, "Unknown source"):
                resources([row], "Unknown source")
        valid = {"key": "x", "costs": [{"resource": {"kind": "declared", "key": "absent"}, "amount": 1}],
                 "roll": {"match": {"field": "roll.kind", "equals": "skill"}, "effects": {"advantage": True}}}
        with self.assertRaisesRegex(ValueError, "Unknown source"):
            actions([valid], "Unknown source", {"favor"})
        valid["costs"] = [{"resource": {"kind": "restDice"}, "amount": 0}]
        with self.assertRaisesRegex(ValueError, "Unknown source"):
            actions([valid], "Unknown source", set())

    def test_duplicate_keys_and_non_roll_effects_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "duplicate"):
            resources([{"key": "x", "maximum": 1}, {"key": "x", "maximum": 2}], "source")
        with self.assertRaisesRegex(ValueError, "roll"):
            actions([{"key": "x", "costs": [], "roll": {"match": {"field": "roll.kind", "equals": "attack"},
                     "effects": {"damageBonus": {"amount": 2}}}}], "source", set())


if __name__ == "__main__":
    unittest.main()
