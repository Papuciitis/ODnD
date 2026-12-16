"""Review annotations stay traceable and can never become character spell grants."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT

from copy import deepcopy
from pathlib import Path
import json
import tempfile
import unittest

import yaml
from odnd.catalog.compiler import RulesLoader
from odnd.character.character_rules import compile_character_rules
from odnd.reviews.geomancy_review import apply_geomancy_review


ROOT = Path(__file__).resolve().parents[1]


def fixture():
    return {
        "geomancy-review": {"entries": [{"name": "Source spell", "group": "Cantrips",
            "source": "geomancy-review/source.yaml", "details": {"level": "0", "description": "Original rules."}}]},
        "spells": {"entries": [{"name": "Current spell", "group": "Mystic spells", "details": {"lvl": "1"}}]},
    }


def snapshot():
    return [("reviewed.yaml", {"section": "geomancy-review", "entries": [{"name": "Source spell",
        "group": "Cantrips", "level": "0", "description": "Original rules.", "review": "Keep as a Mystic cantrip."}]})]


def decision(**changes):
    record = {"name": "Source spell", "status": "needs-design", "decision": "An author decision remains."}
    record.update(changes)
    return {"geomancy_decisions": [record]}


def draft_conversion(**changes):
    conversion = {"name": "New draft", "magic_class": "Mystic", "level": "0", "casting": "1 action",
                  "components": "Verbal", "range": "30 feet", "duration": "Instantaneous", "effect": "Proposed rules."}
    conversion.update(changes)
    return conversion


def reference_material(**changes):
    reference = {
        'title': 'Original construct reference', 'source_ref': 'Original author draft, pages 10-12',
        'blocks': [{'title': 'Original spell and statistics', 'text': 'Original complete spell.\n\nOriginal construct statistics.'}],
        'tables': [{'title': 'Original material properties', 'columns': ['Material', 'Property'],
                    'rows': [['Quartz', 'Store <literal> energy.'], ['Clay', '']]}],
    }
    reference.update(changes)
    return reference


class ReviewOverlayTests(FixtureTestCase):
    def test_inline_review_metadata_uses_existing_validation_without_publishing_a_spell(self):
        sections = fixture()
        owner = sections['geomancy-review']['entries'][0]
        owner['details']['review'] = {
            'status': 'needs-design', 'decision': 'Keep the pending source together.',
            'review': 'Await an author ruling.', 'reference': reference_material(),
        }
        apply_geomancy_review([], None, sections)
        details = owner['details']
        self.assertEqual(details['description'], 'Original rules.')
        self.assertEqual(details['review_status'], 'needs-design')
        self.assertEqual(details['review_author_verdict'], 'Await an author ruling.')
        self.assertEqual(details['review_reference'], reference_material())
        self.assertNotIn('review', details)
        self.assertEqual(len(sections['spells']['entries']), 1)

    def test_review_is_attached_once_without_replacing_source_rules_or_spells(self):
        sections = fixture()
        original_spells = deepcopy(sections["spells"])
        apply_geomancy_review(snapshot(), decision(), sections)
        self.assertEqual(len(sections["geomancy-review"]["entries"]), 1)
        details = sections["geomancy-review"]["entries"][0]["details"]
        self.assertEqual(details["description"], "Original rules.")
        self.assertEqual(details["review"], "Keep as a Mystic cantrip.")
        self.assertEqual(sections["spells"], original_spells)

    def test_current_decision_reviews_do_not_require_a_historical_snapshot(self):
        for key in ('review', 'revirew', 'revidew'):
            with self.subTest(field=key):
                sections = fixture()
                original_spells = deepcopy(sections['spells'])
                document = decision(**{key: 'Leave this project pending until a later review.'})
                original_document = deepcopy(document)
                apply_geomancy_review([], document, sections)
                details = sections['geomancy-review']['entries'][0]['details']
                self.assertEqual(details['review_author_verdict'], document['geomancy_decisions'][0][key])
                self.assertEqual(details['review_status'], 'needs-design')
                self.assertEqual(details['description'], 'Original rules.')
                self.assertNotIn('review', details, 'A deleted historical comment must not be reconstructed')
                self.assertNotIn('review_source', details)
                self.assertEqual(sections['spells'], original_spells)
                self.assertEqual(document, original_document)

    def test_reference_material_is_preserved_as_editorial_data_without_granting_a_spell(self):
        sections = fixture()
        original_spells = deepcopy(sections['spells'])
        document = decision(review='Keep this project pending.', reference=reference_material())
        original_document = deepcopy(document)
        apply_geomancy_review([], document, sections)
        details = sections['geomancy-review']['entries'][0]['details']
        self.assertEqual(details['review_reference'], document['geomancy_decisions'][0]['reference'])
        self.assertEqual(details['review_status'], 'needs-design')
        self.assertEqual(details['description'], 'Original rules.')
        self.assertNotIn('review_conversion', details)
        self.assertEqual(sections['spells'], original_spells)
        details['review_reference']['blocks'][0]['text'] = 'A separately edited compiled copy.'
        details['review_reference']['tables'][0]['rows'][0][1] = 'Changed property in the compiled copy.'
        self.assertEqual(document, original_document, 'Compiled reference data must not mutate the source document')

    def test_references_allow_blocks_or_tables_but_do_not_become_conversion_rules(self):
        for field in ('blocks', 'tables'):
            with self.subTest(content=field):
                reference = reference_material()
                reference.pop('tables' if field == 'blocks' else 'blocks')
                sections = fixture()
                apply_geomancy_review([], decision(status='draft', review='Still a pending draft.',
                                      conversion=draft_conversion(), reference=reference), sections)
                details = sections['geomancy-review']['entries'][0]['details']
                self.assertEqual(details['review_reference'], reference)
                self.assertEqual(details['review_conversion'], draft_conversion())
                self.assertEqual(details['review_status'], 'draft')
                self.assertEqual(sections['spells'], fixture()['spells'])
        with self.assertRaisesRegex(ValueError, 'has no author review'):
            apply_geomancy_review([], decision(reference=reference_material(title='Approved.')), fixture())

    def test_reference_schema_rejects_missing_content_unknown_fields_and_invalid_tables(self):
        reference = reference_material()
        invalid = [None, [], {**reference, 'unknown': 'Not part of this source shape.'},
                   {key: value for key, value in reference.items() if key != 'source_ref'},
                   {**reference, 'title': ''}, {**reference, 'source_ref': '   '},
                   {'title': 'Empty reference', 'source_ref': 'Original draft'},
                   {**reference, 'blocks': [], 'tables': []},
                   {**reference, 'blocks': 'Not a list'}, {**reference, 'tables': None},
                   {**reference, 'blocks': [{'title': 'Incomplete block'}]},
                   {**reference, 'blocks': [{'title': 'Block', 'text': 'Rules', 'extra': 'No'}]},
                   {**reference, 'blocks': [{'title': 'Block', 'text': ''}]}]
        table = reference['tables'][0]
        for change in ({'extra': 'No'}, {'title': ''}, {'columns': []}, {'columns': ['Material', '']},
                       {'columns': 'Material'}, {'rows': 'Not a list'}, {'rows': [['Missing property']]},
                       {'rows': [['Material', 'Property', 'Too many cells']]}, {'rows': ['Not a row']},
                       {'rows': [['Material', 5]]}):
            invalid.append({**reference, 'tables': [{**table, **change}]})
        for value in invalid:
            with self.subTest(reference=value), self.assertRaisesRegex(ValueError, 'reference'):
                apply_geomancy_review([], decision(review='Leave pending.', reference=value), fixture())

    def test_supplied_specifications_remain_author_input_without_a_snapshot(self):
        for key in ('author_response', 'final-answer', 'conversion.final-answer'):
            with self.subTest(field=key):
                sections = fixture()
                original_spells = deepcopy(sections['spells'])
                changes = {'status': 'draft', 'conversion': draft_conversion()}
                response = 'Approved. Use the complete supplied plant-growth specification.'
                if key == 'conversion.final-answer':
                    changes['conversion']['final-answer'] = response
                else:
                    changes[key] = response
                document = decision(**changes)
                original_document = deepcopy(document)
                apply_geomancy_review([], document, sections)
                details = sections['geomancy-review']['entries'][0]['details']
                self.assertEqual(details['review_author_response'], response)
                self.assertEqual(details['review_conversion'], draft_conversion())
                self.assertEqual(details['review_status'], 'draft')
                self.assertEqual(details['description'], 'Original rules.')
                self.assertNotIn('review', details)
                self.assertEqual(sections['spells'], original_spells)
                self.assertEqual(document, original_document)

    def test_nested_conversion_reviews_are_independent_author_input_without_a_snapshot(self):
        for key in ('review', 'revirew', 'revidew'):
            with self.subTest(field=key):
                sections = fixture()
                original_spells = deepcopy(sections['spells'])
                document = decision(status='draft', conversion=draft_conversion(**{key: 'Approved after the changes.'}))
                original_document = deepcopy(document)
                apply_geomancy_review([], document, sections)
                details = sections['geomancy-review']['entries'][0]['details']
                self.assertEqual(details['review_conversion_verdict'], 'Approved after the changes.')
                self.assertEqual(details['review_conversion'], draft_conversion())
                self.assertNotIn('review_author_verdict', details)
                self.assertNotIn('review', details)
                self.assertEqual(details['review_status'], 'draft')
                self.assertEqual(sections['spells'], original_spells)
                self.assertEqual(document, original_document)

    def test_a_current_verdict_and_supplied_wording_stay_distinct_without_a_snapshot(self):
        sections = fixture()
        document = decision(status='draft', conversion=draft_conversion(),
                            review='Reevaluate this completed specification.',
                            **{'final-answer': 'Grow the plant for eight hours with the supplied statistics.'})
        apply_geomancy_review([], document, sections)
        details = sections['geomancy-review']['entries'][0]['details']
        self.assertEqual(details['review_author_verdict'], 'Reevaluate this completed specification.')
        self.assertEqual(details['review_author_response'], 'Grow the plant for eight hours with the supplied statistics.')
        self.assertNotIn('review', details)
        self.assertEqual(details['description'], 'Original rules.')

    def test_a_decision_or_ai_draft_without_any_author_input_is_rejected(self):
        for document in (decision(), decision(status='draft', conversion=draft_conversion())):
            with self.subTest(document=document), self.assertRaisesRegex(ValueError, 'has no author review'):
                apply_geomancy_review([], document, fixture())

    def test_invalid_or_conflicting_current_comments_are_not_masked_by_missing_snapshots(self):
        with self.assertRaisesRegex(ValueError, 'review must be nonempty text'):
            apply_geomancy_review([], decision(review='   '), fixture())
        with self.assertRaisesRegex(ValueError, 'final-answer.*nonempty text'):
            apply_geomancy_review([], decision(status='draft', conversion=draft_conversion(**{'final-answer': False})), fixture())
        with self.assertRaisesRegex(ValueError, 'conflicting author review aliases'):
            apply_geomancy_review([], decision(review='Keep the concept.', revirew='Reject the concept.'), fixture())
        with self.assertRaisesRegex(ValueError, 'conflicting.*author.*response'):
            apply_geomancy_review([], decision(author_response='First specification.', **{'final-answer': 'Another specification.'}), fixture())
        document = decision(review='Leave pending.')
        document['geomancy_decisions'].append(deepcopy(document['geomancy_decisions'][0]))
        with self.assertRaisesRegex(ValueError, 'duplicate decision'):
            apply_geomancy_review([], document, fixture())

    def test_conflicting_source_text_and_repeated_snapshots_are_rejected(self):
        copies = snapshot()
        copies[0][1]["entries"][0]["description"] = "Silently changed rules."
        with self.assertRaisesRegex(ValueError, "changes original rules"):
            apply_geomancy_review(copies, None, fixture())
        with self.assertRaisesRegex(ValueError, "duplicate review snapshot"):
            apply_geomancy_review(snapshot() + snapshot(), None, fixture())

    def test_unknown_targets_and_unsupported_current_spell_links_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "unknown decision target"):
            apply_geomancy_review(snapshot(), decision(name="Invented target"), fixture())
        with self.assertRaisesRegex(ValueError, "unknown related current spell"):
            apply_geomancy_review(snapshot(), decision(related_spells=[{"group": "Mystic spells", "name": "Invented spell"}]), fixture())
        with self.assertRaisesRegex(ValueError, "notes must be nonempty text"):
            apply_geomancy_review(snapshot(), decision(related_spells=[{"group": "Mystic spells", "name": "Current spell", "notes": []}]), fixture())

    def test_inline_review_requires_a_status_and_decision(self):
        sections = fixture()
        sections['geomancy-review']['entries'][0]['details']['review'] = {}
        with self.assertRaisesRegex(ValueError, "invalid review status"):
            apply_geomancy_review([], None, sections)

    def test_an_unfinished_author_response_is_preserved_without_promoting_the_spell(self):
        sections = fixture()
        original_spells = deepcopy(sections['spells'])
        response = 'As an action, using a staff, po'
        apply_geomancy_review(snapshot(), decision(author_response=response), sections)
        details = sections['geomancy-review']['entries'][0]['details']
        self.assertEqual(details['review_author_response'], response)
        self.assertEqual(details['review_status'], 'needs-design')
        self.assertEqual(sections['spells'], original_spells)
        for invalid in ('', '   ', False, []):
            with self.subTest(response=invalid), self.assertRaisesRegex(ValueError, 'author_response must be nonempty text'):
                apply_geomancy_review(snapshot(), decision(author_response=invalid), fixture())

    def test_root_final_answer_preserves_the_explicit_pending_disposition(self):
        for status, response in (('needs-design', 'As an action, using a staff, po'),
                                 ('draft', 'Approved.')):
            with self.subTest(status=status):
                sections = fixture()
                original_spells = deepcopy(sections['spells'])
                changes = {'status': status, 'final-answer': response}
                if status == 'draft':
                    changes['conversion'] = draft_conversion()
                apply_geomancy_review(snapshot(), decision(**changes), sections)
                details = sections['geomancy-review']['entries'][0]['details']
                self.assertEqual(details['review_author_response'], response)
                self.assertEqual(details['review_status'], status)
                self.assertEqual(sections['spells'], original_spells)

    def test_nested_final_answer_is_shown_without_becoming_a_proposed_spell_rule(self):
        response = 'Keep the concept; I would like another iteration before approval.'
        conversion = draft_conversion(**{'final-answer': response})
        document = decision(status='draft', conversion=conversion)
        original_document = deepcopy(document)
        sections = fixture()
        original_spells = deepcopy(sections['spells'])
        apply_geomancy_review(snapshot(), document, sections)
        details = sections['geomancy-review']['entries'][0]['details']
        self.assertEqual(details['review_status'], 'draft')
        self.assertEqual(details['review_author_response'], response)
        self.assertEqual(details['review_conversion'], draft_conversion())
        self.assertEqual(sections['spells'], original_spells)
        self.assertEqual(document, original_document, 'Extracting a comment must preserve its editable source document')

    def test_matching_response_aliases_are_accepted_without_changing_draft_rules(self):
        response = 'The concept works; the escape rules still need another pass.'
        conversion = draft_conversion(**{'final-answer': response})
        sections = fixture()
        apply_geomancy_review(snapshot(), decision(status='draft', conversion=conversion,
                              author_response=response, **{'final-answer': response}), sections)
        details = sections['geomancy-review']['entries'][0]['details']
        self.assertEqual(details['review_author_response'], response)
        self.assertEqual(details['review_status'], 'draft')
        self.assertEqual(details['review_conversion'], draft_conversion())
        self.assertEqual(len(sections['spells']['entries']), 1)

    def test_final_answers_must_be_nonempty_text_in_both_supported_locations(self):
        for location in ('root', 'conversion'):
            for invalid in ('', '   ', None, False, []):
                with self.subTest(location=location, response=invalid):
                    changes = {'status': 'draft', 'conversion': draft_conversion()}
                    target = changes if location == 'root' else changes['conversion']
                    target['final-answer'] = invalid
                    with self.assertRaisesRegex(ValueError, 'final-answer.*nonempty text'):
                        apply_geomancy_review(snapshot(), decision(**changes), fixture())

    def test_conflicting_response_aliases_fail_instead_of_silently_selecting_a_comment(self):
        aliases = ('author_response', 'final-answer', 'conversion.final-answer')
        for first, second in ((aliases[0], aliases[1]), (aliases[0], aliases[2]), (aliases[1], aliases[2])):
            with self.subTest(aliases=(first, second)):
                changes = {'status': 'draft', 'conversion': draft_conversion()}
                for alias, text in ((first, 'Keep as Mystic.'), (second, 'Rework as Occult.')):
                    if alias == 'conversion.final-answer':
                        changes['conversion']['final-answer'] = text
                    else:
                        changes[alias] = text
                with self.assertRaisesRegex(ValueError, 'conflicting.*author.*response'):
                    apply_geomancy_review(snapshot(), decision(**changes), fixture())

    def test_latest_review_and_earlier_specification_are_distinct_author_comments(self):
        sections = fixture()
        original_spells = deepcopy(sections['spells'])
        document = decision(status='draft', conversion=draft_conversion(),
                            review='Reevaluate the completed specification.',
                            **{'final-answer': 'Grow a living bridge with 200 HP and regeneration 20.'})
        original_document = deepcopy(document)
        apply_geomancy_review(snapshot(), document, sections)
        details = sections['geomancy-review']['entries'][0]['details']
        self.assertEqual(details['review_author_verdict'], document['geomancy_decisions'][0]['review'])
        self.assertEqual(details['review_author_response'], document['geomancy_decisions'][0]['final-answer'])
        self.assertEqual(details['review'], 'Keep as a Mystic cantrip.')
        self.assertEqual(details['review_status'], 'draft')
        self.assertEqual(sections['spells'], original_spells)
        self.assertEqual(document, original_document)

    def test_root_and_nested_review_comments_never_approve_or_replace_proposed_rules(self):
        for key in ('review', 'revirew'):
            with self.subTest(field=key):
                sections = fixture()
                document = decision(status='draft', conversion=draft_conversion(**{key: 'Approved after the changes.'}),
                                    **{key: 'This draft still needs the latest changes.'})
                original_document = deepcopy(document)
                apply_geomancy_review(snapshot(), document, sections)
                details = sections['geomancy-review']['entries'][0]['details']
                self.assertEqual(details['review_author_verdict'], 'This draft still needs the latest changes.')
                self.assertEqual(details['review_conversion_verdict'], 'Approved after the changes.')
                self.assertEqual(details['review_conversion'], draft_conversion())
                self.assertEqual(details['review_status'], 'draft')
                self.assertEqual(len(sections['spells']['entries']), 1)
                self.assertEqual(document, original_document)

    def test_latest_review_fields_require_nonempty_text_at_both_locations(self):
        for location in ('root', 'conversion'):
            for key in ('review', 'revirew'):
                for invalid in ('', '   ', None, False, []):
                    with self.subTest(location=location, field=key, value=invalid):
                        changes = {'status': 'draft', 'conversion': draft_conversion()}
                        target = changes if location == 'root' else changes['conversion']
                        target[key] = invalid
                        with self.assertRaisesRegex(ValueError, key + '.*nonempty text'):
                            apply_geomancy_review(snapshot(), decision(**changes), fixture())

    def test_drafts_require_complete_rules_with_a_supported_magic_class_and_level(self):
        conversion = draft_conversion()
        sections = fixture()
        apply_geomancy_review(snapshot(), decision(status="draft", conversion=conversion), sections)
        self.assertEqual(sections["geomancy-review"]["entries"][0]["details"]["review_conversion"], conversion)
        self.assertEqual(len(sections["spells"]["entries"]), 1)
        for invalid in ({**conversion, "level": "9"}, {**conversion, "magic_class": "Druid"},
                        {key: value for key, value in conversion.items() if key != "effect"}):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                apply_geomancy_review(snapshot(), decision(status="draft", conversion=invalid), fixture())
        with self.assertRaisesRegex(ValueError, "require a conversion"):
            apply_geomancy_review(snapshot(), decision(status="draft"), fixture())

    def test_legacy_misspelling_retains_its_comment_and_never_swallows_another_review(self):
        copies = snapshot()
        record = copies[0][1]["entries"][0]
        record["revidew"] = record.pop("review")
        sections = fixture()
        apply_geomancy_review(copies, None, sections)
        self.assertIn("Keep as a Mystic", sections["geomancy-review"]["entries"][0]["details"]["review"])
        record["review"] = "A conflicting second comment."
        with self.assertRaisesRegex(ValueError, "multiple review fields"):
            apply_geomancy_review(copies, None, fixture())


class GeomancyDecisionCatalogTests(FixtureTestCase):
    @classmethod
    def setUpClass(cls):
        cls.sections = compile_data()
        cls.catalog = {section["key"]: section for section in cls.sections}
        cls.entries = [entry for entry in cls.catalog["geomancy-review"]["entries"]
                       if entry['details'].get('kind') != 'ability-proposal'
                       and not entry['details'].get('review_kind')]
        cls.archive = json.loads((ROOT / 'docs/archives/geomancy-review-2026-11-28.json').read_text(encoding='utf-8'))
        cls.completion = json.loads((ROOT / 'docs/archives/geomancy-review-2026-11-29.json').read_text(encoding='utf-8'))

    def test_all_author_comments_survive_and_original_fields_are_preserved(self):
        entries = {entry["name"]: entry for entry in self.entries}
        comments = {}
        for file in (FIXTURE_ROOT / "data/geomancy-review-but-like-reviewed-this-time").glob("*.yaml"):
            source = yaml.load(file.read_text(encoding="utf-8-sig"), Loader=RulesLoader)
            for record in source["entries"]:
                text = record.get("review", record.get("revidew"))
                if text:
                    comments[record["name"]] = text
        archived_comments = {record['name'] for record in self.archive['annotated_entries']
                             if {'review', 'revidew'} & record.keys()}
        # Deleted annotation snapshots are not required to reconstruct historical
        # comments; only snapshots still present must agree with the archive.
        self.assertLessEqual(set(comments), archived_comments & set(entries))
        for name, text in comments.items():
            self.assertEqual(entries[name]["details"]["review"], text, name)
        for file in (FIXTURE_ROOT / "data/geomancy-review").glob("source-*.yaml"):
            source = yaml.load(file.read_text(encoding="utf-8-sig"), Loader=RulesLoader)
            for record in source["entries"]:
                details = entries[record["name"]]["details"]
                for key, value in record.items():
                    if key not in {"name", "group", "review"}:
                        if key == 'summon_links':
                            self.assertNotIn('summon_links', details)
                            expected = []
                            for link in value:
                                reference = {'monster': link} if isinstance(link, str) else link.copy()
                                selector = reference['monster']
                                matches = [monster for monster in self.catalog['monsters']['entries']
                                           if selector in {monster['name'], monster['details'].get('id'), monster['entryId']}]
                                self.assertEqual(len(matches), 1, (record['name'], selector))
                                target, = matches
                                expected.append({**reference, 'monster': target['name'], 'entryId': target['entryId']})
                            actual = details['summons']
                            value = expected
                        else:
                            actual = details[key]
                        self.assertEqual(actual, value, (record["name"], key))

    def test_only_explicitly_deferred_review_work_remains(self):
        pending = {name for name, outcome in self.completion['outcomes'].items() if outcome['status'] == 'pending'}
        self.assertEqual({entry['name'] for entry in self.entries}, pending)
        self.assertEqual(pending, {'Bloomguard', 'Geochemical Golem'})
        self.assertTrue(all(entry['details']['review_status'] in {'draft', 'needs-design'} for entry in self.entries))
        reviewed = [entry for entry in self.entries if "review" in entry["details"]]
        self.assertTrue(all(entry["details"].get("review_decision") for entry in reviewed))
        self.assertTrue(all(entry['details'].get('review_author_verdict', '').strip() for entry in self.entries))
        self.assertFalse(any(entry['details']['review_status'] in {'unreviewed', 'source-missing'} for entry in self.entries))

    def test_conversions_are_review_only_and_do_not_change_character_metadata(self):
        drafts = [entry for entry in self.entries if entry["details"]["review_status"] == "draft"]
        self.assertTrue(drafts)
        self.assertTrue(all(entry["details"]["review_conversion"] for entry in drafts))
        without_review = deepcopy(self.sections)
        without_review[:] = [section for section in without_review if section["key"] != "geomancy-review"]
        self.assertEqual(compile_character_rules(self.sections), compile_character_rules(without_review))


if __name__ == "__main__":
    unittest.main()
