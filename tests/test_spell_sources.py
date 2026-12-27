"""Compile author-facing spell YAML into the compendium and builder catalog."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT

from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import yaml
from odnd.character.character_rules import compile_character_rules


def spell(name='Lantern', group='arcane', lvl=0, **rules):
    return {'name': name, 'group': group, 'lvl': lvl, 'types': ['Light', 'Force'], **rules}


def upgrades(items, **meta):
    return {'meta': {'name': 'Lamplighter techniques', 'desc': 'At 5th and 9th level, choose an upgrade.', **meta},
            'items': items}


def compile_spells(spells, extra=(), configuration=None):
    with TemporaryDirectory() as directory:
        root = Path(directory)
        (root / 'somewhere').mkdir()
        (root / 'somewhere/spells.yaml').write_text(yaml.safe_dump([
            {'section': 'spells', 'entries': spells}, *extra,
        ], sort_keys=False), encoding='utf-8')
        if configuration:
            (root / 'rules-config.yaml').write_text(yaml.safe_dump(configuration), encoding='utf-8')
        return compile_data(root)


def entries(catalog, section):
    return next(collection['entries'] for collection in catalog if collection['key'] == section)


class StructuredSpellSourceTests(FixtureTestCase):
    def test_leveled_spells_publish_their_native_upgrade_choices(self):
        catalog = compile_spells([
            spell(f'{tradition} lantern', group=tradition, lvl=2, upgrades=upgrades([
                {'name': 'Extended light', 'desc': 'Extend the light by 10 feet.', 'type': 'multi-2'},
            ])) for tradition in ['arcane', 'mystic', 'oath', 'occult']
        ])
        profiles = compile_character_rules(catalog)['spellProgressions']
        self.assertEqual(len(profiles), 4)
        for profile in profiles:
            self.assertEqual((profile['kind'], profile['levels']), ('spell', [5, 9]))
            self.assertEqual(profile['options'][0]['name'], 'Extended light')
            self.assertEqual(profile['options'][0]['repeatLimit'], 2)

    def test_skill_bonus_unlocks_preserve_the_spells_printed_thresholds(self):
        intro = 'Choose an upgrade once you reach a +7, +10, and +13 bonus to religion:'
        catalog = compile_spells([spell('Prayer', group='oath', lvl=1, upgrades=upgrades([
            {'name': 'Endure', 'desc': 'Grant a +1 bonus to saves.'},
        ], desc=intro, unlock={'skill': 'Religion', 'bonuses': [7, 10, 13]}))])
        profile, = compile_character_rules(catalog)['spellProgressions']
        self.assertEqual(profile['levels'], [])
        self.assertEqual(profile['skillUnlock'], {'skill': 'Religion', 'bonuses': [7, 10, 13]})
        self.assertEqual(profile['intro'], intro)
        self.assertEqual(profile['automatic'], [])

    def test_skill_bonus_unlocks_reject_invalid_or_ambiguous_thresholds(self):
        for unlock in [
            {'skill': 'Unknown', 'bonuses': [7]}, {'skill': 'Religion', 'bonuses': []},
            {'skill': 'Religion', 'bonuses': [7, 7]}, {'skill': 'Religion', 'bonuses': [10, 7]},
            {'skill': 'Religion', 'bonuses': [True]}, {'skill': 'Religion', 'bonuses': ['seven']},
            {'skill': 'Religion'}, {'skill': 'Religion', 'bonuses': [7], 'count': 2},
        ]:
            with self.subTest(unlock=unlock), self.assertRaisesRegex(ValueError, r'Lantern\.upgrades\.meta\.unlock'):
                compile_spells([spell(lvl=1, upgrades=upgrades([
                    {'name': 'Endure', 'desc': 'Grant a +1 bonus to saves.'},
                ], unlock=unlock))])

    def test_seanse_of_prayer_publishes_the_upgrade_rules_from_varis_commit(self):
        catalog = compile_data()
        profiles = compile_character_rules(catalog)['spellProgressions']
        profile = next((profile for profile in profiles if profile['name'] == 'Seanse of prayer'), None)
        self.assertIsNotNone(profile)
        self.assertEqual(profile['skillUnlock'], {'skill': 'Religion', 'bonuses': [7, 10, 13]})
        self.assertEqual([option['name'] for option in profile['options']], [
            'To overcame mine enemies', 'To have the strength and will to endure', 'To help mine allies',
        ])

    def test_group_and_id_are_derived_before_attaching_literal_rule_references(self):
        catalog = compile_spells([
            spell('Lantern Light', related_entries=[['spells', 'Major hexes', 'Anchor']]),
            spell('Anchor', group='hex', hex_tier='major', id='hex_anchor'),
            spell('Arcane hex', lvl=1),
            {'name': 'Casting', 'group': 'Magic rules', 'details': 'Printed rules.'},
        ])
        light, anchor, leveled, article = entries(catalog, 'spells')
        self.assertEqual((light['group'], light['entryId'], light['details']['types']),
                         ('Arcane cantrips', '["spells","id","arcane_lantern_light"]', ['Light', 'Force']))
        self.assertEqual((anchor['group'], anchor['entryId'], anchor['details']['lvl']),
                         ('Major hexes', '["spells","id","hex_anchor"]', '0'))
        self.assertEqual(light['relatedEntries'][0]['entryId'], anchor['entryId'])
        self.assertEqual(leveled['group'], 'Arcane spells')
        self.assertEqual((article['group'], article['details']), ('Magic rules', 'Printed rules.'))

    def test_custom_configured_tradition_controls_the_display_group(self):
        config_path = FIXTURE_ROOT / 'data/rules-config.yaml'
        configuration = yaml.safe_load(config_path.read_text(encoding='utf-8'))
        configuration['magicTraditions'].append({'id': 'dream', 'name': 'Dreamcraft'})
        configuration['magicSortOrder'].append('dream')
        catalog = compile_spells([spell(group='dream')], configuration=configuration)
        self.assertEqual(entries(catalog, 'spells')[0]['group'], 'Dreamcraft cantrips')

    def test_scoped_ids_and_directional_rules_are_published_with_full_descriptions(self):
        options = [
            {'name': 'Anchor', 'id': 'anchor', 'desc': 'Hold the lantern.'},
            {'name': 'Flaring corona', 'desc': 'A ring of light.\n\nGive it a second color.', 'type': 'multi',
             'prerequisite_set': ['anchor'], 'exclusivity_set': ['Steady light']},
            {'name': 'Steady light', 'desc': 'Hold the glow.', 'type': 'multi-120'},
            {'name': 'Fringe magic', 'desc': 'Light only the edges.', 'prerequisite_set': ['steady_light']},
        ]
        catalog = compile_spells([spell(upgrades=upgrades(options)), spell('Beacon', upgrades=upgrades(options, id='upgrades'))])
        first, second = entries(catalog, 'spells')
        left, right = compile_character_rules(catalog)['spellProgressions']
        expected_list_id = '["spells","id","arcane_lantern"]/lamplighter_techniques'
        introduction = 'At 5th and 9th level, choose an upgrade.'
        self.assertEqual((left['id'], left['label'], left['intro'], left['kind'], left['levels']),
                         (expected_list_id, 'Lamplighter techniques', introduction, 'cantrip', [5, 9]))
        self.assertEqual(first['spellUpgrades']['meta']['id'], left['id'])
        base, flare, steady, fringe = left['options']
        self.assertEqual(base['id'], expected_list_id + '/anchor')
        self.assertNotEqual(base['id'], right['options'][0]['id'])
        self.assertEqual((flare['name'], flare['ownDetails'], flare['details']),
                         ('Flaring corona', options[1]['desc'], options[1]['desc']))
        self.assertEqual((base['repeatLimit'], flare['repeatLimit'], steady['repeatLimit']), (1, None, 120))
        self.assertEqual((flare['requires'], flare['excludes'], fringe['requires']),
                         ([base['id']], [steady['id']], [steady['id']]))
        self.assertNotIn('excludes', steady)
        self.assertEqual(first['spellUpgrades']['items'][1]['excludes'], [steady['id']])
        readable = '\n'.join([introduction] + ['* ' + row['desc'] for row in options])
        self.assertEqual(first['details']['upgrades'], readable)
        self.assertEqual(second['details']['upgrades'], readable)

    def test_missing_description_warns_with_coordinate_and_effects_stay_with_their_item(self):
        choices = [
            {'name': 'Broken draft', 'id': 'broken'},
            {'name': 'Survives', 'desc': 'Keep the invocation.', 'id': 'survives', 'effects': [
                {'add': {'deathSaveBonus': 1}},
                {'when': {'level': 9, 'basis': 'character'}, 'add': {'deathSaveBonus': 1}},
            ]},
            {'name': 'Blank', 'desc': ' ', 'id': 'blank'},
            {'name': 'Unrelated', 'desc': 'Change the light.', 'id': 'unrelated'},
        ]
        with self.assertWarnsRegex(UserWarning, r'somewhere/spells\.yaml:.*Lantern\.upgrades\.items\[1\].*Broken draft.*desc'):
            catalog = compile_spells([spell(upgrades=upgrades(choices, id='upgrades'))])
        metadata = compile_character_rules(catalog)
        selected, other = metadata['spellProgressions'][0]['options']
        self.assertEqual(selected['id'], '["spells","id","arcane_lantern"]/upgrades/survives')
        self.assertEqual(selected['id'], selected['automationId'])
        self.assertNotIn('automationId', other)
        self.assertEqual(metadata['automation']['sources'][selected['id']]['effects'], choices[1]['effects'])
        self.assertNotIn('Broken draft', entries(catalog, 'spells')[0]['details']['upgrades'])

    def test_prose_only_upgrades_publish_without_adding_native_spell_slot_choices(self):
        auto_text = 'At 5th level, its glow extends 10 ft.'
        upcast_text = 'At 3rd spell level, call another creature.'
        catalog = compile_spells([
            spell(upgrades=upgrades([], desc=auto_text, type='upgrade_list')),
            spell('Call order', group='occult', lvl=2, upgrades=upgrades([], desc=upcast_text)),
        ])
        automatic, upcast = entries(catalog, 'spells')
        self.assertEqual(automatic['spellUpgrades']['meta']['type'], 'upgrade_list')
        self.assertEqual(upcast['details']['upgrades'], upcast_text)
        self.assertEqual(upcast['spellUpgrades']['items'], [])
        profile, = compile_character_rules(catalog)['spellProgressions']
        self.assertEqual((profile['options'], profile['automatic']), ([], [{'levels': [5], 'text': auto_text}]))

    def test_invalid_spell_groups_levels_tags_and_ids_report_the_spell(self):
        invalid_cases = [
            (spell(group='moon'), 'group'),
            (spell(lvl=''), 'lvl'),
            (spell(lvl=-1), 'lvl'),
            (spell(group='hex', lvl=1, hex_tier='major'), 'lvl'),
            (spell(group='hex'), 'hex_tier'),
            (spell(hex_tier='major'), 'hex_tier'),
            (spell(types='Light, Force'), 'types'),
            (spell(id='bad/id'), 'id'),
        ]
        for item, message in invalid_cases:
            with self.subTest(item=item), self.assertRaisesRegex(ValueError, rf'somewhere/spells\.yaml:.*Lantern.*{message}'):
                compile_spells([item])

    def test_incomplete_authored_spells_report_the_source_name_and_field(self):
        invalid_cases = [
            ('arcane', {'details': 'Only a rule paragraph.'}, 'details'),
            ('hex', {'details': 'Only a rule paragraph.'}, 'details'),
            ('arcane', {'effect': 'Light a lantern.'}, 'lvl'),
            ('arcane', {'lvl': 0, 'effect': 'Light a lantern.'}, 'types'),
            ('hex', {'hex_tier': 'minor', 'lvl': 0, 'effect': 'Light a lantern.'}, 'types'),
            ('arcnae', {'lvl': 0, 'effect': 'Light a lantern.'}, 'group'),
            ('arcnae', {'types': ['Light'], 'effect': 'Light a lantern.'}, 'group'),
        ]
        for group, fields, field in invalid_cases:
            with self.subTest(group=group, fields=fields):
                with self.assertRaisesRegex(ValueError, rf'somewhere/spells\.yaml: Lantern\.{field}\b'):
                    compile_spells([{'name': 'Lantern', 'group': group, **fields}])

    def test_duplicate_projected_group_and_id_are_both_rejected(self):
        with self.assertRaisesRegex(ValueError, 'duplicate entry.*Lantern.*Arcane cantrips'):
            compile_spells([spell(), {'name': 'Lantern', 'group': 'Arcane cantrips'}])
        with self.assertRaisesRegex(ValueError, 'somewhere/spells.yaml:.*Beacon.*shared'):
            compile_spells([spell(id='shared'), spell('Beacon', group='mystic', id='shared')])

    def test_invalid_ids_types_and_references_are_rejected_at_source_item(self):
        valid = {'name': 'Seed', 'desc': 'Grow the seed.', 'id': 'seed'}
        bad = {'name': 'Thorn', 'desc': 'Grow a thorn.', 'id': 'thorn'}
        cases = [
            ({'id': ' seed'}, 'items.*id'),
            ({'id': 'seed'}, 'items.*duplicate.*seed'),
            ({'type': 'multi-0'}, 'items.*type'),
            ({'type': 'multi-two'}, 'items.*type'),
            ({'type': ''}, 'items.*type'),
            ({'prerequisite_set': 'seed'}, 'prerequisite_set.*list'),
            ({'prerequisite_set': ['thorn']}, 'prerequisite_set.*itself'),
            ({'prerequisite_set': ['seed', 'seed']}, 'prerequisite_set.*duplicate'),
            ({'prerequisite_set': ['Seed']}, 'prerequisite_set.*unknown'),
            ({'exclusivity_set': ['other_list/seed']}, 'exclusivity_set.*unknown'),
            ({'exclusivity_set': ['missing']}, 'exclusivity_set.*unknown'),
        ]
        for change, message in cases:
            with self.subTest(change=change), self.assertRaisesRegex(ValueError, 'somewhere/spells.yaml:.*Lantern.*' + message):
                compile_spells([spell(upgrades=upgrades([valid, {**bad, **change}]))])
        with self.assertRaisesRegex(ValueError, 'meta.id'):
            compile_spells([spell(upgrades=upgrades([], id=' '))])

    def test_duplicate_names_without_ids_require_disambiguation(self):
        items = [{'name': 'Seed', 'desc': 'A red seed.'}, {'name': 'Seed', 'desc': 'A blue seed.'}]
        with self.assertRaisesRegex(ValueError, 'items.*duplicate.*seed.*explicit id'):
            compile_spells([spell(upgrades=upgrades(items))])
        items[1]['id'] = 'blue_seed'
        candidate = {'name': 'Mixed', 'desc': 'Mix them.', 'prerequisite_set': ['Seed', 'blue_seed']}
        with self.assertRaisesRegex(ValueError, 'prerequisite_set.*ambiguous.*Seed'):
            compile_spells([spell(upgrades=upgrades([*items, candidate]))])
        candidate['prerequisite_set'][0] = 'seed'
        catalog = compile_spells([spell(upgrades=upgrades([*items, candidate]))])
        profile, = compile_character_rules(catalog)['spellProgressions']
        self.assertEqual(profile['options'][2]['requires'], [row['id'] for row in profile['options'][:2]])

    def test_named_and_id_summon_links_keep_exact_statblocks_and_link_notes(self):
        monsters = {'section': 'monsters', 'entries': [
            {'name': 'Lamp spirit', 'group': 'Summoned creatures', 'hp': 3},
            {'name': 'Servant', 'group': 'Fire', 'id': 'fire_servant', 'hp': 5},
            {'name': 'Servant', 'group': 'Ice', 'id': 'ice_servant', 'hp': 7},
            {'name': 'Shared beast', 'group': 'Beasts', 'hp': 9},
        ]}
        catalog = compile_spells([spell(summon_links=[
            {'monster': 'Lamp spirit', 'label': 'Local Lamp spirit', 'notes': 'Its CR is local.'},
            'ice_servant', 'Shared beast', '["monsters","id","fire_servant"]'])], [monsters])
        summoned = entries(catalog, 'spells')[0]['details']['summons']
        self.assertEqual(summoned[0], {'monster': 'Lamp spirit', 'label': 'Local Lamp spirit',
                                       'notes': 'Its CR is local.',
                                       'entryId': '["monsters","Summoned creatures","Lamp spirit"]'})
        self.assertEqual([link['monster'] for link in summoned[1:]], ['Servant', 'Shared beast', 'Servant'])
        by_id = {entry['entryId']: entry for entry in entries(catalog, 'monsters')}
        self.assertEqual([(by_id[item['entryId']]['group'], by_id[item['entryId']]['details']['hp']) for item in summoned],
                         [('Summoned creatures', '3'), ('Ice', '7'), ('Beasts', '9'), ('Fire', '5')])

    def test_exact_summon_ids_disambiguate_names_with_unrelated_override_documents(self):
        monsters = {'section': 'monsters', 'entries': [
            {'name': 'Servant', 'group': 'Fire', 'id': 'fire_servant', 'hp': 5},
            {'name': 'Servant', 'group': 'Ice', 'id': 'ice_servant', 'hp': 7},
            {'name': 'Wolf', 'group': 'Beasts', 'hp': 9},
        ]}
        rename = {'target': {'source': 'somewhere/spells.yaml', 'group': 'Beasts', 'name': 'Wolf'},
                  'entry': {'name': 'Silver wolf', 'group': 'Beasts', 'hp': 11}}
        for records, wolf in [([], 'Wolf'), ([rename], 'Silver wolf')]:
            with self.subTest(wolf=wolf):
                overrides = {'section': 'monsters', 'entries': [], 'monster_overrides': records}
                catalog = compile_spells([spell(summon_links=['ice_servant'])], [monsters, overrides])
                link, = entries(catalog, 'spells')[0]['details']['summons']
                self.assertEqual(link, {'monster': 'Servant', 'entryId': '["monsters","id","ice_servant"]'})
                by_name = {entry['name']: entry for entry in entries(catalog, 'monsters')}
                self.assertEqual(by_name[wolf]['details']['hp'], '11' if records else '9')

    def test_bad_summon_links_report_dangling_ambiguous_and_duplicate_targets(self):
        monsters = {'section': 'monsters', 'entries': [
            {'name': 'Servant', 'group': 'Fire', 'id': 'fire_servant'}, {'name': 'Servant', 'group': 'Ice'},
            {'name': 'Shared beast', 'id': 'shared_beast'}, {'name': 'fire_servant', 'group': 'Constructs'},
        ]}
        cases = [
            (spell(summon_links=['Missing beast']), 'summon_links.*Unknown monster'),
            (spell(summon_links=['Servant']), 'summon_links.*ambiguous'),
            (spell(summon_links=['fire_servant']), 'summon_links.*ambiguous'),
            (spell(summon_links=['Shared beast', 'shared_beast']), 'summon_links.*duplicate'),
            (spell(summon_links=['Shared beast', {'monster': 'shared_beast', 'notes': 'Same creature.'}]),
             'summon_links.*duplicate'),
            (spell(summon_links='Shared beast'), 'summon_links.*list'),
        ]
        for item, message in cases:
            with self.subTest(item=item), self.assertRaisesRegex(ValueError, 'somewhere/spells.yaml:.*Lantern.*' + message):
                compile_spells([item], [monsters])


class SpellEffectChoiceTests(FixtureTestCase):
    def test_only_opted_in_headings_become_spellbook_choices(self):
        effect = ('Choose one.\n\n* <b>First</b> - A light.\n  * <b>Nested</b> detail.\n'
                  '* <b>Second</b> - A shadow.\n\nAll effects end at dawn.')
        catalog = compile_spells([spell(effect_choices=True, effect=effect), spell('Lamp', effect=effect)])
        chosen, plain = entries(catalog, 'spells')
        self.assertEqual(chosen['effectChoices'], ['First', 'Second'])
        self.assertEqual(chosen['details']['effect'], effect)
        self.assertNotIn('effect_choices', chosen['details'])
        self.assertNotIn('effectChoices', plain)
        monsters = next(s for s in catalog if s['key'] == 'monsters')
        self.assertEqual(monsters['spellEffectLists'], [
            {'name': 'Lantern', 'group': 'Arcane cantrips', 'effects': ['First', 'Second']}])

    def test_incomplete_or_ambiguous_choice_lists_are_rejected(self):
        for value in ('Nothing to choose.', '* Untitled', '* <b>One</b> A.\n* <b>one</b> B.'):
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, 'Lantern.*effect_choices'):
                compile_spells([spell(effect_choices=True, effect=value)])
        with self.assertRaisesRegex(ValueError, 'effect_choices'):
            compile_spells([spell(effect_choices='maybe')])

    def test_known_effects_must_identify_distinct_choices_of_the_exact_spell(self):
        def book(group, known):
            ref = {'name': 'Lantern', 'group': group, 'known_effects': known}
            creature = {'name': 'Wisp', 'group': 'Lights', 'hp': 8, 'spell_references': [ref]}
            return compile_spells([spell(effect_choices=True, effect='* <b>Glow</b> Glow.')],
                                  [{'section': 'monsters', 'entries': [creature]}])
        card, = entries(book('Arcane cantrips', ['Glow']), 'monsters')
        self.assertEqual(card['details']['spell_references'][0]['known_effects'], ['Glow'])
        for group, known in [('Oath spells', ['Glow']), ('Arcane cantrips', ['Other']),
                             ('Arcane cantrips', 'Glow'), ('Arcane cantrips', ['Glow', 'Glow'])]:
            with self.subTest(group=group, known=known), self.assertRaisesRegex(ValueError, 'Wisp.*known_effects'):
                book(group, known)
