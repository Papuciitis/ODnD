"""Honest unreviewed source drafts remain pending and never grant active spells."""
from copy import deepcopy
from pathlib import Path
import unittest
from odnd.catalog.compiler import compile_data
from odnd.reviews.geomancy_review import apply_geomancy_review
from tests.test_geomancy_decisions import fixture
ROOT=Path(__file__).resolve().parents[1]
def conversion():return {'name':'Proposed source spell','magic_class':'Arcane','level':'1','casting':'Action','components':'Verbal, Somatic','range':'20 ft.','duration':'Instantaneous','effect':'Deal 1d6 lightning damage; save for half.'}
class SourceSpellDraftTests(unittest.TestCase):
 def test_explicit_source_draft_needs_no_fabricated_author_review(self):
  s=fixture();old=deepcopy(s['spells']);d=s['geomancy-review']['entries'][0]['details'];d['review_kind']='source-spell';d['review']={'status':'draft','decision':'User requested this proposal for V.; not reviewed or approved.','conversion':conversion()}
  apply_geomancy_review([],None,s);self.assertEqual(d['review_status'],'draft');self.assertEqual(s['spells'],old)
  for k in ('review_author_verdict','review_author_response','review_conversion_verdict','review'):self.assertNotIn(k,d)
 def test_other_review_kinds_keep_the_existing_author_gate(self):
  for kind in (None,'hex-conversion','hex-dependency'):
   s=fixture();d=s['geomancy-review']['entries'][0]['details'];d['review_kind']=kind;d['review']={'status':'draft','decision':'Unreviewed proposal.','conversion':conversion()}
   with self.assertRaisesRegex(ValueError,'no author review'):apply_geomancy_review([],None,s)
 def test_source_drafts_still_validate_magic_class_and_level(self):
  for key,value in [('level','7'),('magic_class','Invented tradition')]:
   s=fixture();d=s['geomancy-review']['entries'][0]['details'];c=conversion();c[key]=value;d['review_kind']='source-spell';d['review']={'status':'draft','decision':'Awaiting V.','conversion':c}
   with self.assertRaises(ValueError):apply_geomancy_review([],None,s)
 def test_ten_named_drafts_stay_out_of_active_spells(self):
  sections={s['key']:s['entries'] for s in compile_data(ROOT/'data')};drafts=[e for e in sections['geomancy-review'] if e['details'].get('review_kind')=='source-spell']
  expected={'Ghostly Grasp','Thunder Pulse','Crippling Hex','Searing Retort','Heat Clamp','Private Phantasm','Lightning Line','Withering Gaze','Revealing Glow','Fey Glamour'}
  self.assertEqual({e['details']['review_conversion']['name'] for e in drafts},expected);self.assertEqual(len(drafts),10)
  for e in drafts:
   d=e['details'];self.assertEqual(d['review_status'],'draft');self.assertIn('type',d['review_conversion']['design_notes'].lower())
   for k in ('review','review_author_verdict','review_author_response','review_conversion_verdict'):self.assertNotIn(k,d)
  self.assertTrue(expected.isdisjoint({e['name'] for e in sections['spells']}))
if __name__=='__main__':unittest.main()
