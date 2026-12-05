"""Old public routes lead to the ODnD main page without depending on scripts."""
from html.parser import HTMLParser
from pathlib import Path
from tempfile import TemporaryDirectory
import importlib.util
import unittest


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refresh = []
        self.links = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == 'meta' and values.get('http-equiv') == 'refresh':
            self.refresh.append(values.get('content'))
        if tag == 'a':
            self.links.append(values.get('href'))


class LegacyPagesRedirectTests(unittest.TestCase):
    def test_old_home_character_and_unknown_routes_have_the_same_safe_destination(self):
        path = Path(__file__).resolve().parents[1] / 'scripts/build_legacy_redirects.py'
        spec = importlib.util.spec_from_file_location('legacy_redirects', path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        with TemporaryDirectory() as folder:
            output = Path(folder)
            module.build(output)
            for relative in ['index.html', '404.html', 'Varis-DND-thing/index.html', 'Varis-DND-thing/character.html']:
                parser = Links()
                parser.feed((output / relative).read_text(encoding='utf-8'))
                self.assertEqual(parser.refresh, ['0; url=https://papuciitis.github.io/ODnD/'])
                self.assertIn('https://papuciitis.github.io/ODnD/', parser.links)
            self.assertTrue((output / '.nojekyll').is_file())


if __name__ == '__main__':
    unittest.main()
