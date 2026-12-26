"""The experiment must not publish backend files or alter main navigation."""
from pathlib import Path
import json
import re
import tempfile
import unittest
from odnd.build import build


class TabletopBuildTests(unittest.TestCase):
    def test_prototype_is_a_separate_deployable_page_with_only_browser_sources(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder)
            build(output)
            self.assertTrue((output / "tabletop/index.html").is_file())
            self.assertTrue((output / "tabletop/app.mjs").is_file())
            for name in ("spatial-geometry.mjs", "route-preview.mjs", "spatial-sources.mjs", "spatial-visibility.mjs",
                         "light-tools.mjs", "vision-layer.mjs", "exploration.mjs", "wall-tools.mjs", "map-lights.mjs", "route-planner.mjs",
                         "map-book.mjs", "room-trace.mjs", "room-trace-worker.mjs", "wall-drawing.mjs", "wall-studio.mjs",
                         "wall-studio.css", "watchfire.svg", "field-guide.css", "artwork.mjs", "bestiary.mjs", "compendium.mjs"):
                self.assertEqual((output / "tabletop" / name).read_bytes(),
                                 (Path(__file__).resolve().parents[1] / "tabletop/web" / name).read_bytes(),
                                 "Map tools must be published from the canonical browser sources")
            tabletop = (output / "tabletop/index.html").read_text(encoding="utf-8")
            self.assertNotIn('__TABLETOP_POPUP_DISMISSAL__', tabletop)
            head = tabletop.split('</head>', 1)[0]
            popup = re.findall(r'<script\s+src="(\.\./assets/popup-dismissal\.[a-f0-9]{12}\.js)"></script>', head)
            self.assertEqual(len(popup), 1, 'Load the shared helper once as a classic startup script')
            self.assertEqual(len(re.findall(r'\bsrc="[^"]*popup-dismissal\.', tabletop)), 1)
            self.assertLess(head.index(popup[0]), head.index('src="app.mjs"'))
            self.assertEqual((output / 'tabletop' / popup[0]).read_bytes(),
                             (Path(__file__).resolve().parents[1] / 'web/popup-dismissal.js').read_bytes())
            fonts = (output / "tabletop/fonts.css").read_text(encoding="utf-8")
            website_styles = (Path(__file__).resolve().parents[1] / 'web/styles.css').read_text(encoding='utf-8')
            faces = re.findall(r'@font-face\s*\{[^}]*\}', website_styles)
            self.assertTrue(faces, 'The canonical website must bundle its fonts')
            for face in faces:
                self.assertIn(face, fonts)
            foundation = re.search(r'(?m)^:root\s*\{[^}]*\}', website_styles)
            self.assertIsNotNone(foundation)
            self.assertIn(foundation.group(0), fonts)
            self.assertIn('SIL OPEN FONT LICENSE', fonts)
            self.assertNotIn('@import', fonts)
            self.assertNotIn('.monster-card', fonts)
            for name in ("odnd-logo.png", "odnd-icon.png"):
                self.assertEqual((output / "tabletop/branding" / name).read_bytes(),
                                 (Path(__file__).resolve().parents[1] / "web/branding" / name).read_bytes())
            manifest = json.loads((output / "data/catalog-manifest.json").read_text(encoding="utf-8"))
            helpers = manifest["tabletopHelpers"]
            entities = manifest["tabletopEntities"]
            self.assertNotIn(entities, helpers, "Only the GM field guide needs the local entity library")
            self.assertIn(entities, (output / "index.html").read_text(encoding="utf-8"))
            self.assertEqual((output / entities).read_bytes(),
                             (Path(__file__).resolve().parents[1] / "web/entity-library.js").read_bytes())
            classifier = manifest["tabletopMonsterViews"]
            self.assertNotIn(classifier, helpers, "Only the GM guide needs creature classification")
            self.assertEqual((output / classifier).read_bytes(),
                             (Path(__file__).resolve().parents[1] / "web/monster-views.js").read_bytes())
            self.assertEqual(helpers[0], manifest["configuration"])
            self.assertFalse(any(Path(name).name.startswith("popup-dismissal.") for name in helpers),
                             'The startup helper must not be loaded again with the rules catalog')
            for stem in ("character-builder", "character-drafts", "character"):
                self.assertFalse(any(Path(name).name.startswith(stem + ".") for name in helpers),
                                 f"Tabletop references must not load the {stem} page UI")
            character = (output / "character.html").read_text(encoding="utf-8")
            self.assertIn("character-drafts.", character)
            self.assertLess(character.index("character-drafts."), character.index('src="assets/character.'))
            for name in helpers:
                self.assertTrue((output / name).is_file(), name)
            for stem in ("rule-identities", "character-ability-scores", "character-state", "character-conditions", "character-selections",
                         "character-training", "character-automation", "character-rules", "character-checks", "character-vision", "character-actions", "monster-editor"):
                self.assertTrue(any(Path(name).name.startswith(stem + ".") for name in helpers), stem)
            helper_names = [Path(name).name.split(".", 1)[0] for name in helpers]
            self.assertLess(helper_names.index("character-ability-scores"), helper_names.index("character-state"),
                            "Current score-generation records require their normalizer before character state loads")
            self.assertLess(helper_names.index("character-checks"), helper_names.index("character-vision"),
                            "Vision consumes canonical sheet checks before source projection")
            for dependency in ("character-equipment", "character-casting"):
                self.assertLess(helper_names.index(dependency), helper_names.index("character-automation"),
                                "Automation requires defensive training and spell metadata helpers at startup")
            self.assertFalse((output / "tabletop/server").exists())
            self.assertFalse((output / "tabletop/wrangler.jsonc").exists())
            for name in ("index.html", "character.html"):
                self.assertNotIn('href="tabletop', (output / name).read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
