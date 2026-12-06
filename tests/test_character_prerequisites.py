"""Source requirements retain readable text and reject ambiguous annotations."""

from tests.fixture_data import FixtureTestCase
from copy import deepcopy
import importlib
import importlib.util
import unittest


class PrerequisiteSchemaTests(FixtureTestCase):
    def validate(self, value):
        self.assertIsNotNone(importlib.util.find_spec("odnd.character.character_prerequisites"), "source prerequisite validator is required")
        return importlib.import_module("odnd.character.character_prerequisites").validate_requirements(value, ["arcane", "mystic", "oath", "occult"], "Renamed fixture.requirements")

    def test_readable_source_tree_is_validated_without_rewriting(self):
        source = [{"text": "Original printed sentence.", "all": ["13 Intelligence", {"any": [{"confirm": "One qualifying ability."}, {"casting": {"kind": "either", "traditions": ["arcane", "occult"]}}]}]}, {"text": "upgradeable cantrip", "nativeUpgrade": "cantrip"}]
        before = deepcopy(source)
        self.validate(source)
        self.assertEqual(source, before)
        self.validate("13 Intelligence")
        self.validate(["None", {"confirm": "Existing qualification."}])
        empty = []
        self.validate(empty)
        self.assertEqual(empty, [], "an empty root list naturally means no requirements")

    def test_malformed_annotations_fail_with_the_owner_label(self):
        bad = [None, 13, "", {}, {"confirm": ""}, {"confirm": "ok", "text": "not the old shape"},
               {"casting": {"kind": "spell", "traditions": []}},
               {"text": "Words", "casting": {"kind": "spell", "traditions": ["stellar"]}},
               {"text": "Words", "casting": {"kind": "spell", "traditions": [], "damage": "cold"}},
               {"text": "Words", "casting": {"kind": "spells", "traditions": []}},
               {"text": "Words", "casting": {"kind": "spell"}},
               {"text": "Words", "nativeUpgrade": "hex"}, {"text": "Words", "all": []}, {"text": "Words", "any": []},
               {"text": "Words", "any": "13 Intelligence"}, {"text": "Words", "all": ["None"], "any": ["None"]},
               {"text": "Words", "any": ["None"], "unknown": True}]
        for value in bad:
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, "Renamed fixture.requirements"):
                self.validate(value)

    def test_deep_or_oversized_trees_and_duplicate_traditions_are_rejected(self):
        deep = "None"
        for _ in range(10):
            deep = {"all": [deep]}
        for value in ([{"text": "Deep", "all": [deep]}], ["None"] * 101,
                      [{"text": "Duplicate", "casting": {"kind": "spell", "traditions": ["arcane", "arcane"]}}]):
            with self.subTest(value=value), self.assertRaises(ValueError):
                self.validate(value)


if __name__ == "__main__":
    unittest.main()
