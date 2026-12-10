"""Context facts and operations reject unsupported or ambiguous declarations."""

from tests.fixture_data import FixtureTestCase
import unittest
from odnd.character.check_rules import context_rule, fields, rules


class CheckRuleTests(FixtureTestCase):
    def rule(self, **changes):
        return context_rule({"match": {"field": "target.magical", "equals": False},
                             "effects": {"advantage": True}, **changes}, "unregistered source")

    def test_nested_target_restrictions_preserve_false_and_numeric_gates(self):
        declaration = self.rule(match={"all": [{"field": "target.kind", "in": ["object", "structure"]},
                                             {"any": [{"field": "target.magical", "equals": "false"},
                                                      {"field": "actor.level", "minimum": "6"}]}]},
                                effects={"advantage": "true", "damageMultiplier": {"factor": "2", "scope": "total"}})
        self.assertIs(declaration["match"]["all"][1]["any"][0]["equals"], False)
        self.assertEqual(declaration["effects"]["damageMultiplier"], {"factor": 2, "scope": "total"})

    def test_predicates_are_type_checked_and_unknown_paths_fail(self):
        bad = [{"field": "target.unknown", "equals": True}, {"field": "target.magical", "equals": 0},
               {"field": "target.distance", "equals": True}, {"field": "target.kind", "equals": "door"},
               {"field": "target.distance", "minimum": "far"}, {"field": "roll.ability", "equals": "luck"},
               {"field": "target.magical", "minimum": 1}, {"field": "roll.tags", "equals": ["door"]},
               {"field": "target.distance", "minimum": 20, "maximum": 10}]
        for predicate in bad:
            with self.subTest(predicate=predicate), self.assertRaisesRegex(ValueError, "unregistered source"):
                self.rule(match=predicate)

    def test_lists_use_scalar_membership_and_nonempty_intersection(self):
        result = self.rule(match={"field": "target.tags", "in": ["door", "restraint"]})
        self.assertEqual(result["match"]["in"], ["door", "restraint"])
        self.assertEqual(self.rule(match={"not": {"field": "target.tags", "equals": "fragile"}})["match"]["not"]["equals"], "fragile")

    def test_empty_or_mixed_boolean_forms_fail(self):
        for predicate in ({}, {"all": []}, {"not": {}}, {"any": [], "not": {}},
                          {"field": "target.kind", "equals": "object", "in": ["object"]},
                          {"field": "target.tags", "in": []}):
            with self.subTest(predicate=predicate), self.assertRaises(ValueError):
                self.rule(match=predicate)

    def test_damage_and_roll_effects_are_literal_and_explicit(self):
        result = self.rule(effects={"rollBonus": "-2", "damageBonus": {"amount": "3", "type": "fire"},
                                    "damageMultiplier": {"factor": 2, "scope": "total"}})
        self.assertEqual(result["effects"]["rollBonus"], -2)
        self.assertEqual(result["effects"]["damageBonus"], {"amount": 3, "type": "fire"})
        for effect in ({}, {"execute": "code"}, {"damageMultiplier": {"factor": 2}},
                       {"damageMultiplier": {"factor": 0, "scope": "total"}},
                       {"rollBonus": True}, {"damageBonus": {"amount": 1, "extra": 2}}, {"advantage": False}):
            with self.subTest(effect=effect), self.assertRaises(ValueError):
                self.rule(effects=effect)

    def test_malformed_scope_values_report_the_source_instead_of_type_errors(self):
        for scope in ([], {}, True, False):
            with self.subTest(scope=scope), self.assertRaisesRegex(ValueError, "unregistered source"):
                self.rule(scope=scope)

    def test_literal_bonus_dice_validate_bounds_and_sign(self):
        value = self.rule(effects={"rollDice": [{"count": 2, "sides": 6}, {"count": 1, "sides": 3, "sign": -1}]})
        self.assertEqual(value["effects"]["rollDice"][0]["sign"], 1)
        for dice in ([], [{"count": 0, "sides": 6}], [{"count": 21, "sides": 6}],
                     [{"count": 1, "sides": 1}], [{"count": True, "sides": 6}],
                     [{"count": 1, "sides": 1001}], [{"count": 1, "sides": 6, "sign": 0}]):
            with self.subTest(dice=dice), self.assertRaises(ValueError):
                self.rule(effects={"rollDice": dice})

    def test_compiler_bonus_die_integer_strings_normalize(self):
        value = self.rule(effects={"rollDice": [{"count": "1", "sides": "6", "sign": "-1"}]})
        self.assertEqual(value["effects"]["rollDice"], [{"count": 1, "sides": 6, "sign": -1}])

    def test_metadata_copies_cannot_change_later_validation(self):
        metadata = fields()
        metadata["target.kind"]["options"].append("forged")
        with self.assertRaises(ValueError):
            self.rule(match={"field": "target.kind", "equals": "forged"})
        self.assertEqual(len(rules([self.rule()], "batch")), 1)


if __name__ == "__main__":
    unittest.main()
