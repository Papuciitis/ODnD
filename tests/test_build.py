"""Build contracts needed by both file URLs and GitHub Pages."""

from html.parser import HTMLParser
from pathlib import Path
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
        self.feed(html)

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == "script" and attrs.get("src"):
            self.external.append(attrs["src"])
        if tag == "link" and attrs.get("rel") == "stylesheet":
            self.external.append(attrs.get("href"))
        if tag == "a":
            self.links.append(attrs.get("href", ""))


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

    def test_patch_notes_are_generated_from_the_shared_history_and_linked_on_both_pages(self):
        notes = (self.output / "patch-notes.html").read_text(encoding="utf-8")
        self.assertIn("Character creation and spellcasting", notes)
        self.assertIn("Cast spell", notes)
        self.assertNotIn("PATCH_NOTES_CONTENT", notes)
        for page in ("index.html", "character.html"):
            self.assertIn("patch-notes.html", Assets((self.output / page).read_text(encoding="utf-8")).links)
        portable = (self.output / "offline/patch-notes.html").read_text(encoding="utf-8")
        self.assertEqual(Assets(portable).external, [])
        self.assertIn("Character creation and spellcasting", portable)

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
                version = re.search(r"globalThis\.DND_RULES_VERSION='(catalog-[a-f0-9]{12})'", html)
                self.assertIsNotNone(version, "Backups need the compiled rules fingerprint")
                versions.append(version.group(1))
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


if __name__ == "__main__":
    unittest.main()
