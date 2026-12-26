"""Build contracts needed by both file URLs and GitHub Pages."""

from html.parser import HTMLParser
from pathlib import Path
import base64
import json
import re
import tempfile
import unittest
from unittest.mock import patch

from odnd import build as builder
from odnd.build import build


class Assets(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.external = []
        self.links = []
        self.images = []
        self.icons = []
        self.headings = []
        self._heading = None
        self.list_items = []
        self._list_item = None
        self.feed(html)

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == 'h2':
            self._heading = []
        if tag == 'li':
            self._list_item = []
        if tag == "script" and attrs.get("src"):
            self.external.append(attrs["src"])
        if tag == "link" and attrs.get("rel") == "stylesheet":
            self.external.append(attrs.get("href"))
        if tag == "img" and attrs.get("src"):
            self.images.append(attrs["src"])
            if not attrs["src"].startswith('data:'):
                self.external.append(attrs["src"])
        if tag == "link" and attrs.get("rel") == "icon":
            self.icons.append(attrs.get("href"))
            if not attrs.get("href", '').startswith('data:'):
                self.external.append(attrs.get("href"))
        if tag == "a":
            self.links.append(attrs.get("href", ""))

    def handle_data(self, text):
        if self._heading is not None:
            self._heading.append(text)
        if self._list_item is not None:
            self._list_item.append(text)

    def handle_endtag(self, tag):
        if tag == 'h2' and self._heading is not None:
            self.headings.append(''.join(self._heading))
            self._heading = None
        if tag == 'li' and self._list_item is not None:
            self.list_items.append(''.join(self._list_item))
            self._list_item = None


class ImageAssetTests(unittest.TestCase):
    def test_hashed_file_publishes_binary_bytes_without_decoding_them(self):
        payload = b'\x89PNG\r\n\x1a\n\xff\x00'
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory)
            try:
                relative = builder.hashed_file(output, 'assets', 'fixture', 'png', payload)
            except (AttributeError, TypeError, UnicodeDecodeError) as error:
                self.fail(f'Binary assets must be published without a text conversion: {error}')
            self.assertRegex(relative, r'^assets/fixture\.[a-f0-9]{12}\.png$')
            self.assertEqual((output / relative).read_bytes(), payload)
            self.assertEqual(relative, builder.hashed_file(output, 'assets', 'fixture', 'png', payload))
            changed = builder.hashed_file(output, 'assets', 'fixture', 'png', payload + b'changed')
            self.assertNotEqual(relative, changed, 'Changed image bytes need a different published URL')
            self.assertEqual((output / changed).read_bytes(), payload + b'changed')

    def test_deployed_image_references_publish_relative_binary_files(self):
        rewrite = getattr(builder, 'image_assets', None)
        self.assertTrue(callable(rewrite), 'The build needs a shared local PNG publication/embedding helper')
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            web, output = root / 'web', root / 'repository-prefix'
            (web / 'branding').mkdir(parents=True)
            logo, icon = b'\x89PNG\r\n\x1a\nlogo\xff', b'\x89PNG\r\n\x1a\nicon\x00'
            (web / 'branding/logo.png').write_bytes(logo)
            (web / 'branding/icon.png').write_bytes(icon)
            template = ('<link href="./branding/icon.png" type="image/png" rel="icon">'
                        "<img alt='' src='branding/logo.png'><img src='branding/logo.png'>"
                        '<img src="https://example.test/remote.png">'
                        '<a href="branding/logo.png">Download</a>')
            html = rewrite(template, web, output)
            parsed = Assets(html)
            self.assertEqual(parsed.images[0], parsed.images[1], 'Repeated images share one published asset')
            for url, content in ((parsed.images[0], logo), (parsed.icons[0], icon)):
                self.assertRegex(url, r'^assets/(?:logo|icon)\.[a-f0-9]{12}\.png$')
                self.assertEqual((output / url).read_bytes(), content)
            self.assertEqual(parsed.images[2], 'https://example.test/remote.png')
            self.assertEqual(parsed.links, ['branding/logo.png'], 'Navigation/download links are not image embeds')
            self.assertEqual(len(list((output / 'assets').iterdir())), 2)

    def test_portable_page_embeds_its_image_and_favicon_bytes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            web = root / 'web'
            (web / 'branding').mkdir(parents=True)
            logo, icon = b'\x89PNG\r\n\x1a\nlogo\xff', b'\x89PNG\r\n\x1a\nicon\x00'
            (web / 'branding/logo.png').write_bytes(logo)
            (web / 'branding/icon.png').write_bytes(icon)
            (web / 'styles.css').write_text('body { color: black; }', encoding='utf-8')
            script = 'globalThis.fixtureLoader = \'<img src="script-only.png">\';'
            (web / 'catalog-loader.js').write_text(script, encoding='utf-8')
            (web / 'page.html').write_text(
                '<html><head><link rel="stylesheet" href="styles.css">'
                '<link rel="icon" href="branding/icon.png">'
                '<script defer src="catalog-loader.js"></script></head>'
                '<body><img src="branding/logo.png" alt="" aria-hidden="true"></body></html>', encoding='utf-8')
            try:
                with patch.object(builder, 'ROOT', root):
                    html = builder.render_page('page.html', 'styles.css', (), '<script>fixtureCatalog = true;</script>')
            except FileNotFoundError as error:
                self.fail(f'Embedding page images must not reinterpret inline JavaScript strings: {error}')
            parsed = Assets(html)
            self.assertEqual(parsed.external, [], 'Portable output must not need image or favicon files')
            for uri, content in ((parsed.images[0], logo), (parsed.icons[0], icon)):
                self.assertTrue(uri.startswith('data:image/png;base64,'))
                self.assertEqual(base64.b64decode(uri.split(',', 1)[1]), content)
            self.assertIn(script, html, 'The image pipeline must preserve existing JavaScript source')
            self.assertIn('fixtureCatalog', html)
            self.assertIn('body { color: black; }', html)

    def test_client_version_changes_when_nested_image_bytes_change_at_the_same_path(self):
        with tempfile.TemporaryDirectory() as directory:
            web = Path(directory)
            (web / 'branding').mkdir()
            (web / 'index.html').write_text('<img src="branding/logo.png">', encoding='utf-8')
            image = web / 'branding/logo.png'
            image.write_bytes(b'first image\xff')
            first = builder.browser_version(web)
            (web / 'branding/notes.md').write_text('Editor note', encoding='utf-8')
            self.assertEqual(first, builder.browser_version(web))
            image.write_bytes(b'changed image\x00')
            self.assertNotEqual(first, builder.browser_version(web), 'Unchanged image names cannot preserve a stale client version')

    def test_image_rewriting_uses_real_attributes_instead_of_data_attributes(self):
        with tempfile.TemporaryDirectory() as directory:
            web = Path(directory)
            (web / 'logo.png').write_bytes(b'actual image')
            template = '<img data-src="missing.png" src="logo.png"><link data-rel="icon" rel="preload" href="missing.png">'
            try:
                html = builder.image_assets(template, web)
            except FileNotFoundError as error:
                self.fail(f'Only the actual image source may be loaded: {error}')
            self.assertEqual(Assets(html).images, ['data:image/png;base64,YWN0dWFsIGltYWdl'])
            self.assertIn('data-src="missing.png"', html)
            self.assertIn('rel="preload" href="missing.png"', html)


class BuildTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.output = Path(cls.temp.name) / "repository-prefix"
        build(cls.output)

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def test_character_sheet_is_in_the_deployable_build(self):
        self.assertTrue((self.output / "character.html").is_file(),
                        "The build must include the character sheet, not just the compendium")

    def test_entity_builder_includes_its_library_and_styles_in_both_reader_outputs(self):
        normal = Assets((self.output / 'index.html').read_text(encoding='utf-8')).external
        def asset(name):
            matches = [item for item in normal if item.startswith('assets/' + name + '.') and item.endswith('.js')]
            self.assertEqual(len(matches), 1, name)
            return matches[0]
        self.assertLess(normal.index(asset('monster-views')), normal.index(asset('entity-library')))
        self.assertLess(normal.index(asset('entity-library')), normal.index(asset('entity-builder')))
        self.assertLess(normal.index(asset('entity-builder')), normal.index(asset('app')))
        self.assertTrue(any(item.startswith('assets/entity-builder.') and item.endswith('.css') for item in normal))
        portable = (self.output / 'offline/index.html').read_text(encoding='utf-8')
        for name in ('entity-library.js', 'entity-builder.js', 'entity-builder.css'):
            source = (Path(__file__).resolve().parents[1] / 'web' / name).read_text(encoding='utf-8')
            self.assertTrue(source in portable, name)

    def test_patch_notes_are_generated_from_the_shared_history_and_linked_on_both_pages(self):
        notes = (self.output / "patch-notes.html").read_text(encoding="utf-8")
        history = (builder.ROOT / 'PATCH_NOTES.md').read_text(encoding='utf-8').splitlines()
        headings = [line[3:] for line in history if line.startswith('## ')]
        bullets = [line[2:] for line in history if line.startswith('- ')]
        self.assertTrue(headings, 'The shared history must contain release headings')
        self.assertNotIn("PATCH_NOTES_CONTENT", notes)
        for page in ("index.html", "character.html"):
            self.assertIn("patch-notes.html", Assets((self.output / page).read_text(encoding="utf-8")).links)
        portable = (self.output / "offline/patch-notes.html").read_text(encoding="utf-8")
        self.assertEqual(Assets(portable).external, [])
        self.assertEqual(Assets(notes).headings, headings)
        self.assertEqual(Assets(portable).headings, headings)
        self.assertEqual(Assets(notes).list_items, bullets)
        self.assertEqual(Assets(portable).list_items, bullets)

    def test_retired_elven_pages_redirect_to_the_one_pending_reviews_page(self):
        target = 'index.html#section=geomancy-review'
        for name in ('elven-ability-review.html', 'elven-ability-reference.html'):
            for prefix in ('', 'offline'):
                with self.subTest(page=name, prefix=prefix):
                    html = (self.output / prefix / name).read_text(encoding='utf-8')
                    self.assertEqual(Assets(html).links, [target])
                    self.assertEqual(Assets(html).external, [])
                    self.assertIn(f'content="0; url={target}"', html)
                    self.assertIn(f'location.replace("{target}")', html)
                    self.assertNotIn('kind=abilities', html)
                    self.assertNotIn('review-ability', html)
                    self.assertNotIn('Nullify', html)

    def test_normal_pages_use_small_relative_assets_and_no_embedded_rules(self):
        manifest = json.loads((self.output / 'data/catalog-manifest.json').read_text(encoding='utf-8'))
        for page in ("index.html", "character.html"):
            html = (self.output / page).read_text(encoding="utf-8")
            self.assertLess(len(html.encode("utf-8")), 18000)
            self.assertNotIn("globalThis.DND_CATALOG=", html)
            self.assertNotIn("globalThis.DND_CHARACTER_RULES=", html)
            assets = Assets(html).external
            self.assertEqual(next(asset for asset in assets if asset.endswith('.js')), manifest['configuration'],
                             'Shared definitions must load before every browser consumer')
            self.assertGreater(len(assets), 2)
            for asset in assets:
                self.assertFalse(asset.startswith(("/", "http")))
                self.assertTrue((self.output / asset).is_file(), asset)

    def test_manifest_sections_are_separate_and_builder_metadata_is_not_a_section(self):
        manifest = json.loads((self.output / "data/catalog-manifest.json").read_text(encoding="utf-8"))
        self.assertRegex(manifest["version"], r"^catalog-[a-f0-9]{12}$")
        self.assertRegex(manifest["clientVersion"], r"^client-[a-f0-9]{12}$")
        from odnd.catalog.rules_configuration import load_configuration
        self.assertEqual(json.loads((self.output / manifest['definitions']).read_text(encoding='utf-8')), load_configuration())
        self.assertIn('rules-config.', manifest['configuration'])
        self.assertIn('globalThis.DND_CLIENT_VERSION=' + json.dumps(manifest['clientVersion']), (self.output / manifest['configuration']).read_text(encoding='utf-8'))
        self.assertLess((self.output / "data/catalog-manifest.json").stat().st_size, 5000)
        self.assertIn("monsters", [s["key"] for s in manifest["sections"]])
        for summary in manifest["sections"]:
            section = json.loads((self.output / summary["url"]).read_text(encoding="utf-8"))
            self.assertEqual(section["key"], summary["key"])
            self.assertEqual(len(section["entries"]), summary["count"])
        builder = json.loads((self.output / manifest["builder"]).read_text(encoding="utf-8"))
        class_summary = next(section for section in manifest['sections'] if section['key'] == 'classes')
        current_classes = json.loads((self.output / class_summary['url']).read_text(encoding='utf-8'))
        self.assertEqual({owner['entryId'] for owner in builder['classes']},
                         {entry['entryId'] for entry in current_classes['entries']
                          if entry['group'].strip().casefold() == 'base class'})
        portable = (self.output / "data/portable-catalog.js").read_text(encoding="utf-8")
        self.assertIn("globalThis.DND_CATALOG=", portable)
        self.assertNotIn("<script>", portable)

    def test_browser_only_changes_update_the_catalog_fingerprint_without_changing_rules_payloads(self):
        original = json.loads((self.output / 'data/catalog-manifest.json').read_text(encoding='utf-8'))
        output = self.output / 'changed-client'
        with patch('odnd.build.browser_version', return_value='client-changed'):
            build(output)
        changed = json.loads((output / 'data/catalog-manifest.json').read_text(encoding='utf-8'))
        self.assertNotEqual(original['version'], changed['version'])
        self.assertEqual(changed['clientVersion'], 'client-changed')
        self.assertEqual(original['builder'], changed['builder'])
        self.assertEqual(original['sections'], changed['sections'])

    def test_client_fingerprint_follows_browser_sources_and_ignores_non_runtime_notes(self):
        with tempfile.TemporaryDirectory() as directory:
            web = Path(directory)
            script = web / 'catalog-loader.js'
            script.write_text('old browser code', encoding='utf-8')
            old = builder.browser_version(web)
            (web / 'notes.md').write_text('editorial note', encoding='utf-8')
            self.assertEqual(old, builder.browser_version(web))
            script.write_text('new browser code', encoding='utf-8')
            self.assertNotEqual(old, builder.browser_version(web))
            config = {'skills': {'Nature': 'int'}}
            before = builder.browser_version(web, config)
            config['skills']['Nature'] = 'wis'
            self.assertNotEqual(before, builder.browser_version(web, config), 'configuration changes require the same reload boundary as browser code')

    def test_portable_pages_are_self_contained_and_share_the_rules_fingerprint(self):
        versions = []
        for page in ("index.html", "character.html"):
            with self.subTest(page=page):
                path = self.output / "offline" / page
                self.assertTrue(path.is_file(), f"Missing {page}")
                html = path.read_text(encoding="utf-8")
                self.assertEqual(Assets(html).external, [], "Opening from disk must not require external scripts or CSS")
                self.assertIn("globalThis.DND_CATALOG=", html)
                self.assertLess(html.index('globalThis.DND_RULES_CONFIG ??='), html.index('const values = freeze(globalThis.DND_RULES_CONFIG)'))
                self.assertLess(html.index('const values = freeze(globalThis.DND_RULES_CONFIG)'), html.index('globalThis.RulesConfig.magicClasses'))
                version = re.search(r'''globalThis\.DND_RULES_VERSION=(["'])(catalog-[a-f0-9]{12})\1''', html)
                self.assertIsNotNone(version, "Backups need the compiled rules fingerprint")
                versions.append(version.group(2))
        self.assertEqual(len(set(versions)), 1)
        manifest = json.loads((self.output / "data/catalog-manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(versions[0], manifest["version"])

    def test_page_navigation_works_under_a_repository_prefix(self):
        index = Assets((self.output / "index.html").read_text(encoding="utf-8"))
        self.assertIn("character.html", index.links)
        sheet = self.output / "character.html"
        self.assertTrue(sheet.is_file(), "Missing sheet navigation target")
        self.assertIn("index.html", Assets(sheet.read_text(encoding="utf-8")).links)
        self.assertTrue((self.output / ".nojekyll").exists())

    def test_context_resolver_precedes_sheet_in_modular_and_portable_entry_points(self):
        html = (self.output / 'character.html').read_text(encoding='utf-8')
        assets = Assets(html).external
        checks = next(index for index, asset in enumerate(assets) if 'character-checks.' in asset)
        actions = next(index for index, asset in enumerate(assets) if 'character-actions.' in asset)
        sheet = next(index for index, asset in enumerate(assets) if re.search(r'/character\.[a-f0-9]+\.js$', asset))
        self.assertLess(checks, actions)
        self.assertLess(actions, sheet)
        portable = (self.output / 'offline/character.html').read_text(encoding='utf-8')
        self.assertLess(portable.index('globalThis.CharacterChecks='), portable.index('globalThis.CharacterActions='))
        self.assertLess(portable.index('globalThis.CharacterActions='), portable.index('const ActionRules = globalThis.CharacterActions;'))

    def test_shared_selections_and_training_precede_their_consumers(self):
        html = (self.output / 'character.html').read_text(encoding='utf-8')
        assets = Assets(html).external
        for module in ('character-selections', 'character-training'):
            source = next(index for index, asset in enumerate(assets) if module + '.' in asset)
            consumer = next(index for index, asset in enumerate(assets) if 'character-automation.' in asset)
            self.assertLess(source, consumer)
        portable = (self.output / 'offline/character.html').read_text(encoding='utf-8')
        self.assertLess(portable.index('globalThis.CharacterSelections='), portable.index('globalThis.CharacterAutomation='))
        self.assertLess(portable.index('globalThis.CharacterTraining='), portable.index('globalThis.CharacterFeats='))

    def test_typed_spatial_projection_loads_after_shared_source_gates_in_both_entry_points(self):
        assets = Assets((self.output / 'character.html').read_text(encoding='utf-8')).external
        modules = ['character-checks.', 'character-vision.', 'character-actions.']
        positions = [next((index for index, asset in enumerate(assets) if module in asset), -1) for module in modules]
        self.assertTrue(all(index >= 0 for index in positions), 'The deployable sheet must load its typed source projection')
        self.assertEqual(positions, sorted(positions))
        portable = (self.output / 'offline/character.html').read_text(encoding='utf-8')
        positions = [portable.find('globalThis.' + name + '=') for name in ('CharacterChecks', 'CharacterVision', 'CharacterActions')]
        self.assertTrue(all(index >= 0 for index in positions), 'The portable sheet must include its typed source projection')
        self.assertEqual(positions, sorted(positions))

    def test_ability_score_workspace_precedes_state_and_builder_in_both_outputs(self):
        html = (self.output / 'character.html').read_text(encoding='utf-8')
        assets = Assets(html).external
        generation = next(index for index, asset in enumerate(assets) if 'character-ability-scores.' in asset)
        for module in ('character-state.', 'character-builder.'):
            self.assertLess(generation, next(index for index, asset in enumerate(assets) if module in asset))
        portable = (self.output / 'offline/character.html').read_text(encoding='utf-8')
        generation = portable.index('globalThis.CharacterAbilityScores')
        self.assertLess(generation, portable.index('globalThis.CharacterState ='))
        self.assertLess(generation, portable.index('globalThis.CharacterBuilder ='))


if __name__ == "__main__":
    unittest.main()
