"""Source-owned item training choices validate without parsing printed prose."""

from copy import deepcopy
import unittest

from odnd.character.character_automation import mechanics
from tests.fixture_data import FixtureTestCase


def field(key="weapon", kind="weapon", **changes):
    return {"key": key, "label": key, "type": kind, **changes}


class TrainingItemChoiceSchemaTests(FixtureTestCase):
    def validate(self, choices, **changes):
        return mechanics({"choices": choices, **changes}, "training selector fixture")

    def test_individual_weapon_filters_and_tools_are_declared_selectors(self):
        choices = [field(weaponTypes=["simple"], weaponScopes=["melee", "thrown"],
                         weaponGroups=["simple blades", "blades"], weaponProperties=["agile", "balanced"], count="2"),
                   field("tools", "tool", count=2)]
        before = deepcopy(choices)
        rule = self.validate(choices, effects=[{"target": "proficiencies.weapons", "choice": "weapon"},
                                               {"target": "proficiencies.tools", "choice": "tools"}])
        self.assertEqual(rule["choices"][0]["count"], 2)
        self.assertEqual(rule["choices"][0]["weaponScopes"], ["melee", "thrown"])
        self.assertEqual(rule["choices"][1]["type"], "tool")
        self.assertEqual(choices, before)

    def test_literal_dynamic_types_include_named_weapons_and_tools(self):
        dynamic = field("training", "text", typeByChoice={"choice": "kind", "types": {"arms": "weapon", "craft": "tool", "language": "text"}})
        kind = field("kind", "select", options=[{"id": key, "name": key} for key in ("arms", "craft", "language")])
        rule = self.validate([dynamic, kind])
        self.assertEqual([row["key"] for row in rule["choices"]], ["kind", "training"])
        self.assertEqual(rule["choices"][1]["typeByChoice"]["types"]["arms"], "weapon")

    def test_item_selectors_keep_existing_owned_count_and_branch_controls(self):
        route = field("route", "select", count=2, repeat=True, options=[{"id": "arms", "name": "Arms"}, {"id": "craft", "name": "Craft"}])
        weapons = field(perChoice={"choice": "route", "includes": "arms"}, weaponTypes=["martial"])
        tools = field("tools", "tool", perChoice={"choice": "route", "includes": "craft"})
        rule = self.validate([tools, weapons, route])
        self.assertEqual([row["key"] for row in rule["choices"]], ["route", "tools", "weapon"])
        self.assertEqual(rule["choices"][1]["perChoice"], {"choice": "route", "includes": "craft"})

    def test_unknown_empty_duplicate_and_misplaced_filters_fail_at_the_source(self):
        for choice in (field(weaponTypes=["exotic"]), field(weaponScopes=["near"]),
                       field(weaponProperties=["unbalanced"]), field(weaponTypes=[]),
                       field(weaponScopes=["melee", "melee"]), field(weaponGroups=[]),
                       field(weaponProperties="agile"), field(weaponGroups=[1]),
                       field("tools", "tool", weaponTypes=["simple"]),
                       field("text", "text", weaponScopes=["melee"]),
                       field(trainedOnly=True)):
            with self.subTest(choice=choice), self.assertRaisesRegex(ValueError, "training selector fixture"):
                self.validate([choice])

    def test_conditional_fixed_training_bundles_share_the_strict_grant_map(self):
        route = field("route", "select", options=[{"id": "shields", "name": "Both shields"}, {"id": "other", "name": "Other"}])
        effect = {"when": {"choice": "route", "includes": "shields"},
                  "proficiencies": {"armor": ["Light shields", "Heavy shields"], "tools": ["Fixture tools"]}}
        rule = self.validate([route], effects=[effect])
        self.assertEqual(rule["effects"], [effect])

    def test_conditional_training_requires_a_valid_condition_and_no_other_operation(self):
        route = field("route", "select", options=[{"id": "shields", "name": "Both shields"}])
        valid = {"when": {"choice": "route", "includes": "shields"}, "proficiencies": {"armor": ["Light shields"]}}
        for effect in ({"proficiencies": {"armor": ["Light shields"]}},
                       {**valid, "add": {"ac": 1}}, {**valid, "target": "proficiencies.armor", "choice": "route"},
                       {**valid, "amountFrom": {"ability": "str", "basis": "modifier"}},
                       {**valid, "proficiencies": {"skills": ["Survival"]}},
                       {**valid, "proficiencies": {"armor": "Light shields"}},
                       {**valid, "proficiencies": {"armor": [1]}},
                       {**valid, "when": {"choice": "missing", "includes": "shields"}},
                       {**valid, "when": {"choice": "route", "includes": "typo"}}):
            with self.subTest(effect=effect), self.assertRaisesRegex(ValueError, "training selector fixture"):
                self.validate([route], effects=[effect])


if __name__ == "__main__":
    unittest.main()
