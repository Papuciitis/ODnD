"""Build a modular website and explicit portable copies from the same YAML."""

import argparse
import base64
import hashlib
from html import escape, unescape
import json
import os
from pathlib import Path
import re
import shutil
import tempfile
from urllib.parse import urlsplit

from odnd.catalog.compiler import compile_data
from odnd.character.character_rules import compile_character_rules
from odnd.check_site import check_site
from odnd.monsters.monster_source_data import attach_monster_source_records
from odnd.paths import ROOT
from odnd.publication import safe_output_root, staged_publication
from odnd.reviews.creature_review_pages import DOCUMENTS, pending_review_redirect


def inline_asset(template, pattern, replacement, asset, page):
    """Fail early if the template and build no longer agree about an asset."""
    if len(re.findall(pattern, template, flags=re.IGNORECASE)) != 1:
        raise ValueError(f"Expected exactly one reference to {asset} in web/{page}")
    return re.sub(pattern, lambda _: replacement, template, count=1, flags=re.IGNORECASE)


def image_assets(template, web, output_dir=None):
    """Publish local PNG image/icon references, or embed them for portable HTML."""
    def replace_tag(match):
        tag = match.group(0)
        if re.match(r'<link\b', tag, re.IGNORECASE):
            rel = re.search(r'\srel\s*=\s*(["\'])(.*?)\1', tag, re.IGNORECASE)
            if not rel or 'icon' not in rel.group(2).casefold().split():
                return tag
            attribute = 'href'
        else:
            attribute = 'src'
        source = re.search(rf'\s{attribute}\s*=\s*(["\'])(.*?)\1', tag, re.IGNORECASE)
        if not source:
            return tag
        reference = unescape(source.group(2))
        url = urlsplit(reference)
        if url.scheme or url.netloc or reference.startswith('/') or url.query or url.fragment:
            return tag
        asset = Path(reference)
        if asset.suffix.casefold() != '.png':
            return tag
        path = (web / asset).resolve()
        if not path.is_relative_to(web.resolve()):
            raise ValueError(f'Image reference must stay inside web/: {reference}')
        content = path.read_bytes()
        if output_dir is None:
            replacement = 'data:image/png;base64,' + base64.b64encode(content).decode('ascii')
        else:
            replacement = hashed_file(output_dir, 'assets', asset.stem, 'png', content)
        return tag[:source.start(2)] + replacement + tag[source.end(2):]
    return re.sub(r'<(?:img|link)\b[^>]*>', replace_tag, template, flags=re.IGNORECASE)


def render_page(page, stylesheet, scripts, catalog_script, extra_styles=()):
    web = ROOT / "web"
    template = image_assets((web / page).read_text(encoding="utf-8"), web)
    for name in (stylesheet, *extra_styles):
        styles = (web / name).read_text(encoding="utf-8")
        template = inline_asset(
            template, rf'<link\b[^>]*\bhref=["\'](?:\./)?{re.escape(name)}["\'][^>]*>',
            f"<style>\n{styles}\n</style>", name, page,
        )
    # Move inline scripts to the end of the body. Browsers ignore defer on inline scripts.
    inline = [catalog_script]
    for name in ("catalog-loader.js", *scripts):
        pattern = rf'<script\b[^>]*\bsrc=["\'](?:\./)?{re.escape(name)}["\'][^>]*>\s*</script>'
        template = inline_asset(template, pattern, "", name, page)
        source = (web / name).read_text(encoding="utf-8")
        inline.append(f"<script>\n{source}\n</script>")
    if template.count("</body>") != 1:
        raise ValueError(f"Expected one closing body tag in web/{page}")
    return template.replace("</body>", "\n".join(inline) + "\n</body>")


def write_page(path, html):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = tempfile.NamedTemporaryFile(dir=path.parent, delete=False, suffix=".tmp")
    try:
        with temp:
            temp.write(html.encode("utf-8") if isinstance(html, str) else html)
        os.replace(temp.name, path)
    finally:
        Path(temp.name).unlink(missing_ok=True)


def json_text(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":"))


def hashed_file(output_dir, folder, stem, suffix, content):
    payload = content.encode("utf-8") if isinstance(content, str) else content
    digest = hashlib.sha256(payload).hexdigest()[:12]
    relative = f"{folder}/{stem}.{digest}.{suffix}"
    write_page(output_dir / relative, content)
    return relative


def browser_version(web, configuration=None):
    sources = ''.join(path.name + '\0' + path.read_text(encoding='utf-8')
                      for path in sorted(web.iterdir()) if path.suffix in {'.js', '.html'})
    sources += ''.join(path.relative_to(web).as_posix() + '\0' + hashlib.sha256(path.read_bytes()).hexdigest()
                       for path in sorted(web.rglob('*')) if path.is_file() and path.suffix.casefold() == '.png')
    if configuration is not None:
        sources += json_text(configuration)
    return 'client-' + hashlib.sha256(sources.encode('utf-8')).hexdigest()[:12]


def patch_notes_html():
    """Render the project's headings, paragraphs and flat release-note lists."""
    result, in_list = [], False
    for line in (ROOT / "PATCH_NOTES.md").read_text(encoding="utf-8").splitlines():
        if not line.startswith("- ") and in_list:
            result.append("</ul>")
            in_list = False
        heading = re.match(r"^(#{1,3}) (.*)$", line)
        if heading:
            level = len(heading.group(1))
            result.append(f"<h{level}>{escape(heading.group(2))}</h{level}>")
        elif line.startswith("- "):
            if not in_list:
                result.append("<ul>")
                in_list = True
            result.append(f"<li>{escape(line[2:])}</li>")
        elif line.strip():
            result.append(f"<p>{escape(line)}</p>")
    if in_list:
        result.append("</ul>")
    return "\n".join(result)


def _build_into(output_dir):
    data_dir = ROOT / "data"
    sections = compile_data(data_dir)
    configuration = sections.configuration
    config_payload = json_text(configuration).replace('<', r'\u003c').replace('\u2028', r'\u2028').replace('\u2029', r'\u2029')
    metadata = compile_character_rules(sections)
    attach_monster_source_records(sections, data_dir)
    # Keep fixed archetype stages out of the printed rule fields.
    archetype_levels = {(item["className"].casefold(), item["name"].casefold()): item["archetypeLevel"]
                       for item in metadata["archetypes"] if item["archetypeLevelSource"] != "parent fallback"}
    for section in sections:
        if section["key"] == "classes":
            for entry in section["entries"]:
                parent = re.sub(r" archetypes?$", "", entry["group"], flags=re.IGNORECASE)
                required = archetype_levels.get((parent.casefold(), entry["name"].casefold()))
                if required is not None:
                    entry["requiredLevel"] = required
    # Escape '<' so text in a rule can never close its containing script.
    payload = json.dumps(sections, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    payload = payload.replace("<", r"\u003c").replace("\u2028", r"\u2028").replace("\u2029", r"\u2029")
    mechanics = json.dumps(metadata, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    mechanics = mechanics.replace("<", r"\u003c").replace("\u2028", r"\u2028").replace("\u2029", r"\u2029")
    effects = "".join((ROOT / "web" / name).read_text(encoding="utf-8") for name in
                      ("character-conditions.js", "character-effects.js", "character-equipment.js", "character-casting.js", "character-prerequisites.js", "character-selections.js", "character-training.js", "character-automation.js", "character-feats.js", "character-rules.js", "character-checks.js", "character-vision.js", "character-actions.js"))
    client_version = browser_version(ROOT / 'web', configuration)
    config_source = ('globalThis.DND_CLIENT_VERSION=' + json_text(client_version) + ';\n'
                     + 'globalThis.DND_RULES_CONFIG ??= ' + config_payload + ';\n'
                     + (ROOT / 'web/rules-config.js').read_text(encoding='utf-8'))
    rules_version = "catalog-" + hashlib.sha256((payload + mechanics + effects + client_version).encode("utf-8")).hexdigest()[:12]
    catalog_script = (
        f"<script>globalThis.DND_CLIENT_VERSION={json_text(client_version)};\n"
        f"globalThis.DND_RULES_CONFIG ??= {config_payload};\n"
        f"globalThis.DND_CATALOG={payload};\n"
        f"globalThis.DND_RULES_VERSION={json_text(rules_version)};\n"
        f"globalThis.DND_CHARACTER_RULES={mechanics};</script>"
    )
    output_dir.mkdir(parents=True, exist_ok=True)
    # Loaded only on file: URLs, keeping old localStorage locations usable.
    write_page(output_dir / "data/portable-catalog.js", catalog_script.removeprefix("<script>").removesuffix("</script>"))
    manifest = {"version": rules_version, "clientVersion": client_version, "sections": [], "builder": hashed_file(
        output_dir, "data", "character-rules", "json", mechanics)}
    manifest['configuration'] = hashed_file(output_dir, 'assets', 'rules-config', 'js', config_source)
    manifest['definitions'] = hashed_file(output_dir, 'data', 'rules-definitions', 'json', json_text(configuration))
    for section in sections:
        manifest["sections"].append({"key": section["key"], "title": section["title"],
            "count": len(section["entries"]), "url": hashed_file(
                output_dir, "data", section["key"], "json", json_text(section))})
    pages = (("index.html", "styles.css", ("rules-config.js", "popup-dismissal.js", "rule-identities.js", "entry-order.js", "magic-categories.js", "item-views.js", "browse-views.js", "magic-items.js", "rule-presentation.js", "class-skill-tree.js", "monster-editor.js", "monster-views.js", "geomancy-review.js", "review-feedback.js", "creature-cr.js", "creature-abilities.js", "many-dudes.js", "many-dudes-ui.js", "entity-library.js", "entity-builder.js", "app.js")),
             ("character.html", "character.css", ("rules-config.js", "popup-dismissal.js", "rule-identities.js", "entry-order.js", "magic-categories.js", "item-views.js", "magic-items.js", "rule-presentation.js", "character-conditions.js", "character-ability-scores.js", "character-state.js", "character-effects.js",
              "character-equipment.js", "character-casting.js", "character-prerequisites.js", "character-selections.js", "character-training.js", "character-automation.js", "character-feats.js", "character-rules.js", "character-checks.js", "character-vision.js", "character-actions.js", "character-builder.js", "character-drafts.js", "character.js")))
    assets = {'rules-config.js': manifest['configuration']}
    for page, stylesheet, scripts in pages:
        normal = (ROOT / "web" / page).read_text(encoding="utf-8")
        extra_styles = ("entity-builder.css",) if page == "index.html" else ()
        for name in (stylesheet, *extra_styles, "catalog-loader.js", *scripts):
            if name not in assets:
                source = (ROOT / "web" / name).read_text(encoding="utf-8")
                asset = Path(name)
                assets[name] = hashed_file(output_dir, "assets", asset.stem, asset.suffix[1:], source)
            normal = normal.replace(f'"{name}"', f'"{assets[name]}"')
        write_page(output_dir / page, image_assets(normal, ROOT / 'web', output_dir))
        write_page(output_dir / "offline" / page, render_page(page, stylesheet, scripts, catalog_script, extra_styles))
    notes = (ROOT / "web/patch-notes.html").read_text(encoding="utf-8").replace("<!-- PATCH_NOTES_CONTENT -->", patch_notes_html())
    write_page(output_dir / "patch-notes.html", image_assets(
        notes.replace('"styles.css"', f'"{assets["styles.css"]}"'), ROOT / 'web', output_dir))
    write_page(output_dir / "offline/patch-notes.html", image_assets(
        notes.replace('<link rel="stylesheet" href="styles.css">',
                      "<style>" + (ROOT / "web/styles.css").read_text(encoding="utf-8") + "</style>"), ROOT / 'web'))
    for name in DOCUMENTS:
        redirect = pending_review_redirect()
        write_page(output_dir / (name + '.html'), redirect)
        write_page(output_dir / 'offline' / (name + '.html'), redirect)
    (output_dir / ".nojekyll").touch()
    # The prototype has its own page and assets; reader navigation stays separate.
    prototype = ROOT / "tabletop" / "web"
    if prototype.is_dir():
        tabletop_output = output_dir / "tabletop"
        shutil.copytree(prototype, tabletop_output, dirs_exist_ok=True)
        # Load the canonical shared helper before tabletop startup, including
        # lobby dialogs that open before the rules catalog is requested.
        tabletop_template = (prototype / 'index.html').read_text(encoding='utf-8')
        popup_placeholder = '__TABLETOP_POPUP_DISMISSAL__'
        if tabletop_template.count(popup_placeholder) != 1:
            raise ValueError('Expected one shared popup helper placeholder in tabletop/web/index.html')
        write_page(tabletop_output / 'index.html', tabletop_template.replace(
            popup_placeholder, '../' + assets['popup-dismissal.js']))
        # Share the canonical font/license header and foundation tokens, without
        # importing reader layout rules or maintaining another theme source.
        website_styles = (ROOT / 'web/styles.css').read_text(encoding='utf-8')
        foundation = re.search(r'(?m)^:root\s*\{[^}]*\}', website_styles)
        if not foundation or '@font-face' not in website_styles[:foundation.start()]:
            raise ValueError('The main website must provide bundled fonts and foundation tokens for the tabletop')
        write_page(tabletop_output / 'fonts.css', website_styles[:foundation.end()].rstrip() + '\n')
        shutil.copytree(ROOT / 'web/branding', tabletop_output / 'branding', dirs_exist_ok=True)
        # Use the same ordered, versioned runtime as the current character page.
        # Builder, draft recovery and page controls are not used by the tabletop.
        manifest["tabletopHelpers"] = [assets[name] for name in pages[1][2]
                                      if name not in ("character-builder.js", "character-drafts.js", "character.js", "popup-dismissal.js")]
        manifest["tabletopHelpers"].append(assets["monster-editor.js"])
        # Only the GM's field guide needs the reader's monster classification.
        manifest["tabletopMonsterViews"] = assets["monster-views.js"]
        manifest["tabletopEntities"] = assets["entity-library.js"]
    write_page(output_dir / "data/catalog-manifest.json", json_text(manifest))


def build(output_dir):
    """Compile once into a sibling, validate, and publish at the canonical path."""
    output_dir = safe_output_root(output_dir, ROOT)
    counts = staged_publication(output_dir, _build_into, lambda stage: check_site(stage, ROOT))
    print(f"Built {output_dir.name}/ with section data and offline/ portable copies; "
          f"validated {counts['sections']} sections, {counts['entries']} entries, {counts['pages']} pages")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=ROOT / "site")
    build(parser.parse_args().output_dir)
