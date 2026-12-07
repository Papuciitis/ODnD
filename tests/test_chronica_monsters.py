"""Regression coverage for the campaign import, including source omissions."""

from tests.fixture_data import FixtureTestCase, FIXTURE_ROOT
from copy import deepcopy
import importlib.util
import json
from pathlib import Path
import re
import unittest
from unittest.mock import patch

import yaml

ROOT = Path(__file__).resolve().parents[1]
REFERENCE = FIXTURE_ROOT / 'reference/monsters'
SOURCE = REFERENCE / 'source/chronica-monsters.json'
FILLS = REFERENCE / 'source/chronica-fills.json'
ARCHIVED = REFERENCE / 'collections/monsters/chronica.yaml'
SPEC = importlib.util.spec_from_file_location("chronica_import", ROOT / "scripts/import_chronica_monsters.py")
IMPORTER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(IMPORTER)


class CurrentSpellRuleProjectionTests(unittest.TestCase):
    def test_native_passive_stays_with_the_projected_creature_spell(self):
        spell = {'casting': 'Action', 'effect': 'Dim the light.', 'passive': 'Gain darkvision 100 ft.'}
        original = deepcopy(spell)
        text = IMPORTER.current_spell_rule({'name': 'Fixture Darkness'}, {'fixture darkness': (spell, 'test.yaml')})
        self.assertIn('Dim the light.', text)
        self.assertIn('Passive: Gain darkvision 100 ft.', text)
        self.assertEqual(text.count('Gain darkvision'), 1)
        self.assertEqual(spell, original)


class ChronicaMonstersTests(FixtureTestCase):
    @classmethod
    def setUpClass(cls):
        # The importer projects spell rules; use stable authored examples for that projection.
        spells = IMPORTER.spell_catalog(FIXTURE_ROOT / 'data')
        with patch.object(IMPORTER, 'spell_catalog', return_value=spells), patch.multiple(
                IMPORTER, REFERENCE=REFERENCE, ARCHIVED=ARCHIVED,
                PROFILES=REFERENCE / 'source/chronica-profiles.json',
                RESEARCH=REFERENCE / 'source/chronica-score-research.json'):
            cls.document = IMPORTER.build(source=SOURCE, fills=FILLS)
        cls.entries = cls.document["entries"]
        cls.by_name = {entry["name"]: entry for entry in cls.entries}
        cls.source = json.loads(SOURCE.read_text(encoding="utf-8"))
        cls.fills = json.loads(FILLS.read_text(encoding="utf-8"))

    def test_every_entity_in_every_campaign_creature_folder_is_retained(self):
        self.assertEqual({entry["id"] for entry in self.entries},
                         {f"chronica-{row['id']}" for row in self.source["monsters"]})
        self.assertEqual(len(self.by_name), len(self.entries))

    def test_numeric_scores_preserve_every_recorded_modifier(self):
        for entity in self.source["monsters"]:
            actual = self.by_name[entity["name"]]
            stats = IMPORTER.fields(entity)
            for ability, sid in IMPORTER.ABILITY_IDS.items():
                raw = IMPORTER.first(stats, sid)
                if raw:
                    self.assertEqual((int(actual["abilities"][ability]) - 10) // 2, int(raw))
                    self.assertEqual(actual["source_ability_scores"]["original_modifiers"][ability], raw)
        self.assertEqual(self.by_name["Boar"]["abilities"]["str"], "13")
        self.assertIn("0 pool / +0 check", self.by_name["Boar"]["block"])

    def test_all_profiles_have_usable_scores_and_honest_provenance(self):
        statuses = set()
        for entry in self.entries:
            self.assertEqual(set(entry["abilities"]), set(IMPORTER.ABILITY_IDS))
            self.assertTrue(all(str(value).isdigit() and int(value) >= 1 for value in entry["abilities"].values()))
            provenance = entry["source_ability_scores"]
            self.assertTrue(provenance["source"])
            self.assertTrue(provenance["profile"])
            statuses.add(entry["ability_score_status"])
            self.assertEqual(entry["ability_score_status"] == "reconstructed", provenance["method"] == "reconstructed")
        self.assertEqual(statuses, {"sourced", "reconstructed"})

    def test_source_headers_and_reviewed_estimates_complete_identity(self):
        target = {}
        IMPORTER.promote_headers(target, "", "Senses darkvision 60 ft.\nLanguages Common\nChallenge 3")
        self.assertEqual(target, {"senses": "darkvision 60 ft.", "languages": "Common"})
        boar = self.by_name["Boar"]
        self.assertEqual(boar["type"], "beast")
        self.assertEqual(boar["size"], "Medium")
        self.assertTrue(all(re.fullmatch(r"\d+(?:/\d+)?", entry["cr"]) for entry in self.entries))
        self.assertEqual(self.by_name["Camelfolk female sorcerer - Papaya"]["cr"], "3")
        self.assertIn("provisional Vara encounter estimate", str(self.by_name["Camelfolk female sorcerer - Papaya"]["conversion_notes"]))
        self.assertTrue(all(entry.get("senses") and entry.get("languages") for entry in self.entries))

    def test_missing_blocks_are_existing_identified_alternatives(self):
        self.assertEqual(len(self.fills), 11)
        for name, fill in self.fills.items():
            entry = self.by_name[name]
            self.assertEqual(entry["fallback_reference"]["baseline"], fill["baseline"])
            self.assertTrue(entry["fallback_reference"]["source"].startswith("https://"))
            for key in ("ac", "hp", "speed", "abilities", "actions"):
                self.assertTrue(entry.get(key), (name, key))
            self.assertEqual(set(entry["abilities"]), set(IMPORTER.ABILITY_IDS))
        self.assertEqual(self.by_name["Imp"]["hp"], "10 (3d4 + 3)")

    def test_spell_use_counts_are_not_multiattack(self):
        papaya = self.by_name["Camelfolk female sorcerer - Papaya"]
        cleric = self.by_name["Loxodon male cleric - Chandruuv"]
        self.assertNotIn("multiattack", papaya)
        self.assertNotIn("multiattack", cleric)
        self.assertIn("Burning Hands (4x)", papaya["limited_spell_uses"])
        self.assertIn("Inflict wounds (4x)", cleric["limited_spell_uses"])
        self.assertIn("Claws (2x)", self.by_name["Imp"]["multiattack"])

    def test_anatomy_and_ordinary_darkness_do_not_create_spell_lists(self):
        for name in ("Shadow", "Kongamato", "Giant Scorpion", "The Gray Orc male"):
            self.assertNotIn("spell_references", self.by_name[name])

    def test_breath_uses_its_save_and_cannot_be_blocked(self):
        action = next(row for row in self.by_name["Balckspawn Stalker"]["actions"] if "Breath" in row["name"])
        self.assertIn("DC 11 Dexterity", action["description"])
        self.assertIn("cannot be Blocked", action["description"])
        self.assertNotIn("Block DC", action["description"])

    def test_spell_replacements_are_playable_current_entries(self):
        catalog = IMPORTER.spell_catalog(FIXTURE_ROOT / "data")
        for entry in self.entries:
            for reference in entry.get("spell_references", []):
                self.assertIn(reference["name"].casefold(), catalog)
                self.assertTrue(reference["current_rule"])
        papaya = self.by_name["Camelfolk female sorcerer - Papaya"]
        flame = next(row for row in papaya["actions"] if row["name"].startswith("Burning Hands"))
        self.assertIn("Cone of fire", flame["description"])
        self.assertIn("Creatures that fail this save are set on fire", flame["description"])
        self.assertIn("3d6", papaya["original_5e"]["stats"]["98588"])
        archived = yaml.safe_load(ARCHIVED.read_text(encoding="utf-8"))
        archived_by_id = {entry['id']: entry for entry in archived['entries']}
        lifetime_rule = "Eating a corpse extends the shambling undead's lifetime by 1 day."
        projected = 0
        for entry in self.entries:
            for reference in entry.get('spell_references', []):
                if reference['name'] != 'Raise zombies':
                    continue
                original = next(row for row in archived_by_id[entry['id']]['spell_references']
                                if row['source_spell'] == reference['source_spell'])
                self.assertNotIn(lifetime_rule, original['current_rule'])
                self.assertIn(lifetime_rule, reference['current_rule'])
                self.assertEqual(reference['current_rule'], original['current_rule'] + '\n' + lifetime_rule)
                projected += 1
        self.assertEqual(projected, 2)

    def test_replacement_magic_keeps_specific_block_exceptions_and_numeric_context(self):
        sorcerer = self.by_name["The Half-Orc Female sorcerer leader"]
        swarm = next(row for row in sorcerer["actions"] if row["name"] == "Cloud of Daggers")
        self.assertIn("1d4+3 piercing", swarm["description"])
        self.assertIn("Block DC 13", swarm["description"])
        self.assertIn("surround save is DC 14", swarm["description"])
        flames = next(row for row in sorcerer["traits"] if row["name"].casefold() == "control flames")
        self.assertIn("spell attack +4", flames["description"])
        self.assertIn("spell save DC 14", flames["description"])
        cleric = self.by_name["Loxodon male cleric - Chandruuv"]
        harm = next(row for row in cleric["actions"] if row["name"].startswith("Inflict wounds"))
        self.assertIn("This damage cannot be blocked", harm["description"])
        self.assertIn("explicit exceptions take priority", harm["description"])

    def test_named_armor_fallback_uses_existing_block_properties(self):
        knight = self.by_name["Ishilb male paladin"]
        self.assertEqual(knight["block"], "2 pool / +8 check; armor floor 2")
        self.assertIn("Plated armor suit", knight["armor_reference"])
        self.assertEqual(self.by_name["Imp"]["block"], "3 pool / +3 check")

    def test_no_statless_or_empty_named_traits_ship(self):
        for entry in self.entries:
            for key in ("ac", "hp", "speed", "abilities", "actions", "block"):
                self.assertTrue(entry.get(key), (entry["name"], key))
            for trait in entry.get("traits", []):
                self.assertTrue(trait.get("description"), (entry["name"], trait["name"]))

    def test_source_snapshot_contains_creatures_without_campaign_secrets(self):
        self.assertEqual(set(self.source), {"source", "export_created_at", "monsters"})
        for entity in self.source["monsters"]:
            self.assertNotIn("gm_secrets", entity)
            self.assertNotIn("players", entity)
            self.assertNotIn("campaign_id", entity)

    def test_generated_yaml_matches_repeatable_import(self):
        archived_bytes = ARCHIVED.read_bytes()
        archived = yaml.safe_load(archived_bytes.decode('utf-8'))
        expected = deepcopy(archived)
        # Preserve the frozen source evidence while allowing the direct labels
        # used by current imports and the two existing Raise zombies excerpts.
        changed = []
        for entry in expected['entries']:
            entry['conversion_notes'] = [note.replace('Converted to Vara Block', 'Converted to Block')
                                        .replace('existing Vara alternatives', 'existing spell alternatives')
                                        for note in entry['conversion_notes']]
            if 'armor_reference' in entry:
                entry['armor_reference'] = entry['armor_reference'].removeprefix('Existing Vara ')
            if 'spellcasting' in entry:
                entry['spellcasting']['rules'] = entry['spellcasting']['rules'].replace(
                    "the Vara player class's progression", "the player class's progression")
            for field in ('traits', 'actions', 'bonus_actions', 'reactions'):
                for row in entry.get(field, []):
                    prefix = 'Existing Vara alternative: '
                    if row['description'].startswith(prefix):
                        row['description'] = 'Spell: ' + row['description'][len(prefix):]
            for reference in entry.get('spell_references', []):
                if entry['id'] in {'chronica-25843', 'chronica-25839'} and reference['source_spell'] == 'animate dead':
                    self.assertEqual(reference['name'], 'Raise zombies')
                    reference['current_rule'] += "\nEating a corpse extends the shambling undead's lifetime by 1 day."
                    changed.append(entry['id'])
        self.assertEqual(sorted(changed), ['chronica-25839', 'chronica-25843'])
        self.assertEqual(expected, self.document)
        self.assertEqual(ARCHIVED.read_bytes(), archived_bytes)


if __name__ == "__main__":
    unittest.main()
