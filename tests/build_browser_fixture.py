"""Build stable test inputs with today's real compiler and browser implementation."""
import hashlib
import json
from pathlib import Path
import shutil
import tempfile
from unittest.mock import patch

from tests.fixture_data import ARCHIVE, CACHE_ROOT, FIXTURE_ROOT, REPO_ROOT

OUTPUT = CACHE_ROOT / 'browser'


def prepare():
    from odnd import build as builder
    paths = [ARCHIVE, ARCHIVE.with_suffix('.json'), Path(__file__), REPO_ROOT / 'tests/fixture_data.py', REPO_ROOT / 'PATCH_NOTES.md']
    paths += sorted((REPO_ROOT / 'odnd').rglob('*.py'))
    paths += sorted(path for path in (REPO_ROOT / 'web').rglob('*') if path.is_file())
    digest = hashlib.sha256()
    for path in paths:
        digest.update(path.name.encode('utf-8') + b'\0' + path.read_bytes())
    stamp = digest.hexdigest()
    sidecar = OUTPUT / 'fixture-source.json'
    if sidecar.exists() and json.loads(sidecar.read_text(encoding='utf-8')).get('stamp') == stamp:
        return OUTPUT
    CACHE_ROOT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='browser-project-', dir=CACHE_ROOT) as directory:
        project = Path(directory).resolve()
        assert project.is_relative_to(CACHE_ROOT.resolve())
        for folder in ('data', 'reference'):
            shutil.copytree(FIXTURE_ROOT / folder, project / folder)
        # This frozen corpus predates the optional spell workbook. Record its
        # absence explicitly for publication validation; never copy live targets
        # or invent targets when an archived workbook package is incomplete.
        workbook = project / 'reference/spells/workbook'
        if not (workbook / 'matches.yaml').is_file():
            if (workbook / 'spells.json').exists():
                raise ValueError('Frozen workbook is missing reference/spells/workbook/matches.yaml')
            workbook.mkdir(parents=True, exist_ok=True)
            (workbook / 'matches.yaml').write_text('# No workbook belongs to this frozen corpus.\nmatches: []\n', encoding='utf-8')
        shutil.copytree(REPO_ROOT / 'web', project / 'web')
        shutil.copyfile(REPO_ROOT / 'PATCH_NOTES.md', project / 'PATCH_NOTES.md')
        with patch.object(builder, 'ROOT', project):
            builder.build(OUTPUT)
    sidecar.write_text(json.dumps({'root': str(FIXTURE_ROOT), 'stamp': stamp,
        'revision': json.loads(ARCHIVE.with_suffix('.json').read_text(encoding='utf-8'))['revision']}) + '\n',
        encoding='utf-8', newline='\n')
    return OUTPUT


if __name__ == '__main__':
    prepare()
    print('Prepared stable browser test inputs.')
