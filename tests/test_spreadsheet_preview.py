"""Workbook presentation retains raw evidence and never edits active spells."""
from copy import deepcopy
import unittest

from odnd.reviews.spreadsheet_review import apply_spreadsheet_review
from tests.test_spreadsheet_review import fixture, workbook, aliases


class SpreadsheetPreviewTests(unittest.TestCase):
    def test_explicit_paragraph_and_named_upgrade_delimiters_get_readable_preview(self):
        sections, source = fixture(), workbook()
        cells = source['rows'][0]['cells']
        cells['I'] = 'First effect.||Second effect.'
        cells['L'] = 'Choose one:[Edge - Gain +1 damage.;Return - Recall <weapon>.]'
        original, active = deepcopy(source), deepcopy(sections['spells'])
        apply_spreadsheet_review(sections, source, aliases())
        review = sections['geomancy-review']['entries'][0]['details']['review_spreadsheet']
        self.assertIn('formatted_cells', review)
        self.assertEqual(review['formatted_cells']['I'], 'First effect.\n\nSecond effect.')
        self.assertEqual(review['formatted_cells']['L'], 'Choose one:\n\n* Edge - Gain +1 damage.\n* Return - Recall <weapon>.')
        self.assertEqual(review['cells'], cells)
        self.assertEqual(source, original)
        self.assertEqual(sections['spells'], active)

    def test_math_brackets_single_pipes_and_ordinary_semicolons_remain_literal(self):
        sections, source = fixture(), workbook()
        literal = 'Use [1d6; 2d6] for damage | choose a target; spend 1 AP.'
        source['rows'][0]['cells']['L'] = literal
        apply_spreadsheet_review(sections, source, aliases())
        review = sections['geomancy-review']['entries'][0]['details']['review_spreadsheet']
        self.assertEqual(review['cells']['L'], literal)
        self.assertEqual(review.get('formatted_cells', {}).get('L', literal), literal)
