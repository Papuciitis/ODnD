"""Current authored content is validated by its declarations, not old examples."""
from collections import Counter, defaultdict
from copy import deepcopy
from pathlib import Path
import json
import tempfile
import unittest

import yaml

from odnd.catalog.compiler import compile_data
from odnd.character.character_rules import compile_character_rules
from tests.fixture_data import DATA_ROOT, REPO_ROOT
from odnd.reviews.review_feedback import load_feedback


def declared_inventory(data_root):
    result = Counter()
    feedback = load_feedback(data_root.parent) or {}
    folded = defaultdict(list)
    for (source, group, name), response in feedback.items():
        folded[source, group, name.lower()].append(response)

    def embedded(value):
        if isinstance(value, dict):
            for summon in value.get('summons', []):
                if isinstance(summon, dict) and isinstance(summon.get('monster'), dict):
                    yield summon['monster']['name'].strip()
            for child in value.values():
                yield from embedded(child)
        elif isinstance(value, list):
            for child in value:
                yield from embedded(child)

    for path in sorted(data_root.rglob('*')):
        if not path.is_file() or path.suffix.lower() not in {'.yaml', '.yml'}:
            continue
        raw = yaml.load(path.read_text(encoding='utf-8-sig'), Loader=yaml.BaseLoader)
        for document in raw if isinstance(raw, list) else [raw]:
            if not isinstance(document, dict) or not isinstance(document.get('entries'), list):
                continue
            for entry in document['entries']:
                if document['section'] == 'geomancy-review':
                    source = path.relative_to(data_root).as_posix()
                    identity = (source, entry.get('group', document.get('group', '')).strip(), entry['name'].strip())
                    candidates = folded[identity[0], identity[1], identity[2].lower()]
                    response = feedback.get(identity) or (candidates[0] if len(candidates) == 1 else {})
                    if response.get('decision') in {'approved', 'rejected'}:
                        continue  # Explicitly resolved reviews remain source evidence.
                    review = entry.get('review')
                    if (isinstance(review, dict) and review.get('status') == 'rejected'
                            and response.get('decision') != 'more-review'):
                        continue
                result[document['section'], path.relative_to(data_root).as_posix(), entry['name'].strip()] += 1
                for name in embedded(entry):
                    result['monsters', path.relative_to(data_root).as_posix(), name] += 1
    return result


def compiled_inventory(sections):
    return Counter((section['key'], entry.get('monster_target', entry)['source'],
                    entry.get('monster_target', entry)['name'])
        for section in sections for entry in section['entries']
        if not (isinstance(entry['details'], dict)
                and entry['details'].get('review_kind') in {'hex-conversion', 'hex-dependency', 'spreadsheet-comparison'}))


class DeclaredInventoryTests(unittest.TestCase):
    def test_native_rejections_are_excluded_unless_explicitly_reopened(self):
        with tempfile.TemporaryDirectory() as directory:
            project = Path(directory)
            data = project / 'data'
            data.mkdir()
            document = {'section': 'geomancy-review', 'entries': [{'name': 'Declined review', 'group': 'Examples',
                         'review': {'status': 'rejected', 'decision': 'Do not publish.', 'author_response': 'No.'}}]}
            (data / 'declined.yaml').write_text(yaml.safe_dump(document), encoding='utf-8')
            self.assertEqual(declared_inventory(data), Counter())
            path = project / 'reference/reviews/pending-review-feedback.json'
            path.parent.mkdir(parents=True)
            path.write_text(json.dumps({'kind': 'vara.pending-review-feedback', 'version': 1, 'records': [
                {'source': 'declined.yaml', 'group': 'Examples', 'name': 'Declined review',
                 'decision': 'more-review', 'notes': 'Reconsider.'}]}), encoding='utf-8')
            self.assertEqual(declared_inventory(data), Counter({('geomancy-review', 'declined.yaml', 'Declined review'): 1}))

    def test_author_decisions_exclude_only_their_review_card_from_expected_inventory(self):
        with tempfile.TemporaryDirectory() as directory:
            project = Path(directory)
            data = project / 'data'
            data.mkdir()
            records = [{'section': section, 'entries': [{'name': ' Fixture ', 'group': ' Example '}]}
                       for section in ['spells', 'geomancy-review']]
            (data / 'example.yaml').write_text(yaml.safe_dump(records), encoding='utf-8')
            path = project / 'reference/reviews/pending-review-feedback.json'
            path.parent.mkdir(parents=True)
            path.write_text(json.dumps({'kind': 'vara.pending-review-feedback', 'version': 1, 'records': [
                {'source': 'example.yaml', 'group': 'Example', 'name': 'Fixture', 'decision': 'rejected', 'notes': ''}]}), encoding='utf-8')
            self.assertEqual(declared_inventory(data), Counter({('spells', 'example.yaml', 'Fixture'): 1}))


class LiveCatalogTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sections = compile_data(REPO_ROOT / 'data')
        cls.metadata = compile_character_rules(cls.sections)

    def test_every_current_authored_entry_reaches_its_collection_without_old_counts(self):
        self.assertEqual(compiled_inventory(self.sections), declared_inventory(REPO_ROOT / 'data'))

    def test_all_current_character_owners_resolve_to_current_catalog_entries(self):
        entries = {entry['entryId']: (section['key'], entry)
                   for section in self.sections for entry in section['entries']}
        for kind, section in (('classes', 'classes'), ('archetypes', 'classes'), ('races', 'races'),
                              ('spellProgressions', 'spells')):
            for owner in self.metadata[kind]:
                with self.subTest(kind=kind, owner=owner['name']):
                    key, current = entries[owner['entryId']]
                    self.assertEqual(key, section)
                    self.assertEqual(current['name'], owner['name'])

    def test_all_current_automatic_effects_belong_to_existing_entries_or_options(self):
        entries = [entry['entryId'] for section in self.sections for entry in section['entries']]
        for source in self.metadata['automation']['sources']:
            with self.subTest(source=source):
                self.assertTrue(any(source == entry or source.startswith(entry + '/') for entry in entries))

    def test_current_workbook_alias_targets_resolve_after_spell_renames(self):
        spells = {(entry['group'], entry['name']) for section in self.sections
                  if section['key'] == 'spells' for entry in section['entries']}
        path = REPO_ROOT / 'reference/spells/workbook/matches.yaml'
        for comparison in yaml.safe_load(path.read_text(encoding='utf-8'))['matches']:
            for target in comparison['targets']:
                with self.subTest(row=comparison['row'], target=target):
                    self.assertIn((target['group'], target['name']), spells,
                                  'Update the comparison target when its spell is renamed or removed')


class AuthoringEditTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        (self.root / 'rules-config.yaml').write_bytes((DATA_ROOT / 'rules-config.yaml').read_bytes())
        self.document = [
            {'section': 'classes', 'entries': [{'name': 'Practice class', 'group': 'Base class', 'sections': [
                {'name': 'Training', 'view': 'skill-tree', 'intro': 'At 1st level, choose two skills from this tree.', 'skills': [
                    {'name': 'Old guard', 'rules': 'Gain 2 HP.', 'bonuses': {'hpFlat': 2}, 'children': [
                        {'name': 'Extra guard', 'rules': 'Gain 1 HP.', 'bonuses': {'hpFlat': 1}}]},
                    {'name': 'Spare stance', 'rules': 'A test stance.'}]}]}]},
            {'section': 'races', 'entries': [{'name': 'Evening folk', 'description': 'A test ancestry.'}]},
            {'section': 'backgrounds', 'entries': [{'name': 'Lamp keeper', 'description': 'A test background.'}]},
            {'section': 'feats', 'entries': [{'name': 'Steady step', 'description': 'A test feat.'}]},
            {'section': 'spells', 'entries': [{'name': 'Lantern spark', 'group': 'arcane', 'lvl': '0',
                'types': ['evocation', 'cantrip'], 'casting': '1 action', 'components': 'verbal',
                'range': 'Self', 'duration': 'Instantaneous', 'effect': 'A test light.'}]},
            {'section': 'monsters', 'entries': [{'name': 'Paper moth', 'group': 'Test creatures', 'hp': 4}]},
        ]

    def compile(self):
        (self.root / 'rules.yaml').write_text(yaml.safe_dump(self.document, sort_keys=False), encoding='utf-8')
        sections = compile_data(self.root)
        self.assertEqual(compiled_inventory(sections), declared_inventory(self.root))
        return sections, compile_character_rules(sections)

    def test_valid_tree_edits_and_collection_renames_additions_and_deletions_follow_yaml(self):
        _, before = self.compile()
        options = before['classes'][0]['features'][0]['choices'][0]['options']
        self.assertEqual([option['name'] for option in options], ['Old guard', 'Extra guard', 'Spare stance'])
        edited = self.document[0]['entries'][0]['sections'][0]['skills']
        edited[:] = [{'name': 'New guard', 'rules': 'Gain 7 HP.', 'bonuses': {'hpFlat': 7}},
                     {'name': 'Fresh stance', 'rules': 'A replacement stance.'}]
        for collection in self.document[1:]:
            collection['entries'][0]['name'] = 'Renamed ' + collection['entries'][0]['name']
            added = deepcopy(collection['entries'][0])
            added['name'] = 'Added ' + collection['section']
            collection['entries'].append(added)
        _, changed = self.compile()
        options = changed['classes'][0]['features'][0]['choices'][0]['options']
        self.assertEqual([option['name'] for option in options], ['New guard', 'Fresh stance'])
        definition = changed['automation']['sources'][options[0]['id']]
        self.assertEqual(definition['effects'], [{'add': {'hpFlat': 7}}])
        for collection in self.document[1:]:
            collection['entries'].pop(0)
        self.compile()
        self.document[0]['entries'].clear()
        _, empty = self.compile()
        self.assertEqual(empty['classes'], [])

    def test_invalid_declarations_still_fail_instead_of_being_ignored(self):
        self.document[0]['entries'][0]['sections'][0]['skills'][0]['bonuses'] = {'inventedStat': 3}
        with self.assertRaisesRegex(ValueError, 'inventedStat'):
            self.compile()

    def test_supported_override_renames_and_inline_summons_keep_source_inventory(self):
        self.document.append({'section': 'rules', 'entries': [{'name': 'Shapes', 'summons': [
            {'monster': {'name': 'Small shape', 'hp': 3}}]}]})
        self.document.append({'section': 'monsters', 'entries': [], 'monster_overrides': [{
            'target': {'source': 'rules.yaml', 'group': 'Test creatures', 'name': 'Paper moth'},
            'entry': {'name': 'Renamed moth', 'group': 'Test creatures', 'hp': 5}}]})
        sections, _ = self.compile()
        names = {entry['name'] for section in sections if section['key'] == 'monsters'
                 for entry in section['entries']}
        self.assertEqual(names, {'Small shape', 'Renamed moth'})

    def test_malformed_yaml_still_fails_the_real_compiler(self):
        (self.root / 'bad.yaml').write_text('section: [not closed', encoding='utf-8')
        with self.assertRaises(ValueError):
            compile_data(self.root)
