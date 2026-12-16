"""Source-owned class menus and their ordinary selection/automation consumers."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import yaml
from odnd.character.character_rules import compile_character_rules


def section(heading, body, **settings):
    return {"heading": heading, "body": body, **settings}


def owner(name, sections, layouts=(), **settings):
    return {"name": name, "group": "Base class", "sections": sections,
            "choice_layouts": list(layouts), **settings}


def layout(feature, *groups, **settings):
    return {"feature": feature, "groups": list(groups), **settings}


def compile_sources(*entries):
    with TemporaryDirectory() as directory:
        path = Path(directory) / "menus.yaml"
        path.write_text(yaml.safe_dump({"section": "classes", "entries": list(entries)}), encoding="utf-8")
        catalog = compile_data(Path(directory))
        metadata = compile_character_rules(catalog)
        return next(s for s in catalog if s["key"] == "classes")["entries"], metadata


class AuthoredClassListTests(FixtureTestCase):
    def test_explicit_level_and_plain_lists_keep_annotations_out_of_printed_details(self):
        text = "At fourth rehearsal, pick a sound.\n* Ring.\n* Hiss."
        entries, result = compile_sources(owner("Carillon", [section("Voices", text, level=4)], [
            layout("Voices", {"label": "Tone", "bullets": True, "count": 2})]))
        feature, = result["classes"][0]["features"]
        self.assertEqual(feature["level"], 4)
        self.assertNotIn("choice_layouts", entries[0]["details"])
        self.assertEqual(entries[0]["details"]["sections"][0]["body"], text)
        group, = feature["choices"]
        self.assertEqual((group["label"], group["count"]), ("Tone", 2))
        self.assertEqual([o["name"] for o in group["options"]], ["Ring", "Hiss"])

    def test_branch_and_cross_owner_upgrades_resolve_current_option_ids(self):
        source = owner("Chanter", [section("Voices", "* Ring\n* Hiss")], [
            layout("Voices", {"label": "Tone", "bullets": True, "count": 1})], id="chanter")
        ref = {"entry": ["classes", "Base class", "Chanter"], "feature": "Voices", "group": "Tone"}
        target = owner("Bell keeper", [
            section("Twice", "* Double stroke - Uses two chimes.\n* Whisper - A softer note."),
            section("Branches", "* (Ring)\n  * Pulse - First.\n  * Beat - Second.\n* Hiss\n  * Silence - Third.")], [
            layout("Twice", {"label": "Echoes", "automaticFrom": ref, "bullets": True,
                             "matches": {"Double stroke": "Ring", "Whisper": "Hiss"}}),
            layout("Branches", {"label": "Cadence", "branchesFrom": ref, "count": 2})])
        _, result = compile_sources(target, source)
        voice = result["classes"][1]["features"][0]["choices"]
        self.assertEqual(len(voice), 1)
        ring, hiss = voice[0]["options"]
        echoes, cadence = [f["choices"][0] for f in result["classes"][0]["features"]]
        self.assertTrue(echoes["automatic"])
        self.assertEqual(echoes["count"], 0)
        self.assertEqual([o["requiresChoice"]["optionId"] for o in echoes["options"]], [ring["id"], hiss["id"]])
        self.assertEqual([o["requiresChoice"] for o in cadence["options"]], [
            {"groupId": voice[0]["id"], "optionId": o["id"]} for o in [ring, ring, hiss]])

    def test_nested_followup_and_borrowed_catalog_keep_parent_gate_without_allowance(self):
        body = "Choose one ability.\n* First - Pick one:\n  * Glow.\n  * Shine.\n* Second - Stand by."
        record = {"feature": "Borrow", "mechanics": {"choices": [{"key": "cadence", "label": "Cadence", "type": "core-option",
                  "query": [{"feature": "Call", "group": "Lights"}], "availability": "catalog"}]}}
        _, result = compile_sources(owner("Caller", [section("Call", body), section("Borrow", "Learn a cadence.")], [
            layout("Call", {"label": "Choose features"}, {"label": "Lights", "count": 1, "onlyChoice": True,
                "nestedUnder": {"group": "Choose features", "option": "First"}})], automation_rules=[record]))
        main, child = result["classes"][0]["features"][0]["choices"]
        parent = main["options"][0]
        self.assertNotIn("Glow", parent["ownDetails"])
        gate = {"groupId": main["id"], "optionId": parent["id"], "onlyChoice": True}
        self.assertEqual(child["requiresChoice"], gate)
        borrowed, = next(iter(result["automation"]["sources"].values()))["choices"][0]["groups"]
        self.assertEqual(borrowed["requiresChoice"], gate)
        self.assertNotIn("count", borrowed)

    def test_copied_pairs_get_independent_ids_and_inherit_original_mechanics(self):
        pair = section("Terms", {"desc": "Choose one of each.", "Promises": ["Offer"], "Gifts": ["Receive"]})
        rec = {"feature": "Terms", "group": "Gifts", "option": "Receive",
               "mechanics": {"grantsFeat": 1, "featRestriction": "no-ability-increase",
                             "baseGrants": [{"target": {"feature": "Terms", "group": "Promises"}, "count": 1}]}}
        fields = {"label": "Accept terms", "option": "Accept", "details": "Agree to both terms."}
        casting = {"mode": "occult", "tradition": "occult", "abilities": ["wis"], "slotCount": {"base": 1}, "slotLevelRule": {},
                   "modifiers": [{"source": {"feature": "Terms", "group": "Gifts", "option": "Receive"},
                                  "resource": "occultSlots", "amount": 3}]}
        _, result = compile_sources(owner("Keeper", [pair, section("More", "At 3rd and 6th level, take another.")], [
            layout("More", *[{"label": label, "copyFrom": {"feature": "Terms", "group": label}, "count": 1, "paired": True}
                             for label in ["Promises", "Gifts"]], allLevels=True, optionalPair=fields),
            layout("Terms", {"label": "Promises", "paired": True}, {"label": "Gifts", "paired": True})], automation_rules=[rec],
            class_mechanics={"casting": casting}))
        features = result["classes"][0]["features"]
        self.assertEqual(len(features), 3)
        gift_ids = set()
        for f in features:
            self.assertEqual(len(f["choices"]), 2)
            for g in f["choices"]:
                self.assertEqual(g["pairedSet"], f["id"])
                if f["name"] == "More":
                    self.assertEqual((g["optionalSet"], g["optionalGate"]), (f["id"], fields))
            gift = f["choices"][1]["options"][0]
            self.assertEqual(gift["featRestriction"], "no-ability-increase")
            self.assertEqual(gift.get("choiceGrants"), [{"groupId": features[0]["choices"][0]["id"], "count": 1}])
            gift_ids.add(gift["id"])
        self.assertEqual(len(gift_ids), 3)
        modifiers = result["classes"][0]["casting"]["modifiers"]
        self.assertEqual({row["optionId"] for row in modifiers}, gift_ids)
        self.assertEqual([row["amount"] for row in modifiers], [3, 3, 3])

    def test_literal_route_and_cap_use_existing_mechanics(self):
        rec = {"feature": "Extra", "group": "Plans", "option": "Listen", "mechanics": {
            "baseGrants": [{"target": {"feature": "Modes", "group": "Sounds"}, "count": 2}]}}
        _, result = compile_sources(owner("Sonist", [section("Extra", "Take a plan."), section("Modes", "* Ping\n* Tap")], [
            layout("Extra", {"label": "Plans", "count": 1, "options": [
                {"name": "Listen"}, {"name": "Calm", "cappedAbility": {"ability": "wis", "amount": 2, "maximum": 21}}]}),
            layout("Modes", {"label": "Sounds", "count": 1, "bullets": True})], automation_rules=[rec]))
        extra, modes = result["classes"][0]["features"]
        listen, calm = extra["choices"][0]["options"]
        self.assertEqual(listen["choiceGrants"], [{"count": 2, "groupId": modes["choices"][0]["id"]}])
        self.assertEqual(calm["effects"]["cappedAbilities"], [{"ability": "wis", "amount": 2, "maximum": 21}])

    def test_source_sections_limits_schedules_and_parent_alternatives(self):
        _, result = compile_sources(owner("Tuner", []), {**owner("Bell", [
            section("Pick", "Select an instrument."), section("Inventory", "* Tube\n* Plate")], [
            layout("Pick", {"label": "Tools", "section": "Inventory", "bullets": True, "count": 1,
                "countByLevel": [{"level": 1, "count": 1}, {"level": 5, "count": 2}],
                "repeatLimit": 4, "repeatLimitByOption": {"Tube": [{"level": 2, "count": 3}]},
                "bonusAlternative": "parentClass", "asiAlternative": 2})]), "group": "Tuner archetypes"})
        feature = result["archetypes"][0]["features"][0]
        self.assertEqual(len(feature["choices"]), 1)
        group, = feature["choices"]
        self.assertEqual(group["countByLevel"], [{"level": 1, "count": 1}, {"level": 5, "count": 2}])
        self.assertEqual(group["bonusAlternative"], "Tuner")
        self.assertEqual(group["asiAlternative"], 2)
        self.assertEqual(group["options"][0]["repeatLimitByLevel"], [{"level": 2, "count": 3}])
        self.assertEqual(group["options"][1]["repeatLimit"], 4)

    def test_invalid_layouts_fail_at_the_authored_source(self):
        choices = {"label": "Chimes", "bullets": True, "count": 1}
        for change in [
            {"wrongKey": True}, {"count": -2}, {"section": "Unknown"}, {"paired": True},
            {"options": [{"name": "Ring"}]}, {"countByLevel": [{"level": 5, "count": 2}, {"level": 2, "count": 2}]},
            {"repeatLimitByOption": {"No such option": [{"level": 3, "count": 2}]}},
            {"repeatLimitByOption": {"Ring": [{"level": 3, "count": 0}]}},
            {"automaticFrom": {"feature": "Missing", "group": "Earlier"}, "matches": {}},
        ]:
            with self.subTest(change=change), self.assertRaisesRegex(ValueError, "menus.yaml"):
                compile_sources(owner("Bell", [section("Test", "* Ring")], [layout("Test", {**choices, **change})]))
        with self.assertRaisesRegex(ValueError, "menus.yaml"):
            compile_sources(owner("Bell", [section("Test", "* Ring"), section("Test", "* Tap")],
                                  [layout("Test", choices)]))

    def test_reference_errors_identify_current_source_and_missing_or_ambiguous_names(self):
        for reference, sections, expected in [
            ({"feature": "Old", "group": "No group"}, [section("Old", "Choose one.\n* Bell - Rings.")], "No group"),
            ({"feature": "Old", "group": "Choose features"}, [section("Old", "At 2nd and 5th level, choose one.\n* Bell - Rings.")], "found 2"),
            ({"feature": "Old", "group": "Choose features"}, [section("Old", "Choose one.\n* Bell - Rings.")], "Wrong option"),
        ]:
            with self.subTest(reference=reference, expected=expected), self.assertRaisesRegex(ValueError, "menus.yaml.*" + expected):
                compile_sources(owner("Bell", [*sections, section("Reminder", "* Resonance - Follows earlier call.")], [
                    layout("Reminder", {"label": "Echo", "bullets": True, "automaticFrom": reference,
                                        "matches": {"Resonance": "Wrong option"}})]))

    def test_paired_groups_require_a_pick_on_each_side_at_every_level(self):
        cost = {"label": "Cost", "paired": True, "count": 1, "options": [{"name": "Pay"}]}
        benefit = {"label": "Benefit", "paired": True, "count": 1, "options": [{"name": "Receive"}]}
        for invalid in [{"count": 0}, {"countByLevel": [{"level": 1, "count": 2}, {"level": 4, "count": 0}]}]:
            with self.subTest(invalid=invalid), self.assertRaisesRegex(ValueError, "menus.yaml.*Terms.*Cost"):
                compile_sources(owner("Keeper", [section("Terms", "Pay to receive a benefit.")], [
                    layout("Terms", {**cost, **invalid}, benefit)]))
        menu = {"label": "Available", "count": 0, "options": [{"name": "Listen"}],
                "countByLevel": [{"level": 1, "count": 0}, {"level": 4, "count": 1}]}
        _, result = compile_sources(owner("Keeper", [section("Catalog", "Available later.")], [layout("Catalog", menu)]))
        group, = result["classes"][0]["features"][0]["choices"]
        self.assertEqual((group["count"], group["countByLevel"]), (0, menu["countByLevel"]))
