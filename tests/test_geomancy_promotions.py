"""Author approvals become normal spells while unresolved work stays review-only."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT

from collections import Counter
import hashlib
import json
from pathlib import Path
import unittest

import yaml
from odnd.character.character_rules import compile_character_rules
from odnd.catalog.compiler import RulesLoader
from tests.catalog_expectations import authored_review_records


ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / 'docs/archives/geomancy-review-2026-11-28.json'
COMPLETION = ROOT / 'docs/archives/geomancy-review-2026-11-29.json'
APPROVED_SOURCE = 'spells/geomancy-approved.yaml'

# Source identity -> approved name, tradition and spell level. These are author
# decisions, including rethemes and level changes, rather than source PDF levels.
HISTORICAL_APPROVALS = {
    "Gemstone's Glee": ('Votive Gem', 'Oath', 0),
    "Geomorpher's Compass": ('Compass', 'Mystic', 1),
    'Lithoresonance': ('Lithoresonance', 'Mystic', 1),
    'Wind Slash': ('Wind Slash', 'Mystic', 0),
    'Drumbeat of the Ancients': ('Rebuke thy Name', 'Oath', 1),
    'Gemstone Keenness': ('Gemstone Keenness', 'Oath', 1),
    'Geomantic Pulse': ('Geomantic Awareness', 'Mystic', 1),
    'Granite Gaze': ('Granite Gaze', 'Mystic', 1),
    'Leaf Armor': ('Barkskin', 'Mystic', 1),
    "Monolith's Mercy": ('Bestow Comfort', 'Oath', 1),
    'Blossom Shield': ('Thornmantle', 'Occult', 1),
    'Crystalize': ('Crystal Blight', 'Occult', 2),
    "Earth's Grasp": ('Earthen Bonds', 'Oath', 1),
    "Geomorph's Vision": ('Landmemory', 'Mystic', 2),
    'Petrified Smite': ('Binding Smite', 'Oath', 2),
    'Rampart of Rubble': ('Stoneshell', 'Oath', 2),
    'Terran Traverse': ('Earthwalk', 'Mystic', 3),
    'Boulder Blast': ('Siege Stone', 'Oath', 3),
    "Earth's Echo": ('One with the land', 'Mystic', 3),
    "Greenery's Grasp": ('Grasping Green', 'Mystic', 2),
    'Crystal Shard': ('Crystal Shard', 'Mystic', 3),
    'Quake Hammer': ('Quake Hammer', 'Oath', 2),
    'Rocky Resilience': ('Seal of protection', 'Oath', 5),
    "Stone's Immunity": ('Stoneskin', 'Mystic', 3),
}
NEW_APPROVALS = {
    'Breeze Whisper': ('Breeze Whisper', 'Mystic', 0),
    'Rockplica': ('Clay Simulacra', 'Occult', 4),
    'Dunedash': ('Dunedash', 'Occult', 3),
    'Rockrise': ('Rockrise', 'Mystic', 3),
    'Bloomheal': ('Bloomheal', 'Mystic', 4),
    'Crystal Prison': ('Crystal Prison', 'Arcane', 5),
    "Highland's Rise": ('Raise Highland', 'Mystic', 5),
    "Stone's Simphony": ('Brethren unite', 'Oath', 4),
    'Crystal Mirror': ('Malefic Mirror', 'Occult', 5),
    'Seismic Echo': ('Seismic Echo', 'Mystic', 4),
    'Geomantic Ascendancy': ('Geomantic Ascendancy', 'Mystic', 6),
}
APPROVALS = {**HISTORICAL_APPROVALS, **NEW_APPROVALS}


def spell_group(tradition, level):
    return f'{tradition} {"cantrips" if level == 0 else "spells"}'


def historical_digest(value):
    if isinstance(value, list):
        value = sorted(value, key=lambda record: record['name'])
    encoded = json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    return hashlib.sha256(encoded).hexdigest()


def historical_spell_record(record):
    """Recreate the original field representation for the verified source digest."""
    original = {key: value for key, value in record.items() if key != 'id'}
    original['group'] = spell_group(record['group'].title(), int(record['lvl']))
    original['types'] = ', '.join(record['types'])
    if 'upgrades' in record:
        upgrades = record['upgrades']
        intro = upgrades['meta']['desc']
        # The old selectable list had one blank line between its intro and bullets.
        bullets = '\n'.join('* ' + item['desc'] for item in upgrades['items'])
        original['upgrades'] = intro + '\n\n' + bullets if bullets else intro
    return original


class GeomancyPromotionTests(FixtureTestCase):
    @classmethod
    def setUpClass(cls):
        cls.archive = json.loads(ARCHIVE.read_text(encoding='utf-8'))
        cls.completion = json.loads(COMPLETION.read_text(encoding='utf-8'))
        cls.catalog = compile_data()
        cls.sections = {section['key']: section for section in cls.catalog}
        cls.spells = cls.sections['spells']['entries']
        cls.promoted = {entry['name']: entry for entry in cls.spells if entry['source'] == APPROVED_SOURCE}
        document = yaml.load((FIXTURE_ROOT / 'data' / APPROVED_SOURCE).read_text(encoding='utf-8'), Loader=RulesLoader)
        cls.promoted_sources = {record['name']: record for record in document['entries']}
        cls.pending = {entry['name']: entry for entry in cls.sections['geomancy-review']['entries']
                       if entry['details'].get('kind') != 'ability-proposal'
                       and not entry['details'].get('review_kind')}
        cls.decisions = authored_review_records(FIXTURE_ROOT / 'data')

    def details(self, name):
        return self.promoted[name]['details']

    def assert_text(self, name, field, *fragments):
        text = ' '.join(self.details(name)[field].split())
        for fragment in fragments:
            self.assertIn(fragment, text, (name, field, fragment))

    def test_history_preserves_originals_annotations_and_complete_author_decisions(self):
        self.assertEqual(self.archive['date'], '2026-11-28')
        self.assertEqual(self.archive['author_commit'], '2e3e332b6c7ec3a6e4cf0be6069f0923bc794377')
        self.assertEqual(self.archive['review_commit'], '8cf9b663a888afd39df71b48f78326b8f0b3567e')
        self.assertEqual(len(self.archive['original_entries']), 156)
        self.assertEqual(len(self.archive['annotated_entries']), 156)
        self.assertEqual(len(self.archive['decisions']), 140)
        self.assertEqual(Counter(record['status'] for record in self.archive['outcomes'].values()),
                         {'approved': 24, 'rejected': 81, 'merged': 2, 'pending': 49})
        self.assertEqual({name for name, record in self.archive['outcomes'].items()
                          if record['status'] == 'approved'}, set(HISTORICAL_APPROVALS))
        # Immutable historical records were independently checked against those
        # commits. Hash field values, not JSON formatting or record ordering.
        expected = {
            'original_index': 'b7dfacdb1d61fb0e661c5fd5590f1847bf869c1abf7ecc62433b1bd5f10d77f6',
            'original_entries': '42dc0079f27d8c6c9f717b5402aa497ac8b4b31866fbb80f4840b0c7feed51ca',
            'annotated_entries': 'fdb185c49287d0deaab9e97c4c6f3e72b6a306faf15aadbe01ee8f0a60937bd2',
            'decisions': 'a59a7957dcac4ada9a0d3bbe84ed340368f1620adafb909c3856dedc8ee26c3b',
        }
        for key, digest in expected.items():
            with self.subTest(history=key):
                self.assertEqual(historical_digest(self.archive[key]), digest)
        originals = {record['name']: record for record in self.archive['original_entries']}
        self.assertEqual(len(originals), len(self.archive['original_entries']))
        self.assertEqual(set(originals), set(self.archive['outcomes']))
        annotations = self.archive['annotated_entries']
        self.assertEqual({record['name'] for record in annotations}, set(originals))
        self.assertEqual(sum(bool({'review', 'revidew'} & record.keys()) for record in annotations), 140)
        for record in self.archive['original_entries'] + annotations:
            self.assertTrue(record['_source_file'].endswith('.yaml'))

    def test_every_source_has_one_outcome_and_only_pending_sources_remain_in_review(self):
        outcomes = self.completion['outcomes']
        self.assertEqual(Counter(record['status'] for record in outcomes.values()),
                         {'approved': 35, 'rejected': 117, 'merged': 2, 'pending': 2})
        self.assertEqual({name for name, record in outcomes.items() if record['status'] == 'approved'}, set(APPROVALS))
        pending = {record['name'] for record in self.decisions}
        self.assertEqual(pending, {name for name, record in outcomes.items() if record['status'] == 'pending'})
        self.assertEqual(set(self.pending), pending)
        self.assertTrue(all(record['reason'].strip() for record in outcomes.values()))
        sources = {}
        for directory in ('geomancy-review', 'geomancy-review-but-like-reviewed-this-time'):
            source_names = set()
            for path in (FIXTURE_ROOT / 'data' / directory).glob('source-*.yaml'):
                records = yaml.load(path.read_text(encoding='utf-8-sig'), Loader=RulesLoader)['entries']
                source_names.update(record['name'] for record in records)
            sources[directory] = source_names
        self.assertEqual(sources['geomancy-review'], pending)
        # Annotated copies are optional. Current author decisions can supply the
        # review without duplicating the original source in a second directory.
        self.assertLessEqual(sources['geomancy-review-but-like-reviewed-this-time'], pending)
        self.assertEqual({record['name'] for record in self.decisions},
                         pending & {record['name'] for record in self.completion['author_decisions']})
        self.assertFalse(any(entry['details']['review_status'] in {'approved', 'rejected'}
                             for entry in self.pending.values()))

    def test_all_approved_spells_have_exact_normal_names_classes_and_levels(self):
        self.assertEqual(set(self.promoted), {name for name, _, _ in APPROVALS.values()})
        text_fields = {'id', 'lvl', 'casting', 'components', 'range', 'duration', 'effect'}
        required = text_fields | {'types'}
        for source, (name, tradition, level) in APPROVALS.items():
            with self.subTest(source=source):
                group = spell_group(tradition, level)
                entry = self.promoted[name]
                authored = self.promoted_sources[name]
                details = entry['details']
                self.assertEqual(authored['group'], tradition.lower())
                self.assertEqual(authored['lvl'], str(level))
                self.assertTrue(required <= authored.keys())
                self.assertEqual(entry['group'], group)
                self.assertEqual(details['lvl'], str(level))
                self.assertTrue(required <= details.keys())
                self.assertTrue(all(isinstance(details[key], str) and details[key].strip() for key in text_fields))
                self.assertIsInstance(details['types'], list)
                self.assertTrue(all(isinstance(tag, str) and tag.strip() for tag in details['types']))
                self.assertIn(tradition.lower(), details['types'])
                self.assertEqual(details['types'], authored['types'])
                self.assertEqual(details['id'], authored['id'])
                self.assertRegex(details['id'], rf'^{tradition.lower()}_[a-z0-9]+(?:_[a-z0-9]+)*$')
                self.assertEqual(entry['entryId'], json.dumps(['spells', 'id', authored['id']], separators=(',', ':')))
                self.assertFalse(set(details) - required - {'higher_levels', 'upgrades', 'AC_bonus_stacking'})
                self.assertEqual(self.completion['outcomes'][source]['spell'], {'name': name, 'group': group})
                self.assertEqual(sum(other['name'] == name and other['group'] == group for other in self.spells), 1)

    def test_duplicate_sources_resolve_to_approved_spells_without_extra_variants(self):
        for source, name in (("Earth's Eyes", 'One with the land'), ("Nature's Grasp", 'Grasping Green')):
            outcome = self.completion['outcomes'][source]
            self.assertEqual(outcome['status'], 'merged')
            self.assertEqual(outcome['spell'], {'name': name, 'group': 'Mystic spells'})
            self.assertNotIn(source, self.pending)
            self.assertFalse(any(entry['name'] == source for entry in self.spells))

    def test_latest_history_preserves_author_comments_and_all_previous_pending_sources(self):
        self.assertEqual(self.completion['date'], '2026-11-29')
        self.assertEqual(self.completion['author_commit'], '9f07ce5a09adb5a2487cc1b5623e6cd4aab6d269')
        self.assertEqual(self.completion['author_source_git_blob'], '8502d4c81240d449b9393be39b2be0f60c3e8db0')
        self.assertEqual(len(self.completion['author_decisions']), 33)
        self.assertEqual(len(self.completion['previous_active_decisions']), 33)
        self.assertEqual(historical_digest(self.completion['author_decisions']),
                         '18fc579a30b618f9eea47dab1859eadc914af71a2f5ec26dd6290a82250bb934')
        self.assertEqual(self.completion['original_index'], self.archive['original_index'])
        earlier_pending = {name for name, outcome in self.archive['outcomes'].items() if outcome['status'] == 'pending'}
        for current_key, earlier_key in (('previous_pending_entries', 'original_entries'),
                                         ('previous_annotated_entries', 'annotated_entries')):
            records = self.completion[current_key]
            self.assertEqual(len(records), 49)
            earlier = {record['name']: record for record in self.archive[earlier_key]}
            self.assertEqual({record['name'] for record in records}, earlier_pending)
            for record in records:
                self.assertEqual(record, earlier[record['name']], (current_key, record['name']))
        current_pass = self.completion['this_pass']
        self.assertEqual(set(current_pass['approved']), set(NEW_APPROVALS))
        self.assertEqual(len(current_pass['rejected']), 36)
        self.assertEqual(set(current_pass['pending']), {'Bloomguard', 'Geochemical Golem'})
        self.assertEqual(set().union(*(set(current_pass[key]) for key in ('approved', 'rejected', 'pending'))),
                         earlier_pending)
        self.assertEqual(sum(len(current_pass[key]) for key in ('approved', 'rejected', 'pending')), 49)

    def test_new_approval_batch_does_not_rewrite_the_previous_24_normal_spells(self):
        historical_names = {name for name, _, _ in HISTORICAL_APPROVALS.values()}
        records = [historical_spell_record(record) for name, record in self.promoted_sources.items()
                   if name in historical_names]
        self.assertEqual(len(records), 24)
        self.assertEqual(historical_digest(records),
                         '8a166ace61433dd330d1194acbe5fe4f03a2674aac7971fc98147abbe37b16ef')

    def test_missing_current_reviews_are_rejected_and_never_remain_as_unreviewed_queue_items(self):
        comments = {'review', 'revirew', 'revidew'}
        records = {record['name']: record for record in self.completion['author_decisions']}
        uncommented = {name for name, record in records.items()
                       if not comments.intersection(record)
                       and not comments.intersection(record.get('conversion', {}))}
        previous_sources = {record['name'] for record in self.completion['previous_pending_entries']}
        never_reviewed = previous_sources - records.keys()
        self.assertEqual(len(uncommented), 13)
        self.assertEqual(len(never_reviewed), 16)
        for name in uncommented | never_reviewed:
            self.assertEqual(self.completion['outcomes'][name]['status'], 'rejected', name)
            self.assertIn(name, self.completion['this_pass']['rejected'])
            self.assertNotIn(name, self.pending)
        self.assertFalse(any(entry['details']['review_status'] in {'unreviewed', 'source-missing'}
                             for entry in self.pending.values()))
        self.assertFalse(any(entry['source'].startswith('geomancy-review') for entry in self.spells))

    def test_only_requested_bloomguard_iteration_and_deferred_golem_project_remain_pending(self):
        self.assertEqual(set(self.pending), {'Bloomguard', 'Geochemical Golem'})
        drafts = {record['name']: record['conversion']['name'] for record in self.decisions if record['status'] == 'draft'}
        self.assertEqual(drafts, {'Bloomguard': 'Bloomguard'})
        bloomguard = self.pending['Bloomguard']['details']
        self.assertEqual(bloomguard['review_status'], 'draft')
        conversion = bloomguard['review_conversion']
        self.assertEqual(conversion['magic_class'], 'Mystic')
        self.assertEqual(conversion['level'], '5')
        self.assertNotIn((spell_group(conversion['magic_class'], int(conversion['level'])), conversion['name']),
                         {(entry['group'], entry['name']) for entry in self.spells})
        self.assertEqual(self.pending['Geochemical Golem']['details']['review_status'], 'needs-design')
        self.assertNotIn('review_conversion', self.pending['Geochemical Golem']['details'])
        current = {record['name']: record for record in self.decisions}
        for name, record in current.items():
            verdict = record.get('review', record.get('revirew', record.get('revidew')))
            self.assertEqual(self.pending[name]['details']['review_author_verdict'], verdict)
        response = current['Bloomguard'].get('final-answer', current['Bloomguard'].get('author_response'))
        self.assertEqual(bloomguard['review_author_response'], response)
        # The incomplete version remains immutable history; editing active comments
        # later must not require rewriting that old record or these assertions.
        archived = {record['name']: record for record in self.archive['decisions']}
        self.assertTrue(archived['Bloomguard']['final-answer'].endswith('using a staff, po'))
        self.assertIn('actually would like an iteration for', archived['Rockplica']['final-answer'])

    def test_latest_author_reviews_and_direct_conversion_edits_override_old_ai_notes(self):
        author = {record['name']: record for record in self.completion['author_decisions']}
        for source, (name, _, _) in NEW_APPROVALS.items():
            conversion = author[source].get('conversion')
            if conversion:
                for key in ('casting', 'components', 'range', 'duration', 'effect', 'higher_levels', 'upgrades'):
                    if key in conversion:
                        expected = conversion[key]
                        if source == 'Geomantic Ascendancy' and key == 'effect':
                            expected = expected.replace('tremmorsense', 'tremorsense')
                        self.assertEqual(self.details(name)[key], expected, (source, key))
        self.assertIn('revirew', author['Dunedash'])
        self.assertIn('review', author['Geomantic Ascendancy']['conversion'])
        self.assertNotIn('review', author['Geomantic Ascendancy'])
        self.assertEqual(self.details('Rockrise')['duration'], 'permanent')
        self.assertEqual(self.details('Malefic Mirror')['lvl'], '5')
        self.assert_text('Malefic Mirror', 'effect', 'only reflect that sub-effect', 'not completely recast the entire spell')
        self.assert_text('Crystal Prison', 'effect', 'removing the damage effect', 'increasing the DC by 3')
        self.assert_text('Geomantic Ascendancy', 'effect', 'half-elemental form', 'immune to non-magical weapon damage',
                         'constitution total in rounds', 'tremorsense and aurasight')
        # Archived suggestions which V. did not carry into his current conversion
        # must not be resurrected during publication.
        self.assertNotIn('2 rounds', self.details('Brethren unite')['higher_levels'])
        self.assertNotIn('size', self.details('Crystal Prison')['higher_levels'].lower())
        self.assertNotIn('upgrades', self.details('Breeze Whisper'))

    def test_source_derived_rewrites_apply_only_authored_damage_focus_and_transformation_changes(self):
        self.assertEqual(self.details('Dunedash')['casting'], '1 bonus action')
        self.assertEqual(self.details('Dunedash')['duration'], '1 minute')
        self.assertIn('polymorph', self.details('Dunedash')['types'])
        self.assert_text('Dunedash', 'effect', 'flying speed of 60 feet', '2d8 + casting bonus slashing damage',
                         'immune to non-magical damage', '2d8 temporary health', 'forced out of the transformation')
        self.assert_text('Dunedash', 'higher_levels', '6th level or higher', 'above 5th')
        self.assertEqual(self.details('Seismic Echo')['range'], '150 feet')
        self.assertIn('focus, staff, or polearm', self.details('Seismic Echo')['components'])
        self.assert_text('Seismic Echo', 'effect', '4d8 bludgeoning damage', 'bonus action', 'secondary tremor')
        self.assertNotIn('8d8', self.details('Seismic Echo')['effect'])
        self.assertEqual(self.details('Seismic Echo')['higher_levels'],
                         'When cast at 9th level, the radius, damage, and echo range increase by 50%.')

    def test_wind_slash_uses_author_upgrade_levels_and_focus_and_push_options(self):
        entry = self.promoted['Wind Slash']
        details = entry['details']
        upgrades = entry['spellUpgrades']
        intro = 'At 2nd, 6th and 10th character level, choose one upgrade:'
        options = [
            'Increase the damage by 1d8. This upgrade can be chosen twice.',
            'Increase the range by 30 feet. This upgrade can be chosen twice.',
            'The target is pushed back 5 feet if the attack hits and is not blocked.',
        ]
        repeat_caps = [2, 2, 1]
        self.assertEqual(upgrades['meta']['desc'], intro)
        self.assertEqual([item['desc'] for item in upgrades['items']], options)
        self.assertEqual([item['repeatLimit'] for item in upgrades['items']], repeat_caps)
        self.assertEqual(details['upgrades'], '\n'.join([intro] + ['* ' + option for option in options]))
        profiles = compile_character_rules(self.catalog)['spellProgressions']
        profile = next(profile for profile in profiles if profile['entryId'] == entry['entryId'])
        self.assertEqual(profile['levels'], [2, 6, 10])
        self.assertEqual([(option['ownDetails'], option['repeatLimit']) for option in profile['options']],
                         list(zip(options, repeat_caps, strict=True)))
        self.assertEqual(details['components'], 'Verbal, somatic, material (a slashing weapon, staff or wand held in one hand)')
        self.assert_text('Wind Slash', 'effect', '1d8 + your casting bonus slashing damage', 'This is a spell attack, not a weapon attack.')

    def test_barkskin_seal_and_quake_use_final_author_traditions_levels_and_mechanics(self):
        self.assertEqual(self.details('Barkskin')['duration'], '1 hour')
        self.assertNotIn('concentration', self.details('Barkskin')['types'])
        self.assert_text('Barkskin', 'effect', '+1 bonus to AC', 'no benefit while the creature wears heavy armor',
                         'no additional Block or temporary health')
        self.assert_text('Seal of protection', 'effect', '3 temporary block', 'fixed +3 bonus to AC',
                         'uses the largest of those spell bonuses rather than adding them together')
        self.assert_text('Quake Hammer', 'effect', '3d6 + casting bonus bludgeoning damage', 'knocked prone',
                         'dust for 1 round', 'obscures vision past 5ft', 'double damage to the structure underneath the caster')
        self.assert_text('Quake Hammer', 'higher_levels', 'above 2nd adds 1d6 damage', '3rd level or higher',
                         '15 feet', '5th level or higher', '20 feet')

    def test_one_with_the_land_preserves_the_author_mapping_benefit_and_sensory_cost(self):
        self.assertEqual(self.details('One with the land')['range'], 'Self; sensing radius 500 feet')
        self.assert_text('One with the land', 'effect', 'spend a spell slot of 3rd level or higher',
                         'willingly become blinded and close your other senses off',
                         'an accurate idea of maps and caverns within it', 'solid blobs and pockets of other material')
        self.assertEqual(self.details('One with the land')['higher_levels'],
                         'The sensing radius is 750 feet with a 4th-level slot, 1000 feet with a 5th-level slot, '
                         'and 5000 feet with a 6th-level slot. The maximum duration remains 1 hour.')

    def test_upcasting_changes_concentration_at_the_author_specified_slots(self):
        for name in ('Gemstone Keenness', 'Earthen Bonds'):
            self.assertIn('concentration', self.details(name)['types'])
            self.assertTrue(self.details(name)['duration'].startswith('Concentration'))
        self.assert_text('Gemstone Keenness', 'higher_levels', '3rd level or higher', '1 hour and removes the concentration requirement')
        self.assert_text('Gemstone Keenness', 'effect', 'cease wielding the weapon or cast Gemstone Keenness again')
        self.assert_text('Earthen Bonds', 'higher_levels', 'At 3rd slot level or higher, this spell no longer requires concentration.')
        self.assert_text('Thornmantle', 'higher_levels', 'At 2nd spell level, duration becomes 10 minutes.',
                         'At 4th spell level, the spell no longer requires concentration.')

    def test_other_approved_amendments_survive_normal_spell_publication(self):
        self.assert_text('Votive Gem', 'effect', 'function as an spellcasting focus akin to a crystal ball', 'does not require attunement')
        self.assert_text('Compass', 'effect', 'Spend a spell slot', 'within 100 miles')
        self.assert_text('Compass', 'higher_levels', '3rd level or higher', '1,000 miles', '5th level or higher', '5,000 miles')
        self.assert_text('Lithoresonance', 'effect', 'tap it thrice', 'crackling, deep, and with an earthy tembre')
        self.assert_text('Lithoresonance', 'higher_levels', '+1 bonus to saves and resistance to damage')
        self.assert_text('Rebuke thy Name', 'effect', 'actual name', 'increase the DC by 2', '5 or lower', 'add 1d3 rounds')
        self.assert_text('Rebuke thy Name', 'higher_levels', 'above 1st increases the range by 5 feet',
                         'above 2nd allows you to target one additional creature', 'by the name of their kind')
        self.assert_text('Geomantic Awareness', 'effect', 'Spend a spell slot')
        self.assert_text('Granite Gaze', 'effect', 'maintain contact with that surface and concentration')
        self.assertEqual(self.details('Bestow Comfort')['duration'], '10 minutes')
        self.assert_text('Bestow Comfort', 'effect', '1d3 + casting bonus temporary health', 'within 20 feet',
                         'casting bonus + 1 (minimum 2)')
        self.assert_text('Landmemory', 'higher_levels', '300 years', '500 years', '1000 years', '10000 years')
        self.assert_text('Binding Smite', 'higher_levels', 'adds 1d8 extra damage', 'duration increases by 1 minute')
        self.assert_text('Stoneshell', 'effect', '3d6 + casting bonus temporary health (min 3d8 + 1.)',
                         'treated as healing and restoring the stoneshell')
        self.assert_text('Stoneskin', 'effect', 'immune to bludgeoning, piercing and slashing damage from nonmagical attacks',
                         '+3 bonus to block checks')
        self.assert_text('Stoneskin', 'higher_levels', '6th-level spell slot', 'two willing creatures')


if __name__ == '__main__':
    unittest.main()
