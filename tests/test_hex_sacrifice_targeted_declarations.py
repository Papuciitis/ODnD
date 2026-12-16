"""Build-time contracts for hex, sacrifice and selected-target mechanics."""

from tests.fixture_data import FixtureTestCase
import unittest
from odnd.character.character_automation import apply, condition, mechanics, selector


def choice(key, kind="select", **changes):
    return {"key": key, "label": key, "type": kind, **changes}


def numeric():
    return choice("history", options=[{"id": str(n), "name": str(n)} for n in range(3)])


def count_expression(**changes):
    return {"choice": "history", "offset": 1, "minimum": 1, "maximum": 4, **changes}


def hex_gate(**changes):
    return {"knownCountDifference": {"left": {"hexTier": "minor"}, "right": {"hexTier": "major"},
                                     "minimum": 2, "excludeSource": True, **changes}}


class HexSacrificeTargetSchemaTests(FixtureTestCase):
    def validate(self, choices, **changes):
        return mechanics({"choices": choices, **changes}, "combined test")

    def test_numeric_history_and_presence_are_validated_and_ordered(self):
        rule = self.validate([choice("upgrades", options=[{"id": "defense", "name": "Defense"}], countFrom=count_expression()), numeric()],
                             effects=[{"add": {"restDice": 1}, "when": {"choice": "history", "minimumSelected": 1}}])
        self.assertEqual([field["key"] for field in rule["choices"]], ["history", "upgrades"])
        self.assertEqual(rule["choices"][1]["countFrom"]["maximum"], 4)
        self.assertEqual(condition({"choice": "history", "minimumSelected": "1"}, "presence")["minimumSelected"], 1)

    def test_hex_bundle_conditions_and_counts_are_ordered(self):
        bundle = choice("bundle", options=[{"id": "minor2", "name": "Minor"}, {"id": "major", "name": "Major", "when": hex_gate()}])
        rule = self.validate([choice("hex-Minor", "hex", tier="minor", countByChoice={"choice": "bundle", "counts": {"minor2": 2}, "default": 0},
                                     grantSpell={"ability": "wis", "resource": "manual"}), bundle])
        self.assertEqual([field["key"] for field in rule["choices"]], ["bundle", "hex-Minor"])
        self.assertEqual(rule["choices"][1]["grantSpell"]["ability"], "wis")

    def test_target_predicates_sort_dependent_modes_and_validate_modifiers(self):
        target = choice("target", "owned-target", scope="spells", filter="upgradeable-cantrip")
        mode = choice("mode", options=[{"id": "attack", "name": "Attack", "when": {"targetMatches": {"choice": "target", "capability": "upgradeable-cantrip"}}}])
        rule = self.validate([mode, target], targetable=False, spellModifiers=[{"targetChoice": "target", "when": {"choice": "mode", "includes": "attack"}, "attack": 1, "notes": ["Manual condition"]}])
        self.assertEqual([field["key"] for field in rule["choices"]], ["target", "mode"])
        self.assertIs(rule["targetable"], False)

    def test_unfiltered_confirmation_targets_are_ordered_and_cannot_grant_native_upgrades(self):
        target = choice("target", "owned-target", scope="spells")
        confirmed = choice("confirmed", "owned-target", scope="spells", includeChoices=["target"],
                           when={"choice": "target", "minimumSelected": 1})
        rule = self.validate([confirmed, target], spellModifiers=[{"targetChoice": "confirmed", "attack": 1}])
        self.assertEqual([field["key"] for field in rule["choices"]], ["target", "confirmed"])
        self.assertNotIn("filter", rule["choices"][0])
        with self.assertRaisesRegex(ValueError, "upgradeable spell"):
            self.validate([target], grants=[{"from": "target"}])

    def test_prose_capabilities_cannot_filter_targets_or_authorize_modes(self):
        for capability in ("duration", "limited-uses", "damage", "spell-attack", "save", "rest-dice-cost"):
            with self.subTest(capability=capability):
                target = choice("target", "owned-target", scope="spells")
                with self.assertRaisesRegex(ValueError, "capability"):
                    self.validate([{**target, "filter": capability}])
                with self.assertRaisesRegex(ValueError, "capability"):
                    self.validate([target, choice("mode", options=[{"id": "yes", "name": "Yes", "when": {
                        "targetMatches": {"choice": "target", "capability": capability}}}])])

    def test_known_spell_sacrifices_and_casting_fallbacks_are_supported(self):
        rule = self.validate([choice("spell", "spell", level=0, traditions=["arcane"], knownOnly=True),
                              choice("ability", "ability", abilities=[], includeCastingAbilities=True, includeCombatAbility=True, fallbackAbilities=["int", "wis", "cha"])],
                             effects=[{"target": "sacrificedSpells", "choice": "spell"}])
        self.assertIs(rule["choices"][0]["knownOnly"], True)
        self.assertEqual(rule["effects"][0]["target"], "sacrificedSpells")

    def test_upgrade_grants_require_owned_spells_with_guaranteed_native_options(self):
        field = choice("spell", "owned-target", scope="spells", filter="upgradeable-cantrip")
        for filter_value in ("upgradeable-cantrip", "upgradeable-hex", "upgradeable-spell",
                             {"any": ["upgradeable-cantrip", "upgradeable-hex"]},
                             {"all": ["upgradeable-spell", {"any": ["upgradeable-cantrip", "upgradeable-hex"]}]}):
            with self.subTest(filter=filter_value):
                rule = self.validate([{**field, "filter": filter_value}], grants=[{"from": "spell", "count": 1}])
                self.assertEqual(rule["grants"][0]["from"], "spell")
        for filter_value in (None, "damage", {"any": ["upgradeable-cantrip", "damage"]},
                             {"all": [{"any": ["upgradeable-hex", "damage"]}, "save"]}):
            with self.subTest(filter=filter_value), self.assertRaises(ValueError):
                self.validate([{**field, "filter": filter_value}], grants=[{"from": "spell"}])
        with self.assertRaises(ValueError):
            self.validate([{**field, "scope": "sources"}], grants=[{"from": "spell"}])

    def test_local_option_occurrence_disambiguates_in_source_order(self):
        entry_id = '["races","","Example"]'
        first, second = ({"id": identity, "name": "Same name"} for identity in ("first", "second"))
        row = {"id": "trait", "name": "Example trait", "choices": [{"label": "Choose", "options": [first, second]}]}
        entry = {"entryId": entry_id, "name": "Example", "group": "", "details": {}, "automationRules": []}
        definition = mechanics({"effects": [{"add": {"ac": 1}}]}, "test")
        metadata = {"races": [{"entryId": entry_id, "traits": [row]}], "classes": [], "archetypes": []}
        for occurrence in (None, 0, "two", True, 1.5):
            with self.subTest(occurrence=occurrence), self.assertRaises(ValueError):
                selector({"option": "Same name", "occurrence": occurrence}, "test")
        for invalid in ({"occurrence": 1}, {"entry": ["races", "", "Example"], "option": "Same name", "occurrence": 1}):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                selector(invalid, "test")
        for occurrence in (3, 2):
            entry["automationRules"] = [{"select": selector({"feature": "Example trait", "option": "Same name",
                                                            "occurrence": occurrence}, "test"), "mechanics": definition}]
            if occurrence == 3:
                with self.assertRaises(ValueError):
                    apply(metadata, [{"key": "races", "entries": [entry]}])
            else:
                apply(metadata, [{"key": "races", "entries": [entry]}])
                self.assertNotIn("automationId", first)
                self.assertEqual(second["automationId"], "second")

    def test_targetable_only_metadata_does_not_replace_legacy_effects(self):
        entry_id = '["races","","Unknown ancestry"]'
        source = {"id": "old-trait", "name": "Old trait", "choices": []}
        entry = {"entryId": entry_id, "name": "Unknown ancestry", "group": "", "details": {}, "automationRules": [
            {"select": {"feature": "Old trait"}, "mechanics": mechanics({"targetable": False}, "target flag")}]}
        metadata = {"races": [{"entryId": entry_id, "traits": [source]}], "classes": [], "archetypes": []}
        apply(metadata, [{"key": "races", "entries": [entry]}])
        self.assertIs(source["targetable"], False)
        self.assertNotIn("automationId", source)

    def test_bad_history_sources_expressions_and_conditional_cycles_fail(self):
        for expression in (count_expression(maximum=0), count_expression(offset=True), count_expression(choice="missing"), count_expression(execute="code")):
            with self.subTest(expression=expression), self.assertRaises(ValueError):
                self.validate([numeric(), choice("upgrades", options=[{"id": "a", "name": "A"}], countFrom=expression)])
        for history in (choice("history", "text"), choice("history", options=[{"id": "not-numeric", "name": "Bad"}]),
                        choice("history", count=2, options=[{"id": "1", "name": "One"}])):
            with self.subTest(history=history), self.assertRaises(ValueError):
                self.validate([history, choice("upgrades", options=[{"id": "a", "name": "A"}], countFrom=count_expression())])
        with self.assertRaises(ValueError):
            self.validate([choice("self", options=[{"id": "a", "name": "A", "when": {"choice": "self", "minimumSelected": 1}}])])
        with self.assertRaises(ValueError):
            self.validate([choice("history", options=[{"id": "a", "name": "A"}]), choice("upgrades", options=[], countByChoice={"choice": "history", "counts": {"missing": 2}})])

    def test_unknown_capabilities_bad_references_and_sacrifice_types_fail(self):
        for field in (choice("t", "owned-target", scope="all", filter="damage"), choice("t", "owned-target", scope="spells", filter="unknown"),
                      choice("t", "owned-target", scope="spells", filter={"all": []}), choice("t", "hex", tier="unknown"),
                      choice("t", "ability", fallbackAbilities=["invalid"])):
            with self.subTest(field=field), self.assertRaises(ValueError):
                self.validate([field])
        for modifier in ({"targetChoice": "missing", "attack": 1}, {"targetChoice": "target", "execute": "code"}, {"targetChoice": "target", "notes": [7]}):
            with self.subTest(modifier=modifier), self.assertRaises(ValueError):
                self.validate([choice("target", "owned-target", scope="spells")], spellModifiers=[modifier])
        with self.assertRaises(ValueError):
            self.validate([choice("ability", "ability")], effects=[{"target": "sacrificedSpells", "choice": "ability"}])
        with self.assertRaises(ValueError):
            self.validate([choice("target", "text"), choice("mode", options=[{"id": "a", "name": "A", "when": {"targetMatches": {"choice": "target", "capability": "upgradeable-cantrip"}}}])])

    def test_known_entry_counts_cannot_silently_run_without_full_catalog_context(self):
        with self.assertRaisesRegex(ValueError, "selection controls"):
            self.validate([], prerequisites={"all": [{"level": 2}, hex_gate()]})
        with self.assertRaisesRegex(ValueError, "selection controls"):
            self.validate([choice("target", "owned-target", scope="spells")],
                          spellModifiers=[{"targetChoice": "target", "attack": 1, "when": hex_gate()}])


if __name__ == "__main__":
    unittest.main()
