# ODnD addresses and legacy links

The main repository is [Papuciitis/ODnD](https://github.com/Papuciitis/ODnD). The hosted compendium is [ODnD](https://papuciitis.github.io/ODnD/), with the character sheet at [character.html](https://papuciitis.github.io/ODnD/character.html). Pushes to main run the existing test/build/deploy workflow.

GitHub redirects the former repository address to the renamed repository. Keep the old repository name unused so that redirect continues to work. Local clones should use `https://github.com/Papuciitis/ODnD.git` as their remote.

GitHub Pages project addresses do not follow repository renames automatically. A small account-site repository, [Papuciitis.github.io](https://github.com/Papuciitis/Papuciitis.github.io), preserves the old `/Varis-DND-thing/` website route and sends it to the new ODnD main page. Its explicit old home/character/review pages and fallback page use ordinary links, meta refresh and script navigation. The main compendium's pages and offline copies stay in the main repository.

Regenerate that redirect repository's files with `python scripts/build_legacy_redirects.py <output-folder>`, review the generated files, then commit them to its main branch. That command prepares files only; it performs no GitHub changes.

The hosted origin remains `papuciitis.github.io`. Existing character storage keys and exported backup formats retain their values, so the branding/address change does not create a separate character store or invalidate exported backups. Visible names, titles and default download filenames now use ODnD.
