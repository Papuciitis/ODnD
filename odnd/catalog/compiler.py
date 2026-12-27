"""Translate the repository's YAML shapes to the section and entry model used by the site."""

from pathlib import Path

import yaml

from odnd.reviews.geomancy_review import apply_geomancy_review, resolve_review_builders
from odnd.monsters.monster_themes import validate_monster_themes
from odnd.monsters.monster_names import apply_monster_reference_names
from odnd.catalog.rule_identities import entry_id
from odnd.sources.spell_source import attach_spell_effect_lists, normalize_spell


SECTIONS = {
    "rules": "Rules of play",
    "classes": "Classes",
    "items": "Items",
    "magic-items": "Magic items",
    "weapon-rules": "Weapon rules",
    "feats": "Feats",
    "races": "Races",
    "spells": "Spells",
    "geomancy-review": "Pending reviews",
    "conditions": "Conditions",
    "backgrounds": "Backgrounds",
    "monsters": "Monster manual",
    "design-notes": "Design notes",
    "ability-archive": "Ability archive",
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


def named_records(section, records):
    for record in sequence(records, "entries"):
        fields = mapping(record, "entry").copy()
        name = fields.pop("name")
        group = fields.pop("group", "")
        if "details" in fields:
            if fields.keys() != {"details"}:
                raise ValueError("entry details cannot be mixed with flat rule fields")
            details = fields["details"]
            if not isinstance(details, dict) and not (isinstance(details, str) and details.strip()):
                raise ValueError("entry details must be a mapping or nonempty text")
        else:
            details = fields
        yield section, group, name, details


def collection_documents(data):
    """A source owns one ordinary collection or an ordered list of collections."""
    documents = data if isinstance(data, list) else [data]
    if not documents:
        raise ValueError("source documents require a section and an entries list")
    for document in documents:
        if not isinstance(document, dict) or not {"section", "entries"} <= document.keys():
            raise ValueError("source documents require a section and an entries list")
        section = document["section"]
        if not isinstance(section, str) or section not in SECTIONS:
            raise ValueError(f"unknown section {section!r}")
        allowed = {"section", "entries"}
        if document["section"] == "monsters":
            allowed.add("monster_overrides")
        if document["section"] == "magic-items" and "rarity" in document:
            allowed.update({"rarity", "attunement"})
        if document.keys() - allowed:
            raise ValueError("collection documents must contain only section and entries")
        yield document


def source_records(data):
    for document in collection_documents(data):
        if document['section'] == 'magic-items' and 'rarity' in document:
            from odnd.sources.magic_item_source import defaults
            shared = defaults(document)
            for section, group, name, fields in named_records(document['section'], document['entries']):
                if group:
                    raise ValueError(f'{name}: use rarity instead of group in a compact magic-item entry')
                mapping(fields, f'{name} magic-item fields')
                fields = {**shared, **fields}
                yield section, name_text(fields['rarity'], f'{name} rarity'), name, fields
        else:
            yield from named_records(document["section"], document["entries"])


def validate_archived_ability(entry):
    """Archive records are non-playable source excerpts with editorial tags."""
    name, details = entry['name'], mapping(entry['details'], entry['name'])
    groups = {'Per rest', 'Per long rest', 'During rest', 'At will', 'At cost', 'At situation', 'Other'}
    types = {'Offense', 'Defense', 'Mobility', 'Terrain', 'Items', 'Magic'}
    if entry['group'] not in groups:
        raise ValueError(f'{name}: choose an ability archive group from {sorted(groups)}')
    tags = sequence(details.get('types'), f'{name} ability types')
    if not tags or any(not isinstance(tag, str) or tag not in types for tag in tags) or len(set(tags)) != len(tags):
        raise ValueError(f'{name}: choose one or more distinct types from {sorted(types)}')
    name_text(details.get('description'), f'{name} description')
    for creature in sequence(details.get('source_creatures', []), f'{name} source creatures'):
        name_text(creature, f'{name} creature')
    for field in ('source_ability', 'idea'):
        if field in details:
            name_text(details[field], f'{name} {field}')
    extras = details.keys() - {'types', 'description', 'source_creatures', 'source_ability', 'idea'}
    if extras:
        raise ValueError(f'{name}: unexpected fields in archived ability: {sorted(extras)}')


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
                replacement = mapping(record["entry"], "monster override entry")
                _, new_group, new_name, fields = next(named_records("monsters", [replacement]))
                new_name = name_text(new_name, "monster override entry name")
                if not isinstance(new_group, str):
                    raise ValueError("monster override entry group must be text")
                fields = mapping(fields, "monster override entry details")
                if fields.keys() & {"section", "source", "monster_target", "monster_overrides"}:
                    raise ValueError("monster override entry cannot replace section or source identity")
                index = originals[identity]
                monsters[index] = {"name": new_name, "group": new_group.strip(),
                    "details": fields, "source": source,
                    "monster_target": {"source": source, "group": group, "name": name}}
                origins[index] = path
        except (KeyError, ValueError, TypeError) as exc:
            raise ValueError(f"{path}: {exc}") from exc
    # Keep each override's current and original aliases unambiguous. Other
    # same-name creatures can still be resolved by their current IDs.
    if origins:
        names = {}
        for index, entry in enumerate(monsters):
            aliases = {entry["name"].casefold()}
            if entry.get("monster_target"):
                aliases.add(entry["monster_target"]["name"].casefold())
            for alias in aliases:
                previous = names.get(alias)
                if previous is not None and (index in origins or previous in origins):
                    path = origins.get(index) or origins[previous]
                    raise ValueError(f"{path}: duplicate or ambiguous monster name {alias!r}")
                names[alias] = index


def extract_embedded_summons(sections):
    """Publish creatures embedded in generic nonspell source records."""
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
                    monster_record = reference["monster"].copy()
                    monster_record.setdefault("group", "Summoned creatures")
                    _, group, name, fields = next(named_records("monsters", [monster_record]))
                    name = name_text(name, "summon name")
                    if not isinstance(group, str):
                        raise ValueError("summon group must be text")
                    fields = mapping(fields, "summon monster details")
                    if name.casefold() in names:
                        raise ValueError(f"duplicate embedded monster {name!r}")
                    names.add(name.casefold())
                    monsters.append({"name": name, "group": group.strip(), "details": fields, "source": entry["source"]})
                    reference["monster"] = name
            except (KeyError, ValueError, TypeError) as exc:
                raise ValueError(f"{entry['source']}: {entry['name']}: {exc}") from exc


def resolve_summon_references(sections):
    """Validate local and shared references after monster overrides have resolved."""
    monsters, current_ids = {}, {}
    for entry in sections["monsters"]["entries"]:
        names = {entry["name"].casefold()}
        original = entry.get("monster_target", {}).get("name")
        naming = entry["details"].get("source_naming", {})
        names.update(name.casefold() for name in [original, naming.get("original_name"), *naming.get("previous_names", [])] if name)
        for name in names:
            monsters.setdefault(name, []).append(entry)
        for token in {entry_id("monsters", entry), entry["details"].get("id")} - {None}:
            current_ids.setdefault(token, []).append(entry)

    def resolve(monster, matches, seen, location=""):
        if not matches:
            raise ValueError(f"{location}Unknown monster {monster!r}")
        if len(matches) != 1:
            raise ValueError(f"{location}ambiguous monster {monster!r}; use a unique current monster ID")
        target = matches[0]
        identity = entry_id("monsters", target)
        if identity in seen:
            raise ValueError(f"{location}duplicate monster {target['name']!r}")
        seen.add(identity)
        return target

    for section in sections.values():
        for entry in section["entries"]:
            details = entry["details"]
            has_links = section["key"] in {"spells", "geomancy-review"} and isinstance(details, dict) and "summon_links" in details
            if not isinstance(details, dict) or ("summons" not in details and not has_links):
                continue
            try:
                seen = set()
                summons = sequence(details.get("summons", []), "summons")
                for reference in summons:
                    monster = name_text(reference.get("monster"), "monster")
                    reference["monster"] = resolve(monster, monsters.get(monster.casefold(), []), seen)["name"]
                if has_links:
                    links = sequence(details.pop("summon_links"), "summon_links")
                    for index, link in enumerate(links, 1):
                        location = f"summon_links[{index}]"
                        reference = {"monster": link} if isinstance(link, str) else mapping(link, location).copy()
                        unknown = reference.keys() - {"monster", "label", "notes"}
                        if unknown:
                            raise ValueError(f"{location}: unknown summon link fields: {', '.join(sorted(unknown))}")
                        monster = name_text(reference.get("monster"), location + ".monster")
                        for field in ("label", "notes"):
                            if field in reference:
                                name_text(reference[field], location + "." + field)
                        candidates = [*current_ids.get(monster, []), *monsters.get(monster.casefold(), [])]
                        matches = list({id(candidate): candidate for candidate in candidates}.values())
                        target = resolve(monster, matches, seen, location + ": ")
                        summons.append({**reference, "monster": target["name"], "entryId": entry_id("monsters", target)})
                    details["summons"] = summons
            except (KeyError, ValueError, TypeError) as exc:
                raise ValueError(f"{entry['source']}: {entry['name']}: {exc}") from exc


def compile_data(data_dir: Path) -> list[dict]:
    from odnd.catalog.rules_configuration import CompiledCatalog, decorate_definitions, load_configuration, using
    from odnd.catalog.rule_identities import References, using_references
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
    from odnd.character.character_prerequisites import validate_requirements
    from odnd.catalog.rules_configuration import tradition_ids
    from odnd.sources.source_local_annotations import normalize as normalize_local_annotations

    sections = {key: {"key": key, "title": title, "entries": []} for key, title in SECTIONS.items()}
    seen = set()
    spell_ids = set()
    monster_overrides = []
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
            for document in collection_documents(data):
                for section, group, name, details in source_records(document):
                    name = name_text(name, "entry name")
                    if not isinstance(group, str):
                        raise ValueError(f"group for {name!r} must be text")
                    entry = {"name": name, "group": group.strip(), "details": details, "source": path}
                    if section == 'magic-items' and 'rarity' in document:
                        from odnd.sources.magic_item_source import prepare
                        prepare(entry, document)
                    if section in {"spells", "geomancy-review"} and isinstance(details, dict) and "summons" in details:
                        raise ValueError(f"{name}.summons: use summon_links to reference creatures in data/monsters")
                    if section == "spells":
                        normalize_spell(entry)
                    if section == 'feats':
                        from odnd.sources.feat_source import normalize as normalize_feat
                        normalize_feat(entry)
                    if section == 'backgrounds':
                        from odnd.sources.background_source import normalize as normalize_background
                        normalize_background(entry)
                    group = entry["group"]
                    identity = (section, group.casefold(), name.casefold())
                    if identity in seen:
                        raise ValueError(f"duplicate entry {name!r} in {section!r}, group {group!r}")
                    seen.add(identity)
                    if section == "spells" and isinstance(details, dict) and "id" in details:
                        spell_id = entry_id(section, entry)
                        if spell_id in spell_ids:
                            raise ValueError(f"{name}.id: duplicate spell ID {details['id']!r}")
                        spell_ids.add(spell_id)
                    if section == 'ability-archive':
                        validate_archived_ability(entry)
                    normalize_local_annotations(section, entry)
                    if section == "monsters":
                        mapping(details, f"{name} monster details")
                        from odnd.monsters.monster_provenance import prepare as prepare_monster
                        prepare_monster(entry)
                    if section == "feats" and isinstance(details, dict):
                        if 'requirements' in details:
                            validate_requirements(details['requirements'], tradition_ids(), f'{name}.requirements')
                    sections[section]["entries"].append(entry)
            for document in collection_documents(data):
                if document["section"] == "monsters" and "monster_overrides" in document:
                    monster_overrides.append((path, document["monster_overrides"]))
        except (KeyError, ValueError, TypeError, yaml.YAMLError) as exc:
            raise ValueError(f"{path}: {exc}") from exc
    from odnd.sources.magic_item_source import complete as complete_magic_items
    complete_magic_items(sections, data_dir)
    from odnd.monsters.monster_provenance import complete as complete_monsters
    complete_monsters(sections, data_dir)
    extract_embedded_summons(sections)
    apply_monster_overrides(monster_overrides, sections)
    validate_monster_themes(sections)
    attach_spell_effect_lists(sections)
    sections["classes"]["entries"].sort(key=lambda entry: entry["group"] != "Base class")
    apply_geomancy_review([], None, sections)
    from odnd.reviews.hex_review import apply_hex_review
    apply_hex_review(sections)
    from odnd.reviews.spreadsheet_review import apply_spreadsheet_review, load_workbook
    workbook = load_workbook(data_dir.parent)
    if workbook is not None:
        apply_spreadsheet_review(sections, *workbook)
    from odnd.reviews.review_feedback import apply_feedback, load_feedback
    feedback = load_feedback(data_dir.parent)
    if feedback is not None or any(card['details'].get('review_status') == 'rejected'
                                   for card in sections['geomancy-review']['entries']):
        apply_feedback(sections, feedback or {})
    apply_monster_reference_names(sections)
    resolve_summon_references(sections)
    from odnd.reviews.rule_questions import resolve_rule_questions
    resolve_rule_questions(sections)
    from odnd.catalog.rule_identities import current_references
    current_references().attach(sections)
    from odnd.catalog.related_content import attach as attach_related_entries
    attach_related_entries(sections)
    from odnd.character.class_list_layouts import attach as attach_class_layouts
    attach_class_layouts(sections)
    from odnd.character.character_automation import attach
    attach(sections)
    from odnd.character.class_mechanics import attach as attach_class_profiles
    attach_class_profiles(sections)
    resolve_review_builders(sections)
    from odnd.sources.source_local_annotations import resolve as resolve_local_annotations
    resolve_local_annotations(list(sections.values()))
    from odnd.sources.class_reading import attach as attach_reading_views
    attach_reading_views(sections)
    return list(sections.values())
