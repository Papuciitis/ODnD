"""Archived extraction documents retain their complete rules and source links."""

from tests.fixture_data import FixtureTestCase
from html.parser import HTMLParser
import importlib
from pathlib import Path
import unittest


class ReviewHTML(HTMLParser):
    def __init__(self, value):
        super().__init__()
        self.details = 0
        self.links = []
        self.ids = []
        self.tags = []
        self.feed(value)

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        self.tags.append(tag)
        if tag == 'details': self.details += 1
        if tag == 'a': self.links.append(attrs.get('href', ''))
        if 'id' in attrs: self.ids.append(attrs['id'])


class CreatureReviewPageTests(FixtureTestCase):
    def renderer(self):
        return importlib.import_module('odnd.reviews.creature_review_pages')

    def test_ability_details_keep_nested_versions_and_use_working_reader_links(self):
        source = '''# Review

## Reactions

- **Parry** — *[First elf](../data/monsters/elves.yaml#L3), [Second elf](../data/monsters/elves.yaml#L7)*.
  - **Light parry** — *[First elf](../data/monsters/elves.yaml#L3)*. Add 2 AC.
  - **Heavy parry** — *[Second elf](../data/monsters/elves.yaml#L7)*. Add 4 AC.

- **Nullify** (reaction) — *[First elf](../data/monsters/elves.yaml#L9)*. Spend 2 rest dice.

[Quick list](elven-ability-review.md)
'''
        html = self.renderer().review_document_html(source, expandable=True)
        parsed = ReviewHTML(html)
        self.assertEqual(parsed.details, 2)
        self.assertIn('summary', parsed.tags)
        self.assertIn('Add 2 AC.', html)
        self.assertIn('Add 4 AC.', html)
        self.assertIn('Spend 2 rest dice.', html)
        self.assertIn('reactions', parsed.ids)
        self.assertIn('index.html#section=monsters&entry=First+elf', parsed.links)
        self.assertIn('index.html#section=geomancy-review', parsed.links)
        self.assertFalse(any('../data/' in link or '.md' in link for link in parsed.links))

    def test_quick_index_has_no_empty_disclosures_and_escapes_text(self):
        html = self.renderer().review_document_html('# <unsafe>\n\n- **A & B** — *[Elf](../data/monsters/elves.yaml#L1)*.\n\n[Bad](javascript:alert)', expandable=False)
        parsed = ReviewHTML(html)
        self.assertEqual(parsed.details, 0)
        self.assertIn('&lt;unsafe&gt;', html)
        self.assertIn('<strong>A &amp; B</strong>', html)
        self.assertNotIn('javascript:', html)

    def test_archived_documents_link_to_the_shared_pending_reviews(self):
        root = Path(__file__).resolve().parents[1]
        for name in ('elven-ability-review', 'elven-ability-reference'):
            source = (root / 'docs' / (name + '.md')).read_text(encoding='utf-8')
            parsed = ReviewHTML(self.renderer().review_document_html(source))
            self.assertIn('index.html#section=geomancy-review', parsed.links)

    def test_both_actual_documents_preserve_every_review_entry_and_source_name(self):
        root = Path(__file__).resolve().parents[1]
        full = (root / 'docs/elven-ability-reference.md').read_text(encoding='utf-8')
        quick = (root / 'docs/elven-ability-review.md').read_text(encoding='utf-8')
        count = sum(line.startswith('- **') for line in quick.splitlines())
        parsed = ReviewHTML(self.renderer().review_document_html(full, expandable=True))
        self.assertEqual(parsed.details, count)
        self.assertEqual(len(parsed.ids), len(set(parsed.ids)))
        self.assertIn('index.html#section=geomancy-review', parsed.links)
        self.assertTrue(any('entry=Elven+Severed+Blade+Dancer' in link for link in parsed.links))
