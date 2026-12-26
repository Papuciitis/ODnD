"""Typed spatial declarations validate without interpreting their printed prose."""
from copy import deepcopy
import json
import math
import unittest
import yaml

from odnd.catalog.compiler import RulesLoader
from odnd.character.character_automation import apply, mechanics
from odnd.sources.spell_source import normalize_upgrades
from odnd.sources.feat_source import normalize as normalize_feat
from odnd.sources.background_source import normalize as normalize_background


def vision(**changes):
    return {"key": "night", "kind": "darkvision", "range": {"mode": "feet", "feet": 60},
            "operation": "grant", "activation": "automatic", **changes}


class VisionSourceTests(unittest.TestCase):
    def test_character_level_growth_is_typed_and_requires_a_finite_automatic_sense_grant(self):
        growing = vision(feetPerCharacterLevel=2.5)
        raw = yaml.load(yaml.safe_dump({'vision': [growing]}), Loader=RulesLoader)
        self.assertEqual(mechanics(raw, 'Growing sight')['vision'], [growing])
        for changes in ({'feetPerCharacterLevel': -1}, {'feetPerCharacterLevel': True}, {'feetPerCharacterLevel': 'NaN'},
                        {'activation': 'manual'}, {'operation': 'extend'}, {'operation': 'gain-or-extend'},
                        {'range': {'mode': 'unknown'}}, {'range': {'mode': 'unbounded'}}, {'kind': 'light'}, {'repeatFeet': 5}):
            with self.subTest(changes=changes), self.assertRaisesRegex(ValueError, 'Growing sight'):
                mechanics({'vision': [{**growing, **changes}]}, 'Growing sight')

    def test_current_feat_fields_carry_selected_vision_without_printing_the_declaration(self):
        entry = {'name': 'Controlled feat', 'details': {'rules': 'Printed rules.', 'vision': [vision(when={'choice': 'gift', 'includes': 'night'})], 'choices': [{'key': 'gift', 'name': 'Gift', 'options': [{'id': 'night', 'name': 'Night'}, {'id': 'other', 'name': 'Other'}]}]}}
        normalize_feat(entry)
        self.assertEqual(entry['automation']['vision'][0]['when'], {'choice': 'gift', 'includes': 'night'})
        self.assertNotIn('vision', entry['details'])
        self.assertEqual(entry['details']['description'], 'Printed rules.')

    def test_background_ability_vision_merges_without_losing_printed_or_numeric_rules(self):
        entry = {'name': 'Controlled origin', 'source': 'controlled.yaml', 'details': {'abilities': [
            {'name': 'Eyes', 'rules': 'See at 30 feet.', 'automation': {'vision': [vision(range={'mode': 'feet', 'feet': 30})]}},
            {'name': 'Nose', 'rules': 'Smell nearby.', 'bonuses': {'hpFlat': 2}, 'automation': {'vision': [vision(key='nose', kind='scent', range={'mode': 'unknown'})]}}]}}
        normalize_background(entry)
        self.assertEqual([row['kind'] for row in entry['automation']['vision']], ['darkvision', 'scent'])
        self.assertEqual(entry['automation']['effects'][0]['add']['hpFlat'], 2)
        self.assertEqual(entry['details'], {'Eyes': 'See at 30 feet.', 'Nose': 'Smell nearby.'})

    def test_authored_yaml_ranges_bands_and_constraints_become_typed_output(self):
        # A validator that only accepts native Python numbers misses the actual
        # source boundary: RulesLoader deliberately retains YAML scalars as text.
        raw = yaml.load("""
vision:
- key: lamp
  kind: light
  range: {mode: feet, feet: 40}
  operation: grant
  activation: manual
  bands:
  - {key: bright, range: {mode: feet, feet: 20}}
  - {key: dim, range: {mode: feet, feet: 40}}
- key: echo
  kind: echosight
  range: {mode: feet, feet: 12.5}
  operation: grant
  activation: manual
  constraints: {hearing: true, grounded: false}
""", Loader=RulesLoader)
        before = deepcopy(raw)
        rows = mechanics(raw, "Authored YAML")["vision"]
        self.assertEqual(rows[0]["range"], {"mode": "feet", "feet": 40})
        self.assertEqual([band["range"]["feet"] for band in rows[0]["bands"]], [20, 40])
        self.assertEqual(rows[1]["range"], {"mode": "feet", "feet": 12.5})
        self.assertEqual(rows[1]["constraints"], {"hearing": True, "grounded": False})
        self.assertEqual(raw, before)

    def test_authored_yaml_rejects_nonfinite_negative_boolean_and_nonnumeric_ranges(self):
        for feet in (True, False, None, "", "twenty", "NaN", "inf", math.inf, math.nan, -1, "-0.5", {}, []):
            raw = yaml.load(yaml.safe_dump({"vision": [vision(range={"mode": "feet", "feet": feet})]}), Loader=RulesLoader)
            with self.subTest(feet=feet), self.assertRaisesRegex(ValueError, "Authored YAML.*feet"):
                mechanics(raw, "Authored YAML")
        for hearing in ("yes", 1, None, {}, []):
            raw = yaml.load(yaml.safe_dump({"vision": [vision(constraints={"hearing": hearing})]}), Loader=RulesLoader)
            with self.subTest(hearing=hearing), self.assertRaisesRegex(ValueError, "Authored YAML.*hearing"):
                mechanics(raw, "Authored YAML")

    def test_manual_activation_keys_preserve_a_named_concept_across_tiers(self):
        rows = [vision(key="low", kind="light", activation="manual", activationKey="votive-light"),
                vision(key="high", kind="light", activation="manual", activationKey="votive-light", range={"mode": "feet", "feet": 80})]
        self.assertEqual(mechanics({"vision": rows}, "Tiered light")["vision"], rows)

    def test_activation_keys_reject_automatic_or_invalid_named_values(self):
        for row in (vision(activationKey="votive"), vision(activation="manual", activationKey=""),
                    vision(activation="manual", activationKey=[]), vision(activation="manual", activationKey="Bad name"),
                    vision(activation="manual", activationKey="__proto__")):
            with self.subTest(row=row), self.assertRaisesRegex(ValueError, "Tiered light"):
                mechanics({"vision": [row]}, "Tiered light")

    def test_selected_spell_upgrades_share_the_strict_vision_validator(self):
        entry = {"name": "Synthetic spell", "group": "Mystic spells", "source": "synthetic.yaml", "details": {}}
        raw = {"meta": {"name": "Improvements", "id": "improvements", "desc": "Choose."},
               "items": [{"id": "permanent", "name": "Permanent sight", "desc": "Sight stays.", "vision": [vision()]}]}
        normalize_upgrades(entry, raw)
        self.assertEqual(entry["spellUpgrades"]["items"][0]["automation"]["vision"], [vision()])
        raw["items"][0]["vision"][0]["range"] = {"mode": "feet", "feet": -1}
        with self.assertRaisesRegex(ValueError, "Synthetic spell"):
            normalize_upgrades(entry, raw)

    def test_typed_records_preserve_explicit_ranges_constraints_and_outer_bands(self):
        rows = [vision(when={"choice": "mode", "includes": "on"}),
                vision(key="echo", kind="blindsight", constraints={"hearing": True, "grounded": True}),
                vision(key="perfect", kind="truesight", range={"mode": "unknown"}),
                vision(key="unlimited", range={"mode": "unbounded"}),
                vision(key="lamp", kind="light", activation="manual", range={"mode": "feet", "feet": 40},
                       bands=[{"key": "bright", "range": {"mode": "feet", "feet": 20}},
                              {"key": "dim", "range": {"mode": "feet", "feet": 40}}])]
        raw = {"choices": [{"key": "mode", "type": "select", "label": "Mode", "options": [{"id": "on", "name": "On"}]}], "vision": rows}
        before = deepcopy(raw)
        result = mechanics(raw, "Synthetic sight")
        self.assertEqual(result["vision"], rows)
        self.assertEqual(raw, before)

    def test_invalid_or_ambiguous_spatial_records_fail_at_the_source(self):
        cases = [vision(key=""), vision(kind="dark vision"), vision(operation="add"), vision(operation=[]),
                 vision(activation="known"), vision(activation={}), vision(range={"mode": []}),
                 vision(range={"mode": "feet"}), vision(range={"mode": "feet", "feet": True}),
                 vision(range={"mode": "feet", "feet": -1}), vision(range={"mode": "feet", "feet": math.inf}),
                 vision(range={"mode": "feet", "feet": math.nan}), vision(range={"mode": "unknown", "feet": 60}),
                 vision(constraints={"hearing": "yes"}), vision(constraints={"flying": True}),
                 vision(extra="unconsumed"), vision(when={"choice": "dormant", "includes": "on"}),
                 vision(kind="light", bands=[{"key": "bright", "range": {"mode": "feet", "feet": 70}}]),
                 vision(bands=[{"key": "bright", "range": {"mode": "feet", "feet": 20}}])]
        for row in cases:
            with self.subTest(row=row), self.assertRaisesRegex(ValueError, "Synthetic sight"):
                mechanics({"vision": [row]}, "Synthetic sight")

    def test_duplicate_local_keys_and_invalid_band_boundaries_are_rejected(self):
        for rows in ([vision(), vision(range={"mode": "feet", "feet": 30})],
                     [vision(kind="light", bands=[{"key": "dim", "range": {"mode": "feet", "feet": 40}},
                                                   {"key": "bright", "range": {"mode": "feet", "feet": 20}}])]):
            with self.subTest(rows=rows), self.assertRaisesRegex(ValueError, "Synthetic sight"):
                mechanics({"vision": rows}, "Synthetic sight")

    def test_facets_allow_only_the_narrow_spatial_channel_beside_existing_effects(self):
        result = mechanics({"facets": {"sight": {"vision": [vision()]}}}, "Borrowed sight")
        self.assertEqual(result["facets"]["sight"]["vision"], [vision()])
        with self.assertRaises(ValueError):
            mechanics({"facets": {"sight": {"resources": []}}}, "Borrowed sight")

    def test_items_conditions_and_known_spells_register_vision_without_fake_features(self):
        for section in ("items", "magic-items", "conditions", "spells"):
            identity = json.dumps([section, "Fixtures", "Synthetic sight"], separators=(",", ":"))
            entry = {"name": "Synthetic sight", "group": "Fixtures", "entryId": identity, "details": {},
                     "automation": mechanics({"vision": [vision()]}, "Synthetic sight")}
            metadata = {"classes": [], "archetypes": [], "races": []}
            apply(metadata, [{"key": section, "entries": [entry]}])
            self.assertEqual(metadata["automation"]["sources"][identity]["vision"], [vision()])
            self.assertEqual(metadata["classes"], [])

    def test_spatial_source_allowance_never_unlocks_generic_item_condition_or_spell_effects(self):
        for section in ("items", "magic-items", "conditions", "spells"):
            entry = {"name": "Synthetic sight", "group": "Fixtures", "details": {},
                     "automation": mechanics({"vision": [vision()], "effects": [{"add": {"hpFlat": 10}}]}, "Synthetic sight")}
            with self.subTest(section=section), self.assertRaisesRegex(ValueError, "support"):
                apply({"classes": [], "archetypes": [], "races": []}, [{"key": section, "entries": [entry]}])


if __name__ == "__main__":
    unittest.main()
