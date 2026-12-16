"""Report obsolete generated assets; delete only with an explicit --apply.

This never removes directories, HTML, portable catalogs, browser backups or
arbitrary files. Historical preview HTML and its dependencies remain protected.
"""

import argparse
import hashlib
import json
import math
from pathlib import Path
import re
import time
from urllib.parse import urlsplit

from odnd.check_site import PageAssets, css_references, local_file
from odnd.paths import ROOT
from odnd.publication import (canonical_output, journal_path, output_lock,
                              reject_link, safe_output_root, tree_snapshot)


HASHED_NAME = re.compile(r'(?P<stem>[a-zA-Z0-9_-]+)\.(?P<digest>[0-9a-f]{12})\.(?P<suffix>json|js|css|png)$')
EMBEDDED_REFERENCE = re.compile(r'(?<![\w/\\.-])(?:[\w.~%-]+/)*[\w-]+\.[0-9a-f]{12}\.(?:json|js|css|png)(?![\w.])')
HASHED_SUFFIX = re.compile(r'\.[0-9a-f]{12}\.(?:json|js|css|png)(?![\w.])')


def _embedded_references(source):
    # Find the fixed hash suffix first. Searching for an arbitrary path prefix
    # across portable pages' long base64 images causes expensive backtracking.
    for match in HASHED_SUFFIX.finditer(source):
        start = match.start()
        while start and (source[start - 1].isalnum() or source[start - 1] in '_-./~%'):
            start -= 1
        reference = source[start:match.end()]
        if EMBEDDED_REFERENCE.fullmatch(reference):
            yield reference


def _references(output):
    manifest_path = output / 'data/catalog-manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    if not isinstance(manifest, dict) or not isinstance(manifest.get('sections'), list):
        raise ValueError(f'Invalid catalog manifest: {manifest_path}')
    protected, pending = {manifest_path}, []

    def protect(base, reference):
        if not isinstance(reference, str) or not reference:
            raise ValueError(f'Invalid asset reference: {reference!r}')
        url = urlsplit(reference)
        if url.scheme or url.netloc or not url.path:
            return
        path = local_file(output, base, reference)
        if path not in protected:
            protected.add(path)
            pending.append(path)

    for key in ('builder', 'definitions', 'configuration'):
        if key in manifest:
            protect(output, manifest[key])
    for section in manifest['sections']:
        if not isinstance(section, dict) or not section.get('url'):
            raise ValueError(f'Invalid manifest section: {section!r}')
        protect(output, section['url'])
    for page in sorted(output.rglob('*.html')):
        source = page.read_text(encoding='utf-8')
        parsed = PageAssets(source)
        for reference in parsed.resources + parsed.links:
            protect(page.parent, reference)
        for styles in parsed.styles:
            for reference in css_references(styles):
                protect(page.parent, reference)
        # Also keep literal cached/download URLs in inline script text.
        for reference in _embedded_references(source):
            protect(page.parent, reference)
    while pending:
        path = pending.pop()
        if path.suffix not in {'.css', '.js', '.json'}:
            continue
        source = path.read_text(encoding='utf-8')
        if path.suffix == '.css':
            for reference in css_references(source):
                protect(path.parent, reference)
        for reference in _embedded_references(source):
            protect(path.parent, reference)
    return protected


def _generated_payload(path, match, asset_names):
    payload = path.read_bytes()
    if hashlib.sha256(payload).hexdigest()[:12] != match['digest']:
        return False
    stem, suffix = match['stem'], match['suffix']
    if path.parent.name == 'assets':
        return (stem, suffix) in asset_names
    if suffix != 'json':
        return False
    try:
        value = json.loads(payload)
    except (ValueError, UnicodeDecodeError):
        return False
    if not isinstance(value, dict):
        return False
    if stem == 'character-rules':
        return all(isinstance(value.get(key), list) for key in ('classes', 'races', 'archetypes'))
    if stem == 'rules-definitions':
        return (type(value.get('version')) is int and isinstance(value.get('abilities'), dict)
                and isinstance(value.get('skills'), dict))
    return value.get('key') == stem and isinstance(value.get('entries'), list) and isinstance(value.get('title'), str)


def obsolete_assets(output, *, grace_days=7, now=None):
    """Return only unreferenced, old, content-hash-verified generated assets."""
    output = canonical_output(output)
    if not isinstance(grace_days, (int, float)) or not math.isfinite(grace_days) or grace_days < 0:
        raise ValueError('Cleanup grace period must be a nonnegative finite number of days')
    tree_snapshot(output)  # Reject every link/junction before rglob or reads.
    protected = _references(output)
    asset_names = {(path.stem, path.suffix[1:]) for path in (ROOT / 'web').rglob('*')
                   if path.is_file() and path.suffix in {'.js', '.css', '.png'}}
    cutoff = (time.time() if now is None else now) - grace_days * 86400
    result = []
    for folder in ('data', 'assets'):
        directory = output / folder
        if not directory.is_dir():
            continue
        for path in sorted(directory.iterdir()):
            match = HASHED_NAME.fullmatch(path.name)
            if (not match or not path.is_file() or path in protected or path.stat().st_mtime > cutoff
                    or not path.resolve().is_relative_to(output)):
                continue
            if _generated_payload(path, match, asset_names):
                result.append(path)
    return result


def clean_site(output, *, apply=False, grace_days=7, now=None):
    """Plan by default. Apply only if the entire output snapshot stays stable."""
    output = safe_output_root(output, ROOT)
    with output_lock(output):
        reject_link(journal_path(output))
        if journal_path(output).exists():
            raise ValueError(f'An interrupted publication needs build recovery before cleanup: {output}')
        before = tree_snapshot(output)
        paths = obsolete_assets(output, grace_days=grace_days, now=now)
        sizes = {path: path.stat().st_size for path in paths}
        if apply:
            html_roots = {output / relative for relative in before if relative.endswith('.html')}
            references = _references(output) | html_roots
            if tree_snapshot(output) != before:
                raise ValueError(f'Output changed while planning cleanup; retry: {output}')

            def unchanged(path):
                info = path.stat(follow_symlinks=False)
                signature = (info.st_mode, info.st_size, info.st_mtime_ns,
                             info.st_ctime_ns, info.st_dev, info.st_ino)
                if before.get(path.relative_to(output).as_posix()) != signature:
                    raise ValueError(f'Output changed during cleanup; stopped before deleting {path}')

            for path in paths:
                if set(output.rglob('*.html')) != html_roots:
                    raise ValueError(f'HTML reference inventory changed during cleanup: {output}')
                for reference in references:
                    unchanged(reference)
                # Check the resolved absolute target immediately before unlink.
                reject_link(path.parent)
                reject_link(path)
                if path.parent not in {output / 'data', output / 'assets'} or not path.resolve().is_relative_to(output):
                    raise ValueError(f'Cleanup path leaves its explicit output root: {path}')
                unchanged(path)
                match = HASHED_NAME.fullmatch(path.name)
                if not match or hashlib.sha256(path.read_bytes()).hexdigest()[:12] != match['digest']:
                    raise ValueError(f'Generated asset changed during cleanup: {path}')
                unchanged(path)
                path.unlink()
        return {'files': [path.relative_to(output).as_posix() for path in paths],
                'bytes': sum(sizes.values()), 'applied': bool(apply), 'graceDays': grace_days}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-dir', type=Path, default=ROOT / 'site')
    parser.add_argument('--apply', action='store_true', help='Delete the reported proven-obsolete assets')
    parser.add_argument('--grace-days', type=float, default=7, help='Keep assets newer than this many days (default: 7)')
    arguments = parser.parse_args()
    try:
        result = clean_site(arguments.output_dir, apply=arguments.apply, grace_days=arguments.grace_days)
    except (OSError, ValueError) as error:
        parser.exit(1, f'Site cleanup refused: {error}\n')
    action = 'Removed' if result['applied'] else 'Dry run: would remove'
    print(f"{action} {len(result['files'])} obsolete generated files ({result['bytes']:,} bytes); "
          f"grace period {result['graceDays']:g} days")
    for relative in result['files']:
        print('  ' + relative)
    if not result['applied']:
        print('No files changed. Use --apply to delete these assets.')
