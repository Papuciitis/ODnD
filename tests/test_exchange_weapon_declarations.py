"""Validate literal dependent controls and scoped weapon mechanics."""

from tests.fixture_data import FixtureTestCase
import unittest
from odnd.character.character_automation import mechanics


def field(key, kind="ability", **changes):
    return {"key": key, "label": key, "type": kind, **changes}


def kinds(**changes):
    return field("kind", "select", options=[{"id": name, "name": name} for name in ("skill", "weapon", "tool")], **changes)


def dynamic(**changes):
    return {**field("training", "text", typeByChoice={"choice": "kind", "types": {"skill": "skill", "weapon": "weapon-group", "tool": "text"}}), **changes}


class ExchangeWeaponSchemaTests(FixtureTestCase):
    def validate(self, choices, **changes):
        return mechanics({"choices": choices, **changes}, "exchange/weapon test")

    def test_inclusion_dependencies_are_ordered_and_preserve_distinct_keys(self):
        rule = self.validate([field("active", includeChoices=["adaptations"], optional=True), field("adaptations", count=3)])
        self.assertEqual([row["key"] for row in rule["choices"]], ["adaptations", "active"])

    def test_literal_dynamic_types_are_validated_and_ordered(self):
        rule = self.validate([dynamic(), kinds()])
        self.assertEqual([row["key"] for row in rule["choices"]], ["kind", "training"])
        self.assertEqual(rule["choices"][1]["typeByChoice"]["types"]["weapon"], "weapon-group")

    def test_weapon_filters_maneuvers_and_maps_are_supported(self):
        rule = self.validate([field("group", "weapon-group", groupSource="profile", trainedOnly="true", weaponTypes=["martial"],
                                    excludeGroupTerms=["bow", "launcher"], allowGroupTerms=["crossbow"]),
                              field("maneuvers", "maneuver", trainedOnly=True, count=2)],
                             effects=[{"target": "weaponGroupAttack", "choice": "group", "amount": 1},
                                      {"target": "weaponGroupDamage", "choice": "group", "amount": 2},
                                      {"add": {"weaponGroupAttack": {"polearms": 3}}}])
        self.assertIs(rule["choices"][0]["trainedOnly"], True)
        self.assertEqual(rule["effects"][2]["add"]["weaponGroupAttack"], {"polearms": 3})

    def test_slot_effects_read_valid_positions_and_labels_match_fixed_counts(self):
        rule = self.validate([field("training", "text", count=2, slotLabels=["Weapon group", "Shield group"])],
                             effects=[{"target": "weaponGroups", "choice": "training", "slot": "0"},
                                      {"target": "proficiencies.armor", "choice": "training", "slot": 1}])
        self.assertEqual(rule["effects"][0]["slot"], 0)
        self.assertEqual(rule["choices"][0]["slotLabels"], ["Weapon group", "Shield group"])

    def test_bad_inclusion_and_dynamic_references_or_types_fail(self):
        for choices in ([field("a", includeChoices=["missing"])], [field("a", includeChoices=["a"])],
                        [field("a", includeChoices=["b"]), field("b", includeChoices=["a"])],
                        [field("a", includeChoices=["b", "b"]), field("b")],
                        [dynamic()], [dynamic(), field("kind")], [dynamic(), kinds(count=2)],
                        [dynamic(typeByChoice={"choice": "kind", "types": {"unknown": "text"}}), kinds()],
                        [dynamic(typeByChoice={"choice": "kind", "types": {"tool": "spell"}}), kinds()],
                        [dynamic(typeByChoice={"choice": "kind", "types": {"tool": {}}}), kinds()],
                        [dynamic(typeByChoice={"choice": "kind", "types": {"tool": []}}), kinds()],
                        [dynamic(type="skill"), kinds()]):
            with self.subTest(choices=choices), self.assertRaises(ValueError):
                self.validate(choices)

    def test_bad_weapon_parameters_slots_and_labels_fail(self):
        for choice in (field("group", "weapon-group", groupSource="inventory"), field("group", "weapon-group", trainedOnly=1),
                       field("group", "weapon-group", groupSource=[]),
                       field("group", "weapon-group", weaponTypes="martial"), field("group", "weapon-group", excludeGroupTerms=[1]),
                       field("training", "text", count=2, slotLabels=["Only one"]),
                       field("training", "text", count=2, slotLabels=["Weapon", "Shield"], upgradeable=True)):
            with self.subTest(choice=choice), self.assertRaises(ValueError):
                self.validate([choice])
        for slot in (-1, True, 2):
            with self.subTest(slot=slot), self.assertRaises(ValueError):
                self.validate([field("training", "text", count=2)], effects=[{"target": "weaponGroups", "choice": "training", "slot": slot}])


if __name__ == "__main__":
    unittest.main()
