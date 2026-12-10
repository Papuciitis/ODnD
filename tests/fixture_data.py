"""Stable source inputs for mechanics tests, separate from the author's rules."""
from functools import lru_cache
import hashlib
import json
import os
from pathlib import Path
import shutil
import time
import unittest
import zipfile

REPO_ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = REPO_ROOT / 'tests/fixtures/engine-inputs.zip'
CACHE_ROOT = REPO_ROOT / '.task-tools/test-fixtures'


def _extract():
    manifest = json.loads(ARCHIVE.with_suffix('.json').read_text(encoding='utf-8'))
    digest = hashlib.sha256(ARCHIVE.read_bytes()).hexdigest()
    if digest != manifest['sha256']:
        raise ValueError('The engine fixture archive does not match its reviewed manifest')
    destination = CACHE_ROOT / ('source-' + digest[:16])
    if (destination / '.fixture-ready').is_file():
        return destination
    CACHE_ROOT.mkdir(parents=True, exist_ok=True)
    lock = CACHE_ROOT / (destination.name + '.lock')
    deadline = time.monotonic() + 60
    while True:
        try:
            descriptor = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            break
        except FileExistsError:
            if (destination / '.fixture-ready').is_file():
                return destination
            if time.monotonic() >= deadline:
                raise TimeoutError('Fixture extraction did not finish: ' + str(lock))
            time.sleep(.05)
    try:
        if (destination / '.fixture-ready').is_file():
            return destination
        destination.mkdir(exist_ok=True)
        assert destination.resolve().is_relative_to(CACHE_ROOT.resolve())
        with zipfile.ZipFile(ARCHIVE) as archive:
            for entry in archive.infolist():
                if not (destination / entry.filename).resolve().is_relative_to(destination.resolve()):
                    raise ValueError('Unsafe fixture archive member: ' + entry.filename)
            archive.extractall(destination)
        (destination / '.fixture-ready').write_text(digest, encoding='utf-8')
    finally:
        os.close(descriptor)
        lock.unlink()
    return destination


FIXTURE_ROOT = _extract()
DATA_ROOT = FIXTURE_ROOT / 'data'


@lru_cache(maxsize=1)
def _configuration():
    from odnd.catalog.rules_configuration import load_configuration
    return load_configuration(DATA_ROOT / 'rules-config.yaml')


def fixture_configuration():
    from copy import deepcopy
    return deepcopy(_configuration())


@lru_cache(maxsize=1)
def _catalog():
    from odnd.catalog.compiler import compile_data
    return compile_data(DATA_ROOT)


def compile_fixture_data(data_dir=DATA_ROOT):
    """Use the real compiler, with controlled defaults for small temporary inputs."""
    from odnd.catalog.compiler import compile_data
    path = Path(data_dir).resolve()
    if path == DATA_ROOT.resolve():
        from copy import deepcopy
        return deepcopy(_catalog())
    if path == (REPO_ROOT / 'data').resolve():
        raise ValueError('Use the real compiler explicitly for live authoring checks')
    configuration = path / 'rules-config.yaml'
    injected = not configuration.exists()
    if injected:
        shutil.copyfile(DATA_ROOT / 'rules-config.yaml', configuration)
    try:
        return compile_data(path)
    finally:
        if injected:
            configuration.unlink()


class FixtureTestCase(unittest.TestCase):
    """Give schema/calculation cases controlled defaults without altering production."""
    def run(self, result=None):
        from odnd.catalog.rules_configuration import using
        with using(fixture_configuration()):
            return super().run(result)
