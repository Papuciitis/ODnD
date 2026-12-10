"""Preserve all spell rows and the supplied XLSX, without changing current rules.

Run from the repository root with .venv/Scripts/python.exe -m
scripts.import_spell_workbook "path/to/workbook.xlsx". Inspected title aliases are
maintained separately in reference/spells/workbook/matches.yaml.
"""

import argparse
import hashlib
import json
from pathlib import Path
import shutil

from scripts.import_monsters import read_workbook
from odnd.paths import ROOT
from odnd.reviews.spreadsheet_review import DIRECTORY, FORMAT, validate


SOURCE_URL = 'https://docs.google.com/spreadsheets/d/1FvMqrnt5MnwbhKFfjVkT7HFT3fC8yKnyvrQnPtjxrPQ/edit#gid=7929475'


def import_workbook(source, destination, url=SOURCE_URL):
    sheets = read_workbook(source)
    if 'spells' not in sheets or sheets['spells'].get(1, {}).get('C', '').casefold() != 'name':
        raise ValueError('Expected a spells sheet with names in column C and headers in row 1')
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    filename = 'dnd-spreadsheet-' + digest[:12] + '.xlsx'
    document = {'format': FORMAT, 'source': {'file': filename, 'original_file': source.name,
                 'sha256': digest, 'sheet': 'spells', 'url': url},
                'headers': sheets['spells'][1],
                'rows': [{'row': row, 'cells': cells} for row, cells in sorted(sheets['spells'].items()) if row > 1]}
    validate(document, [])
    destination.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, destination / filename)
    (destination / 'spells.json').write_text(json.dumps(document, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    named = sum(bool(row['cells'].get('C')) for row in document['rows'])
    print(f'Preserved {named} named spell rows and {len(document["rows"]) - named} incomplete rows. Current spells were not edited.')
    return document


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--destination', type=Path, default=ROOT / DIRECTORY)
    parser.add_argument('--url', default=SOURCE_URL)
    args = parser.parse_args()
    import_workbook(args.source, args.destination, args.url)


if __name__ == '__main__':
    main()
