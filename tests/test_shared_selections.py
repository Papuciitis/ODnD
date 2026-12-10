"""Core lists stay authoritative and partial projections cannot smuggle grants."""

from tests.fixture_data import FixtureTestCase
from copy import deepcopy
import unittest
from odnd.character.character_automation import mechanics, apply


def core(**changes):
    return {"key": "picked", "label": "Borrowed option", "type": "core-option",
            "query": [{"entry": ["races", "", "Example"], "feature": "Lineage", "group": "Origins"}], **changes}


class SharedSelectionSchemaTests(FixtureTestCase):
    def test_core_selection_and_exact_grant_are_validated(self):
        rule = mechanics({"choices": [core(availability="catalog", excludeOwned="true", allowFeatGrants="true")],
                          "grants": [{"from": "picked", "select": "true"}]}, "source")
        self.assertEqual(rule["choices"][0]["availability"], "catalog")
        self.assertIs(rule["choices"][0]["excludeOwned"], True)
        self.assertIs(rule["grants"][0]["select"], True)

    def test_core_selectors_and_projection_flags_reject_invalid_shapes(self):
        for change in ({"query": []}, {"query": "Origins"}, {"query": [{"entry": ["races", "", "Example"]}]},
                       {"availability": "anything"}, {"excludeOwned": 1}, {"allowFeatGrants": []},
                       {"project": ""}, {"projectWhen": {"levelAtLeast": 2}}):
            with self.subTest(change=change), self.assertRaisesRegex(ValueError, "source"):
                mechanics({"choices": [core(**change)]}, "source")
        for change in ({"type": []}, {"query": [{"entry": ["races", "", "Example"], "feature": "Lineage", "group": "Origins", "choice": "invented"}]}):
            with self.subTest(change=change), self.assertRaisesRegex(ValueError, "source"):
                mechanics({"choices": [core(**change)]}, "source")

    def test_core_exclusions_require_distinct_nonempty_option_names(self):
        for exclusions in ("Original label", None, [{}], [1], [""], ["  "], ["Original label", "Original label"]):
            with self.subTest(exclusions=exclusions), self.assertRaisesRegex(ValueError, "excludeOptions"):
                mechanics({"choices": [core(excludeOptions=exclusions)]}, "source")
        choice = mechanics({"choices": [core(excludeOptions=["Original label"])]}, "source")["choices"][0]
        self.assertEqual(choice["excludeOptions"], ["Original label"])

    def test_exact_grants_cannot_expand_counts_or_grant_ordinary_fields(self):
        for grant in ({"from": "picked", "select": False}, {"from": "picked", "select": True, "count": 2},
                      {"from": "picked", "select": True, "perChoice": {"choice": "picked", "includes": "x"}}):
            with self.subTest(grant=grant), self.assertRaisesRegex(ValueError, "source"):
                mechanics({"choices": [core()], "grants": [grant]}, "source")
        with self.assertRaisesRegex(ValueError, "source"):
            mechanics({"choices": [{"key": "picked", "label": "Literal", "type": "select", "options": [{"id": "x", "name": "X"}]}],
                       "grants": [{"from": "picked", "select": True}]}, "source")

    def test_partial_facets_allow_supported_bonuses_and_current_ability_modifiers(self):
        declaration = {"facets": {"blessing": {"effects": [{"target": "weaponDamage", "amountFrom": {"ability": "wis", "basis": "modifier"}}]}}}
        before = deepcopy(declaration)
        rule = mechanics(declaration, "source")
        self.assertEqual(rule["facets"]["blessing"]["effects"][0]["amountFrom"], {"ability": "wis", "basis": "modifier"})
        self.assertEqual(declaration, before)
        picked = mechanics({"choices": [core(project="blessing", projectWhen={"not": {"conditionTerms": ["broken", "oath"]}})]}, "source")
        self.assertEqual(picked["choices"][0]["project"], "blessing")

    def test_facets_cannot_hide_choices_resources_or_recursive_grants(self):
        for facet in ({"choices": []}, {"grantsFeat": 1}, {"facets": {}}, {"resources": []}, {"grants": []}):
            with self.subTest(facet=facet), self.assertRaisesRegex(ValueError, "source"):
                mechanics({"facets": {"blessing": facet}}, "source")
        for amount in ({"ability": "luck", "basis": "modifier"}, {"ability": "wis", "basis": "score"},
                       {"ability": "wis", "basis": "modifier", "code": "execute"}):
            with self.subTest(amount=amount), self.assertRaisesRegex(ValueError, "source"):
                mechanics({"effects": [{"target": "weaponDamage", "amountFrom": amount}]}, "source")
        with self.assertRaisesRegex(ValueError, "source"):
            mechanics({"effects": [{"target": [], "amountFrom": {"ability": "wis", "basis": "modifier"}}]}, "source")

    def test_compiled_group_references_preserve_real_ids_and_facets(self):
        identity = '["races","","Example"]'
        group = {"id": "permanent-group", "label": "Origins", "count": 1,
                 "options": [{"id": "permanent-option", "name": "Original label", "details": "Full rule"},
                             {"id": "feat-option", "name": "Feat option", "details": "Grants a feat"}]}
        feature = {"id": "permanent-feature", "name": "Lineage", "level": 1, "choices": [group]}
        metadata = {"races": [{"id": identity, "entryId": identity, "name": "Example", "traits": [feature]}], "classes": [], "archetypes": []}
        sections = [{"key": "races", "entries": [{"entryId": identity, "name": "Example", "group": "", "automationRules": [
            {"select": {"feature": "Lineage", "group": "Origins", "option": "Original label"},
             "mechanics": mechanics({"facets": {"blessing": {"effects": [{"add": {"abilities": {"str": 2}}}]}}}, "source")},
            {"select": {"feature": "Lineage", "group": "Origins", "option": "Feat option"},
             "mechanics": mechanics({"grantsFeat": 1}, "source")}
        ]}]}, {"key": "feats", "entries": [{"name": "Borrower", "group": "", "automation": mechanics({"choices": [core(project="blessing", excludeOptions=["Feat option"])]}, "source")}]}]
        apply(metadata, sections)
        definition = metadata["automation"]["sources"]['["feats","","Borrower"]']
        choice = definition["choices"][0]
        self.assertEqual(choice["excludedOptionIds"], ["feat-option"])
        resolved = choice["groups"][0]
        self.assertEqual(resolved["groupId"], "permanent-group")
        self.assertEqual(resolved["options"][0]["id"], "permanent-option")
        self.assertEqual(resolved["options"][0]["details"], "Full rule")
        self.assertEqual(resolved["options"][1].get("grantsFeat"), 1)
        self.assertIn("blessing", metadata["automation"]["sources"]["permanent-option"]["facets"])

    def test_core_exclusions_reject_missing_and_ambiguous_names(self):
        identity = '["races","","Example"]'
        first_group = {"id": "origins", "label": "Origins", "count": 1,
                       "options": [{"id": "first-option", "name": "Repeated option"}]}
        second_group = {"id": "paths", "label": "Paths", "count": 1,
                        "options": [{"id": "second-option", "name": "Repeated option"}]}
        feature = {"id": "lineage", "name": "Lineage", "level": 1, "choices": [first_group, second_group]}
        metadata = {"races": [{"id": identity, "entryId": identity, "name": "Example", "traits": [feature]}],
                    "classes": [], "archetypes": []}
        query = [core()["query"][0], {**core()["query"][0], "group": "Paths"}]
        for name, count in (("Unknown option", 0), ("first-option", 0), ("Repeated option", 2)):
            with self.subTest(name=name):
                rule = mechanics({"choices": [core(query=query, excludeOptions=[name])]}, "source")
                sections = [{"key": "races", "entries": [{"entryId": identity, "name": "Example", "group": ""}]},
                            {"key": "feats", "entries": [{"name": "Borrower", "group": "", "automation": rule}]}]
                with self.assertRaisesRegex(ValueError, f"excludeOptions.*{name}.*found {count}"):
                    apply(deepcopy(metadata), sections)


if __name__ == "__main__":
    unittest.main()
