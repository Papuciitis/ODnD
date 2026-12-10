"""Archetypes belong to one parent-class slot, independently of feature timing."""
from copy import deepcopy
import unittest

from odnd.character.character_rules import compile_owners


class ArchetypeStagesTests(unittest.TestCase):
    def sections(self, *, first_level=4, menu="", declaration=None):
        path = {"sections": [{"heading": "Path feature", "body": f"At {first_level}th host level, gain a feature."}]}
        if declaration is not None:
            path["archetype_level"] = declaration
        return [{"key": "classes", "entries": [
            {"name": "Host", "group": "Base class", "details": {"sections": [
                {"heading": "First archetype", "body": "At 4th level, choose an archetype." + menu},
                {"heading": "Second archetype", "body": "At 7th level, choose an archetype."},
                {"heading": "Third archetype", "body": "At 10th level, choose an archetype."},
            ]}},
            {"name": "Unregistered Path", "group": "Host archetypes", "details": path},
        ]}]

    def profile(self, sections):
        return compile_owners(sections)["archetypes"][0]

    def test_native_parent_menu_sets_stage_before_the_first_feature(self):
        sections = self.sections(first_level=8, menu="\n\n* Unregistered Path - A path with a later first feature.")
        profile = self.profile(sections)
        self.assertEqual(profile.get("archetypeLevel"), 4)
        self.assertEqual(profile["features"][0]["level"], 8)

    def test_feature_progression_keeps_its_levels_after_fixed_stage_inference(self):
        sections = self.sections()
        sections[0]["entries"][1]["details"]["sections"] += [
            {"heading": "Later feature", "body": "At 5th host level, gain a later feature."},
            {"heading": "Final feature", "body": "At 6th host level, gain the final feature."},
        ]
        profile = self.profile(sections)
        self.assertEqual(profile.get("archetypeLevel"), 4)
        self.assertEqual([feature["level"] for feature in profile["features"]], [4, 5, 6])

    def test_explicit_native_stage_does_not_move_its_first_feature(self):
        profile = self.profile(self.sections(first_level=8, declaration=7))
        self.assertEqual(profile.get("archetypeLevel"), 7)
        self.assertEqual(profile["features"][0]["level"], 8)
        for invalid in (False, 0, "4.5", 5):
            with self.subTest(invalid=invalid), self.assertRaisesRegex(ValueError, "archetype_level"):
                self.profile(self.sections(declaration=invalid))

    def test_off_slot_feature_timing_retains_first_currently_legal_slot_and_warns(self):
        profile = self.profile(self.sections(first_level=5))
        self.assertEqual(profile.get("archetypeLevel"), 7)
        self.assertEqual(profile["features"][0]["level"], 5)
        self.assertTrue(any("review" in warning.lower() for warning in profile["warnings"]))

    def test_empty_draft_keeps_the_parent_fallback_with_a_warning(self):
        sections = self.sections()
        sections[0]["entries"][1]["details"] = {"status": "Unfinished draft", "sections": []}
        profile = self.profile(sections)
        self.assertEqual(profile.get("archetypeLevel"), 4)
        self.assertEqual(profile["features"], [])
        self.assertTrue(profile["warnings"])

    def test_conflicting_native_parent_menus_do_not_pick_an_arbitrary_stage(self):
        sections = self.sections(menu="\n\n* Unregistered Path")
        sections[0]["entries"][0]["details"]["sections"][1]["body"] += "\n\n* Unregistered Path"
        before = deepcopy(sections)
        with self.assertRaisesRegex(ValueError, "archetype.*(?:stage|level)|(?:stage|level).*archetype"):
            self.profile(sections)
        self.assertEqual(sections, before)
