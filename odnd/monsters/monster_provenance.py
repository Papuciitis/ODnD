"""Join readable creature references to source evidence before rule resolution."""
import hashlib
import json

import yaml


def evidence_field(key):
    """Only entry-root history belongs in the archive; naming is an active rule input."""
    return key not in {'source_naming', 'source_template'} and (key.startswith(('source_', 'original_', 'conversion_'))
        or key in {'replacement_sources', 'fallback_reference', 'ability_score_sources'})


def _text(value, label):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f'{label} must be nonempty text')
    return value.strip()


def prepare(entry):
    fields = entry['details']
    if 'reference' not in fields:
        return
    metadata = {'reference': _text(fields.pop('reference'), 'monster reference')}
    if 'id' in fields:
        metadata['authoredId'] = _text(fields['id'], 'monster id')
    entry['monsterSource'] = metadata


def _archive(data_dir):
    from odnd.catalog.compiler import RulesLoader
    path = data_dir.parent / 'reference/monsters/provenance.json'
    try:
        document = json.loads(path.read_text(encoding='utf-8-sig'))
    except (OSError, ValueError) as error:
        raise ValueError(f'monster provenance archive {path}: {error}') from error
    if not isinstance(document, dict) or not isinstance(document.get('entries'), list):
        raise ValueError(f'{path}: expected an entries list')
    records = {}
    for record in document['entries']:
        if not isinstance(record, dict):
            raise ValueError(f'{path}: provenance entry must be a mapping')
        reference = _text(record.get('reference'), f'{path}: reference')
        if reference in records:
            raise ValueError(f'{path}: duplicate monster reference {reference}')
        if any(key != 'reference' and not evidence_field(key) for key in record):
            raise ValueError(f'{path}: {reference}: only source evidence belongs in the archive')
        evidence = {key: value for key, value in record.items() if key != 'reference'}
        # Published scalars use RulesLoader text semantics; JSON retains native evidence types.
        records[reference] = yaml.load(json.dumps(evidence, ensure_ascii=False), Loader=RulesLoader)
    return records


def complete(sections, data_dir):
    creatures = [entry for entry in sections['monsters']['entries'] if 'monsterSource' in entry]
    if not creatures:
        return
    evidence, owners = _archive(data_dir), {}
    for entry in creatures:
        label = f"{entry['source']}: {entry['name']}"
        fields, metadata = entry['details'], entry['monsterSource']
        reference = metadata['reference']
        if reference not in evidence:
            raise ValueError(f'{label}: unknown monster reference {reference}')
        if reference in owners:
            raise ValueError(f'{label}: monster reference {reference} already belongs to {owners[reference]}')
        owners[reference] = label
        for key in fields:
            if evidence_field(key):
                raise ValueError(f'{label}: archived field {key} must stay in the provenance archive')
        fields.update(evidence[reference])
        if 'id' not in fields:
            seed = json.dumps(['reference', reference], ensure_ascii=False, separators=(',', ':'))
            fields['id'] = 'mon-' + hashlib.sha256(seed.encode('utf-8')).hexdigest()[:20]
