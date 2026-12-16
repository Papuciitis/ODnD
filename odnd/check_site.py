"""Validate already-built publication files without compiling the rules again."""
import argparse
from collections import Counter
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

import yaml

from odnd.paths import ROOT
from odnd.reviews.review_feedback import apply_feedback, load_feedback
from odnd.character.character_rules import _spell_progressions


def require(condition, message):
    if not condition:
        raise ValueError(message)


def mapping(value, label):
    require(isinstance(value, dict), f'{label} must be an object')
    return value


def sequence(value, label):
    require(isinstance(value, list), f'{label} must be a list')
    return value


def local_file(root, base, reference):
    require(isinstance(reference, str) and reference, f'{base}: expected a relative file reference')
    url = urlsplit(reference)
    require(not url.scheme and not url.netloc and not url.path.startswith(('/', '\\'))
            and '\\' not in url.path, f'{base}: asset must use a relative URL: {reference}')
    target = (base / unquote(url.path)).resolve()
    require(target.is_relative_to(root.resolve()), f'{base}: reference leaves the site: {reference}')
    require(target.is_file(), f'{base}: missing file {reference}')
    return target


def read_json(path):
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except (OSError, ValueError) as error:
        raise ValueError(f'{path}: {error}') from error


def assignment(source, name, label):
    match = re.search(r'globalThis\.' + re.escape(name) + r'\s*(?:\?\?=|=)\s*', source)
    require(match is not None, f'{label}: missing {name}')
    try:
        return json.JSONDecoder().raw_decode(source, match.end())[0]
    except ValueError as error:
        raise ValueError(f'{label}: invalid {name}: {error}') from error


def declared_inventory(data_root):
    """Count author-owned records, independent of compiler expansion and old totals."""
    require(data_root.is_dir(), f'missing source directory {data_root}')
    feedback = load_feedback(data_root.parent) or {}
    reviews = {'entries': []}
    review_inventory = {}

    def embedded(value):
        if isinstance(value, dict):
            for summon in value.get('summons', []):
                if isinstance(summon, dict) and isinstance(summon.get('monster'), dict):
                    yield summon['monster']['name'].strip()
            for child in value.values():
                yield from embedded(child)
        elif isinstance(value, list):
            for child in value:
                yield from embedded(child)

    result = Counter()
    for path in sorted(data_root.rglob('*')):
        if not path.is_file() or path.suffix.lower() not in {'.yaml', '.yml'}:
            continue
        raw = yaml.load(path.read_text(encoding='utf-8-sig'), Loader=yaml.BaseLoader)
        source = path.relative_to(data_root).as_posix()
        for document in raw if isinstance(raw, list) else [raw]:
            if not isinstance(document, dict) or not isinstance(document.get('entries'), list):
                continue  # Shared configuration is not a published collection.
            for entry in document['entries']:
                name = entry['name'].strip()
                inventory = Counter({(document['section'], source, name): 1})
                for summon_name in embedded(entry):
                    inventory['monsters', source, summon_name] += 1
                if document['section'] == 'geomancy-review':
                    details = entry.get('details', entry)
                    inline = details.get('review') if isinstance(details, dict) else None
                    card = {'source': source, 'group': entry.get('group', document.get('group', '')).strip(),
                            'name': name, 'details': {'review_status': inline.get('status')
                                                    if isinstance(inline, dict) else None}}
                    reviews['entries'].append(card)
                    review_inventory[id(card)] = inventory
                else:
                    result.update(inventory)
    # Use compilation's rejection/reopening and unambiguous identity matching policy.
    # These cards contain only source identity and status; no rules are compiled here.
    apply_feedback({'geomancy-review': reviews}, feedback)
    for card in reviews['entries']:
        result.update(review_inventory[id(card)])
    return result


def check_inventory(sections, project_root):
    actual = Counter()
    for section in sections:
        for entry in section['entries']:
            details = entry['details']
            if isinstance(details, dict) and details.get('review_kind') in {
                    'hex-conversion', 'hex-dependency', 'spreadsheet-comparison'}:
                continue
            original = entry.get('monster_target', entry)
            actual[section['key'], original['source'], original['name']] += 1
    expected = declared_inventory(project_root / 'data')
    require(actual == expected, 'source inventory mismatch; '
            f'missing={dict(expected - actual)!r}; unexpected={dict(actual - expected)!r}')


def check_owners(sections, metadata):
    entries = {}
    expected_owners = {kind: set() for kind in ('classes', 'archetypes', 'races', 'spellProgressions')}
    # Reuse the bounded progression model over compiled JSON. Slot-level-only
    # scaling is not a permanent profile; this does not compile source/catalog data.
    expected_owners['spellProgressions'] = {profile['entryId'] for profile in _spell_progressions(sections)}
    for section in sections:
        for entry in section['entries']:
            entry_id = entry.get('entryId')
            require(isinstance(entry_id, str) and entry_id, f'{section["key"]}: missing entryId')
            require(entry_id not in entries, f'duplicate catalog entryId {entry_id!r}')
            entries[entry_id] = (section['key'], entry)
            if section['key'] == 'classes':
                if entry['group'] == 'Base class':
                    expected_owners['classes'].add(entry_id)
                elif re.search(r' archetypes?$', entry['group'], re.IGNORECASE):
                    expected_owners['archetypes'].add(entry_id)
            elif section['key'] == 'races':
                expected_owners['races'].add(entry_id)
    ancestry_automation = set()
    for kind, expected in (('classes', 'classes'), ('archetypes', 'classes'),
                           ('races', 'races'), ('spellProgressions', 'spells')):
        actual = []
        for owner in sequence(metadata.get(kind), f'metadata {kind}'):
            mapping(owner, f'{kind} owner')
            current = entries.get(owner.get('entryId'))
            require(current is not None and current[0] == expected
                    and current[1]['name'] == owner.get('name'), f'{kind} owner does not resolve: {owner!r}')
            actual.append(owner['entryId'])
            if kind == 'races':
                source = owner['entryId'] + ':automation'
                traits = owner.get('traits', [])
                if (isinstance(current[1].get('automation'), dict) and isinstance(traits, list)
                        and any(isinstance(trait, dict) and trait.get('id') == source
                                and trait.get('automationId') == source for trait in traits)):
                    ancestry_automation.add(source)
        require(len(actual) == len(set(actual)) and set(actual) == expected_owners[kind],
                f'metadata {kind} owner inventory mismatch; '
                f'missing={sorted(expected_owners[kind] - set(actual))!r}; '
                f'unexpected={sorted(set(actual) - expected_owners[kind])!r}')
    automation = mapping(metadata.get('automation'), 'metadata automation')
    sources = mapping(automation.get('sources'), 'automation sources')
    for source in sources:
        require(source in ancestry_automation
                or any(source == entry or source.startswith(entry + '/') for entry in entries),
                f'automation source has no current entry owner: {source!r}')

    def references(value):
        if isinstance(value, dict):
            if 'automationId' in value:
                identity = value['automationId']
                require(isinstance(identity, str) and identity in sources,
                        f'automationId has no published definition: {identity!r}')
            for child in value.values():
                references(child)
        elif isinstance(value, list):
            for child in value:
                references(child)

    references(sections)
    references(metadata)


def check_workbook_targets(sections, project_root):
    path = project_root / 'reference/spells/workbook/matches.yaml'
    require(path.is_file(), f'missing workbook comparison targets: {path}')
    document = mapping(yaml.safe_load(path.read_text(encoding='utf-8')), str(path))
    spells = {(entry['group'], entry['name']) for section in sections if section['key'] == 'spells'
              for entry in section['entries']}
    for comparison in sequence(document.get('matches'), str(path) + ' matches'):
        for target in sequence(comparison.get('targets'), str(path) + ' targets'):
            identity = (target.get('group'), target.get('name'))
            require(identity in spells,
                    f'{path}: row {comparison.get("row")}: target {identity!r} no longer resolves; '
                    'update the comparison target after renaming or removing its spell')


class PageAssets(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.resources, self.links, self.styles = [], [], []
        self.scripts, self.inline_scripts, self.stylesheets = [], [], []
        self.in_style = self.in_script = self.in_body = False
        self.has_body = self.body_text = False
        self.feed(source)

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == 'body':
            self.has_body = self.in_body = True
        if tag in {'script', 'img'} and attrs.get('src'):
            self.resources.append(attrs['src'])
        if tag == 'script':
            self.in_script = True
            if attrs.get('src'):
                self.scripts.append(attrs['src'])
        if tag == 'link' and set(attrs.get('rel', '').lower().split()) & {'stylesheet', 'icon'}:
            self.resources.append(attrs.get('href', ''))
            if 'stylesheet' in attrs.get('rel', '').lower().split():
                self.stylesheets.append(attrs.get('href', ''))
        if tag == 'a' and attrs.get('href'):
            self.links.append(attrs['href'])
        if attrs.get('style'):
            self.styles.append(attrs['style'])
        if tag == 'style':
            self.in_style = True

    def handle_endtag(self, tag):
        if tag == 'style':
            self.in_style = False
        if tag == 'script':
            self.in_script = False
        if tag == 'body':
            self.in_body = False

    def handle_data(self, data):
        if self.in_style:
            self.styles.append(data)
        elif self.in_script:
            self.inline_scripts.append(data)
        elif self.in_body and data.strip():
            self.body_text = True


def css_references(source):
    for match in re.finditer(r'url\(\s*(["\']?)(.*?)\1\s*\)', source, re.IGNORECASE):
        yield match.group(2).strip()
    for match in re.finditer(r'@import\s+(["\'])(.*?)\1', source, re.IGNORECASE):
        yield match.group(2)


def check_pages(output_dir, project_root, manifest, embedded):
    for page in ('index.html', 'character.html', 'patch-notes.html'):
        for prefix in ('', 'offline'):
            require((output_dir / prefix / page).is_file(), f'missing page {prefix}/{page}')
    pages = sorted(output_dir.rglob('*.html'))
    checked_styles = set()

    def resource(reference, path, portable):
        if reference.startswith('data:'):
            return
        require(not portable, f'{path}: portable page depends on external resource {reference}')
        target = local_file(output_dir, path.parent, reference)
        if target.suffix.lower() == '.css' and target not in checked_styles:
            checked_styles.add(target)
            for child in css_references(target.read_text(encoding='utf-8')):
                resource(child, target, False)

    for path in pages:
        portable = path.is_relative_to(output_dir / 'offline')
        canonical = path.parent in {output_dir, output_dir / 'offline'}
        assets = PageAssets(path.read_text(encoding='utf-8'))
        for reference in assets.resources:
            resource(reference, path, portable)
        for styles in assets.styles:
            for reference in css_references(styles):
                resource(reference, path, portable)
        for reference in assets.links:
            url = urlsplit(reference)
            if not url.scheme and not url.netloc and url.path:
                local_file(output_dir, path.parent, reference)
        if canonical and path.name in {'index.html', 'character.html', 'patch-notes.html'}:
            require(assets.has_body and assets.body_text, f'{path}: page has no readable body')
        if not canonical or path.name not in {'index.html', 'character.html'}:
            continue
        if portable:
            source = '\n'.join(assets.inline_scripts)
            for name, value in embedded:
                require(assignment(source, name, path) == value, f'{path}: mismatched portable {name}')
            continue
        configuration = local_file(output_dir, output_dir, manifest['configuration'])
        require(assets.scripts and local_file(output_dir, path.parent, assets.scripts[0]) == configuration,
                f'{path}: configuration bootstrap must load before its consumers')

        def logical_name(reference):
            filename = Path(urlsplit(reference).path).name
            return re.sub(r'\.[0-9a-f]{12}(?=\.[^.]+$)', '', filename)

        scripts = [logical_name(reference) for reference in assets.scripts]
        required = {'catalog-loader.js', 'app.js'} if path.name == 'index.html' else {
            'catalog-loader.js', 'character-state.js', 'character-rules.js', 'character-builder.js', 'character.js'}
        require(required <= set(scripts) and assets.stylesheets, f'{path}: missing page bootstrap or stylesheet')
        template_path = project_root / 'web' / path.name
        template = PageAssets(template_path.read_text(encoding='utf-8'))
        require(scripts == [logical_name(reference) for reference in template.scripts],
                f'{path}: page bootstrap scripts differ from its current source template')
        require([logical_name(reference) for reference in assets.stylesheets]
                == [logical_name(reference) for reference in template.stylesheets],
                f'{path}: page stylesheets differ from its current source template')
    return len(pages)


def check_site(output_dir, project_root=ROOT):
    """Raise ValueError for a broken publication, returning content-independent totals."""
    output_dir, project_root = Path(output_dir).resolve(), Path(project_root).resolve()
    manifest = mapping(read_json(output_dir / 'data/catalog-manifest.json'), 'catalog manifest')
    sections, keys = [], set()
    for summary in sequence(manifest.get('sections'), 'manifest sections'):
        mapping(summary, 'manifest section')
        section = mapping(read_json(local_file(output_dir, output_dir, summary.get('url'))), 'catalog section')
        key = section.get('key')
        require(isinstance(key, str) and key and key == summary.get('key') and key not in keys,
                f'duplicate or mismatched manifest section key: {key!r}')
        keys.add(key)
        entries = sequence(section.get('entries'), f'{key} entries')
        require(type(summary.get('count')) is int and len(entries) == summary['count'],
                f'{key}: manifest count {summary.get("count")} does not match {len(entries)} entries')
        for entry in entries:
            mapping(entry, f'{key} entry')
            require(isinstance(entry.get('name'), str) and entry['name'].strip()
                    and isinstance(entry.get('group'), str) and 'details' in entry,
                    f'{key}: malformed catalog entry {entry!r}')
        sections.append(section)
    metadata = mapping(read_json(local_file(output_dir, output_dir, manifest.get('builder'))), 'character metadata')
    configuration = mapping(read_json(local_file(output_dir, output_dir, manifest.get('definitions'))), 'rules definitions')
    config_path = local_file(output_dir, output_dir, manifest.get('configuration'))
    config_source = config_path.read_text(encoding='utf-8')
    for name, value in (('DND_CLIENT_VERSION', manifest.get('clientVersion')),
                        ('DND_RULES_CONFIG', configuration)):
        require(assignment(config_source, name, config_path) == value, f'{config_path}: mismatched {name}')
    check_owners(sections, metadata)
    check_inventory(sections, project_root)
    check_workbook_targets(sections, project_root)
    portable_path = output_dir / 'data/portable-catalog.js'
    portable = portable_path.read_text(encoding='utf-8')
    embedded = (('DND_CATALOG', sections), ('DND_CHARACTER_RULES', metadata),
                ('DND_RULES_CONFIG', configuration), ('DND_RULES_VERSION', manifest.get('version')),
                ('DND_CLIENT_VERSION', manifest.get('clientVersion')))
    for name, value in embedded:
        require(assignment(portable, name, portable_path) == value, f'{portable_path}: mismatched {name}')
    return {'sections': len(sections), 'entries': sum(len(section['entries']) for section in sections),
            'pages': check_pages(output_dir, project_root, manifest, embedded)}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-dir', type=Path, default=ROOT / 'site')
    arguments = parser.parse_args()
    try:
        counts = check_site(arguments.output_dir)
    except (OSError, ValueError, yaml.YAMLError) as error:
        parser.exit(1, f'Site validation failed: {error}\n')
    print('Validated built site: ' + ', '.join(f'{value} {key}' for key, value in counts.items()))
