"""Fixed detector examples and source-driven integration for hex review cards."""

from copy import deepcopy
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import yaml

from odnd.catalog.compiler import compile_data
from odnd.character.character_rules import compile_character_rules
from odnd.reviews.hex_review import apply_hex_review
from tests.fixture_data import FixtureTestCase, compile_fixture_data

ROOT = Path(__file__).resolve().parents[1]


def hex_review_fixture(*records):
    """Use invented owners so detector examples do not depend on the live rules."""
    sections = {'geomancy-review': {'key': 'geomancy-review', 'entries': []}}
    for section, name, details, group in records:
        sections.setdefault(section, {'key': section, 'entries': []})['entries'].append({
            'name': name, 'group': group, 'source': 'hex-review-fixture.yaml',
            'details': deepcopy(details),
        })
    return sections


def hex_review_declared_records(data_dir):
    """Read authored records independently of the compiler and review detector."""
    for path in sorted(data_dir.rglob('*')):
        if not path.is_file() or path.suffix.lower() not in {'.yaml', '.yml'}:
            continue
        data = yaml.load(path.read_text(encoding='utf-8-sig'), Loader=yaml.BaseLoader)
        for document in data if isinstance(data, list) else [data]:
            if not isinstance(document, dict) or 'entries' not in document:
                continue  # The rules configuration is not a collection.
            for record in document['entries']:
                yield document['section'], {
                    'source': path.relative_to(data_dir).as_posix(),
                    'name': record['name'], 'group': record.get('group', ''),
                    'details': deepcopy(record.get('details', {
                        key: value for key, value in record.items() if key not in {'name', 'group'}
                    })),
                }


def hex_review_strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        if isinstance(value.get('columns'), list) and isinstance(value.get('rows'), list):
            yield '\n'.join(' | '.join(map(str, row)) for row in [value['columns'], *value['rows']])
        for child in value.values():
            yield from hex_review_strings(child)
    elif isinstance(value, list):
        for child in value:
            yield from hex_review_strings(child)


def hex_review_labels(value):
    if isinstance(value, dict):
        for key, child in value.items():
            yield key
            if key in {'name', 'heading'} and isinstance(child, str):
                yield child
            yield from hex_review_labels(child)
    elif isinstance(value, list):
        for child in value:
            yield from hex_review_labels(child)


class HexReviewMechanismTests(FixtureTestCase):
    """These small, fixed examples specify behavior, not catalogue membership."""

    def test_independent_cantrips_resources_and_names_are_not_legacy_hex_dependencies(self):
        sections = hex_review_fixture(
            ('classes', 'Veil scholar', {'rules': 'Learn two hex casting cantrips. A hex cantrip is an ordinary cantrip with a somatic component.'}, 'Fixture archetypes'),
            ('classes', 'Rune gambler', {'rules': 'Your hex dice are d8s. Spend one hex die to add its roll to damage.'}, 'Fixture archetypes'),
            ('classes', 'Curse speaker', {'rules': 'Spend one rest die to hex a creature, reducing its next roll by 1.'}, 'Fixture archetypes'),
            ('classes', 'Training menu', {'rules': 'Choose an archetype:\n\n* Hex Knight\n* Night Guard'}, 'Fixture archetypes'),
            ('classes', 'Unclear resource', {'rules': 'Spend 1 hex to change your appearance.'}, 'Fixture archetypes'),
            ('classes', 'Old curriculum', {'rules': 'Learn a minor hex and upgrade a hex you know.'}, 'Fixture archetypes'),
        )
        apply_hex_review(sections)
        self.assertCountEqual([e['name'] for e in sections['geomancy-review']['entries']],
                              ['Unclear resource', 'Old curriculum'])

    def test_hex_only_in_the_option_title_does_not_request_a_second_replacement(self):
        sections = hex_review_fixture(('classes', 'Ward keeper', {'sections': [{
            'heading': 'Study', 'body': 'Choose one:\n\n* Hex Lore - Learn one cantrip.\n* Hex Bond - Learn a minor hex.',
        }]}, 'Fixture archetypes'))
        apply_hex_review(sections)
        current, legacy = sections['geomancy-review']['entries']
        self.assertEqual(current['name'], 'Ward keeper — Study / Hex Lore')
        self.assertIn('option name', current['details']['review_decision'])
        self.assertNotIn('replace', ' '.join(current['details']['review_questions']))
        self.assertIn('replace', ' '.join(legacy['details']['review_questions']))

    def test_hex_draft_carries_both_proposed_traditions_without_publishing_a_spell(self):
        conversion = {'name': 'Evening chime', 'magic_class': ['Mystic', 'Occult'], 'level': '0',
                      'casting': 'Action', 'components': 'Verbal', 'range': 'Self',
                      'duration': 'Instantaneous', 'effect': 'Sound a distant chime.'}

        def fixture(traditions):
            details = {'hex_tier': 'minor', 'effect': 'Ring a bell.', 'spell_review': {
                'conversion': {**conversion, 'magic_class': traditions}, 'decision': 'Review this draft.',
                'questions': ['Approve the proposed traditions?'],
            }}
            return hex_review_fixture(('spells', 'Bell hex', details, 'Minor hexes'))

        sections = fixture(['Mystic', 'Occult'])
        apply_hex_review(sections)
        card, = sections['geomancy-review']['entries']
        self.assertEqual(card['details']['review_conversion'], conversion)
        self.assertEqual(card['details']['review_status'], 'draft')
        self.assertEqual([entry['name'] for entry in sections['spells']['entries']], ['Bell hex'])
        for invalid in ([], ['Mystic', 'Mystic'], ['Mystic', 'Unknown'], ['Mystic', {}]):
            with self.subTest(invalid=invalid), self.assertRaisesRegex(ValueError, 'magic.class'):
                apply_hex_review(fixture(invalid))

    def test_direct_and_indirect_dependencies_across_rule_collections(self):
        sections = hex_review_fixture(
            ('classes', 'Lantern adept', {'sections': [
                {'name': 'Rune practice', 'rules': 'Learn a minor hex.'},
                {'name': 'Repeated lesson', 'rules': 'Gain Rune practice once more.'},
                {'name': 'Steady stance', 'rules': 'Gain +1 Block.'},
            ]}, 'Invented archetypes'),
            ('races', 'Riverfolk', {'traits': {'Evening gift': 'Choose a major hex.'}}, ''),
            ('feats', 'Night study', {'description': 'Upgrade one hex you know.'}, ''),
            ('monsters', 'Watch guardian', {'actions': [
                {'name': 'Twilight talent', 'desc': 'Cast a greater hex.'},
            ]}, 'Invented creatures'),
            ('spells', 'Shared twilight rule', {'rules': 'Casting a hex costs 1 fatigue.'}, 'Magic rules'),
        )
        apply_hex_review(sections)
        cards = sections['geomancy-review']['entries']
        self.assertCountEqual([(card['details']['review_origin']['section'],
                           card['details']['review_origin']['entry'],
                           card['details']['review_origin']['feature']) for card in cards], {
            ('classes', 'Lantern adept', 'Rune practice'),
            ('classes', 'Lantern adept', 'Repeated lesson'),
            ('races', 'Riverfolk', 'Evening gift'),
            ('feats', 'Night study', 'Night study'),
            ('monsters', 'Watch guardian', 'Twilight talent'),
            ('spells', 'Shared twilight rule', 'Shared twilight rule'),
        })
        indirect = next(card for card in cards if card['name'].endswith('Repeated lesson'))
        self.assertEqual(indirect['details']['description'], 'Gain Rune practice once more.')

    def test_curse_spells_interface_notes_and_named_maneuvers_are_not_dependencies(self):
        sections = hex_review_fixture(
            ('spells', 'Black ribbon', {'effect': 'Place a hex on a creature; it takes 1d4 damage.'}, 'Occult spells'),
            ('classes', 'Wayfarer', {
                'rules': 'Learn a cantrip.',
                'notes': 'The hex selector is shown in this interface.',
                'automation': {'choices': [{'label': 'Choose a hex'}]},
                'source_notes': 'An old draft mentioned minor hexes.',
                'sections': [
                    {'name': 'Named strike', 'rules': 'Use the hex maneuver to make an attack.'},
                    {'name': 'Named weapon', 'rules': 'You may wield the Hex Dagger.'},
                    {'name': 'Private study', 'rules': 'Personal hex - Learn and upgrade a cantrip.'},
                    {'name': 'Downcasting', 'rules': 'Hex casting - You may downcast a spell.'},
                ],
            }, 'Invented archetypes'),
            ('magic-items', 'Copper lens', {'description': 'This item does not allow casting a hex.'}, 'Uncommon'),
        )
        original = deepcopy(sections)
        apply_hex_review(sections)
        self.assertEqual(sections, original)

    def test_named_option_retains_its_complete_original_feature(self):
        text = ('Choose one gift:\n\n'
                '* Rune gift - Learn a minor hex.\n'
                '* Light gift - Learn a cantrip.')
        sections = hex_review_fixture(
            ('classes', 'Keeper', {'sections': [{'name': 'Evening gifts', 'rules': text}]}, 'Invented archetypes'),
        )
        apply_hex_review(sections)
        cards = sections['geomancy-review']['entries']
        self.assertEqual(len(cards), 1)
        self.assertEqual(cards[0]['name'], 'Keeper — Evening gifts / Rune gift')
        self.assertEqual(cards[0]['details']['description'],
                         'Choose one gift:\n\n* Rune gift - Learn a minor hex.')
        self.assertEqual(cards[0]['details']['review_reference'], {
            'title': 'Complete original feature',
            'source_ref': 'hex-review-fixture.yaml / Keeper / Evening gifts',
            'blocks': [{'title': 'Evening gifts', 'text': text}],
        })

    def test_recompiling_authored_dependency_removal_rename_and_addition_updates_reviews(self):
        document = {'section': 'rules', 'entries': [
            {'name': 'Twilight curriculum', 'rules': 'Learn a minor hex.'},
            {'name': 'Trail lesson', 'rules': 'Gain +1 to navigation checks.'},
        ]}
        with tempfile.TemporaryDirectory(prefix='hex-review-') as temporary:
            source = Path(temporary) / 'hex-review-rules.yaml'

            def recompile():
                source.write_text(yaml.safe_dump(document, sort_keys=False), encoding='utf-8')
                catalog = {section['key']: section for section in compile_fixture_data(Path(temporary))}
                cards = catalog['geomancy-review']['entries']
                self.assertEqual({card['details']['review_kind'] for card in cards},
                                 {'hex-dependency'} if cards else set())
                return catalog, {card['name'] for card in cards}

            catalog, names = recompile()
            self.assertEqual(names, {'Twilight curriculum'})
            unchanged = deepcopy(catalog['rules']['entries'][1])
            for entry in catalog['rules']['entries']:
                self.assertEqual(bool(entry.get('hex_review_links')), entry['name'] in names)

            document['entries'][0]['name'] = 'Renamed curriculum'
            catalog, names = recompile()
            self.assertEqual(names, {'Renamed curriculum'})
            self.assertEqual(catalog['geomancy-review']['entries'][0]['details']['review_origin']['entry'],
                             'Renamed curriculum')
            self.assertEqual(catalog['rules']['entries'][1], unchanged)

            # Removing the hex grant keeps the owner's unrelated printed rule.
            document['entries'][0]['rules'] = 'Gain +1 to medicine checks.'
            catalog, names = recompile()
            self.assertEqual(names, set())
            self.assertEqual(catalog['rules']['entries'][0]['details']['rules'],
                             'Gain +1 to medicine checks.')
            self.assertNotIn('hex_review_links', catalog['rules']['entries'][0])
            self.assertEqual(catalog['rules']['entries'][1], unchanged)

            document['entries'].append({'name': 'New curriculum', 'rules': 'Learn a major hex.'})
            catalog, names = recompile()
            self.assertEqual(names, {'New curriculum'})
            self.assertTrue(catalog['rules']['entries'][-1]['hex_review_links'])
            self.assertEqual(catalog['rules']['entries'][1], unchanged)

            document['entries'].pop()
            catalog, names = recompile()
            self.assertEqual(names, set())
            self.assertEqual(catalog['rules']['entries'][1], unchanged)


class HexReviewLiveSourceTests(unittest.TestCase):
    """Live invariants derive membership and proposals from today's authored YAML."""

    @classmethod
    def setUpClass(cls):
        cls.declared = list(hex_review_declared_records(ROOT / 'data'))

        def capture_review_stage(sections):
            cls.before_review = deepcopy(sections)
            apply_hex_review(sections)
            cls.after_review = deepcopy(sections)

        with patch('odnd.reviews.hex_review.apply_hex_review', side_effect=capture_review_stage):
            cls.sections = compile_data(ROOT / 'data')
        cls.catalog = {section['key']: section for section in cls.sections}
        cls.reviews = [entry for entry in cls.catalog['geomancy-review']['entries']
                       if entry['details'].get('review_kind') in {'hex-conversion', 'hex-dependency'}]

    def test_current_hex_proposals_and_complete_printed_rules_reach_their_drafts(self):
        declared_hexes = {(entry['source'], entry['name']): entry for section, entry in self.declared
                          if section == 'spells' and isinstance(entry['details'], dict)
                          and entry['details'].get('hex_tier')
                          and 'spell_review' in entry['details']}
        drafts = [entry for entry in self.after_review['geomancy-review']['entries']
                  if entry['details'].get('review_kind') == 'hex-conversion']
        self.assertCountEqual([(entry['source'], entry['name']) for entry in drafts], declared_hexes)
        for draft in drafts:
            with self.subTest(draft=draft['name']):
                declared = declared_hexes[draft['source'], draft['name']]
                original = declared['details']
                proposal = original['spell_review']
                details = draft['details']
                self.assertEqual(details['review_conversion'], proposal['conversion'])
                self.assertEqual(details['review_decision'], proposal['decision'])
                self.assertEqual(details['review_questions'], proposal['questions'])
                self.assertEqual(details['review_status'], 'draft')
                self.assertEqual(details['review_origin'], {
                    'section': 'spells', 'source': declared['source'], 'entry': declared['name'],
                    'group': original['hex_tier'].title() + ' hexes', 'feature': declared['name'],
                })
                for field, value in original.items():
                    if field not in {'spell_review', 'upgrades'}:
                        self.assertEqual(details[field], value, field)
                if 'upgrades' in original:
                    upgrades = original['upgrades']
                    text = ([upgrades['meta']['desc']] if upgrades['meta']['desc'] else [])
                    text += ['* ' + item['desc'] for item in upgrades['items'] if item['desc'].strip()]
                    self.assertEqual(details['upgrades'], '\n'.join(text))

    def test_review_generation_only_consumes_proposals_and_adds_links_to_source_entries(self):
        for section, collection in self.before_review.items():
            if section == 'geomancy-review':
                continue
            after = self.after_review[section]['entries']
            self.assertEqual(len(after), len(collection['entries']), section)
            for before, current in zip(collection['entries'], after):
                with self.subTest(section=section, source=before['source'], entry=before['name']):
                    expected = deepcopy(before)
                    if isinstance(expected['details'], dict):
                        expected['details'].pop('spell_review', None)
                    actual = deepcopy(current)
                    actual.pop('hex_review_links', None)
                    self.assertEqual(actual, expected)

    def test_current_cards_have_resolving_origins_source_flags_and_review_only_metadata(self):
        originals = {(section, entry['source'], entry['group'], entry['name']): entry
                     for section, collection in self.catalog.items()
                     if section not in {'geomancy-review', 'design-notes'}
                     for entry in collection['entries']}
        cards = {(entry['group'], entry['name']): entry for entry in self.reviews}
        linked = []
        for identity, entry in originals.items():
            for link in entry.get('hex_review_links', []):
                key = (link['group'], link['entry'])
                self.assertEqual(link['section'], 'geomancy-review')
                self.assertIn(key, cards)
                card = cards[key]
                origin = card['details']['review_origin']
                self.assertEqual((origin['section'], origin['source'], origin['group'], origin['entry']), identity)
                self.assertEqual(link['feature'], origin['feature'])
                self.assertEqual(card['source'], entry['source'])
                linked.append(key)
        self.assertCountEqual(linked, cards)
        for card in cards.values():
            with self.subTest(card=card['name']):
                details = card['details']
                origin = details['review_origin']
                self.assertTrue(details['review_questions'])
                for field in ('review_author_verdict', 'review_author_response', 'review_conversion_verdict', 'spell_review'):
                    self.assertNotIn(field, details)
                if details['review_kind'] != 'hex-dependency':
                    continue
                self.assertEqual(details['review_status'], 'needs-design')
                self.assertNotIn('review_conversion', details)
                declared = [entry for section, entry in self.declared
                            if (section, entry['source'], entry['name']) ==
                            (origin['section'], origin['source'], origin['entry'])]
                self.assertTrue(declared, origin)
                labels = [entry['name'] for entry in declared]
                labels += [label for entry in declared for label in hex_review_labels(entry['details'])]
                self.assertIn(origin['feature'].split(' / ')[0], labels)
                # Named YAML option lists are rendered before review generation.
                # Check that complete rendered input, without asking the detector
                # to calculate its own expected output a second time.
                original = self.before_review[origin['section']]['entries']
                original = next(entry for entry in original if
                                (entry['source'], entry['group'], entry['name']) ==
                                (origin['source'], origin['group'], origin['entry']))
                source_texts = list(hex_review_strings(original['details']))
                reference = details.get('review_reference')
                if reference:
                    for block in reference['blocks']:
                        self.assertIn(block['text'], source_texts)
                else:
                    self.assertIn(details['description'], source_texts)

    def test_pending_reviews_do_not_change_character_rules(self):
        without_review = deepcopy(self.sections)
        without_review[:] = [section for section in without_review if section['key'] != 'geomancy-review']
        self.assertEqual(compile_character_rules(self.sections), compile_character_rules(without_review))


if __name__ == '__main__':
    unittest.main()
