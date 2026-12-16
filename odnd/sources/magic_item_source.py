"""Expand compact item authoring fields into the existing runtime item model."""
import hashlib
import json

import yaml


def _text(value, label):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f'{label} must be nonempty text')
    return value.strip()


def defaults(document):
    return {'rarity': _text(document['rarity'], 'magic-item rarity'),
            'attunement': _text(document.get('attunement', 'No'), 'magic-item attunement')}


def prepare(entry, document):
    """Retain only generated source metadata outside the item's editable rules."""
    fields = entry['details']
    metadata = {'defaults': defaults(document)}
    if 'reference' in fields:
        metadata['reference'] = _text(fields.pop('reference'), 'magic-item reference')
    if 'id' in fields:
        metadata['authoredId'] = _text(fields['id'], 'magic-item id')
    entry['magicSource'] = metadata


def _archive(data_dir, needed):
    if not needed:
        return {}
    from odnd.catalog.compiler import RulesLoader
    path = data_dir.parent / 'reference/magic-items/provenance.json'
    try:
        raw = json.loads(path.read_text(encoding='utf-8-sig'))
    except (OSError, ValueError) as error:
        raise ValueError(f'magic-item provenance archive {path}: {error}') from error
    if not isinstance(raw, dict) or not isinstance(raw.get('entries'), list):
        raise ValueError(f'{path}: expected an entries list')
    result = {}
    for record in raw['entries']:
        if not isinstance(record, dict):
            raise ValueError(f'{path}: provenance entry must be a mapping')
        reference = _text(record.get('source_ref'), f'{path}: source_ref')
        if reference in result:
            raise ValueError(f'{path}: duplicate source reference {reference}')
        if any(not (key.startswith(('source_', 'original_')) or key == 'conversion_notes') for key in record):
            raise ValueError(f'{path}: {reference}: only source evidence belongs in the archive')
        # Published rule scalars use RulesLoader text semantics; the archive itself retains native types.
        result[reference] = yaml.load(json.dumps(record, ensure_ascii=False), Loader=RulesLoader)
    return result


def complete(sections, data_dir):
    compact = [entry for entry in sections['magic-items']['entries'] if 'magicSource' in entry]
    evidence = _archive(data_dir, any(e['magicSource'].get('reference') for e in compact))
    equipment = {}
    for item in sections['items']['entries']:
        equipment.setdefault(item['name'].casefold(), []).append(item)
    for entry in compact:
        label = f"{entry['source']}: {entry['name']}"
        fields, metadata = entry['details'], entry['magicSource']
        reference = metadata.get('reference')
        if reference:
            if reference not in evidence:
                raise ValueError(f'{label}: unknown magic-item reference {reference}')
            for key, value in evidence[reference].items():
                if key in fields:
                    raise ValueError(f'{label}: archived field {key} must stay in the provenance archive')
                fields[key] = value
        if 'id' not in fields:
            seed = ['reference', reference] if reference else ['item', entry['group'], entry['name']]
            token = hashlib.sha256(json.dumps(seed, ensure_ascii=False, separators=(',', ':')).encode('utf-8')).hexdigest()[:20]
            fields['id'] = 'mi-' + token
        if fields.get('base_item'):
            matches = equipment.get(str(fields['base_item']).casefold(), [])
            if len(matches) != 1:
                raise ValueError(f"{label}: base_item must identify one current item: {fields['base_item']}")
            base = matches[0]['details']
            if not isinstance(base, dict):
                raise ValueError(f'{label}: base equipment must have a profile')
            if 'type' not in fields:
                inferred = 'Armor' if 'Base AC' in base else 'Shield' if 'AC bonus' in base else 'Weapon' if 'damage' in base else None
                if inferred is None:
                    raise ValueError(f'{label}: specify a type for this base equipment')
                fields['type'] = metadata['inferredType'] = inferred
