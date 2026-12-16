"""Keep the remaining source spell review separate from current character rules."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
from copy import deepcopy
from pathlib import Path
import re
import unittest

import yaml
from odnd.catalog.compiler import RulesLoader
from tests.catalog_expectations import authored_monster_records, authored_review_records
from odnd.character.character_rules import compile_character_rules

ROOT = Path(__file__).resolve().parents[1]


class InlineReviewOwnershipTests(unittest.TestCase):
    def test_same_title_in_distinct_groups_keeps_each_inline_review_on_its_owner(self):
        from odnd.reviews.geomancy_review import apply_geomancy_review

        def entry(group, proposal, note):
            return {'name': 'Evening veil', 'group': group, 'source': group + '.yaml', 'details': {
                'review_kind': 'source-spell', 'description': note,
                'review': {'status': 'draft', 'decision': note, 'questions': [note], 'conversion': {
                    'name': proposal, 'magic_class': 'Mystic', 'level': '0', 'casting': 'Action',
                    'components': 'Verbal', 'range': 'Self', 'duration': '1 round', 'effect': note}}}}

        first = entry('Retired sources', 'Evening curtain', 'Review the retired source.')
        second = entry('New proposals', 'Evening screen', 'Review the new source.')
        untouched = {'name': 'Evening veil', 'group': 'Rule questions', 'source': 'questions.yaml',
                     'details': {'review_kind': 'rule-question', 'review_questions': ['Which limit applies?']}}
        sections = {'geomancy-review': {'entries': [first, second, untouched]}, 'spells': {'entries': []}}
        apply_geomancy_review([], None, sections)
        for owner, proposal, decision in ((first, 'Evening curtain', 'Review the retired source.'),
                                          (second, 'Evening screen', 'Review the new source.')):
            self.assertEqual(owner['details']['review_conversion']['name'], proposal)
            self.assertEqual(owner['details']['review_decision'], decision)
            self.assertEqual(owner['details']['review_questions'], [decision])
        self.assertNotIn('review_conversion', untouched['details'])
        self.assertEqual(untouched['details']['review_questions'], ['Which limit applies?'])

    def test_flat_external_decisions_still_reject_an_ambiguous_title(self):
        from odnd.reviews.geomancy_review import apply_geomancy_review
        sections = {'geomancy-review': {'entries': [
            {'name': 'Evening veil', 'group': group, 'details': {}}
            for group in ('One source', 'Another source')]}, 'spells': {'entries': []}}
        with self.assertRaisesRegex(ValueError, 'unambiguous'):
            apply_geomancy_review([], {'geomancy_decisions': []}, sections)


class PendingSummonOwnershipTests(FixtureTestCase):
    def test_pending_summon_spells_link_complete_canonical_creature_blocks(self):
        creatures = {record['name']: (source, record) for source, record in authored_monster_records(FIXTURE_ROOT / 'data')}
        for filename, spell, monster, identity, source in [
            ('source-55-60.yaml', 'Bloomguard', 'Resilient Plant',
             'homebrewery-resilient-plant', 'monsters/plants.yaml'),
            ('source-61-67.yaml', 'Geochemical Golem', 'Geochemical Golem',
             'homebrewery-geochemical-golem', 'monsters/earth-elementals.yaml'),
        ]:
            document = yaml.load((FIXTURE_ROOT / 'data/geomancy-review' / filename).read_text(encoding='utf-8'), Loader=RulesLoader)
            entry = next(row for row in document['entries'] if row['name'] == spell)
            self.assertNotIn('summons', entry)
            self.assertEqual(entry['summon_links'], [monster])
            actual_source, block = creatures[monster]
            self.assertEqual(actual_source, source)
            self.assertEqual(block['name'], monster)
            self.assertTrue(block['hp'])
            self.assertTrue(block['actions'])


class GeomancyReviewTests(FixtureTestCase):
    @classmethod
    def setUpClass(cls):
        cls.sections = compile_data()
        cls.catalog = {section['key']: section for section in cls.sections}
        cls.entries = [entry for entry in cls.catalog['geomancy-review']['entries']
                       if entry['details'].get('kind') != 'ability-proposal'
                       and not entry['details'].get('review_kind')]
        cls.index = json.loads((FIXTURE_ROOT / 'data/geomancy-review/source-index.json').read_text(encoding='utf-8'))
        cls.archive = json.loads((ROOT / 'docs/archives/geomancy-review-2026-11-28.json').read_text(encoding='utf-8'))
        cls.completion = json.loads((ROOT / 'docs/archives/geomancy-review-2026-11-29.json').read_text(encoding='utf-8'))
        cls.decisions = authored_review_records(FIXTURE_ROOT / 'data')

    def test_every_index_title_and_extra_printed_body_is_accounted_for(self):
        aliases = self.index['body_title_aliases']
        names = {entry['name']: entry for entry in self.entries}
        pending = {record['name'] for record in self.decisions}
        self.assertEqual(set(names), pending)
        self.assertEqual(pending, {'Bloomguard', 'Geochemical Golem'})
        self.assertEqual(len(names), len(self.entries))
        listed = []
        for level, titles in self.index['levels'].items():
            for title in titles:
                name = aliases.get(title, title)
                listed.append(name)
                self.assertIn(name, names, title)
                self.assertEqual(names[name]['details']['level'], level, title)
                if title in aliases:
                    self.assertEqual(names[name]['details']['listed_as'], title)
        self.assertEqual(len(listed), len(set(listed)))
        self.assertEqual(set(names) - set(listed), set(self.index['body_only_titles']))

    def test_remaining_bodies_are_readable_and_missing_sources_were_rejected(self):
        missing = set(self.index['index_only_titles'])
        self.assertEqual(missing, set())
        for name in ("Earth's Guidance", "Stone's Embrace"):
            self.assertEqual(self.completion['outcomes'][name]['status'], 'rejected')
        for entry in self.entries:
            with self.subTest(spell=entry['name']):
                details = entry['details']
                self.assertRegex(details['source_ref'], r'^draft2\.pdf / PDF pages? \d+')
                self.assertNotIn('\ufffd', json.dumps(details, ensure_ascii=False))
                for field in ['school', 'casting', 'range', 'duration', 'components', 'description']:
                    self.assertTrue(details[field].strip(), (entry['name'], field))

    def test_source_high_levels_are_preserved_without_current_spell_grants(self):
        self.assertFalse(any(entry['source'].startswith('geomancy-review/') for entry in self.catalog['spells']['entries']))
        names = {entry['name']: entry for entry in self.archive['original_entries']}
        self.assertEqual(names["Worldshaper's Command"]['level'], '10')
        self.assertEqual(names['Genesis']['level'], '11')
        self.assertEqual(names['Sandsoverign']['level'], '9')
        for name in ("Worldshaper's Command", 'Genesis', 'Sandsoverign'):
            self.assertEqual(self.completion['outcomes'][name]['status'], 'rejected')
            self.assertNotIn(name, {entry['name'] for entry in self.entries})
        without_review = deepcopy(self.sections)
        without_review[:] = [section for section in without_review if section['key'] != 'geomancy-review']
        self.assertEqual(compile_character_rules(self.sections), compile_character_rules(without_review))

    def test_related_creature_links_resolve_without_replacing_monster_identities(self):
        monsters = {entry['name'] for entry in self.catalog['monsters']['entries']}
        links = [entry for entry in self.entries if 'summons' in entry['details']]
        self.assertTrue(links, 'Pending summons must retain their existing monster links')
        for entry in links:
            self.assertEqual(entry['details']['summon_label'], 'Related monster option (converted)')
            for related in entry['details']['summons']:
                self.assertIn(related['monster'], monsters)

    def test_golem_review_exposes_the_complete_original_materials_and_creature(self):
        golem = next(entry for entry in self.entries if entry['name'] == 'Geochemical Golem')
        details = golem['details']
        self.assertEqual(details['review_status'], 'needs-design')
        self.assertNotIn('review_conversion', details)
        main_names = {entry['name'] for entry in self.catalog['spells']['entries']}
        self.assertNotIn(golem['name'], main_names)
        self.assertNotIn('Alchemical Golem', main_names)
        reference = details['review_reference']
        self.assertIn('Alchemical Golem', reference['title'])

        def normalized(value):
            text = re.sub(r'(?<=\w)-\s+(?=\w)', '-', str(value))
            return ' '.join(text.split()).casefold().rstrip('.')

        def compact(value):
            return re.sub(r'\s+', '', normalized(value))

        def material_rows(*text_columns):
            result = {}
            for table in reference['tables']:
                columns = [normalized(column).split('(', 1)[0].strip() for column in table['columns']]
                text_column = next((column for column in text_columns if column in columns), None)
                name_column = next((column for column in ('name', 'material', 'element') if column in columns), None)
                if text_column is None or name_column is None:
                    continue
                for values in table['rows']:
                    row = dict(zip(columns, values))
                    name = normalized(row[name_column])
                    self.assertNotIn(name, result, (table['title'], name))
                    result[name] = {**row, 'text': row[text_column]}
            return result

        materials = yaml.load((FIXTURE_ROOT / 'data/draft-reference/tarta-materials.yaml').read_text(encoding='utf-8'),
                              Loader=RulesLoader)['entries']
        expected = {normalized(row['name']): row['source_original']['golem_infusion'] for row in materials
                    if 'golem_infusion' in row.get('source_original', {})}
        self.assertTrue(expected, 'The source material inventory must not be empty')
        effects = material_rows('effect')
        appearances = material_rows('variation', 'appearance')
        self.assertEqual(set(effects), set(expected))
        self.assertEqual(set(appearances), set(expected))
        for name, infusion in expected.items():
            with self.subTest(material=name):
                price = effects[name].get('cost', effects[name].get('price', ''))
                self.assertEqual(compact(price).replace(',', ''), compact(infusion['cost_gp']).replace(',', '') + 'gp')
                self.assertEqual(normalized(effects[name]['text']), normalized(infusion['effect']))
                self.assertTrue(appearances[name]['text'].strip(), 'Each material needs its visual variation')

        profile = next(entry for entry in self.catalog['monsters']['entries']
                       if entry['name'] == 'Geochemical Golem')
        self.assertEqual(profile['source'], 'monsters/earth-elementals.yaml')
        self.assertEqual(details['review_builder']['target'],
                         {key: profile[key] for key in ('source', 'group', 'name')})
        creature = profile['details']
        original = creature['original_5e']
        creature_reference = creature['source_spell_reference']
        self.assertEqual(len(creature_reference['tables']), 2)
        self.assertEqual(len(creature_reference['blocks']), 2)
        properties = {normalized(row[0]): row[1] for table in creature_reference['tables']
                      if list(map(normalized, table['columns'])) == ['property', 'original value']
                      for row in table['rows']}
        stat_fields = {
            'meta': 'size, type and alignment', 'ac': 'armor class', 'hp': 'hit points', 'speed': 'speed',
            'damage_resistances': 'damage resistances', 'damage_immunities': 'damage immunities',
            'condition_immunities': 'condition immunities', 'senses': 'senses', 'languages': 'languages',
        }
        for source_field, label in stat_fields.items():
            with self.subTest(original_stat=source_field):
                self.assertEqual(compact(properties[label]), compact(original[source_field]))
        self.assertEqual(compact(properties['challenge']), compact(f"{original['cr']} ({original['xp']} XP)"))
        ability_tables = [table for table in creature_reference['tables']
                          if set(original['abilities']) <= set(map(normalized, table['columns']))]
        ability_rows = [dict(zip(map(normalized, table['columns']), values))
                        for table in ability_tables for values in table['rows']]
        self.assertTrue(any(all(re.match(rf"{re.escape(str(score))}(?:\D|$)", row[ability].strip())
                                for ability, score in original['abilities'].items()) for row in ability_rows),
                        'The reference must contain all original ability scores')
        blocks = normalized('\n'.join(block['text'] for block in creature_reference['blocks']))
        for kind in ('traits', 'actions'):
            for feature in original[kind]:
                with self.subTest(original_feature=feature['name']):
                    self.assertIn(normalized(feature['name']), blocks)
                    self.assertIn(normalized(feature['description']), blocks)


if __name__ == '__main__':
    unittest.main()
