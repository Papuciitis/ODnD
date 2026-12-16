"""Spreadsheet comparisons follow current authored spells without replacing them."""

from copy import deepcopy
from pathlib import Path
import hashlib
import json
import tempfile
import unittest

from odnd.reviews import spreadsheet_review


def spell(name, group='Arcane spells', effect='Site wording.'):
    return {'name': name, 'group': group, 'source': 'spells/example.yaml',
            'details': {'lvl': '1', 'effect': effect, 'upgrades': {'items': [{'rules': 'Gain 1 HP.'}]}}}


def fixture():
    return {'spells': {'key': 'spells', 'entries': [spell('Paper light'), spell('Lock and chain'),
             spell('Create moth'), spell('Paper light', 'Oath spells')]},
            'geomancy-review': {'key': 'geomancy-review', 'entries': []}}


def workbook():
    return {'format': 'odnd-spreadsheet-spells-v1',
            'source': {'file': 'test.xlsx', 'sheet': 'spells', 'url': 'https://docs.google.com/spreadsheets/d/example/edit#gid=1'},
            'headers': {'A': 'class of magic', 'B': 'level', 'C': 'name', 'I': 'effect text', 'L': 'upgrades'},
            'rows': [{'row': 2, 'cells': {'A': 'arcane', 'B': '1', 'C': 'paper light', 'I': 'Workbook wording.', 'L': 'Choose A | Choose B'}},
                     {'row': 3, 'cells': {'A': 'arcane', 'B': '1', 'C': 'lock & chain', 'I': 'Lock effect.'}},
                     {'row': 4, 'cells': {'A': 'arcane', 'B': '1', 'C': 'animate moth', 'I': 'Moth effect.'}},
                     {'row': 5, 'cells': {'A': 'oath', 'B': '2', 'C': 'Unmatched blessing', 'I': 'Source only.'}},
                     {'row': 6, 'cells': {'A': 'occult', 'B': '2'}}]}


def aliases():
    return [{'row': 4, 'name': 'animate moth', 'targets': [{'name': 'Create moth', 'group': 'Arcane spells'}],
             'reason': 'Inspected renamed summoning spell.'}]


class SpreadsheetReviewTests(unittest.TestCase):
    def apply(self, sections=None, source=None, matches=None):
        sections = sections or fixture()
        spreadsheet_review.apply_spreadsheet_review(sections, source or workbook(), aliases() if matches is None else matches)
        return sections

    def test_every_overlapping_row_has_one_card_with_all_current_versions(self):
        sections = self.apply()
        cards = sections['geomancy-review']['entries']
        self.assertEqual(len(cards), 3)
        light = next(card for card in cards if card['name'] == 'paper light')
        self.assertEqual({row['group'] for row in light['details']['review_current_spells']}, {'Arcane spells', 'Oath spells'})
        self.assertEqual(light['details']['review_status'], 'needs-design')
        self.assertEqual(light['details']['review_kind'], 'spreadsheet-comparison')

    def test_source_words_blanks_and_all_columns_remain_available(self):
        original = workbook()
        sections = self.apply(source=original)
        light = sections['geomancy-review']['entries'][0]
        self.assertEqual(light['details']['review_spreadsheet']['cells'], original['rows'][0]['cells'])
        self.assertEqual(light['details']['review_spreadsheet']['headers'], original['headers'])
        self.assertNotIn('H', light['details']['review_spreadsheet']['cells'])
        self.assertEqual(original, workbook())

    def test_coverage_accounts_for_every_named_and_incomplete_row(self):
        report = self.apply()['geomancy-review']['spreadsheet_review']
        self.assertEqual(report['named'], 4)
        self.assertEqual(report['matched'], 3)
        self.assertEqual(report['unmatched'], 1)
        self.assertEqual([row['row'] for row in report['incomplete_rows']], [6])
        self.assertEqual({row['row'] for row in report['rows']}, {2, 3, 4, 5})
        self.assertEqual([row['name'] for row in report['rows'] if not row['matches']], ['Unmatched blessing'])

    def test_current_rules_are_never_changed_or_copied_into_source_evidence(self):
        sections = fixture()
        expected = deepcopy(sections['spells'])
        self.apply(sections)
        self.assertEqual(sections['spells'], expected)
        for card in sections['geomancy-review']['entries']:
            self.assertTrue(all('details' not in row for row in card['details']['review_current_spells']))

    def test_live_additions_removals_and_renames_recompute_matches(self):
        sections = fixture()
        sections['spells']['entries'] = [spell('Unmatched blessing'), spell('Different name')]
        self.apply(sections)
        self.assertEqual([row['name'] for row in sections['geomancy-review']['entries']], ['Unmatched blessing'])
        self.assertEqual(sections['geomancy-review']['spreadsheet_review']['matched'], 1)

    def test_related_hex_review_is_linked_without_replacing_its_existing_card(self):
        sections = fixture()
        existing = {'name': 'Paper light', 'group': 'Hex spell drafts', 'source': 'hex.yaml', 'details': {
            'review_kind': 'hex-conversion', 'review_origin': {'section': 'spells', 'entry': 'Paper light', 'group': 'Arcane spells'}}}
        sections['geomancy-review']['entries'].append(existing)
        self.apply(sections)
        self.assertEqual(sections['geomancy-review']['entries'][0], existing)
        self.assertEqual(sections['geomancy-review']['entries'][1]['details']['review_related_reviews'],
                         [{'name': 'Paper light', 'group': 'Hex spell drafts'}])

    def test_missing_optional_workbook_does_not_change_other_catalogs(self):
        with tempfile.TemporaryDirectory() as temporary:
            self.assertIsNone(spreadsheet_review.load_workbook(Path(temporary)))

    def test_incomplete_or_duplicate_evidence_fails_with_a_useful_message(self):
        for mutate in (lambda w: w['rows'].append(deepcopy(w['rows'][0])),
                       lambda w: w['rows'][0]['cells'].update(I={'unexpected': 'object'})):
            source = workbook()
            mutate(source)
            with self.assertRaisesRegex(ValueError, 'spreadsheet'):
                self.apply(source=source)

    def test_alias_declares_the_source_name_and_does_not_fuzzy_match_unrelated_spells(self):
        bad = aliases()
        bad[0]['name'] = 'another source'
        with self.assertRaisesRegex(ValueError, 'source name'):
            self.apply(matches=bad)
        sections = self.apply(matches=[])
        self.assertEqual(len(sections['geomancy-review']['entries']), 2)

    def test_uncertain_counterpart_is_marked_as_a_question_instead_of_an_established_match(self):
        matches = aliases()
        matches[0]['certainty'] = 'possible'
        sections = self.apply(matches=matches)
        report = sections['geomancy-review']['spreadsheet_review']
        self.assertEqual(report['possible'], 1)
        card = next(row for row in sections['geomancy-review']['entries'] if row['name'] == 'animate moth')
        self.assertEqual(card['details']['review_match_certainty'], 'possible')
        self.assertIn('first confirm', card['details']['review_decision'])

    def test_imported_source_spell_is_listed_without_an_identical_pending_comparison(self):
        sections = fixture()
        imported = spell('Unmatched blessing', 'Oath spells', 'Source only.')
        imported['details']['source_workbook'] = {'file': 'test.xlsx', 'sheet': 'spells', 'row': '5'}
        sections['spells']['entries'].append(imported)
        self.apply(sections)
        section = sections['geomancy-review']
        report = section['spreadsheet_review']
        self.assertEqual(len(section['entries']), 3)
        self.assertEqual(report['imported'], 1)
        self.assertEqual(report['missing'], 0)
        row = next(row for row in report['rows'] if row['row'] == 5)
        self.assertEqual(row['imported'], [{'name': 'Unmatched blessing', 'group': 'Oath spells'}])
        self.assertNotIn('review', row)

    def test_importing_an_uncertain_source_does_not_confirm_or_remove_its_other_counterpart(self):
        sections = fixture()
        imported = spell('Animate moth')
        imported['details']['source_workbook'] = {'file': 'test.xlsx', 'sheet': 'spells', 'row': '4'}
        sections['spells']['entries'].append(imported)
        matches = aliases()
        matches[0]['certainty'] = 'possible'
        self.apply(sections, matches=matches)
        card = next(row for row in sections['geomancy-review']['entries'] if row['name'] == 'animate moth')
        self.assertEqual(card['details']['review_match_certainty'], 'possible')
        self.assertEqual(card['details']['review_current_spells'], [{'name': 'Create moth', 'group': 'Arcane spells'}])
        self.assertEqual(card['details']['review_imported_spells'], [{'name': 'Animate moth', 'group': 'Arcane spells'}])

    def test_imported_missing_effect_has_a_review_card_with_current_source_notes(self):
        sections = fixture()
        imported = spell('Unmatched blessing', 'Oath spells', '')
        imported['details']['source_workbook'] = {'file': 'test.xlsx', 'sheet': 'spells', 'row': '5'}
        note = 'The worksheet gives a name and level but no effect, casting time or range.'
        imported['details']['draft_note'] = note
        sections['spells']['entries'].append(imported)
        originals = deepcopy(sections['spells'])
        self.apply(sections)
        report = sections['geomancy-review']['spreadsheet_review']
        row = next(row for row in report['rows'] if row['row'] == 5)
        self.assertEqual(row['source_issues'], [note])
        self.assertEqual(report['source_issues'], 1)
        self.assertEqual(row['matches'], [])
        self.assertEqual(row['review']['name'], 'Unmatched blessing')
        card = next(card for card in sections['geomancy-review']['entries'] if card['name'] == 'Unmatched blessing')
        self.assertEqual(card['details']['review_source_issues'], [note])
        self.assertEqual(card['details']['review_status'], 'source-missing')
        self.assertEqual(card['details']['review_current_spells'], [{'name': 'Unmatched blessing', 'group': 'Oath spells'}])
        self.assertEqual(sections['spells'], originals)

    def test_placeholder_note_joins_the_existing_comparison_without_a_duplicate_card(self):
        sections = fixture()
        imported = spell('Animate moth')
        imported['details']['source_workbook'] = {'file': 'test.xlsx', 'sheet': 'spells', 'row': '4'}
        imported['details']['draft_note'] = 'Author TODO: this body was copied from another spell; the intended effect is missing.'
        sections['spells']['entries'].append(imported)
        matches = aliases()
        matches[0]['certainty'] = 'possible'
        self.apply(sections, matches=matches)
        cards = [card for card in sections['geomancy-review']['entries'] if card['name'] == 'animate moth']
        self.assertEqual(len(cards), 1)
        details = cards[0]['details']
        self.assertEqual(details['review_source_issues'], [imported['details']['draft_note']])
        self.assertEqual(details['review_status'], 'needs-design')
        self.assertEqual(details['review_match_certainty'], 'possible')
        self.assertEqual(details['review_current_spells'], [{'name': 'Create moth', 'group': 'Arcane spells'}])

    def test_resolving_a_source_note_removes_its_issue_only_card(self):
        sections = fixture()
        imported = spell('Unmatched blessing', 'Oath spells', 'Completed current effect.')
        imported['details']['source_workbook'] = {'file': 'test.xlsx', 'sheet': 'spells', 'row': '5'}
        imported['details']['draft_note'] = 'Supply the effect.'
        sections['spells']['entries'].append(imported)
        before = self.apply(deepcopy(sections))
        del imported['details']['draft_note']
        after = self.apply(sections)
        self.assertEqual(before['geomancy-review']['spreadsheet_review']['source_issues'], 1)
        self.assertEqual(after['geomancy-review']['spreadsheet_review']['source_issues'], 0)
        self.assertFalse(any(card['name'] == 'Unmatched blessing' for card in after['geomancy-review']['entries']))


class LiveSpreadsheetReviewTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from odnd.catalog.compiler import compile_data
        cls.root = Path(__file__).resolve().parents[1]
        cls.document, cls.aliases = spreadsheet_review.load_workbook(cls.root)
        cls.sections = {section['key']: section for section in compile_data(cls.root / 'data')}

    def test_import_covers_all_spell_rows_in_the_original_workbook(self):
        from scripts.import_monsters import read_workbook
        source = self.document['source']
        path = self.root / spreadsheet_review.DIRECTORY / source['file']
        self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), source['sha256'])
        worksheet = read_workbook(path)['spells']
        self.assertEqual(self.document['headers'], worksheet[1])
        self.assertEqual({row['row']: row['cells'] for row in self.document['rows']},
                         {row: cells for row, cells in worksheet.items() if row > 1})

    def test_live_inventory_and_links_derive_from_all_source_rows_and_current_spells(self):
        section = self.sections['geomancy-review']
        report = section['spreadsheet_review']
        cards = [entry for entry in section['entries'] if entry['details'].get('review_kind') == 'spreadsheet-comparison']
        named = {row['row']: row['cells'] for row in self.document['rows'] if row['cells'].get('C', '').strip()}
        self.assertEqual({row['row'] for row in report['rows']}, set(named))
        self.assertEqual(report['named'], len(named))
        self.assertEqual(report['matched'] + report['unmatched'], len(named))
        self.assertEqual({card['details']['review_spreadsheet']['row'] for card in cards}, {
            row['row'] for row in report['rows']
            if (row['matches'] or row.get('source_issues')) and not row.get('author_decision')
        })
        spells = {(entry['name'], entry['group']) for entry in self.sections['spells']['entries']}
        reviews = {(entry['name'], entry['group']) for entry in section['entries']}
        for row in report['rows']:
            if 'author_decision' in row:
                self.assertIn(row['author_decision'], {'approved', 'rejected'})
                self.assertNotIn('review', row)
            if 'review' in row:
                self.assertIn((row['review']['name'], row['review']['group']), reviews)
            self.assertTrue(all((ref['name'], ref['group']) in spells for ref in row['matches']))
        for card in cards:
            details = card['details']
            source = details['review_spreadsheet']
            self.assertEqual(source['cells'], named[source['row']])
            self.assertTrue(all((ref['name'], ref['group']) in spells for ref in details['review_current_spells']))
            self.assertTrue(all((ref['name'], ref['group']) in reviews for ref in details.get('review_related_reviews', [])))
            self.assertNotIn('review_conversion', details)

    def test_comparisons_do_not_change_character_metadata(self):
        from odnd.character.character_rules import compile_character_rules
        current = list(self.sections.values())
        without = deepcopy(current)
        for section in without:
            if section['key'] == 'geomancy-review':
                section['entries'] = [entry for entry in section['entries'] if entry['details'].get('review_kind') != 'spreadsheet-comparison']
                section.pop('spreadsheet_review', None)
        self.assertEqual(compile_character_rules(current), compile_character_rules(without))


if __name__ == '__main__':
    unittest.main()
