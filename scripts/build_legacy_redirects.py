"""Build the small account Pages site that preserves the previous project URLs."""
from pathlib import Path
import argparse


TARGET = 'https://papuciitis.github.io/ODnD/'
DOCUMENT = f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="refresh" content="0; url={TARGET}">
  <link rel="canonical" href="{TARGET}">
  <title>ODnD has moved</title>
  <script>location.replace("{TARGET}");</script>
</head>
<body><p>ODnD has moved. <a href="{TARGET}">Open the ODnD main page</a>.</p></body>
</html>
'''


def build(output):
    output = Path(output)
    pages = ['index.html', 'character.html', 'patch-notes.html', 'elven-ability-review.html', 'elven-ability-reference.html']
    for relative in ['index.html', '404.html', *['Varis-DND-thing/' + page for page in pages],
                     *['Varis-DND-thing/offline/' + page for page in pages]]:
        path = output / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(DOCUMENT, encoding='utf-8', newline='')
    (output / '.nojekyll').write_text('', encoding='utf-8')
    (output / 'README.md').write_text(
        '# ODnD legacy website redirects\n\n'
        'This small GitHub Pages site preserves the old Varis-DND-thing website paths. '
        'All routes lead to https://papuciitis.github.io/ODnD/.\n\n'
        'The main repository is https://github.com/Papuciitis/ODnD. '
        'Regenerate these files with its scripts/build_legacy_redirects.py.\n', encoding='utf-8', newline='')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    build(parser.parse_args().output)
