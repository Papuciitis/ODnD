"""Failure safety for local publication; every probe uses temporary output."""

import hashlib
import json
import os
from pathlib import Path
import subprocess
import stat
import tempfile
import unittest
from unittest.mock import patch

from odnd import publication


class PublicationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.output = Path(self.temp.name).resolve() / 'site'
        self.output.mkdir()
        (self.output / 'character.html').write_text('previous sheet', encoding='utf-8')

    def generate(self, stage):
        (stage / 'character.html').write_text('new sheet', encoding='utf-8')
        (stage / 'data').mkdir()
        (stage / 'data/new.json').write_text('{}', encoding='utf-8')

    def snapshot(self):
        return {path.relative_to(self.output).as_posix(): path.read_bytes()
                for path in self.output.rglob('*') if path.is_file()}

    def test_generation_failure_does_not_change_live_output(self):
        before = self.snapshot()
        def broken(stage):
            self.generate(stage)
            raise ValueError('bad source')
        with self.assertRaisesRegex(ValueError, 'bad source'):
            publication.staged_publication(self.output, broken, lambda stage: None)
        self.assertEqual(self.snapshot(), before)
        self.assertEqual(sorted(path.name for path in self.output.parent.iterdir()), ['site'])

    def test_foreign_fixed_journal_temp_file_is_preserved(self):
        foreign = publication.journal_path(self.output).with_name('.site.publication.json.tmp')
        foreign.write_bytes(b'unknown authored file')
        publication.staged_publication(self.output, self.generate, lambda stage: None)
        self.assertEqual(foreign.read_bytes(), b'unknown authored file')

    def test_replaced_stage_is_not_deleted_during_failure_cleanup(self):
        foreign = []
        def broken(stage):
            stage.rename(stage.with_name('original-stage'))
            stage.mkdir()
            (stage / 'foreign.txt').write_text('preserve me', encoding='utf-8')
            foreign.append(stage)
            raise ValueError('generation failed')
        with self.assertRaisesRegex(ValueError, 'identity changed'):
            publication.staged_publication(self.output, broken, lambda stage: None)
        self.assertEqual((foreign[0] / 'foreign.txt').read_text(), 'preserve me')
        self.assertEqual((self.output / 'character.html').read_text(), 'previous sheet')

    def test_replaced_backup_is_not_deleted_after_recovery_identity_check(self):
        original = publication._remove_owned_tree
        foreign = []
        def remove(output, path, kind, expected_identity, expected_snapshot=None):
            if kind == 'backup':
                path.rename(path.with_name('original-backup'))
                path.mkdir()
                (path / 'foreign.txt').write_text('preserve me', encoding='utf-8')
                foreign.append(path)
            return original(output, path, kind, expected_identity, expected_snapshot)
        with patch.object(publication, '_remove_owned_tree', side_effect=remove):
            with self.assertRaisesRegex(ValueError, 'identity changed'):
                publication.staged_publication(self.output, self.generate, lambda stage: None)
        self.assertEqual((foreign[0] / 'foreign.txt').read_text(), 'preserve me')
        self.assertEqual((self.output / 'character.html').read_text(), 'new sheet')
        self.assertTrue(publication.journal_path(self.output).exists())

    def test_live_edit_during_journal_write_is_preserved(self):
        original = publication._write_journal
        def write(path, document):
            original(path, document)
            (self.output / 'author-backup.json').write_text('latest authored edit', encoding='utf-8')
        with patch.object(publication, '_write_journal', side_effect=write):
            with self.assertRaisesRegex(ValueError, 'changed immediately') as caught:
                publication.staged_publication(self.output, self.generate, lambda stage: None)
        self.assertIn('"author-backup.json" (added)', str(caught.exception))
        self.assertEqual((self.output / 'character.html').read_text(), 'previous sheet')
        self.assertEqual((self.output / 'author-backup.json').read_text(), 'latest authored edit')

    def test_edit_to_renamed_backup_is_retained_and_recovery_refuses_to_delete_it(self):
        original = publication.recover_publication
        def recover(output):
            backups = list(output.parent.glob('.site-backup-*'))
            if backups:
                (backups[0] / 'latest-edit.json').write_text('keep this edit', encoding='utf-8')
            return original(output)
        with patch.object(publication, 'recover_publication', side_effect=recover):
            with self.assertRaisesRegex(ValueError, 'changed; retained backup'):
                publication.staged_publication(self.output, self.generate, lambda stage: None)
        backup = next(self.output.parent.glob('.site-backup-*'))
        self.assertEqual((backup / 'latest-edit.json').read_text(), 'keep this edit')
        with publication.output_lock(self.output):
            with self.assertRaisesRegex(ValueError, 'changed; retained backup'):
                publication.recover_publication(self.output)

    def test_merged_stage_is_validated_before_handoff_and_keeps_arbitrary_files(self):
        (self.output / 'preview').mkdir()
        (self.output / 'preview/notes.html').write_text('authored preview', encoding='utf-8')
        (self.output / 'my-character-backup.json').write_text('personal backup', encoding='utf-8')
        validated = []
        def validate(stage):
            self.assertEqual((self.output / 'character.html').read_text(), 'previous sheet')
            self.assertEqual((stage / 'preview/notes.html').read_text(), 'authored preview')
            validated.append(stage)
        publication.staged_publication(self.output, self.generate, validate)
        self.assertEqual(len(validated), 1)
        self.assertEqual((self.output / 'character.html').read_text(), 'new sheet')
        self.assertEqual((self.output / 'preview/notes.html').read_text(), 'authored preview')
        self.assertEqual((self.output / 'my-character-backup.json').read_text(), 'personal backup')
        self.assertEqual(sorted(path.name for path in self.output.parent.iterdir()), ['site'])

    def test_validation_failure_keeps_previous_publication_byte_for_byte(self):
        before = self.snapshot()
        def reject(stage):
            raise ValueError('missing asset')
        with self.assertRaisesRegex(ValueError, 'missing asset'):
            publication.staged_publication(self.output, self.generate, reject)
        self.assertEqual(self.snapshot(), before)

    def test_readonly_authored_file_is_preserved_through_backup_cleanup(self):
        notes = self.output / 'author-notes.txt'
        notes.write_text('keep my notes', encoding='utf-8')
        notes.chmod(stat.S_IREAD)
        try:
            publication.staged_publication(self.output, self.generate, lambda stage: None)
            self.assertEqual(notes.read_text(), 'keep my notes')
            self.assertFalse(notes.stat().st_mode & stat.S_IWRITE)
        finally:
            notes.chmod(stat.S_IREAD | stat.S_IWRITE)

    @unittest.skipUnless(os.name == 'nt', 'Windows read-only unlink behavior')
    def test_readonly_hardlink_does_not_change_external_file_attributes(self):
        external = self.output.parent / 'external-notes.txt'
        external.write_text('keep my notes', encoding='utf-8')
        try:
            os.link(external, self.output / 'notes.txt')
        except OSError as error:
            self.skipTest(f'Hardlink creation unavailable: {error}')
        external.chmod(stat.S_IREAD)
        try:
            with self.assertRaisesRegex(ValueError, 'hardlinked backup attributes'):
                publication.staged_publication(self.output, self.generate, lambda stage: None)
            self.assertFalse(external.stat().st_mode & stat.S_IWRITE)
            self.assertEqual(external.read_text(), 'keep my notes')
            self.assertEqual((self.output / 'notes.txt').read_text(), 'keep my notes')
        finally:
            external.chmod(stat.S_IREAD | stat.S_IWRITE)
            (self.output / 'notes.txt').chmod(stat.S_IREAD | stat.S_IWRITE)

    def test_completed_rollback_with_stale_journal_is_recoverable(self):
        token = '0' * 32
        publication.journal_path(self.output).write_text(json.dumps({
            'version': 1, 'output': str(self.output),
            'stage': str(self.output.parent / ('.site-stage-' + token)),
            'backup': str(self.output.parent / ('.site-backup-' + token)),
            'stageIdentity': [-1, -1], 'oldIdentity': publication._identity(self.output),
        }), encoding='utf-8')
        with publication.output_lock(self.output):
            publication.recover_publication(self.output)
        self.assertEqual((self.output / 'character.html').read_text(), 'previous sheet')
        self.assertFalse(publication.journal_path(self.output).exists())

    def test_second_rename_failure_restores_old_output(self):
        original = publication.os.replace
        def replace(source, target):
            if Path(source).name.startswith('.site-stage-') and Path(target) == self.output:
                raise PermissionError('open browser handle')
            return original(source, target)
        before = self.snapshot()
        with patch.object(publication.os, 'replace', side_effect=replace):
            with self.assertRaisesRegex(PermissionError, 'open browser handle'):
                publication.staged_publication(self.output, self.generate, lambda stage: None)
        self.assertEqual(self.snapshot(), before)
        self.assertEqual(sorted(path.name for path in self.output.parent.iterdir()), ['site'])

    def test_interrupted_handoff_restores_previous_output_on_next_run(self):
        original = publication.os.replace
        def replace(source, target):
            if Path(source).name.startswith('.site-stage-') and Path(target) == self.output:
                raise KeyboardInterrupt('simulated process termination')
            return original(source, target)
        with patch.object(publication.os, 'replace', side_effect=replace):
            with self.assertRaises(KeyboardInterrupt):
                publication.staged_publication(self.output, self.generate, lambda stage: None)
        # Recovery is independent of the next compilation succeeding.
        def reject(stage):
            self.assertEqual((self.output / 'character.html').read_text(), 'previous sheet')
            raise ValueError('next build is invalid')
        with self.assertRaisesRegex(ValueError, 'next build is invalid'):
            publication.staged_publication(self.output, reject, lambda stage: None)
        self.assertEqual((self.output / 'character.html').read_text(), 'previous sheet')
        self.assertEqual(sorted(path.name for path in self.output.parent.iterdir()), ['site'])

    def test_interruption_after_successful_handoff_keeps_the_new_output(self):
        original = publication.recover_publication
        calls = 0
        def recover(output):
            nonlocal calls
            calls += 1
            if calls == 2:
                raise KeyboardInterrupt('terminated before backup cleanup')
            return original(output)
        with patch.object(publication, 'recover_publication', side_effect=recover):
            with self.assertRaises(KeyboardInterrupt):
                publication.staged_publication(self.output, self.generate, lambda stage: None)
        self.assertEqual((self.output / 'character.html').read_text(), 'new sheet')
        with publication.output_lock(self.output):
            publication.recover_publication(self.output)
        self.assertEqual((self.output / 'character.html').read_text(), 'new sheet')
        self.assertEqual(sorted(path.name for path in self.output.parent.iterdir()), ['site'])

    def test_interruption_during_backup_file_cleanup_resumes_safely(self):
        (self.output / 'nested').mkdir()
        (self.output / 'nested/notes.txt').write_text('preserved notes', encoding='utf-8')
        original = Path.unlink
        interrupted = False
        def unlink(path, *args, **kwargs):
            nonlocal interrupted
            result = original(path, *args, **kwargs)
            if not interrupted and any(part.startswith('.site-backup-') for part in path.parts):
                interrupted = True
                raise KeyboardInterrupt('terminated after removing one backup file')
            return result
        with patch.object(Path, 'unlink', unlink):
            with self.assertRaises(KeyboardInterrupt):
                publication.staged_publication(self.output, self.generate, lambda stage: None)
        self.assertTrue(interrupted)
        self.assertEqual((self.output / 'character.html').read_text(), 'new sheet')
        with publication.output_lock(self.output):
            publication.recover_publication(self.output)
        self.assertEqual((self.output / 'nested/notes.txt').read_text(), 'preserved notes')
        self.assertEqual(sorted(path.name for path in self.output.parent.iterdir()), ['site'])

    def test_failed_rollback_retains_both_trees_and_recovers_on_retry(self):
        original = publication.os.replace
        def replace(source, target):
            if Path(target) == self.output:
                raise PermissionError('canonical path is locked')
            return original(source, target)
        with patch.object(publication.os, 'replace', side_effect=replace):
            with self.assertRaisesRegex(ValueError, 'Cannot recover publication journal'):
                publication.staged_publication(self.output, self.generate, lambda stage: None)
        self.assertTrue(publication.journal_path(self.output).exists())
        self.assertEqual(len(list(self.output.parent.glob('.site-backup-*'))), 1)
        self.assertEqual(len(list(self.output.parent.glob('.site-stage-*'))), 1)
        with publication.output_lock(self.output):
            publication.recover_publication(self.output)
        self.assertEqual((self.output / 'character.html').read_text(), 'previous sheet')

    def test_refuses_concurrent_publication_for_the_same_output(self):
        with publication.output_lock(self.output):
            with self.assertRaisesRegex(ValueError, 'in use'):
                publication.staged_publication(self.output, self.generate, lambda stage: None)

    def test_hardlinked_lock_does_not_write_to_an_external_empty_file(self):
        external = self.output.parent / 'external-empty-file'
        external.touch()
        lock_dir = self.output.parent / 'locks'
        lock_dir.mkdir()
        key = hashlib.sha256(os.path.normcase(str(self.output)).encode('utf-8')).hexdigest()
        lock = lock_dir / f'odnd-publication-{key}.lock'
        try:
            os.link(external, lock)
        except OSError as error:
            self.skipTest(f'Hardlink creation unavailable: {error}')
        with patch.object(publication.tempfile, 'gettempdir', return_value=str(lock_dir)):
            with self.assertRaisesRegex(ValueError, 'single-link regular file'):
                with publication.output_lock(self.output):
                    self.fail('Must refuse a hardlinked lock before writing')
        self.assertEqual(external.read_bytes(), b'')

    def test_nonregular_lock_is_refused_before_opening(self):
        lock_dir = self.output.parent / 'locks'
        lock_dir.mkdir()
        key = hashlib.sha256(os.path.normcase(str(self.output)).encode('utf-8')).hexdigest()
        (lock_dir / f'odnd-publication-{key}.lock').mkdir()
        with patch.object(publication.tempfile, 'gettempdir', return_value=str(lock_dir)):
            with self.assertRaisesRegex(ValueError, 'single-link regular file'):
                with publication.output_lock(self.output):
                    self.fail('Must refuse a directory lock before opening')

    def test_output_changed_during_validation_is_not_overwritten(self):
        def validate(stage):
            (self.output / 'character.html').write_text('concurrent edit', encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'changed'):
            publication.staged_publication(self.output, self.generate, validate)
        self.assertEqual((self.output / 'character.html').read_text(), 'concurrent edit')

    def test_mtime_only_change_reports_relative_path_and_field_without_overwriting_bytes(self):
        sheet = self.output / 'character.html'
        before = sheet.read_bytes()
        stamp = sheet.stat()
        def validate(stage):
            os.utime(sheet, ns=(stamp.st_atime_ns, stamp.st_mtime_ns + 1_000_000_000))
        with self.assertRaisesRegex(ValueError, 'Output changed during staged publication; retry:') as caught:
            publication.staged_publication(self.output, self.generate, validate)
        message = str(caught.exception)
        self.assertIn('"character.html" (mtime_ns:', message)
        self.assertIn(f'{stamp.st_mtime_ns} -> {stamp.st_mtime_ns + 1_000_000_000}', message)
        self.assertEqual(sheet.read_bytes(), before)
        self.assertEqual(sorted(path.name for path in self.output.parent.iterdir()), ['site'])

    def test_metadata_change_after_backup_rename_is_reported_and_rolled_back(self):
        original = publication.os.replace
        def replace(source, target):
            result = original(source, target)
            if Path(source) == self.output:
                sheet = Path(target) / 'character.html'
                stamp = sheet.stat()
                os.utime(sheet, ns=(stamp.st_atime_ns, stamp.st_mtime_ns + 1_000_000_000))
            return result
        with patch.object(publication.os, 'replace', side_effect=replace):
            with self.assertRaisesRegex(ValueError, 'Previous output changed during publication') as caught:
                publication.staged_publication(self.output, self.generate, lambda stage: None)
        self.assertIn('"character.html" (mtime_ns:', str(caught.exception))
        self.assertNotIn('"." (', str(caught.exception))
        self.assertEqual((self.output / 'character.html').read_text(), 'previous sheet')
        self.assertEqual(sorted(path.name for path in self.output.parent.iterdir()), ['site'])

    def test_snapshot_diagnostic_truncates_long_relative_paths(self):
        note = self.output / 'long-history' / ('a' * 70) / ('b' * 50 + '.txt')
        note.parent.mkdir(parents=True)
        note.write_text('private content', encoding='utf-8')
        def validate(stage):
            stamp = note.stat()
            os.utime(note, ns=(stamp.st_atime_ns, stamp.st_mtime_ns + 1_000_000_000))
        with self.assertRaisesRegex(ValueError, 'Output changed during staged publication') as caught:
            publication.staged_publication(self.output, self.generate, validate)
        message = str(caught.exception)
        self.assertIn('"long-history/', message)
        self.assertIn('..." (mtime_ns:', message)
        self.assertNotIn(note.relative_to(self.output).as_posix(), message)
        self.assertLess(len(message), 900)
        self.assertEqual(note.read_text(), 'private content')

    def test_added_and_removed_paths_are_reported_without_file_contents(self):
        (self.output / 'removed.txt').write_text('private removed content', encoding='utf-8')
        def validate(stage):
            (self.output / 'removed.txt').unlink()
            (self.output / 'added.txt').write_text('private added content', encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'Output changed during staged publication') as caught:
            publication.staged_publication(self.output, self.generate, validate)
        message = str(caught.exception)
        self.assertIn('"added.txt" (added)', message)
        self.assertIn('"removed.txt" (removed)', message)
        self.assertNotIn('private added content', message)
        self.assertNotIn('private removed content', message)
        self.assertEqual((self.output / 'added.txt').read_text(), 'private added content')
        self.assertFalse((self.output / 'removed.txt').exists())
        self.assertEqual((self.output / 'character.html').read_text(), 'previous sheet')

    def test_many_snapshot_changes_report_a_bounded_sample_and_omitted_count(self):
        notes = [self.output / f'note-{index:02}.txt' for index in range(20)]
        for note in notes:
            note.write_text('keep my notes', encoding='utf-8')
        def validate(stage):
            for note in notes:
                stamp = note.stat()
                os.utime(note, ns=(stamp.st_atime_ns, stamp.st_mtime_ns + 1_000_000_000))
        with self.assertRaisesRegex(ValueError, 'Output changed during staged publication') as caught:
            publication.staged_publication(self.output, self.generate, validate)
        message = str(caught.exception)
        self.assertIn('20 changed paths:', message)
        self.assertIn('"note-00.txt" (mtime_ns:', message)
        self.assertIn('12 more paths', message)
        self.assertNotIn('note-08.txt', message)
        self.assertLess(len(message), 3000)
        self.assertEqual([note.read_text() for note in notes], ['keep my notes'] * 20)

    def test_file_directory_collision_preserves_old_tree(self):
        (self.output / 'data').write_text('authored file', encoding='utf-8')
        before = self.snapshot()
        with self.assertRaisesRegex(ValueError, 'collision'):
            publication.staged_publication(self.output, self.generate, lambda stage: None)
        self.assertEqual(self.snapshot(), before)

    def test_foreign_recovery_paths_are_refused_without_touching_files(self):
        foreign = self.output.parent / 'important'
        foreign.mkdir()
        (foreign / 'notes').write_text('keep', encoding='utf-8')
        publication.journal_path(self.output).write_text(json.dumps({
            'version': 1, 'output': str(self.output), 'stage': str(foreign),
            'backup': str(foreign), 'stageIdentity': [1, 2], 'oldIdentity': [1, 3],
        }), encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'journal'):
            publication.staged_publication(self.output, self.generate, lambda stage: None)
        self.assertEqual((foreign / 'notes').read_text(), 'keep')

    def test_foreign_directory_identity_in_journal_is_refused(self):
        token = '0' * 32
        stage = self.output.parent / ('.site-stage-' + token)
        stage.mkdir()
        (stage / 'notes').write_text('keep', encoding='utf-8')
        publication.journal_path(self.output).write_text(json.dumps({
            'version': 1, 'output': str(self.output), 'stage': str(stage),
            'backup': str(self.output.parent / ('.site-backup-' + token)),
            'stageIdentity': [-1, -1], 'oldIdentity': publication._identity(self.output),
        }), encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'identity'):
            publication.staged_publication(self.output, self.generate, lambda stage: None)
        self.assertEqual((stage / 'notes').read_text(), 'keep')

    @unittest.skipUnless(os.name == 'nt', 'Windows junction safety')
    def test_windows_junction_is_refused_without_touching_its_target(self):
        target = self.output.parent / 'outside'
        target.mkdir()
        (target / 'notes').write_text('keep', encoding='utf-8')
        junction = self.output / 'shortcut'
        result = subprocess.run(['cmd', '/c', 'mklink', '/J', str(junction), str(target)],
                                capture_output=True, text=True, errors='replace', check=False)
        if result.returncode:
            self.skipTest(f'Junction creation unavailable: {result.stderr}')
        try:
            with self.assertRaisesRegex(ValueError, 'link|reparse'):
                publication.canonical_output(junction)
            with self.assertRaisesRegex(ValueError, 'link|reparse'):
                publication.staged_publication(self.output, self.generate, lambda stage: None)
            self.assertEqual((target / 'notes').read_text(), 'keep')
        finally:
            junction.rmdir()

    @unittest.skipUnless(os.name == 'nt', 'Windows workspace aliases')
    def test_workspace_junction_ancestor_resolves_to_the_same_explicit_root(self):
        junction = self.output.parent / 'workspace-alias'
        result = subprocess.run(['cmd', '/c', 'mklink', '/J', str(junction), str(self.output.parent)],
                                capture_output=True, text=True, errors='replace', check=False)
        if result.returncode:
            self.skipTest(f'Junction creation unavailable: {result.stderr}')
        try:
            self.assertEqual(publication.canonical_output(junction / 'site'), self.output)
            publication.staged_publication(junction / 'site', self.generate, lambda stage: None)
            self.assertEqual((self.output / 'character.html').read_text(), 'new sheet')
        finally:
            junction.rmdir()

    def test_symlink_content_is_refused_and_target_is_untouched(self):
        target = self.output.parent / 'outside'
        target.mkdir()
        (target / 'notes').write_text('keep', encoding='utf-8')
        try:
            (self.output / 'shortcut').symlink_to(target, target_is_directory=True)
        except OSError as error:
            self.skipTest(f'Symlink creation unavailable: {error}')
        with self.assertRaisesRegex(ValueError, 'link|reparse'):
            publication.staged_publication(self.output, self.generate, lambda stage: None)
        self.assertEqual((target / 'notes').read_text(), 'keep')


class BuildOutputSafetyTests(unittest.TestCase):
    def test_source_root_ancestors_and_source_trees_are_refused_before_building(self):
        from odnd import build as builder
        with tempfile.TemporaryDirectory() as directory:
            project = Path(directory).resolve() / 'repository'
            project.mkdir()
            with patch.object(builder, 'ROOT', project), patch.object(builder, 'staged_publication') as publish:
                for path in (project, project.parent, project / 'data', project / 'web/nested',
                             project / '.git', project / '.venv/Lib', project / 'reference/notes'):
                    with self.subTest(path=path):
                        with self.assertRaisesRegex(ValueError, 'must not replace'):
                            builder.build(path)
                publish.assert_not_called()


if __name__ == '__main__':
    unittest.main()
