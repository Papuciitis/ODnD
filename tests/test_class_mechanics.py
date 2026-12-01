"""Class declarations must work for new names and follow their source tables."""
from copy import deepcopy
from pathlib import Path
import tempfile
import unittest

import yaml
from compiler import compile_data
from character_rules import compile_character_rules


def document(mechanics=None):
    return {'section': 'classes', 'entries': [{
        'name': 'Unregistered caster', 'group': 'Base class',
        'class_mechanics': mechanics or {
            'casting': {'mode': 'leveled', 'tradition': 'mystic', 'abilities': ['wis'],
                        'slotsTable': 'Local slots',
                        'knownSpells': {'table': 'Local slots', 'column': 'Known'},
                        'cantrips': {'base': 2},
                        'maxLearnLevelRule': {'basis': 'classLevel', 'divisor': 2, 'rounding': 'up'}},
            'multiclassTraining': {'armor': 'light armor', 'skills': 1, 'skillOptions': ['Nature']},
            'recurringChoices': [{'feature': 'Local training', 'perLevel': 1, 'improvementFeature': 'Local improvement'}]},
        'sections': [
            {'heading': 'Class progression', 'body': {'columns': ['Level', 'Features'], 'rows': [[1, 'Local training'], [2, 'Local improvement'], [3, '-']]}},
            {'heading': 'Local slots', 'body': {'columns': ['Level', 'Level 1 slots', 'Level 2 slots', 'Known'], 'rows': [[1, 1, '-', 2], [2, 2, '-', 3], [3, 2, 1, 4]]}},
            {'heading': 'Local training', 'body': 'At 1st level, choose one of the following:\n* First - First rules.\n* Second - Second rules.'},
            {'heading': 'Local improvement', 'body': 'At 2nd level, improve your training.'}]}]}


class ClassMechanicsTests(unittest.TestCase):
    def compile(self, data):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            (path / 'classes.yaml').write_text(yaml.safe_dump(data, sort_keys=False), encoding='utf-8')
            sections = compile_data(path)
            return sections, compile_character_rules(sections)['classes'][0]

    def test_unregistered_class_gets_casting_and_hidden_validated_mechanics(self):
        sections, cls = self.compile(document())
        self.assertNotIn('class_mechanics', sections[1]['entries'][0]['details'])
        self.assertEqual(cls['castingAbilities'], ['wis'])
        self.assertEqual(cls['casting']['progression'][2]['slots'], [{'level': 1, 'max': 2}, {'level': 2, 'max': 1}])
        self.assertEqual(cls['casting']['progression'][2]['knownSpells'], 4)
        self.assertEqual(cls['multiclassTraining']['skillOptions'], ['Nature'])

    def test_source_table_edits_and_extensions_change_compiled_capacities(self):
        data = document()
        table = data['entries'][0]['sections'][1]['body']
        table['rows'][2][1] = 5
        table['rows'].append([14, 8, 4, 20])
        _, cls = self.compile(data)
        self.assertEqual(cls['casting']['progression'][2]['slots'][0]['max'], 5)
        self.assertEqual(cls['casting']['maxLevel'], 14)
        self.assertEqual(cls['casting']['progression'][-1]['knownSpells'], 20)

    def test_recurring_choices_follow_declared_rate_and_improvement_levels(self):
        data = document()
        data['entries'][0]['class_mechanics']['recurringChoices'][0]['perLevel'] = 2
        _, cls = self.compile(data)
        group = next(row for row in cls['features'] if row['name'] == 'Local training')['choices'][0]
        self.assertEqual(group['countByLevel'], [{'level': 1, 'count': 1}, {'level': 2, 'count': 4}, {'level': 3, 'count': 6}])

    def test_unknown_operations_and_invalid_quantities_fail_before_publication(self):
        cases = [
            ({'casting': {'mode': 'javascript', 'tradition': 'mystic', 'abilities': ['wis']}}, 'unsupported casting model'),
            ({'casting': {'mode': 'leveled', 'tradition': 'mystic', 'abilities': ['wis'], 'slotsTable': 'Missing'}}, 'table.*Missing'),
            ({'casting': {'mode': 'leveled', 'tradition': 'mystic', 'abilities': ['wis'], 'knownSpells': {'table': 'Local slots', 'column': 'Missing'}}}, 'missing column'),
            ({'casting': {'mode': 'occult', 'tradition': 'occult', 'abilities': ['wis'], 'slotCount': {'base': -1}}}, 'integer from 0'),
            ({'casting': {'mode': 'occult', 'tradition': 'occult', 'abilities': ['wis'], 'slotCount': {'base': 1}, 'slotLevelRule': {'basis': 'characterLevel', 'divisor': 0}}}, 'integer from 1'),
            ({'multiclassTraining': {'savingThrows': ['wis']}}, 'unsupported fields savingThrows'),
            ({'recurringChoices': [{'feature': 'Missing', 'perLevel': 1}]}, 'feature.*Missing'),
            ({'execute': 'anything'}, 'unsupported fields execute'),
        ]
        for mechanics, error in cases:
            with self.subTest(mechanics=mechanics), self.assertRaisesRegex(ValueError, error):
                self.compile(document(mechanics))

    def test_explicit_zero_and_arithmetic_schedules_are_preserved(self):
        data = document()
        casting = data['entries'][0]['class_mechanics']['casting']
        casting['knownSpells'] = {'base': 0, 'perLevel': 2, 'increases': [{'level': 3, 'amount': 1}]}
        casting['cantrips'] = {'base': 0, 'feature': 'Local improvement', 'amount': 2}
        _, cls = self.compile(data)
        self.assertEqual([row['knownSpells'] for row in cls['casting']['progression']], [0, 2, 5])
        self.assertEqual([row['cantrips'] for row in cls['casting']['progression']], [0, 2, 2])

    def test_casting_modifiers_resolve_new_feature_options_and_reject_missing_sources(self):
        data = document()
        casting = data['entries'][0]['class_mechanics']['casting']
        casting['modifiers'] = [{'source': {'feature': 'Local training', 'option': 'First'}, 'resource': 'slot', 'level': 2, 'amount': 3}]
        _, cls = self.compile(data)
        group = next(row for row in cls['features'] if row['name'] == 'Local training')['choices'][0]
        self.assertEqual(cls['casting']['modifiers'], [{'optionId': group['options'][0]['id'], 'resource': 'slot', 'level': 2, 'amount': 3}])
        casting['modifiers'][0]['source']['option'] = 'Missing'
        with self.assertRaisesRegex(ValueError, 'source must resolve once'):
            self.compile(data)

    def test_sidecar_attaches_and_conflicting_or_missing_owners_fail(self):
        data = document()
        mechanics = data['entries'][0].pop('class_mechanics')
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            source = path / 'classes.yaml'
            source.write_text(yaml.safe_dump(data), encoding='utf-8')
            sidecar = {'version': 1, 'classes': [{'entry': ['classes', 'Base class', 'Unregistered caster'], 'mechanics': mechanics}]}
            config = path / 'character-classes.yaml'
            config.write_text(yaml.safe_dump(sidecar), encoding='utf-8')
            cls = compile_character_rules(compile_data(path))['classes'][0]
            self.assertEqual(cls['casting']['mode'], 'leveled')
            data['entries'][0]['class_mechanics'] = mechanics
            source.write_text(yaml.safe_dump(data), encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'duplicate class profile'):
                compile_data(path)
            data['entries'][0].pop('class_mechanics')
            source.write_text(yaml.safe_dump(data), encoding='utf-8')
            sidecar['classes'][0]['entry'][2] = 'Missing'
            config.write_text(yaml.safe_dump(sidecar), encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'missing base class'):
                compile_data(path)

    def test_ambiguous_or_malformed_slot_columns_are_rejected(self):
        for columns in (['Level', 'Level 1 slots', 'Level 1 slots', 'Known'],
                        ['Level', 'Level 1 slots', 'Level 1', 'Known'],
                        ['Level', 'Level 0 slots', 'Level 2 slots', 'Known']):
            data = document()
            data['entries'][0]['sections'][1]['body']['columns'] = columns
            with self.subTest(columns=columns), self.assertRaisesRegex(ValueError, 'slot levels|unique columns'):
                self.compile(data)

    def test_incomplete_referenced_tables_and_unsupported_selectors_are_rejected(self):
        data = document()
        data['entries'][0]['class_mechanics']['casting']['progressionTable'] = 'Class progression'
        data['entries'][0]['sections'][1]['body']['rows'].pop()
        with self.assertRaisesRegex(ValueError, 'missing level 3'):
            self.compile(data)
        data = document()
        data['entries'][0]['class_mechanics']['casting']['modifiers'] = [
            {'source': {'feature': 'Local training', 'choice': 'unsupported'}, 'resource': 'eachSlotLevel', 'amount': 1}]
        with self.assertRaisesRegex(ValueError, 'unsupported fields choice'):
            self.compile(data)

    def test_inline_unknown_or_mixed_table_fields_are_not_silently_ignored(self):
        data = document()
        data['entries'][0]['class_mechanics']['casting']['knownSpells']['base'] = 3
        with self.assertRaises(ValueError):
            self.compile(data)


if __name__ == '__main__':
    unittest.main()
