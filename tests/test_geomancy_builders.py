"""Review tools reuse canonical live profiles without granting or rewriting rules."""

from copy import deepcopy
from pathlib import Path
import unittest
from unittest.mock import patch

from odnd.catalog import compiler
from odnd.reviews.geomancy_review import apply_geomancy_review, resolve_review_builders, validate_review_builder


ROOT = Path(__file__).resolve().parents[1]
TARGET = {'source': 'monsters.yaml', 'group': 'Constructs', 'name': 'Original construct'}


def fixture():
    return {
        'geomancy-review': {'entries': [{'name': 'Study', 'group': '5th level',
            'details': {'level': '5', 'description': 'Original source.'}}]},
        'spells': {'entries': [{'name': 'Ordinary spell', 'group': 'Mystic spells', 'details': {'lvl': '1'}}]},
        'monsters': {'entries': [{'name': 'Public construct', 'group': 'Constructs', 'source': 'monsters.yaml',
            'monster_target': deepcopy(TARGET), 'details': {'ac': '16', 'material_options': [
                {'name': 'First material', 'cost_gp': '300', 'effect': 'An original effect.'}]}}]},
    }


def decisions(**changes):
    record = {'name': 'Study', 'status': 'needs-design', 'decision': 'Keep this project in review.',
              'review': 'Review the working system.',
              'builder': {'kind': 'monster-infusions', 'title': 'Working builder', 'target': deepcopy(TARGET)}}
    record.update(changes)
    return {'geomancy_decisions': [record]}


class ReviewBuilderTests(unittest.TestCase):
    def test_existing_profile_is_embedded_after_updates_and_never_grants_a_spell(self):
        sections = fixture()
        normal_spells = deepcopy(sections['spells'])
        apply_geomancy_review([], decisions(), sections)
        details = sections['geomancy-review']['entries'][0]['details']
        self.assertNotIn('entry', details['review_builder'])
        profile = sections['monsters']['entries'][0]
        profile['name'] = 'New public name'
        profile['details']['ac'] = '20'
        profile['details']['material_options'].append({'name': 'Later material', 'cost_gp': '500', 'effect': 'A new source option.'})
        resolve_review_builders(sections)
        embedded = details['review_builder']['entry']
        self.assertEqual(embedded, profile)
        self.assertIsNot(embedded, profile)
        embedded['details']['material_options'][0]['effect'] = 'Only this local copy changes.'
        self.assertEqual(profile['details']['material_options'][0]['effect'], 'An original effect.')
        self.assertEqual(sections['spells'], normal_spells)
        self.assertEqual(details['review_status'], 'needs-design')
        self.assertNotIn('review_conversion', details)

    def test_descriptor_does_not_replace_author_input(self):
        document = decisions()
        del document['geomancy_decisions'][0]['review']
        with self.assertRaisesRegex(ValueError, 'no author review'):
            apply_geomancy_review([], document, fixture())

    def test_browser_renamed_canonical_creature_remains_the_same_review_builder_target(self):
        sections = fixture()
        profile = sections['monsters']['entries'][0]
        del profile['monster_target']
        profile['name'] = 'Renamed interactive construct'
        profile['details']['source_naming'] = {'previous_names': ['Original construct']}
        apply_geomancy_review([], decisions(), sections)
        resolve_review_builders(sections)
        builder = sections['geomancy-review']['entries'][0]['details']['review_builder']
        self.assertEqual(builder['entry'], profile)
        self.assertEqual(builder['target'], TARGET)

    def test_previous_name_builder_matches_are_still_source_scoped_and_unambiguous(self):
        for case in ('other-family', 'ambiguous'):
            sections = fixture()
            profile = sections['monsters']['entries'][0]
            del profile['monster_target']
            profile['details']['source_naming'] = {'previous_names': ['Original construct']}
            if case == 'other-family':
                profile['source'] = 'monsters/other-family.yaml'
            else:
                sections['monsters']['entries'].append(deepcopy(profile))
            apply_geomancy_review([], decisions(), sections)
            with self.subTest(case=case), self.assertRaisesRegex(ValueError, 'builder target must resolve to one'):
                resolve_review_builders(sections)

    def test_invalid_or_forged_profiles_are_rejected(self):
        valid = decisions()['geomancy_decisions'][0]['builder']
        invalid = [None, {}, {**valid, 'kind': 'execute-code'}, {**valid, 'entry': fixture()['monsters']['entries'][0]},
                   {**valid, 'title': ''}, {**valid, 'target': {'source': 'monsters.yaml'}},
                   {**valid, 'target': {**TARGET, 'name': ''}},
                   {**valid, 'target': {**TARGET, 'group': []}}]
        for value in invalid:
            with self.subTest(value=value), self.assertRaises(ValueError):
                validate_review_builder(value)

    def test_missing_ambiguous_or_noninteractive_targets_fail_clearly(self):
        for case in ('missing', 'ambiguous', 'no-options'):
            sections = fixture()
            apply_geomancy_review([], decisions(), sections)
            monsters = sections['monsters']['entries']
            if case == 'missing':
                monsters.clear()
            elif case == 'ambiguous':
                monsters.append(deepcopy(monsters[0]))
            else:
                del monsters[0]['details']['material_options']
            with self.subTest(case=case), self.assertRaisesRegex(ValueError, 'builder'):
                resolve_review_builders(sections)

    def test_compiler_uses_the_final_profile_after_reference_normalization(self):
        original_normalizer = compiler.apply_monster_reference_names

        def finish_profile(sections):
            original_normalizer(sections)
            profile = next(entry for entry in sections['monsters']['entries']
                           if entry['name'] == 'Geochemical Golem')
            profile['monster_target'] = {key: profile[key] for key in ('source', 'group', 'name')}
            profile['name'] = 'Renamed interactive construct'
            profile['details']['ac'] = '123'

        with patch.object(compiler, 'apply_monster_reference_names', finish_profile):
            sections = {section['key']: section for section in compiler.compile_data(ROOT / 'data')}
        pending = next(entry for entry in sections['geomancy-review']['entries'] if entry['name'] == 'Geochemical Golem')
        profile = next(entry for entry in sections['monsters']['entries'] if entry['name'] == 'Renamed interactive construct')
        self.assertEqual(pending['details']['review_builder']['entry'], profile)
        self.assertEqual(pending['details']['review_builder']['entry']['details']['ac'], '123')
        self.assertTrue(pending['details']['review_reference']['tables'])
        self.assertFalse(any(entry['name'] == pending['name'] for entry in sections['spells']['entries']))


if __name__ == '__main__':
    unittest.main()
