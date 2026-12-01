"""Shared storage, casting choices and history effects are validated before use."""
import unittest
from character_automation import mechanics


def select(key, options, **extra):
    return {"key": key, "label": key, "type": "select", "options": [{"id": value, "name": value} for value in options], **extra}


def spell(**extra):
    return {"key": "learn", "label": "Spell", "type": "spell", "level": 0, **extra}


class ResourceCastingSchemaTests(unittest.TestCase):
    def rule(self, choices=(), **extra):
        return mechanics({"choices": list(choices), **extra}, "shared rule")

    def test_legacy_backend_is_one_fixed_select_with_supported_tokens(self):
        rule = self.rule([select("benefits", ["spell", "occult-slot"], storage="featBenefits", count=2)])
        self.assertEqual(rule["choices"][0]["storage"], "featBenefits")
        for choices in ([select("a", ["spell"], storage="unknown")],
                        [select("a", ["invented"], storage="featBenefits")],
                        [select("a", ["spell"], storage="featBenefits", upgradeable=True)],
                        [select("a", ["spell"], storage="featBenefits"), select("b", ["rest-die"], storage="featBenefits")]):
            with self.subTest(choices=choices), self.assertRaises(ValueError):
                self.rule(choices)

    def test_dependent_spell_level_skill_and_resources_validate_and_sort(self):
        rule = self.rule([spell(levelByChoice={"choice": "mode", "levels": {"cantrip": 0, "spell": 1}}, excludeSchools=["necromancy"],
                               grantSpell={"skillChoice": "skill", "resourceByChoice": {"choice": "mode", "resources": {"cantrip": "free", "spell": "restDice"}}}),
                          select("mode", ["cantrip", "spell"]), select("skill", ["Insight", "Performance"])])
        self.assertEqual(rule["choices"][-1]["key"], "learn")
        self.assertEqual(rule["choices"][-1]["grantSpell"]["skillChoice"], "skill")

    def test_invalid_spell_controllers_and_conflicting_sources_fail(self):
        for value in ({"skillChoice": "missing"}, {"skillChoice": "skill", "ability": "wis"},
                      {"skillChoice": "skill", "abilityMaximum": ["wis"]},
                      {"resourceByChoice": {"choice": "missing", "resources": {"rest": "restDice"}}},
                      {"resourceByChoice": {"choice": "mode", "resources": {"rest": []}}},
                      {"resource": "classSlots", "poolKinds": ["points"]}):
            with self.subTest(value=value), self.assertRaises(ValueError):
                self.rule([spell(grantSpell=value), select("skill", ["not a skill"]), select("mode", ["rest"])])
        for levels in ({"unknown": 1}, {"rest": []}, {"rest": -1}):
            with self.subTest(levels=levels), self.assertRaises(ValueError):
                self.rule([spell(levelByChoice={"choice": "mode", "levels": levels}), select("mode", ["rest"])])

    def test_grant_confirmation_can_depend_on_its_spell_without_a_control_cycle(self):
        rule = self.rule([spell(grantSpell={"when": {"choice": "eligible", "includes": "confirmed"}}),
                          select("eligible", ["confirmed"], when={"choice": "learn", "minimumSelected": 1})])
        self.assertEqual(rule["choices"][0]["key"], "learn")
        with self.assertRaises(ValueError):
            self.rule([spell(grantSpell={"when": {"choice": "missing", "includes": "yes"}})])

    def test_counted_scalar_effects_and_recorded_condition_terms(self):
        rule = self.rule(effects=[{"target": "damage", "countFrom": {"basis": "classes"}, "amount": 1},
                                  {"target": "damage", "countFrom": {"basis": "archetypes"}, "amount": 1},
                                  {"add": {"restDice": 2}, "when": {"not": {"conditionTerms": ["broken", "oath"]}}}])
        self.assertEqual(rule["effects"][0]["countFrom"], {"basis": "classes"})
        for effect in ({"target": "damage", "countFrom": {"basis": "anything"}},
                       {"target": "abilities", "countFrom": {"basis": "classes"}},
                       {"target": "damage", "choice": "a", "countFrom": {"basis": "classes"}}):
            with self.subTest(effect=effect), self.assertRaises(ValueError):
                self.rule([select("a", ["spell"])], effects=[effect])

    def test_action_and_pool_source_conditions_validate_references(self):
        value = self.rule([select("active", ["yes"])], resources=[{"key": "uses", "label": "Uses", "maximum": 1, "restoreOn": ["long"]}],
                          actions=[{"key": "act", "label": "Benefit", "when": {"choice": "active", "includes": "yes"},
                                    "costs": [{"resource": {"kind": "declared", "key": "uses"}, "amount": 1}],
                                    "roll": {"match": {"field": "roll.kind", "equals": "save"}, "effects": {"advantage": True}}}])
        self.assertEqual(value["actions"][0]["key"], "act")
        value["actions"][0]["when"] = {"choice": "missing", "includes": "yes"}
        with self.assertRaises(ValueError):
            mechanics(value, "shared rule")

    def test_explicit_caster_target_and_manual_alternative_are_validated(self):
        value = self.rule([spell(grantSpell={"resource": "restDice", "manualAlternative": True})], castingClass=["classes", "Base class", "Occultist"])
        self.assertTrue(value["choices"][0]["grantSpell"]["manualAlternative"])
        for target in ([], ["feats", "", "Something"], {"name": "Occultist"}):
            with self.subTest(target=target), self.assertRaises(ValueError):
                self.rule(castingClass=target)
        with self.assertRaises(ValueError):
            self.rule([spell(grantSpell={"resource": "restDice", "manualAlternative": 1})])


if __name__ == "__main__":
    unittest.main()
