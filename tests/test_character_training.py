"""Sequential training declarations are validated before reaching the browser."""

from tests.fixture_data import FixtureTestCase
from copy import deepcopy
import unittest

try:
    from odnd.character.character_training import training_progressions
except ImportError:
    training_progressions = None
from odnd.character.character_automation import effects


def progression(**changes):
    return {"key": "defense", "proficiency": "armor", "tiers": [
        {"id": "first", "label": "First training", "matches": ["light armor"],
         "proficiencies": ["light armor"], "requires": {"ability": "str", "minimum": "12"}},
        {"id": "second", "label": "Second training", "matches": ["heavy armor", "all armor"],
         "proficiencies": ["heavy armor", "heavy shields"]}],
        "terminal": {"id": "bonus", "label": "Block bonus", "effects": {"blockCheck": "2"}}, **changes}


class TrainingProgressionSchemaTests(FixtureTestCase):
    def test_malformed_proficiency_container_has_a_source_labeled_error(self):
        with self.assertRaisesRegex(ValueError, "Fixture training"):
            training_progressions([progression(proficiency=[])], "Fixture training", effects)

    def validate(self, rows):
        self.assertTrue(callable(training_progressions), "a reusable training progression validator is required")
        return training_progressions(rows, "Fixture training", effects)

    def test_normalizes_requirements_and_terminal_effects_without_mutating_input(self):
        raw = [progression(choice={"key": "armor", "label": "Next armor training"}, rebase="current-class")]
        before = deepcopy(raw)
        actual = self.validate(raw)[0]
        self.assertEqual(actual["tiers"][0]["requires"], {"ability": "str", "minimum": 12})
        self.assertEqual(actual["terminal"]["effects"], {"blockCheck": 2})
        self.assertEqual(actual["choice"]["key"], "armor")
        self.assertEqual(raw, before)

    def test_rejects_unknown_fields_empty_tiers_and_duplicate_identifiers(self):
        bad = [progression(execute="code"), progression(tiers=[]), progression(proficiency="invented"),
               progression(rebase="everything"), progression(choice={"key": "constructor", "label": "Bad"})]
        duplicate = progression()
        duplicate["terminal"]["id"] = "first"
        bad.append(duplicate)
        for rule in bad:
            with self.subTest(rule=rule), self.assertRaisesRegex(ValueError, "Fixture training"):
                self.validate([rule])
        with self.assertRaisesRegex(ValueError, "duplicate"):
            self.validate([progression(), progression()])

    def test_tiers_require_declared_matches_and_grants_and_only_ability_thresholds(self):
        for patch in ({"matches": []}, {"proficiencies": []}, {"requires": {"skill": "Athletics", "minimum": 12}},
                      {"requires": {"ability": "str", "minimum": True}}, {"effects": {"blockCheck": 1}}):
            rule = progression()
            rule["tiers"][0].update(patch)
            with self.subTest(patch=patch), self.assertRaisesRegex(ValueError, "Fixture training"):
                self.validate([rule])
        rule = progression(terminal={"id": "bonus", "label": "Bonus", "effects": {"javascript": 1}})
        with self.assertRaisesRegex(ValueError, "Fixture training"):
            self.validate([rule])


if __name__ == "__main__":
    unittest.main()
