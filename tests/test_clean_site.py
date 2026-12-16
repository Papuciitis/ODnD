"""Cleanup can remove only old, unreferenced generated assets."""

import hashlib
import json
import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

from odnd import clean_site as cleaner
from odnd import publication


class CleanupTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.output = Path(self.temp.name).resolve() / 'site'
        self.output.mkdir()
        self.now = time.time()
        self.current = self.asset('data', 'spells', 'json', {'key': 'spells', 'title': 'Spells', 'entries': []})
        self.old = self.asset('data', 'spells', 'json', {'key': 'spells', 'title': 'Old spells', 'entries': []})
        self.write('data/catalog-manifest.json', json.dumps({'sections': [{'key': 'spells', 'url': self.current}]}))
        self.write('index.html', '<body>Current publication</body>')

    def write(self, name, content):
        path = self.output / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding='utf-8')
        return path

    def asset(self, folder, stem, suffix, value, *, age_days=8):
        content = json.dumps(value) if isinstance(value, dict) else value
        digest = hashlib.sha256(content.encode('utf-8')).hexdigest()[:12]
        relative = f'{folder}/{stem}.{digest}.{suffix}'
        path = self.write(relative, content)
        timestamp = self.now - age_days * 86400
        os.utime(path, (timestamp, timestamp))
        return relative

    def clean(self, **kwargs):
        return cleaner.clean_site(self.output, now=self.now, **kwargs)

    def test_default_is_dry_run_and_apply_removes_only_the_obsolete_asset(self):
        result = self.clean()
        self.assertEqual(result['files'], [self.old])
        self.assertFalse(result['applied'])
        self.assertTrue((self.output / self.old).exists())
        self.assertGreater(result['bytes'], 0)
        self.clean(apply=True)
        self.assertFalse((self.output / self.old).exists())
        self.assertTrue((self.output / self.current).exists())

    def test_grace_period_retains_recent_assets_and_accepts_explicit_zero(self):
        recent = self.asset('data', 'spells', 'json', {'key': 'spells', 'title': 'Recent', 'entries': []}, age_days=1)
        self.assertNotIn(recent, self.clean()['files'])
        self.assertIn(recent, self.clean(grace_days=0)['files'])
        with self.assertRaisesRegex(ValueError, 'grace'):
            self.clean(grace_days=-1)

    def test_nested_preview_html_and_transitive_css_keep_old_generated_assets(self):
        old_script = self.asset('assets', 'app', 'js', 'globalThis.old = true;')
        child_style = self.asset('assets', 'styles', 'css', 'body { color: red; }')
        parent_style = self.asset('assets', 'styles', 'css', '@import "' + Path(child_style).name + '";')
        self.write('preview/notes.html', '<a href="../' + self.old + '">Old rules</a>'
                   '<script src="../' + old_script + '"></script>'
                   '<link rel="stylesheet" href="../' + parent_style + '">')
        self.assertEqual(self.clean()['files'], [])
        self.clean(apply=True)
        self.assertTrue((self.output / 'preview/notes.html').exists())

    def test_inline_css_and_script_references_are_conservatively_preserved(self):
        script = self.asset('assets', 'app', 'js', 'globalThis.old = true;')
        self.write('index.html', '<style>body { background:url("' + script + '"); }</style>'
                   '<script>const cached = "' + self.old + '";</script>')
        self.assertEqual(self.clean()['files'], [])

    def test_hash_reference_scanner_handles_long_portable_base64_prefixes(self):
        # PNG/base64 contents are not paths. Locate a hash suffix before trying
        # to recognize URL prefixes, avoiding unbounded prefix backtracking.
        source = '<img src="data:image/png;base64,' + 'A/' * 100000 + '">'
        self.assertEqual(list(cleaner._embedded_references(source)), [])
        self.assertEqual(list(cleaner._embedded_references(source + '"../' + self.old + '"')), ['../' + self.old])

    def test_arbitrary_files_preview_assets_backups_and_invalid_hashes_survive(self):
        arbitrary = self.asset('assets', 'my-notes', 'js', 'authored notes')
        fake_section = self.asset('data', 'personal-backup', 'json', {'characters': []})
        self.write('data/spells.000000000000.json', '{"key":"spells","entries":[]}')
        self.write('data/spells.111111111111.json', 'not json')
        preview = 'preview/data/' + Path(self.old).name
        self.write(preview, (self.output / self.old).read_text())
        self.write('my-character-backup.json', '{"characters":[]}')
        self.clean(apply=True)
        for relative in (arbitrary, fake_section, preview, 'my-character-backup.json',
                         'data/spells.000000000000.json', 'data/spells.111111111111.json'):
            self.assertTrue((self.output / relative).exists(), relative)

    def test_broken_or_outside_root_reference_refuses_cleanup(self):
        self.write('index.html', '<script src="../outside.js"></script>')
        with self.assertRaisesRegex(ValueError, 'leaves|outside'):
            self.clean(apply=True)
        self.assertTrue((self.output / self.old).exists())

    def test_missing_manifest_refuses_cleanup(self):
        (self.output / 'data/catalog-manifest.json').unlink()
        with self.assertRaises((OSError, ValueError)):
            self.clean(apply=True)
        self.assertTrue((self.output / self.old).exists())

    def test_shared_lock_prevents_cleanup_during_a_build(self):
        with publication.output_lock(self.output):
            with self.assertRaisesRegex(ValueError, 'in use'):
                self.clean(apply=True)

    def test_reference_mutation_before_apply_refuses_to_delete(self):
        original = cleaner.obsolete_assets
        def find(*args, **kwargs):
            result = original(*args, **kwargs)
            self.write('index.html', '<a href="' + self.old + '">new reference</a>')
            return result
        with patch.object(cleaner, 'obsolete_assets', side_effect=find):
            with self.assertRaisesRegex(ValueError, 'changed'):
                self.clean(apply=True)
        self.assertTrue((self.output / self.old).exists())

    def test_replaced_later_candidate_is_preserved_during_apply(self):
        self.asset('data', 'spells', 'json', {'key': 'spells', 'title': 'Another old section', 'entries': []})
        candidates = cleaner.obsolete_assets(self.output, now=self.now)
        original = Path.unlink
        def unlink(path, *args, **kwargs):
            result = original(path, *args, **kwargs)
            if path == candidates[0]:
                candidates[1].write_text('new authored content', encoding='utf-8')
            return result
        with patch.object(Path, 'unlink', unlink):
            with self.assertRaisesRegex(ValueError, 'changed'):
                self.clean(apply=True)
        self.assertEqual(candidates[1].read_text(), 'new authored content')

    def test_new_reference_between_deletions_stops_cleanup(self):
        for new_root in (False, True):
            with self.subTest(new_html=new_root):
                self.asset('data', 'spells', 'json', {'key': 'spells', 'title': 'First old ' + str(new_root), 'entries': []})
                self.asset('data', 'spells', 'json', {'key': 'spells', 'title': 'Second old ' + str(new_root), 'entries': []})
                candidates = cleaner.obsolete_assets(self.output, now=self.now)
                original = Path.unlink
                def unlink(path, *args, **kwargs):
                    result = original(path, *args, **kwargs)
                    if path == candidates[0]:
                        name = 'preview/new.html' if new_root else 'index.html'
                        self.write(name, '<a href="' + candidates[1].relative_to(self.output).as_posix() + '">keep</a>')
                    return result
                with patch.object(Path, 'unlink', unlink):
                    with self.assertRaisesRegex(ValueError, 'changed'):
                        self.clean(apply=True)
                self.assertTrue(candidates[1].exists())

    def test_manifest_shaped_source_roots_are_refused_before_scanning(self):
        project = Path(self.temp.name).resolve() / 'repository'
        for root in (project, project / 'data', project / 'web', project / '.venv'):
            (root / 'data').mkdir(parents=True, exist_ok=True)
            (root / 'data/catalog-manifest.json').write_text('{"sections":[]}', encoding='utf-8')
        with patch.object(cleaner, 'ROOT', project), patch.object(cleaner, 'output_lock') as lock:
            for root in (project, project.parent, project / 'data', project / 'web', project / '.venv'):
                with self.subTest(path=root):
                    with self.assertRaisesRegex(ValueError, 'must not replace'):
                        cleaner.clean_site(root, apply=True)
            lock.assert_not_called()

    def test_reparse_point_is_rejected_without_following_it(self):
        original = publication.reject_link
        def check(path):
            if Path(path) == self.output / 'data':
                raise ValueError('Output contains a link or reparse point')
            return original(path)
        with patch.object(publication, 'reject_link', side_effect=check):
            with self.assertRaisesRegex(ValueError, 'reparse'):
                self.clean(apply=True)
        self.assertTrue((self.output / self.old).exists())


if __name__ == '__main__':
    unittest.main()
