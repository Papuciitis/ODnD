"""Validate generic training controls and source-defined extra spell counts."""

from tests.fixture_data import FixtureTestCase
import unittest
from odnd.character.character_automation import mechanics


def field(key, kind="skill", **changes):
    return {"key": key, "label": key, "type": kind, **changes}


def counter(**changes):
    return {**field("rounding", "derived-count", basis="proficiency", divisor=2, rounding="choice"), **changes}


def spells(**changes):
    return field("learn-more", "spell", countFrom="rounding", level=1,
                 maximumLevel={"castingTradition": "oath", "fallback": 1}, traditions=["oath"], **changes)


class TrainingAndSpellChoiceSchemaTests(FixtureTestCase):
    def validate(self, choices, **changes):
        return mechanics({"choices": choices, **changes}, "training/spell test")

    def test_training_dependencies_and_alternative_completion_are_declared(self):
        rule = self.validate([field("expertise", rankAtLeast=1, excludeChoices=["lose-skill"], satisfiedBy=["expert-tool"]),
                              field("expert-tool", "text", optional=True), field("lose-skill", rankAtLeast=1)])
        self.assertLess([item["key"] for item in rule["choices"]].index("lose-skill"),
                        [item["key"] for item in rule["choices"]].index("expertise"))
        self.assertEqual(next(row for row in rule["choices"] if row["key"] == "expertise")["satisfiedBy"], ["expert-tool"])

    def test_training_projection_targets_and_proficiency_suffix_are_supported(self):
        rule = self.validate([field("groups", "weapon-group", count=2), field("lose", rankAtLeast=1), field("tool", "text")], effects=[
            {"target": "weaponGroups", "choice": "groups"}, {"target": "removedSkills", "choice": "lose"},
            {"target": "proficiencies.tools", "choice": "tool", "suffix": " (expertise)"}])
        self.assertEqual(rule["effects"][2]["suffix"], " (expertise)")

    def test_invalid_training_fields_references_and_suffix_targets_fail(self):
        for choices in ([field("skill", rankAtLeast=0)], [field("skill", rankAtLeast=True)],
                        [field("text", "text", rankAtLeast=1)],
                        [field("skill", excludeChoices=["missing"])], [field("skill", excludeChoices=["skill"])],
                        [field("a", excludeChoices=["b"]), field("b", excludeChoices=["a"])],
                        [field("skill", satisfiedBy=["missing"])], [field("skill", satisfiedBy=["skill"])],
                        [field("skill", satisfiedBy=["tool", "tool"]), field("tool", "text")]):
            with self.subTest(choices=choices), self.assertRaises(ValueError):
                self.validate(choices)
        for effect in ({"target": "skills", "choice": "skill", "suffix": " (expert)"},
                       {"target": "removedSkills", "choice": "skill", "amount": 2},
                       {"target": "proficiencies.tools", "choice": "skill", "suffix": 7}):
            with self.subTest(effect=effect), self.assertRaises(ValueError):
                self.validate([field("skill")], effects=[effect])

    def test_derived_count_references_are_ordered_and_tradition_caps_validated(self):
        rule = self.validate([spells(), counter()])
        self.assertEqual([row["key"] for row in rule["choices"]], ["rounding", "learn-more"])
        self.assertEqual(rule["choices"][1]["maximumLevel"], {"castingTradition": "oath", "fallback": 1})

    def test_false_upgrade_flag_is_normalized_before_count_conflicts(self):
        rule = self.validate([counter(), spells(upgradeable="false")])
        self.assertIs(rule["choices"][1]["upgradeable"], False)

    def test_count_driven_ability_choice_cannot_be_a_single_casting_attribute(self):
        with self.assertRaisesRegex(ValueError, "single ability choice"):
            self.validate([counter(), field("casting", "ability", abilities=["int", "cha"], countFrom="rounding"),
                           field("learn", "spell", level=1, traditions=["arcane"], grantSpell={"abilityChoice": "casting"})])

    def test_invalid_count_sources_and_conflicting_counts_fail(self):
        for choices in ([spells()], [field("rounding"), spells()],
                        [counter(divisor=0)], [counter(divisor=True)], [counter(divisor=1.5)],
                        [{**counter(), "basis": "unknown"}], [{**counter(), "rounding": "guess"}],
                        [counter(), spells(count=2)], [counter(), spells(countByLevel=[{"level": 2, "count": 2}])],
                        [counter(), spells(perChoice={"choice": "rounding", "includes": "1"})],
                        [counter(), spells(upgradeable=True)], [counter(count=2)],
                        [counter(), {**spells(), "maximumLevel": {"castingTradition": "unknown"}}],
                        [counter(), {**spells(), "maximumLevel": {"castingTradition": "oath", "fallback": -1}}],
                        [counter(), {**spells(), "maximumLevel": {"castingTradition": "oath", "execute": "code"}}]):
            with self.subTest(choices=choices), self.assertRaises(ValueError):
                self.validate(choices)


if __name__ == "__main__":
    unittest.main()
