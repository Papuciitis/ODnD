"""Spell grant declarations reject ambiguous or unusable mechanics at build time."""

from tests.fixture_data import FixtureTestCase
import unittest
from copy import deepcopy
from odnd.character.character_automation import apply, mechanics


def spell(**changes):
    return {"key": "learn", "label": "Spell", "type": "spell", "level": 1,
            "traditions": ["arcane"], "grantSpell": {"ability": "int", "resource": "manual"}, **changes}


class SpellGrantSchemaTests(FixtureTestCase):
    def test_existing_picker_exclusions_do_not_depend_on_declaration_order(self):
        entry_id = '["races","","Test ancestry"]'
        upgrade = {"select": {"feature": "Source"}, "mechanics": mechanics({"grants": [
            {"target": {"feature": "Target", "group": "Picks"}, "count": 1}]}, "upgrade")}
        feat = {"select": {"feature": "Target", "group": "Picks", "option": "Bonus feat"},
                "mechanics": mechanics({"grantsFeat": 1}, "feat")}
        features = [{"id": "source", "name": "Source", "choices": []},
                    {"id": "target", "name": "Target", "choices": [{"id": "picks", "label": "Picks", "options": [
                        {"id": "bonus", "name": "Bonus feat"}, {"id": "ordinary", "name": "Ordinary"}]}]}]
        for declarations in ([upgrade, feat], [feat, upgrade]):
            with self.subTest(declarations=declarations):
                entry = {"entryId": entry_id, "name": "Test ancestry", "group": "", "details": {}, "automationRules": deepcopy(declarations)}
                metadata = {"races": [{"entryId": entry_id, "traits": deepcopy(features)}], "classes": [], "archetypes": []}
                apply(metadata, [{"key": "races", "entries": [entry]}])
                self.assertEqual(metadata["automation"]["sources"]["source"]["grants"][0]["allowed"], ["ordinary"])

    def test_duplicate_compile_only_sources_cannot_overwrite_the_same_picker(self):
        entry_id = '["races","","Test ancestry"]'
        feature = {"id": "saved-trait", "name": "Gift", "level": 1, "choices": []}
        entry = {"entryId": entry_id, "name": "Test ancestry", "group": "", "details": {}, "automationRules": [
            {"select": {"feature": "Gift"}, "mechanics": mechanics({"grantsFeat": 1}, "first")},
            {"select": {"feature": "Gift", "level": 1}, "mechanics": mechanics({"grantsFeat": 2}, "second")}]}
        with self.assertRaisesRegex(ValueError, "duplicate declaration"):
            apply({"races": [{"entryId": entry_id, "traits": [feature]}], "classes": [], "archetypes": []},
                  [{"key": "races", "entries": [entry]}])

    def test_bounded_levels_and_referenced_casting_choice_are_validated(self):
        rule = mechanics({"choices": [spell(maximumLevel="casting", grantSpell={"abilityChoice": "casting"}),
                                      {"key": "casting", "label": "Ability", "type": "ability",
                                       "abilities": ["int"], "includeCastingAbilities": True}]}, "spell test")
        self.assertEqual(rule["choices"][0]["key"], "casting")
        self.assertEqual(rule["choices"][1]["maximumLevel"], "casting")

    def test_highest_ability_and_fixed_level_range_are_supported(self):
        rule = mechanics({"choices": [spell(maximumLevel=3, grantSpell={"abilityMaximum": ["int", "wis", "cha"]})]}, "spell test")
        self.assertEqual(rule["choices"][0]["grantSpell"]["abilityMaximum"], ["int", "wis", "cha"])

    def test_casting_ability_reference_rejects_fields_that_can_expand(self):
        for changes in ({"countByLevel": [{"level": 2, "count": 2}]}, {"upgradeable": True},
                        {"perChoice": {"choice": "paths", "includes": "test"}}):
            ability = {"key": "casting", "label": "Casting ability", "type": "ability", "abilities": ["int"], **changes}
            with self.subTest(changes=changes), self.assertRaisesRegex(ValueError, "single ability choice"):
                mechanics({"choices": [{"key": "paths", "label": "Paths", "type": "select", "count": 2,
                                         "repeat": True, "options": [{"id": "test", "name": "Test"}]},
                                        ability, spell(grantSpell={"abilityChoice": "casting"})]}, "spell test")

    def test_invalid_spell_bounds_ability_sources_and_references_fail(self):
        for field in [spell(maximumLevel=0), spell(maximumLevel=True), spell(maximumLevel="unknown"),
                      spell(grantSpell={"abilityMaximum": []}), spell(grantSpell={"abilityMaximum": ["str", "invalid"]}),
                      spell(grantSpell={"abilityMaximum": ["int", "int"]}),
                      spell(grantSpell={"ability": "int", "abilityMaximum": ["wis"]}),
                      spell(grantSpell={"abilityChoice": "missing"}),
                      spell(grantSpell={"abilityChoice": "learn"}),
                      spell(grantSpell={"resource": "manual", "notes": 17})]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                mechanics({"choices": [field]}, "spell test")


if __name__ == "__main__":
    unittest.main()
