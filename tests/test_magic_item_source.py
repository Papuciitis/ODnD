"""Readable item sources retain complete runtime identity and source evidence."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data
import json
from pathlib import Path
import tempfile
import unittest

import yaml
from odnd.catalog.compiler import source_records


class MagicItemSourceTests(FixtureTestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.data = self.root / 'data'
        self.data.mkdir()

    def write(self, document, evidence=None):
        (self.data / 'local-items.yaml').write_text(yaml.safe_dump(document, sort_keys=False), encoding='utf-8')
        if evidence is not None:
            path = self.root / 'reference/magic-items/provenance.json'
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps({'entries': evidence}), encoding='utf-8')

    def entries(self):
        return next(s['entries'] for s in compile_data(self.data) if s['key'] == 'magic-items')

    def test_collection_defaults_and_explicit_exceptions_supply_runtime_fields(self):
        self.write({'section': 'magic-items', 'rarity': 'Common', 'entries': [
            {'name': 'Simple charm', 'desc': 'A harmless light.'},
            {'name': 'Bound charm', 'rarity': 'Rare', 'attunement': 'Yes', 'desc': 'A private light.'}]})
        try:
            one, two = self.entries()
        except ValueError as error:
            self.fail('Compact item collection should compile: ' + str(error))
        self.assertEqual((one['group'], one['details']['rarity'], one['details']['attunement']), ('Common', 'Common', 'No'))
        self.assertEqual((two['group'], two['details']['rarity'], two['details']['attunement']), ('Rare', 'Rare', 'Yes'))
        self.assertNotEqual(one['details']['id'], two['details']['id'])
        self.assertEqual(one['magicSource']['defaults'], {'rarity': 'Common', 'attunement': 'No'})

    def test_reference_restores_evidence_and_keeps_identity_after_name_rarity_and_order_edits(self):
        evidence = {'source_ref': 'Notebook / A2', 'source_name': 'Original charm', 'source_price': '3 GP',
                    'original_5e': {'cells': {'A2': 'Original charm', 'B2': 'Old effect'}}, 'conversion_notes': 'Current conversion.'}
        doc = {'section': 'magic-items', 'rarity': 'Common', 'entries': [
            {'name': 'Current charm', 'reference': evidence['source_ref'], 'price': '5 GP', 'desc': 'Current effect.'}]}
        self.write(doc, [evidence])
        entry = self.entries()[0]
        for key, value in evidence.items():
            self.assertEqual(entry['details'][key], value)
        self.assertNotIn('reference', entry['details'])
        self.assertEqual(entry['magicSource']['reference'], evidence['source_ref'])
        doc['entries'].insert(0, {'name': 'Another charm', 'desc': 'Another effect.'})
        doc['entries'][1].update(name='Renamed charm', rarity='Legendary')
        self.write(doc, [evidence])
        renamed = self.entries()[1]
        self.assertEqual(renamed['entryId'], entry['entryId'])
        self.assertEqual(renamed['details']['id'], entry['details']['id'])
        self.assertEqual(renamed['group'], 'Legendary')

    def test_equipment_type_is_inferred_and_explicit_unusual_types_remain(self):
        (self.data / 'equipment.yaml').write_text(yaml.safe_dump({'section': 'items', 'entries': [
            {'name': 'Mace', 'group': 'hammers', 'type': 'martial', 'damage': '1d6b'},
            {'name': 'Plate', 'group': 'Heavy armor', 'Base AC': '18'},
            {'name': 'Shield', 'group': 'Heavy shields', 'AC bonus': '3'}]}), encoding='utf-8')
        self.write({'section': 'magic-items', 'rarity': 'Common', 'entries': [
            {'name': 'Named mace', 'base_item': 'Mace', 'desc': 'A mace.'},
            {'name': 'Named plate', 'base_item': 'Plate', 'desc': 'Plate.'},
            {'name': 'Named shield', 'base_item': 'Shield', 'desc': 'A shield.'},
            {'name': 'Mace wand', 'base_item': 'Mace', 'type': 'Wand', 'desc': 'An unusual item.'}]})
        entries = self.entries()
        self.assertEqual([e['details']['type'] for e in entries], ['Weapon', 'Armor', 'Shield', 'Wand'])
        self.assertNotIn('damage', entries[0]['details'])  # Character equipment inherits the current base.
        self.assertEqual(entries[0]['magicSource']['inferredType'], 'Weapon')
        self.assertNotIn('inferredType', entries[3]['magicSource'])

    def test_explicit_short_identity_is_preserved(self):
        self.write({'section': 'magic-items', 'rarity': 'Rare', 'entries': [
            {'name': 'Local charm', 'id': 'local-charm', 'desc': 'Current effect.'}]})
        entry = self.entries()[0]
        self.assertEqual(entry['details']['id'], 'local-charm')
        self.assertEqual(entry['magicSource']['authoredId'], 'local-charm')

    def test_missing_and_duplicate_source_references_report_a_clear_error(self):
        doc = {'section': 'magic-items', 'rarity': 'Common', 'entries': [
            {'name': 'Missing charm', 'reference': 'Missing / A2', 'desc': 'Current effect.'}]}
        self.write(doc, [])
        with self.assertRaisesRegex(ValueError, 'local-items.yaml.*Missing charm.*Missing / A2'):
            self.entries()
        evidence = {'source_ref': 'Missing / A2', 'original_5e': 'Original effect.'}
        self.write(doc, [evidence, evidence])
        with self.assertRaisesRegex(ValueError, 'duplicate.*Missing / A2'):
            self.entries()

    def test_magic_headers_do_not_relax_other_collection_validation(self):
        with self.assertRaisesRegex(ValueError, 'only section and entries'):
            list(source_records({'section': 'rules', 'rarity': 'Common', 'entries': []}))
