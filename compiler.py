"""Translate the repository's YAML shapes to the section and entry model used by the site."""

from pathlib import Path

import yaml

from geomancy_review import SNAPSHOT_DIRECTORY, apply_geomancy_review, resolve_review_builders
from monster_themes import apply_monster_themes
from monster_names import apply_monster_reference_names


SECTIONS = {
    "rules": "Rules of play",
    "classes": "Classes",
    "items": "Items",
    "magic-items": "Magic items",
    "weapon-rules": "Weapon rules",
    "feats": "Feats",
    "races": "Races",
    "spells": "Spells",
    "geomancy-review": "Pending spell reviews",
    "conditions": "Conditions",
    "backgrounds": "Backgrounds",
    "monsters": "Monster manual",
    "design-notes": "Design notes",
}


class RulesLoader(yaml.BaseLoader):
    """Keep rule notation as text and detect keys that YAML would silently overwrite."""

    def construct_mapping(self, node, deep=False):
        mapping = super().construct_mapping(node, deep=deep)
        if len(mapping) != len(node.value):
            keys = set()
            for key_node, _ in node.value:
                key = self.construct_object(key_node, deep=deep)
                if key in keys:
                    raise ValueError(f"duplicate key {key!r} at line {key_node.start_mark.line + 1}")
                keys.add(key)
        return mapping


def mapping(value, label):
    if not isinstance(value, dict):
        raise ValueError(f"{label} must be a mapping")
    return value


def sequence(value, label):
    if not isinstance(value, list):
        raise ValueError(f"{label} must be a list")
    return value


def name_text(value, label):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{label} must be nonempty text")
    return value.strip()


def named_maps(items, label):
    """Yield all named records in a YAML sequence of mappings."""
    for record in sequence(items, label):
        if not mapping(record, label):
            raise ValueError(f"empty record in {label}")
        yield from record.items()


def named_records(section, records, default_group=""):
    for record in sequence(records, "entries"):
        fields = mapping(record, "entry").copy()
        name = fields.pop("name")
        group = fields.pop("group", default_group)
        yield section, group, name, fields


def weapon_records(data):
    """Convert weapons and their notation glossary without hiding glossary introductions."""
    for group, records in named_maps(data["weapons"], "weapon families"):
        for name, attributes in named_maps(records, group):
            yield "items", group, name, mapping(attributes, name)

    for section_name, content in data.items():
        if section_name == "weapons":
            continue
        glossary = mapping(content, section_name).copy()
        group = section_name.rstrip(":").replace("_", " ").capitalize()
        if "list" in glossary:
            definitions = list(named_maps(glossary.pop("list"), section_name))
            if glossary:
                yield "weapon-rules", group, group, glossary
        else:
            definitions = glossary.items()
        for name, definition in definitions:
            yield "weapon-rules", group, name, definition


def source_records(path, data):
    # An explicit section works in every directory, including future collections.
    if isinstance(data, dict) and "section" in data:
        allowed = {"section", "entries"}
        if data["section"] == "monsters":
            allowed.add("monster_overrides")
        if data.keys() - allowed:
            raise ValueError("collection documents must contain only section and entries")
        yield from named_records(data["section"], data["entries"])
    elif path == "weapons.yaml":
        yield from weapon_records(mapping(data, "weapons document"))
    elif path == "conditions.yaml":
        for group, records in unwrapped(data, "conditions").items():
            for name, details in mapping(records, group).items():
                yield "conditions", group, name, details
    elif path == "feats.yaml":
        for name, details in unwrapped(data, "feats").items():
            yield "feats", "", name, details
    elif path == "races.yml":
        yield from named_records("races", data)
    elif path == "spells/arcane_cantrips.yaml":
        yield from named_records("spells", data, "Arcane cantrips")
    elif path == "class_occultist.yaml":
        for name, details in mapping(data, "class document").items():
            yield "classes", "Base class", name, details
    elif path == "arch_spellblade.yaml":
        yield "classes", "Occultist archetype", "Spellblade", mapping(data, "archetype")
    elif path == "maneuver-notes.yaml":
        fields = mapping(data, "design notes").copy()
        name = fields.pop("name")
        yield "design-notes", "Prototype", name, fields
    else:
        raise ValueError("new files require a section and an entries list")


def unwrapped(data, key):
    if mapping(data, key).keys() != {key}:
        raise ValueError(f"expected one top-level {key!r} key")
    return mapping(data[key], key)


def normalize_spell_upgrades(entry):
    """Keep local upgrade annotations beside the readable compendium field."""
    from character_automation import keys, mechanics, number
    from character_rules import spell_progression_kind

    details = entry["details"]
    raw = details.get("upgrades") if isinstance(details, dict) else None
    if not isinstance(raw, dict) or not spell_progression_kind(entry["group"]):
        return
    label = f"{entry['name']}.upgrades"
    keys(raw, {"description", "options"}, label)
    description = name_text(raw["description"], label + ".description") if "description" in raw else ""
    options = []
    for index, option in enumerate(sequence(raw.get("options"), label + ".options"), start=1):
        location = f"{label}.options[{index}]"
        keys(option, {"description", "repeatLimit", "effects"}, location)
        row = {"description": name_text(option.get("description"), location + ".description")}
        if "repeatLimit" in option:
            row["repeatLimit"] = number(option["repeatLimit"], location + ".repeatLimit", 1, 100)
        if "effects" in option:
            for effect in sequence(option["effects"], location + ".effects"):
                keys(effect, {"add", "when"}, location + ".effect")
                if not effect.get("add"):
                    raise ValueError(f"{location}: upgrade effects must add fixed values")
                if "when" in effect:
                    keys(effect["when"], {"level", "basis"}, location + ".effect.when")
            row["automation"] = mechanics({"effects": option["effects"]}, location)
        options.append(row)
    if not options:
        raise ValueError(f"{label}: structured upgrades need at least one option")
    details["upgrades"] = "\n".join(([description] if description else []) +
                                    ["* " + option["description"] for option in options])
    entry["spellUpgrades"] = {"description": description, "options": options}


def apply_monster_overrides(documents, sections):
    """Replace catalog monsters using their immutable original source identities."""
    monsters = sections["monsters"]["entries"]
    originals = {(entry["source"], entry["group"], entry["name"]): index
                 for index, entry in enumerate(monsters)}
    targets = set()
    origins = {}
    for path, records in documents:
        try:
            for record in sequence(records, "monster_overrides"):
                record = mapping(record, "monster override")
                if record.keys() != {"target", "entry"}:
                    raise ValueError("monster override must contain only target and entry")
                target = mapping(record["target"], "monster override target")
                if target.keys() != {"source", "group", "name"}:
                    raise ValueError("monster override target must contain source, group and name")
                source = name_text(target["source"], "monster override target source")
                name = name_text(target["name"], "monster override target name")
                if not isinstance(target["group"], str):
                    raise ValueError("monster override target group must be text")
                group = target["group"].strip()
                identity = (source, group, name)
                if identity not in originals:
                    raise ValueError(f"unknown monster override target {identity!r}")
                if identity in targets:
                    raise ValueError(f"duplicate monster override target {identity!r}")
                targets.add(identity)
                fields = mapping(record["entry"], "monster override entry").copy()
                new_name = name_text(fields.pop("name", None), "monster override entry name")
                new_group = fields.pop("group", "")
                if not isinstance(new_group, str):
                    raise ValueError("monster override entry group must be text")
                if fields.keys() & {"section", "source", "monster_target", "monster_overrides"}:
                    raise ValueError("monster override entry cannot replace section or source identity")
                index = originals[identity]
                monsters[index] = {"name": new_name, "group": new_group.strip(),
                    "details": fields, "source": source,
                    "monster_target": {"source": source, "group": group, "name": name}}
                origins[index] = path
        except (KeyError, ValueError, TypeError) as exc:
            raise ValueError(f"{path}: {exc}") from exc
    # Names also identify summon references, so current and original names must
    # remain unambiguous even when a monster moves to a different group.
    if documents:
        names = {}
        for index, entry in enumerate(monsters):
            aliases = {entry["name"].casefold()}
            if entry.get("monster_target"):
                aliases.add(entry["monster_target"]["name"].casefold())
            for alias in aliases:
                if alias in names:
                    previous = names[alias]
                    path = origins.get(index, origins.get(previous, entry["source"]))
                    raise ValueError(f"{path}: duplicate or ambiguous monster name {alias!r}")
                names[alias] = index


def extract_embedded_summons(sections):
    """Publish spell-owned statblocks through the ordinary monster catalog."""
    monsters = sections["monsters"]["entries"]
    names = {entry["name"].casefold() for entry in monsters}
    for section in sections.values():
        for entry in list(section["entries"]):
            details = entry["details"]
            if not isinstance(details, dict) or "summons" not in details:
                continue
            try:
                for reference in sequence(details["summons"], "summons"):
                    reference = mapping(reference, "summon")
                    if reference.keys() - {"monster", "label", "notes"}:
                        raise ValueError("unknown summon fields")
                    if not isinstance(reference.get("monster"), dict):
                        continue
                    fields = reference["monster"].copy()
                    name = name_text(fields.pop("name", None), "summon name")
                    group = fields.pop("group", "Summoned creatures")
                    if not isinstance(group, str):
                        raise ValueError("summon group must be text")
                    if name.casefold() in names:
                        raise ValueError(f"duplicate embedded monster {name!r}")
                    names.add(name.casefold())
                    monsters.append({"name": name, "group": group.strip(), "details": fields, "source": entry["source"]})
                    reference["monster"] = name
            except (KeyError, ValueError, TypeError) as exc:
                raise ValueError(f"{entry['source']}: {entry['name']}: {exc}") from exc


def resolve_summon_references(sections):
    """Validate local and shared references after monster overrides have resolved."""
    monsters = {}
    for entry in sections["monsters"]["entries"]:
        names = {entry["name"], entry.get("monster_target", {}).get("name")}
        naming = entry["details"].get("source_naming", {})
        names.update([naming.get("original_name"), *naming.get("previous_names", [])])
        for name in names - {None}:
            matches = monsters.setdefault(name.casefold(), [])
            if entry not in matches:
                matches.append(entry)
    for section in sections.values():
        for entry in section["entries"]:
            details = entry["details"]
            if not isinstance(details, dict) or "summons" not in details:
                continue
            try:
                seen = set()
                for reference in sequence(details["summons"], "summons"):
                    monster = name_text(reference.get("monster"), "monster")
                    matches = monsters.get(monster.casefold(), [])
                    if not matches:
                        raise ValueError(f"Unknown monster {monster!r}")
                    if len(matches) != 1:
                        raise ValueError(f"ambiguous monster {monster!r}; referenced creatures require unique names")
                    current = matches[0]["name"]
                    if current in seen:
                        raise ValueError(f"duplicate monster {current!r}")
                    seen.add(current)
                    reference["monster"] = current
            except (KeyError, ValueError, TypeError) as exc:
                raise ValueError(f"{entry['source']}: {entry['name']}: {exc}") from exc


def compile_data(data_dir: Path) -> list[dict]:
    from rules_configuration import CompiledCatalog, decorate_definitions, load_configuration, using
    from rule_identities import References, using_references
    path = data_dir / 'rules-config.yaml'
    selected = load_configuration(path if path.is_file() else None)
    references = References()
    with using(selected), using_references(references):
        result = CompiledCatalog(_compile_data(data_dir), selected)
        result.references = references
        decorate_definitions(result, selected)
        return result


def _compile_data(data_dir: Path) -> list[dict]:
    """Build entries in source order, reporting the filename on any invalid record."""
    sections = {key: {"key": key, "title": title, "entries": []} for key, title in SECTIONS.items()}
    seen = set()
    monster_overrides = []
    monster_theme_document = None
    has_monster_themes = False
    geomancy_snapshots = []
    files = sorted(path for path in data_dir.rglob("*")
                   if path.is_file() and path.suffix.lower() in (".yml", ".yaml"))
    if not files:
        raise ValueError(f"No YAML files in {data_dir}")
    for file in files:
        path = file.relative_to(data_dir).as_posix()
        try:
            data = yaml.load(file.read_text(encoding="utf-8-sig"), Loader=RulesLoader)
            if path == 'rules-config.yaml':
                continue  # Validated before any source/declaration compilation.
            if path.startswith(SNAPSHOT_DIRECTORY):
                geomancy_snapshots.append((path, data))
                continue
            if path == "monster-themes.yaml":
                monster_theme_document = data
                has_monster_themes = True
                continue
            for section, group, name, details in source_records(path, data):
                if section not in sections:
                    raise ValueError(f"unknown section {section!r}")
                name = name_text(name, "entry name")
                if not isinstance(group, str):
                    raise ValueError(f"group for {name!r} must be text")
                group = group.strip()
                identity = (section, group.casefold(), name.casefold())
                if identity in seen:
                    raise ValueError(f"duplicate entry {name!r} in {section!r}, group {group!r}")
                seen.add(identity)
                entry = {"name": name, "group": group, "details": details, "source": path}
                if section == "spells":
                    normalize_spell_upgrades(entry)
                sections[section]["entries"].append(entry)
            if isinstance(data, dict) and data.get("section") == "monsters" and "monster_overrides" in data:
                monster_overrides.append((path, data["monster_overrides"]))
        except (KeyError, ValueError, TypeError, yaml.YAMLError) as exc:
            raise ValueError(f"{path}: {exc}") from exc
    extract_embedded_summons(sections)
    apply_monster_overrides(monster_overrides, sections)
    if has_monster_themes:
        try:
            apply_monster_themes(monster_theme_document, sections)
        except (KeyError, ValueError, TypeError) as exc:
            raise ValueError(f"monster-themes.yaml: {exc}") from exc
    sections["classes"]["entries"].sort(key=lambda entry: entry["group"] != "Base class")
    apply_geomancy_review(geomancy_snapshots, None, sections)
    apply_monster_reference_names(sections)
    resolve_summon_references(sections)
    from rule_identities import current_references
    current_references().attach(sections)
    from related_content import attach as attach_related_entries
    attach_related_entries(sections)
    from class_list_layouts import attach as attach_class_layouts
    attach_class_layouts(sections)
    from character_automation import attach
    attach(sections)
    from class_mechanics import attach as attach_class_profiles
    attach_class_profiles(sections)
    resolve_review_builders(sections)
    return list(sections.values())
