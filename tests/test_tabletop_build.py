"""The experiment must not publish backend files or alter main navigation."""
from pathlib import Path
import json
import tempfile
import unittest
from build import build


class TabletopBuildTests(unittest.TestCase):
    def test_prototype_is_a_separate_deployable_page_with_only_browser_sources(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder)
            build(output)
            self.assertTrue((output / "tabletop/index.html").is_file())
            self.assertTrue((output / "tabletop/app.mjs").is_file())
            self.assertTrue((output / "tabletop/watchtower.svg").is_file())
            manifest = json.loads((output / "data/catalog-manifest.json").read_text(encoding="utf-8"))
            helpers = manifest["tabletopHelpers"]
            self.assertEqual(helpers[0], manifest["configuration"])
            for name in helpers:
                self.assertTrue((output / name).is_file(), name)
            for stem in ("rule-identities", "character-state", "character-conditions", "character-selections",
                         "character-training", "character-automation", "character-rules", "character-actions", "monster-editor"):
                self.assertTrue(any(Path(name).name.startswith(stem + ".") for name in helpers), stem)
            self.assertFalse((output / "tabletop/server").exists())
            self.assertFalse((output / "tabletop/wrangler.jsonc").exists())
            for name in ("index.html", "character.html"):
                self.assertNotIn('href="tabletop', (output / name).read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
