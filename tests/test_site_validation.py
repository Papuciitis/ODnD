"""Cheap publication checks use tiny built files, never the engine fixture archive."""
from copy import deepcopy
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import shutil

import yaml

try:
    from odnd import check_site as checker
except ImportError:
    checker = None


class SiteValidationTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.project = Path(temporary.name)
        self.output = self.project / 'site'
        self.output.mkdir()
        self.sections = [
            {'key': 'classes', 'title': 'Classes', 'entries': [
                {'entryId': 'class-lamp', 'name': 'Lamp keeper', 'group': 'Base class',
                 'source': 'rules.yaml', 'details': {'description': 'A test class.'}}]},
            {'key': 'races', 'title': 'Races', 'entries': [
                {'entryId': 'race-paper', 'name': 'Paper folk', 'group': '',
                 'source': 'rules.yaml', 'details': {'description': 'A test ancestry.'}}]},
            {'key': 'spells', 'title': 'Spells', 'entries': [
                {'entryId': 'spell-light', 'name': 'New light', 'group': 'Practice cantrips',
                 'source': 'rules.yaml', 'details': {'effect': 'A test light.',
                    'upgrades': 'Choose one upgrade at level 3.\n* Brighter light - More light.'}}]},
        ]
        self.metadata = {'classes': [{'entryId': 'class-lamp', 'name': 'Lamp keeper'}],
            'races': [{'entryId': 'race-paper', 'name': 'Paper folk'}], 'archetypes': [],
            'spellProgressions': [{'entryId': 'spell-light', 'name': 'New light'}],
            'automation': {'sources': {'class-lamp/feature/light': {'effects': []}}}}
        self.configuration = {'fixture': True}
        self.manifest = {'version': 'catalog-example', 'clientVersion': 'client-example',
            'sections': []}
        self.write_sources()
        self.write('reference/spells/workbook/matches.yaml', yaml.safe_dump({'matches': [
            {'row': 7, 'targets': [{'group': 'Practice cantrips', 'name': 'New light'}]}]}), project=True)
        self.write('assets/client.js', 'globalThis.example = true;')
        for name in ('catalog-loader', 'app', 'character-state', 'character-rules', 'character-builder', 'character'):
            self.write('assets/' + name + '.js', 'globalThis.example = true;')
        self.write('assets/styles.css', 'body { color: black; }')
        self.write('assets/logo.png', b'\x89PNG\r\n\x1a\nexample')
        normal = ('<html><head><link rel="stylesheet" href="assets/styles.css">'
                  '<link rel="icon" href="assets/logo.png"><script src="assets/rules-config.js"></script>'
                  '<script src="assets/client.js"></script>' + ''.join(
                      '<script src="assets/' + name + '.js"></script>' for name in
                      ('catalog-loader', 'app', 'character-state', 'character-rules', 'character-builder', 'character')) +
                  '</head><body><img src="assets/logo.png"><a href="character.html">Sheet</a></body></html>')
        portable = ('<html><head><style>body { color: black; }</style></head>'
                    '<body><img src="data:image/png;base64,ZXhhbXBsZQ==">'
                    '<a href="character.html">Sheet</a><script>globalThis.example = "<img src=ignored.png>";</script>'
                    '<!-- CATALOG --></body></html>')
        self.portable_template = portable
        for page in ('index.html', 'character.html', 'patch-notes.html'):
            self.write(page, normal)
            self.write('offline/' + page, portable)
            self.write('web/' + page, normal, project=True)
        self.write_outputs()

    def write(self, name, value, *, project=False):
        path = (self.project if project else self.output) / name
        path.parent.mkdir(parents=True, exist_ok=True)
        if isinstance(value, bytes):
            path.write_bytes(value)
        else:
            path.write_text(value, encoding='utf-8')

    def write_sources(self):
        documents = [{'section': section['key'], 'entries': [
            {'name': entry['name'], 'group': entry['group'], 'details': entry['details']}
            for entry in section['entries']]} for section in self.sections]
        self.write('data/rules.yaml', yaml.safe_dump(documents, sort_keys=False), project=True)

    def write_outputs(self):
        self.manifest['sections'] = []
        for section in self.sections:
            path = 'data/' + section['key'] + '.json'
            self.write(path, json.dumps(section))
            self.manifest['sections'].append({'key': section['key'], 'title': section['title'],
                'count': len(section['entries']), 'url': path})
        for name, value in (('builder', self.metadata), ('definitions', self.configuration)):
            self.manifest[name] = 'data/' + name + '.json'
            self.write(self.manifest[name], json.dumps(value))
        self.manifest['configuration'] = 'assets/rules-config.js'
        embedded = ('globalThis.DND_CLIENT_VERSION=' + json.dumps(self.manifest['clientVersion']) + ';\n'
                    'globalThis.DND_RULES_CONFIG ??= ' + json.dumps(self.configuration) + ';\n')
        self.write(self.manifest['configuration'], embedded)
        portable = (embedded +
            'globalThis.DND_CATALOG=' + json.dumps(self.sections) + ';\n' +
            'globalThis.DND_RULES_VERSION=' + json.dumps(self.manifest['version']) + ';\n' +
            'globalThis.DND_CHARACTER_RULES=' + json.dumps(self.metadata) + ';')
        self.write('data/portable-catalog.js', portable)
        for page in ('index.html', 'character.html'):
            self.write('offline/' + page, self.portable_template.replace('<!-- CATALOG -->', '<script>' + portable + '</script>'))
        self.write('data/catalog-manifest.json', json.dumps(self.manifest))

    def check(self):
        self.assertIsNotNone(checker, 'The built-site publication validator must exist')
        return checker.check_site(self.output, self.project)

    def test_valid_built_files_pass_without_fixed_live_counts(self):
        self.assertEqual(self.check(), {'sections': 3, 'entries': 3, 'pages': 6})
        extra = deepcopy(self.sections[0]['entries'][0])
        extra.update(entryId='class-extra', name='Another keeper')
        self.sections[0]['entries'].append(extra)
        self.metadata['classes'].append({'entryId': extra['entryId'], 'name': extra['name']})
        self.write_sources()
        self.write_outputs()
        self.assertEqual(self.check()['entries'], 4)

    def test_missing_normal_script_stylesheet_image_and_icon_fail(self):
        for asset in ('assets/client.js', 'assets/styles.css', 'assets/logo.png'):
            with self.subTest(asset=asset):
                path = self.output / asset
                content = path.read_bytes()
                path.unlink()
                with self.assertRaisesRegex(ValueError, 'missing.*' + Path(asset).name):
                    self.check()
                path.write_bytes(content)

    def test_portable_pages_reject_local_and_remote_embedded_resources(self):
        for tag in ('<script src="../assets/client.js"></script>',
                    '<link rel="stylesheet" href="https://example.test/styles.css">',
                    '<img src="../assets/logo.png">', '<link rel="icon" href="/icon.png">',
                    '<style>body { background: url(../assets/logo.png); }</style>'):
            with self.subTest(tag=tag):
                self.write('offline/index.html', tag)
                with self.assertRaisesRegex(ValueError, 'portable page depends on external resource'):
                    self.check()

    def test_root_relative_and_missing_css_assets_fail(self):
        self.write('index.html', '<img src="/assets/logo.png">')
        with self.assertRaisesRegex(ValueError, 'relative'):
            self.check()
        self.write('index.html', '<link rel="stylesheet" href="assets/styles.css">')
        self.write('assets/styles.css', 'body { background: url(missing.png); }')
        with self.assertRaisesRegex(ValueError, 'missing.*missing.png'):
            self.check()

    def test_manifest_count_must_match_generated_entries(self):
        self.manifest['sections'][0]['count'] = 99
        self.write('data/catalog-manifest.json', json.dumps(self.manifest))
        with self.assertRaisesRegex(ValueError, 'count'):
            self.check()

    def test_metadata_owners_must_resolve_to_their_current_collection_and_name(self):
        for change in ({'entryId': 'deleted'}, {'entryId': 'spell-light'}, {'name': 'Old keeper'}):
            with self.subTest(change=change):
                self.metadata['classes'][0] = {'entryId': 'class-lamp', 'name': 'Lamp keeper', **change}
                self.write_outputs()
                with self.assertRaisesRegex(ValueError, 'owner'):
                    self.check()

    def test_automation_source_must_belong_to_a_current_entry(self):
        self.metadata['automation']['sources']['deleted/feature/light'] = {'effects': []}
        self.write_outputs()
        with self.assertRaisesRegex(ValueError, 'automation.*deleted'):
            self.check()

    def test_workbook_comparison_target_must_follow_current_spell_rename(self):
        self.sections[2]['entries'][0]['name'] = 'Renamed light'
        self.metadata['spellProgressions'][0]['name'] = 'Renamed light'
        self.write_sources()
        self.write_outputs()
        with self.assertRaisesRegex(ValueError, 'matches.yaml.*New light'):
            self.check()

    def test_source_inventory_catches_an_entry_silently_dropped_from_output(self):
        self.sections[0]['entries'].append({'entryId': 'extra', 'name': 'Lost keeper',
            'group': 'Base class', 'source': 'rules.yaml', 'details': {}})
        self.write_sources()
        self.sections[0]['entries'].pop()
        with self.assertRaisesRegex(ValueError, 'inventory.*Lost keeper'):
            self.check()

    def test_portable_catalog_must_match_manifest_data(self):
        self.write('data/portable-catalog.js', 'globalThis.DND_CATALOG=[];')
        with self.assertRaisesRegex(ValueError, 'portable-catalog'):
            self.check()

    def test_blank_normal_and_portable_pages_are_not_publishable(self):
        for page in ('index.html', 'character.html', 'patch-notes.html',
                     'offline/index.html', 'offline/character.html', 'offline/patch-notes.html'):
            with self.subTest(page=page):
                path = self.output / page
                original = path.read_text(encoding='utf-8')
                self.write(page, '')
                with self.assertRaisesRegex(ValueError, 'page|bootstrap'):
                    self.check()
                self.write(page, original)

    def test_normal_main_pages_require_the_config_loader_and_runtime_bootstrap(self):
        path = self.output / 'index.html'
        original = path.read_text(encoding='utf-8')
        for asset in ('rules-config', 'catalog-loader', 'app'):
            with self.subTest(asset=asset):
                self.write('index.html', original.replace('<script src="assets/' + asset + '.js"></script>', ''))
                with self.assertRaisesRegex(ValueError, 'bootstrap|configuration'):
                    self.check()

    def test_portable_main_page_must_contain_its_own_current_catalog(self):
        self.write('offline/index.html', self.portable_template)
        with self.assertRaisesRegex(ValueError, 'offline.*DND_'):
            self.check()

    def test_all_current_character_and_spell_owners_must_reach_metadata(self):
        self.sections[0]['entries'].append({'entryId': 'path-lamp', 'name': 'Lamp path',
            'group': 'Lamp keeper archetypes', 'source': 'rules.yaml', 'details': {}})
        self.metadata['archetypes'].append({'entryId': 'path-lamp', 'name': 'Lamp path'})
        self.write_sources()
        complete = deepcopy(self.metadata)
        for kind in ('classes', 'archetypes', 'races', 'spellProgressions'):
            with self.subTest(kind=kind):
                self.metadata = deepcopy(complete)
                self.metadata[kind] = []
                self.write_outputs()
                with self.assertRaisesRegex(ValueError, kind + ' owner inventory'):
                    self.check()

    def test_referenced_automation_id_must_have_a_published_definition(self):
        self.metadata['classes'][0]['features'] = [{'automationId': 'missing-automation'}]
        self.write_outputs()
        with self.assertRaisesRegex(ValueError, 'automationId.*missing-automation'):
            self.check()

    def bind_ancestry_automation(self):
        entry = self.sections[1]['entries'][0]
        source = entry['entryId'] + ':automation'
        definition = {'effects': [{'add': {'speed': 5}}]}
        entry['automation'] = deepcopy(definition)
        self.metadata['races'][0]['traits'] = [{'id': source, 'automationId': source,
            'name': entry['name'], 'level': 1, 'details': '', 'choices': []}]
        self.metadata['automation']['sources'][source] = definition
        return source

    def test_owner_level_ancestry_automation_source_resolves_its_generated_trait(self):
        self.bind_ancestry_automation()
        checker.check_owners(self.sections, self.metadata)

    def test_ancestry_automation_suffix_requires_its_exact_declared_owner_binding(self):
        source = self.bind_ancestry_automation()
        sections, metadata = deepcopy(self.sections), deepcopy(self.metadata)
        for invalid in ('suffix', 'nested', 'missing-declaration', 'missing-binding', 'wrong-trait', 'wrong-owner'):
            with self.subTest(invalid=invalid):
                self.sections, self.metadata = deepcopy(sections), deepcopy(metadata)
                trait = self.metadata['races'][0]['traits'][0]
                if invalid in {'suffix', 'nested', 'wrong-owner'}:
                    replacement = {'suffix': source + '-extra', 'nested': source + '/choice',
                                   'wrong-owner': 'class-lamp:automation'}[invalid]
                    self.metadata['automation']['sources'][replacement] = self.metadata['automation']['sources'].pop(source)
                    trait['id'] = trait['automationId'] = replacement
                elif invalid == 'missing-declaration':
                    del self.sections[1]['entries'][0]['automation']
                elif invalid == 'missing-binding':
                    del trait['automationId']
                else:
                    trait['id'] = source + '-other'
                with self.assertRaisesRegex(ValueError, 'automation source has no current entry owner'):
                    checker.check_owners(self.sections, self.metadata)

    def test_spell_slot_scaling_is_not_a_permanent_progression_owner(self):
        entry = {'entryId': 'spell-scaling', 'name': 'Scaling light', 'group': 'Practice spells',
                 'source': 'rules.yaml', 'details': {'effect': 'A test light.'},
                 'spellUpgrades': {'meta': {'id': 'spell-scaling/upgrades', 'name': 'Upgrades'}, 'items': []}}
        self.sections[2]['entries'].append(entry)
        for unit, needs_profile in (('spell', False), ('character', True)):
            with self.subTest(unit=unit):
                description = f'At 3rd {unit} level, restore 1 extra health.'
                entry['details']['upgrades'] = description
                entry['spellUpgrades']['meta']['desc'] = description
                self.write_sources()
                self.write_outputs()
                if needs_profile:
                    with self.assertRaisesRegex(ValueError, 'spellProgressions owner inventory'):
                        self.check()
                else:
                    self.assertEqual(self.check()['entries'], 4)

    def test_nested_example_page_is_not_a_canonical_main_entrypoint(self):
        self.write('examples/character.html', '<html><body>A documented character example.</body></html>')
        self.assertEqual(self.check()['pages'], 7)

    def test_inventory_accepts_overrides_embedded_summons_and_resolved_reviews(self):
        self.sections[0]['entries'][0]['details']['summons'] = [{'monster': {'name': 'Small moth', 'hp': 3}}]
        self.write_sources()
        self.write('data/extra.yaml', yaml.safe_dump([
            {'section': 'monsters', 'entries': [{'name': 'Old moth', 'hp': 4}]},
            {'section': 'geomancy-review', 'entries': [{'name': 'Resolved moth'}, {'name': 'Open moth'}]},
        ]), project=True)
        self.write('reference/reviews/pending-review-feedback.json', json.dumps({
            'kind': 'vara.pending-review-feedback', 'version': 1, 'records': [
                {'source': 'extra.yaml', 'group': '', 'name': 'Resolved moth', 'decision': 'approved', 'notes': ''}]
        }), project=True)
        self.sections.extend([
            {'key': 'monsters', 'title': 'Monsters', 'entries': [
                {'entryId': 'small-moth', 'name': 'Small moth', 'group': '', 'source': 'rules.yaml', 'details': {}},
                {'entryId': 'renamed-moth', 'name': 'Renamed moth', 'group': '', 'source': 'extra.yaml',
                 'monster_target': {'name': 'Old moth', 'source': 'extra.yaml', 'group': ''}, 'details': {}}]},
            {'key': 'geomancy-review', 'title': 'Reviews', 'entries': [
                {'entryId': 'open-moth', 'name': 'Open moth', 'group': '', 'source': 'extra.yaml', 'details': {}},
                {'entryId': 'generated-review', 'name': 'Comparison card', 'group': '', 'source': 'generated',
                 'details': {'review_kind': 'spreadsheet-comparison'}}]},
        ])
        self.write_outputs()
        self.assertEqual(self.check()['entries'], 7)


class RealWriterValidationTests(unittest.TestCase):
    def test_real_builder_output_passes_the_publication_checker(self):
        from odnd import build as builder
        repository = Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory() as directory:
            project = Path(directory)
            (project / 'data').mkdir()
            shutil.copyfile(repository / 'data/rules-config.yaml', project / 'data/rules-config.yaml')
            configuration = yaml.safe_load((project / 'data/rules-config.yaml').read_text(encoding='utf-8'))
            tradition = configuration['magicTraditions'][0]
            spell_group = tradition['name'] + ' cantrips'
            shutil.copytree(repository / 'web', project / 'web')
            (project / 'PATCH_NOTES.md').write_text('# Tiny test history\n\n- Build proof.\n', encoding='utf-8')
            documents = [
                {'section': 'classes', 'entries': [{'name': 'Practice keeper', 'group': 'Base class',
                    'sections': [{'name': 'Archetype', 'rules': 'At 4th level, choose an archetype.'}]},
                    {'name': 'Practice path', 'group': 'Practice keeper archetypes',
                     'sections': [{'name': 'Path feature', 'rules': 'At 4th level, gain a feature.'}]}]},
                {'section': 'races', 'entries': [{'name': 'Paper folk', 'description': 'A test ancestry.'}]},
                {'section': 'spells', 'entries': [{'name': 'Lantern spark', 'group': tradition['id'], 'lvl': '0',
                    'types': ['evocation', 'cantrip'], 'casting': '1 action', 'components': 'verbal',
                    'range': 'Self', 'duration': 'Instantaneous', 'effect': 'A test light.'}]},
            ]
            (project / 'data/rules.yaml').write_text(yaml.safe_dump(documents, sort_keys=False), encoding='utf-8')
            aliases = project / 'reference/spells/workbook/matches.yaml'
            aliases.parent.mkdir(parents=True)
            aliases.write_text(yaml.safe_dump({'matches': [{'row': 1, 'targets': [
                {'group': spell_group, 'name': 'Lantern spark'}]}]}), encoding='utf-8')
            with patch.object(builder, 'ROOT', project):
                builder.build(project / 'site')
            counts = checker.check_site(project / 'site', project)
            self.assertEqual(counts['entries'], 4)
            self.assertGreaterEqual(counts['pages'], 6)
            from tests.test_build import BuildTests
            contract = BuildTests('test_portable_pages_are_self_contained_and_share_the_rules_fingerprint')
            contract.output = project / 'site'
            contract.test_portable_pages_are_self_contained_and_share_the_rules_fingerprint()


if __name__ == '__main__':
    unittest.main()
