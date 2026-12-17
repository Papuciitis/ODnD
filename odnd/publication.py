"""Validate complete sibling builds before a recoverable directory handoff.

Windows cannot atomically replace an existing nonempty directory. Publication
uses two renames, with a short interval during which the canonical path is
absent. A journal restores the previous output after an interrupted handoff.
Only tool-owned stage/backup directories are ever removed by this module.
"""

from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import tempfile
import uuid


def canonical_output(path):
    """Resolve ancestor aliases; reject a linked output directory itself.

    The workspace may itself be reached through a Windows junction. Once its
    explicit output root is resolved, all paths below it must remain regular.
    """
    path = Path(os.path.abspath(path))
    if path == path.parent:
        raise ValueError(f'Output root must be a regular directory, without links: {path}')
    reject_link(path)
    # Windows may expand an ordinary 8.3 temporary-directory alias here.
    path = path.resolve()
    if path.exists() and not path.is_dir():
        raise ValueError(f'Output root is not a directory: {path}')
    return path


def safe_output_root(path, project_root):
    """Keep publication and cleanup away from source roots and repositories."""
    output = canonical_output(path)
    project = Path(project_root).resolve()
    if project.is_relative_to(output):
        raise ValueError(f'Output must not replace the repository or its ancestor: {output}')
    protected = ('data', 'web', 'odnd', 'tests', 'scripts', 'docs', 'reference', '.github', '.git', '.venv')
    if (any(output.is_relative_to(project / name) for name in protected)
            or any(part.casefold() in {'.git', '.venv'} for part in output.parts)
            or (output / '.git').exists()):
        raise ValueError(f'Output must not replace source files or a repository: {output}')
    return output


def reject_link(path):
    try:
        info = path.lstat()
    except FileNotFoundError:
        return
    if stat.S_ISLNK(info.st_mode) or getattr(info, 'st_file_attributes', 0) & 0x400:
        raise ValueError(f'Output contains a link or reparse point: {path}')


def tree_snapshot(root):
    """Enumerate regular files/directories without following links or junctions."""
    root = canonical_output(root)
    result = {}
    if not root.exists():
        return result

    def visit(path):
        reject_link(path)
        if not path.resolve().is_relative_to(root):
            raise ValueError(f'Output path leaves its explicit root: {path}')
        info = path.stat(follow_symlinks=False)
        if not (stat.S_ISDIR(info.st_mode) or stat.S_ISREG(info.st_mode)):
            raise ValueError(f'Output contains a nonregular path: {path}')
        result[path.relative_to(root).as_posix()] = (
            info.st_mode, info.st_size, info.st_mtime_ns, info.st_ctime_ns, info.st_dev, info.st_ino)
        if stat.S_ISDIR(info.st_mode):
            for child in sorted(path.iterdir()):
                visit(child)
    visit(root)
    return result


def _snapshot_differences(before, after, *, ignore_root=False):
    """Describe a bounded sample of metadata changes, never file contents."""
    fields = ('mode', 'size', 'mtime_ns', 'ctime_ns', 'dev', 'ino')
    changed = [relative for relative in sorted(before.keys() | after.keys())
               if (not ignore_root or relative != '.') and before.get(relative) != after.get(relative)]
    details = []
    for relative in changed[:8]:
        label = json.dumps(relative if len(relative) <= 120 else relative[:117] + '...')
        if relative not in before:
            difference = 'added'
        elif relative not in after:
            difference = 'removed'
        else:
            difference = ', '.join(f'{field}: {old} -> {new}'
                                   for field, old, new in zip(fields, before[relative], after[relative])
                                   if old != new)
        details.append(f'{label} ({difference})')
    if len(changed) > len(details):
        details.append(f'... {len(changed) - len(details)} more paths')
    return f'{len(changed)} changed paths: ' + '; '.join(details)


@contextmanager
def output_lock(output):
    """Use an OS-released lock, never PID probing (unsafe on Windows)."""
    output = canonical_output(output)
    key = hashlib.sha256(os.path.normcase(str(output)).encode('utf-8')).hexdigest()
    lock = Path(tempfile.gettempdir()) / f'odnd-publication-{key}.lock'
    reject_link(lock)
    if lock.exists():
        info = lock.stat(follow_symlinks=False)
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            raise ValueError(f'Publication lock must be a single-link regular file: {lock}')
    with lock.open('a+b') as handle:
        reject_link(lock)
        opened, current = os.fstat(handle.fileno()), lock.stat(follow_symlinks=False)
        if (not stat.S_ISREG(opened.st_mode) or opened.st_nlink != 1
                or (opened.st_dev, opened.st_ino) != (current.st_dev, current.st_ino)):
            raise ValueError(f'Publication lock changed while opening: {lock}')
        handle.seek(0, os.SEEK_END)
        if not handle.tell():
            handle.write(b'0')
            handle.flush()
        handle.seek(0)
        try:
            if os.name == 'nt':
                import msvcrt
                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as error:
            raise ValueError(f'Output is in use by another build or cleanup: {output}') from error
        try:
            yield
        finally:
            handle.seek(0)
            if os.name == 'nt':
                msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(handle.fileno(), fcntl.LOCK_UN)


def journal_path(output):
    return output.parent / f'.{output.name}.publication.json'


def _identity(path):
    reject_link(path)
    if not path.is_dir():
        return None
    info = path.stat()
    return [info.st_dev, info.st_ino]


def _write_journal(path, document):
    reject_link(path)
    if path.exists():
        raise ValueError(f'Publication journal already exists: {path}')
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent,
                                         prefix=path.name + '.', suffix='.tmp', delete=False) as handle:
            temporary = Path(handle.name)
            json.dump(document, handle, ensure_ascii=False)
            handle.flush()
            os.fsync(handle.fileno())
        if path.exists():
            raise ValueError(f'Publication journal appeared while staging: {path}')
        os.replace(temporary, path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def _owned_path(output, value, kind):
    path = Path(value)
    pattern = rf'\.{re.escape(output.name)}-{kind}-[0-9a-f]{{32}}'
    if path.parent != output.parent or re.fullmatch(pattern, path.name) is None:
        raise ValueError(f'Invalid publication journal {kind} path: {path}')
    canonical_output(path)
    return path


def _same_contents(before, after):
    # Renaming the root may change its timestamps; child identities must agree.
    return ({key: tuple(value) for key, value in before.items() if key != '.'}
            == {key: tuple(value) for key, value in after.items() if key != '.'})


def _remaining_contents(original, current):
    """Resume backup cleanup after interruption without trusting new content."""
    for relative, value in current.items():
        if relative == '.':
            continue
        expected = original.get(relative)
        if expected is None:
            return False
        if stat.S_ISDIR(value[0]):
            # Earlier child deletions change directory size and timestamps.
            if (value[0], *value[4:]) != (expected[0], *expected[4:]):
                return False
        elif tuple(value) != tuple(expected):
            return False
    return True


def _remove_owned_tree(output, path, kind, expected_identity, expected_snapshot=None):
    """Remove enumerated regular paths only in a checked, tool-owned sibling."""
    path = _owned_path(output, str(path), kind)
    if _identity(path) != expected_identity:
        raise ValueError(f'Publication cleanup directory identity changed: {path}')
    snapshot = tree_snapshot(path)
    if not snapshot or list(snapshot['.'][-2:]) != expected_identity:
        raise ValueError(f'Publication cleanup directory identity changed: {path}')
    if expected_snapshot is not None and not _remaining_contents(expected_snapshot, snapshot):
        raise ValueError(f'Previous output changed; retained backup for inspection: {path}')
    # No rmtree, globs or deletion of the live output, even during recovery.
    for relative in sorted(snapshot, key=lambda value: (value.count('/'), value), reverse=True):
        if _identity(path) != expected_identity:
            raise ValueError(f'Publication cleanup directory identity changed: {path}')
        target = path / relative
        reject_link(target)
        if not target.resolve().is_relative_to(path):
            raise ValueError(f'Publication cleanup path leaves its owned root: {target}')
        current = target.stat(follow_symlinks=False)
        expected = snapshot[relative]
        actual = (current.st_mode, current.st_size, current.st_mtime_ns,
                  current.st_ctime_ns, current.st_dev, current.st_ino)
        # Child removals legitimately change directory timestamps and sizes.
        if stat.S_ISDIR(current.st_mode):
            if actual[0] != expected[0] or actual[4:] != expected[4:]:
                raise ValueError(f'Publication cleanup directory changed: {target}')
            target.rmdir()
        else:
            if actual != expected:
                raise ValueError(f'Publication cleanup file changed: {target}')
            try:
                target.unlink()
            except PermissionError:
                # Windows preserves a user's read-only flag in both copies.
                # Only this checked tool-owned duplicate becomes writable.
                if current.st_nlink > 1:
                    raise ValueError(f'Refusing to change read-only hardlinked backup attributes: {target}')
                target.chmod(current.st_mode | stat.S_IWRITE)
                target.unlink()


def recover_publication(output):
    """Restore an interrupted handoff, or finish cleanup of a completed one.

    Call only while holding output_lock. Directory identities make recovery
    independent of whether the process died just before a journal update.
    Ambiguous/foreign paths are retained for manual inspection.
    """
    output = canonical_output(output)
    journal = journal_path(output)
    reject_link(journal)
    if not journal.exists():
        return
    try:
        document = json.loads(journal.read_text(encoding='utf-8'))
        if document.get('version') != 1 or document.get('output') != str(output):
            raise ValueError('output or version does not match')
        stage = _owned_path(output, document['stage'], 'stage')
        backup = _owned_path(output, document['backup'], 'backup')
        stage_id, old_id = document['stageIdentity'], document['oldIdentity']
        if not isinstance(stage_id, list) or len(stage_id) != 2 or not all(type(v) is int for v in stage_id):
            raise ValueError('invalid stage identity')
        if old_id is not None and (not isinstance(old_id, list) or len(old_id) != 2
                                   or not all(type(v) is int for v in old_id)):
            raise ValueError('invalid previous-output identity')
        live, staged, previous = _identity(output), _identity(stage), _identity(backup)
        if staged is not None and staged != stage_id or previous is not None and previous != old_id:
            raise ValueError('directory identity does not match')
        if live == stage_id and staged is None:
            # The completed stage reached the canonical path; it is authoritative.
            if previous is not None:
                old_snapshot = document.get('oldSnapshot')
                if not isinstance(old_snapshot, dict):
                    raise ValueError('missing previous-output snapshot; preserve backup')
                _remove_owned_tree(output, backup, 'backup', old_id, old_snapshot)
        elif live is None and old_id is not None and previous == old_id:
            os.replace(backup, output)
            if staged is not None:
                _remove_owned_tree(output, stage, 'stage', stage_id)
        elif live == old_id and previous is None and (staged is None or staged == stage_id):
            if staged is not None:
                _remove_owned_tree(output, stage, 'stage', stage_id)
        else:
            raise ValueError('ambiguous interrupted handoff; preserve both trees')
        journal.unlink()
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise ValueError(f'Cannot recover publication journal {journal}: {error}') from error


def _preserve_existing(output, stage, snapshot):
    for relative, info in sorted(snapshot.items()):
        if relative == '.':
            continue
        source, target = output / relative, stage / relative
        if target.exists():
            if stat.S_ISDIR(info[0]) != target.is_dir():
                raise ValueError(f'Generated output file/directory collision: {source}')
        elif stat.S_ISDIR(info[0]):
            target.mkdir()
        else:
            shutil.copy2(source, target)


def staged_publication(output, generate, validate):
    """Generate and validate once, then publish with rollback at the same path."""
    output = canonical_output(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with output_lock(output):
        recover_publication(output)
        token = uuid.uuid4().hex
        stage = output.parent / f'.{output.name}-stage-{token}'
        backup = output.parent / f'.{output.name}-backup-{token}'
        stage.mkdir()
        stage_id = _identity(stage)
        journal = journal_path(output)
        try:
            generate(stage)
            if _identity(stage) != stage_id:
                raise ValueError(f'Publication stage directory identity changed: {stage}')
            tree_snapshot(stage)  # Reject generated links before merging.
            snapshot = tree_snapshot(output)
            _preserve_existing(output, stage, snapshot)
            result = validate(stage)
            tree_snapshot(stage)
            if _identity(stage) != stage_id:
                raise ValueError(f'Publication stage directory identity changed: {stage}')
            current = tree_snapshot(output)
            if current != snapshot:
                raise ValueError(f'Output changed during staged publication; retry: {output}; '
                                 + _snapshot_differences(snapshot, current))
            document = {'version': 1, 'output': str(output), 'stage': str(stage),
                        'backup': str(backup), 'stageIdentity': stage_id,
                        'oldIdentity': list(snapshot['.'][-2:]) if snapshot else None,
                        'oldSnapshot': snapshot}
            _write_journal(journal, document)
            try:
                current = tree_snapshot(output)
                if current != snapshot:
                    raise ValueError(f'Output changed immediately before publication: {output}; '
                                     + _snapshot_differences(snapshot, current))
                if output.exists():
                    os.replace(output, backup)
                    copied = tree_snapshot(backup)
                    if not _same_contents(copied, snapshot):
                        raise ValueError(f'Previous output changed during publication: {backup}; '
                                         + _snapshot_differences(snapshot, copied, ignore_root=True))
                os.replace(stage, output)
            except Exception:
                recover_publication(output)
                raise
            recover_publication(output)
            return result
        finally:
            # A journal owns both trees after handoff starts. Retain them on a
            # process interruption so the next invocation can recover safely.
            if stage.exists() and not journal.exists():
                _remove_owned_tree(output, stage, 'stage', stage_id)
