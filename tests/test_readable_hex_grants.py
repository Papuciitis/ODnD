"""Readable hex quantities compile to the existing selection operations."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data
from copy import deepcopy
from pathlib import Path
import tempfile
import unittest
import yaml
from odnd.character.character_automation import mechanics


def readable_grants():
    return {
        "casting_ability": {"choices": ["dex", "wis"], "default": "wis"},
        "tiers": {
            "minor": {"options": [
                {"name": "Two minor hexes", "hexes": {"minor": 2}},
                {"name": "One minor hex and +1 ability", "hexes": {"minor": 1}, "ability_bonus": 1},
            ]},
            "major": {"requires": {"more": "minor", "than": "major", "by": 2}, "options": [
                {"name": "One major and one minor hex", "hexes": {"major": 1, "minor": 1}},
                {"name": "One major hex and +1 ability", "hexes": {"major": 1}, "ability_bonus": 1},
            ]},
            "greater": {"requires": {"more": "major", "than": "greater", "by": 2}, "options": [
                {"name": "One greater and two minor hexes", "hexes": {"greater": 1, "minor": 2}},
                {"name": "One greater and one major hex", "hexes": {"greater": 1, "major": 1}},
                {"name": "One greater hex and +1 ability", "hexes": {"greater": 1}, "ability_bonus": 1},
            ]},
        },
    }


class ReadableHexGrantTests(FixtureTestCase):
    def compile_rule(self, grants=None, **extra):
        try:
            return mechanics({"hex_grants": grants if grants is not None else readable_grants(), **extra}, "local gifts")
        except ValueError as exc:
            self.fail(f"Readable hex grants should compile through the shared mechanics validator: {exc}")

    def test_seven_bundles_keep_quantities_gates_manual_costs_and_bonus(self):
        raw = readable_grants()
        original = deepcopy(raw)
        rule = self.compile_rule(raw, repeatLimit=100)
        self.assertEqual(raw, original, "compiling must not mutate authored data")
        fields = {row["key"]: row for row in rule["choices"]}
        bundle_ids = ["minor2", "minor-ability", "major-minor", "major-ability", "greater-minor2", "greater-major", "greater-ability"]
        self.assertEqual([option["id"] for option in fields["bundle"]["options"]], bundle_ids)
        self.assertEqual(fields["hex-Minor"]["countByChoice"]["counts"], {"minor2": 2, "minor-ability": 1, "major-minor": 1, "greater-minor2": 2})
        self.assertEqual(fields["hex-Major"]["countByChoice"]["counts"], {"major-minor": 1, "major-ability": 1, "greater-major": 1})
        self.assertEqual(fields["hex-Greater"]["countByChoice"]["counts"], {"greater-minor2": 1, "greater-major": 1, "greater-ability": 1})
        major_gate = {"knownCountDifference": {"left": {"hexTier": "minor"}, "right": {"hexTier": "major"}, "minimum": 2, "excludeSource": True}}
        greater_gate = {"knownCountDifference": {"left": {"hexTier": "major"}, "right": {"hexTier": "greater"}, "minimum": 2, "excludeSource": True}}
        for option in fields["bundle"]["options"]:
            if option["id"].startswith("major"):
                self.assertEqual(option["when"], major_gate)
            elif option["id"].startswith("greater"):
                self.assertEqual(option["when"], greater_gate)
            else:
                self.assertNotIn("when", option)
        self.assertEqual(fields["casting-ability"]["abilities"], ["dex", "wis"])
        self.assertTrue(fields["casting-ability"]["optional"])
        for name in ("hex-Minor", "hex-Major", "hex-Greater"):
            self.assertEqual(fields[name]["grantSpell"], {"ability": "wis", "abilityChoice": "casting-ability", "resource": "manual"})
        self.assertEqual(fields["ability"]["when"], {"any": [{"choice": "bundle", "includes": key} for key in ("minor-ability", "major-ability", "greater-ability")]})
        self.assertEqual(rule["effects"], [{"target": "abilities", "choice": "ability", "amount": 1}])
        self.assertEqual(rule["repeatLimit"], 100)

    def test_unregistered_source_and_renamed_labels_do_not_change_grant_identity(self):
        grants = readable_grants()
        grants["tiers"]["minor"]["options"][0]["name"] = "Memories of the two little curses"
        document = {"section": "feats", "entries": [{"name": "Unregistered gift", "description": "The original printed rule.", "hex_grants": grants}]}
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "unregistered.yaml"
            source.write_text(yaml.safe_dump(document, sort_keys=False), encoding="utf-8")
            try:
                catalog = compile_data(Path(directory))
            except ValueError as exc:
                self.fail(f"An arbitrary source should compile readable hex quantities: {exc}")
        entry = next(row for section in catalog if section["key"] == "feats" for row in section["entries"])
        self.assertEqual(entry["details"]["description"], "The original printed rule.")
        option = entry["automation"]["choices"][0]["options"][0]
        self.assertEqual(option["id"], "minor2")
        self.assertEqual(option["name"], "Memories of the two little curses")

    def test_quantities_generate_ids_without_author_ids_and_allow_other_effects(self):
        grants = {"casting_ability": {"choices": ["int"], "default": "int"}, "tiers": {"greater": {"options": [
            {"name": "A different actual package", "hexes": {"minor": 3, "greater": 2, "major": 2}, "ability_bonus": 2},
        ]}}}
        rule = self.compile_rule(grants, effects=[{"add": {"hpFlat": 2}}])
        fields = {row["key"]: row for row in rule["choices"]}
        self.assertEqual(fields["bundle"]["options"][0]["id"], "greater2-major2-minor3-ability2")
        self.assertEqual(fields["hex-Minor"]["countByChoice"]["counts"], {"greater2-major2-minor3-ability2": 3})
        self.assertEqual(fields["casting-ability"]["label"], "Hex casting ability (defaults to Intelligence)")
        self.assertEqual(rule["effects"], [{"add": {"hpFlat": 2}}, {"target": "abilities", "choice": "ability", "amount": 2}])

    def test_different_ability_bonuses_use_their_selected_bundle(self):
        grants = {"casting_ability": {"choices": ["wis"], "default": "wis"}, "tiers": {"minor": {"options": [
            {"name": "A small increase", "hexes": {"minor": 1}, "ability_bonus": 1},
            {"name": "A larger increase", "hexes": {"minor": 1}, "ability_bonus": 2},
        ]}}}
        rule = self.compile_rule(grants)
        self.assertEqual(rule["effects"], [
            {"target": "abilities", "choice": "ability", "amount": 1, "when": {"any": [{"choice": "bundle", "includes": "minor-ability"}]}},
            {"target": "abilities", "choice": "ability", "amount": 2, "when": {"any": [{"choice": "bundle", "includes": "minor-ability2"}]}},
        ])

    def test_partial_hex_package_does_not_invent_unused_choices_or_bonuses(self):
        grants = {"casting_ability": {"choices": ["wis"], "default": "wis"}, "tiers": {"minor": {"options": [
            {"name": "A single minor hex", "hexes": {"minor": 1}},
        ]}}}
        rule = self.compile_rule(grants)
        fields = {row["key"]: row for row in rule["choices"]}
        self.assertEqual(set(fields), {"bundle", "casting-ability", "hex-Minor"})
        self.assertEqual(fields["hex-Minor"]["countByChoice"]["counts"], {"minor": 1})
        self.assertEqual(rule["effects"], [])

    def test_explicit_bonus_cannot_accidentally_repeat_generated_ability_bonus(self):
        with self.assertRaisesRegex(ValueError, "local gifts.*hex_grants.*ability bonus"):
            mechanics({"hex_grants": readable_grants(), "effects": [{"target": "abilities", "choice": "ability", "amount": 1}]}, "local gifts")

    def test_duplicate_quantities_and_existing_choice_keys_fail_with_local_context(self):
        grants = readable_grants()
        grants["tiers"]["minor"]["options"].append({"name": "Different name, same actual grant", "hexes": {"minor": 2}})
        with self.assertRaisesRegex(ValueError, "local gifts.*duplicate.*minor2"):
            mechanics({"hex_grants": grants}, "local gifts")
        for key in ("bundle", "casting-ability", "hex-Minor", "ability"):
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, "local gifts.*collid"):
                mechanics({"hex_grants": readable_grants(), "choices": [{"key": key, "label": "Existing", "type": "text"}]}, "local gifts")

    def test_typed_nonfinite_numbers_report_the_exact_local_field(self):
        positions = [
            (("tiers", "minor", "options", 0, "hexes", "minor"), r"hexes\.minor"),
            (("tiers", "minor", "options", 0, "ability_bonus"), "ability_bonus"),
            (("tiers", "major", "requires", "by"), r"requires\.by"),
        ]
        for path, field in positions:
            for value in (float("inf"), float("-inf"), float("nan")):
                with self.subTest(field=field, value=value):
                    grants = readable_grants()
                    parent = grants
                    for key in path[:-1]:
                        parent = parent[key]
                    parent[path[-1]] = value
                    try:
                        with self.assertRaisesRegex(ValueError, r"local gifts\.hex_grants.*" + field):
                            mechanics({"hex_grants": grants}, "local gifts")
                    except OverflowError as exc:
                        self.fail(f"Nonfinite {field} must produce a contextual validation error: {exc}")

    def test_invalid_shapes_tiers_gates_abilities_and_counts_fail_clearly(self):
        cases = []
        for update in ({"tierz": {}}, {"execute": "no"}, {1: "not a text key"}):
            grants = readable_grants(); grants.update(update); cases.append(grants)
        for casting in (None, {}, {"choices": [], "default": "wis"}, {"choices": ["wis", "wis"], "default": "wis"}, {"choices": ["luck"], "default": "luck"}, {"choices": ["dex"], "default": "wis"}):
            grants = readable_grants(); grants["casting_ability"] = casting; cases.append(grants)
        for tiers in ({}, {"unknown": {"options": []}}, {"minor": {"options": []}}, {"minor": {"options": "not a list"}}):
            grants = readable_grants(); grants["tiers"] = tiers; cases.append(grants)
        for gate in ({"more": "minor", "than": "minor", "by": 2}, {"more": "minor", "than": "major", "by": True}, {"more": "unknown", "than": "major", "by": 2}, {"more": "minor", "than": "major", "by": 101}, {"more": "minor", "than": "major", "by": -1}, {"more": "minor", "than": "major", "by": 2, "execute": "no"}):
            grants = readable_grants(); grants["tiers"]["major"]["requires"] = gate; cases.append(grants)
        for option in ({"name": "Empty", "hexes": {}}, {"name": "Unknown tier", "hexes": {"unknown": 1}}, {"name": "No hex", "ability_bonus": 1}, {"name": "Old id", "id": "old", "hexes": {"minor": 1}}, {"name": "Typo", "hexes": {"minor": 1}, "ability_bouns": 1}, {"name": "", "hexes": {"minor": 1}}):
            grants = readable_grants(); grants["tiers"]["minor"]["options"] = [option]; cases.append(grants)
        for count in (True, -1, 0, 101, 1.5, "two"):
            grants = readable_grants(); grants["tiers"]["minor"]["options"][0]["hexes"]["minor"] = count; cases.append(grants)
        for count in (True, -1, 101, 1.5):
            grants = readable_grants(); grants["tiers"]["minor"]["options"][0]["ability_bonus"] = count; cases.append(grants)
        for grants in cases:
            with self.subTest(grants=grants), self.assertRaisesRegex(ValueError, "local gifts.*hex_grants"):
                mechanics({"hex_grants": grants}, "local gifts")
