"""Compile entry-local class list layouts into ordinary character choices."""
from copy import deepcopy
import re

from odnd.character.character_automation import flag, items, keys, number, obj, selector, text
from odnd.character.character_rules import _bullet_options, _named_options, _sections
from odnd.catalog.rule_identities import encoded, entry_id, entry_lookup, node_id
from odnd.catalog.rules_configuration import ability_codes


def attach(sections):
    for section in sections.values():
        for entry in section["entries"]:
            details = entry["details"]
            if not isinstance(details, dict) or "choice_layouts" not in details:
                continue
            where = f'{entry["source"]}: {entry["name"]}.choice_layouts'
            if section["key"] != "classes" or not (entry["group"] == "Base class" or
                                                    re.search(r" archetypes?$", entry["group"], re.I)):
                raise ValueError(f"{where} requires a class or archetype")
            entry["choiceLayouts"] = items(details.pop("choice_layouts"), where)


def _one(matches, where):
    if len(matches) != 1:
        raise ValueError(f"{where} must resolve once, found {len(matches)}")
    return matches[0]


def _named(rows, field, value, where):
    return _one([row for row in rows if row[field] == value], f"{where}: {value!r}")


def _schedule(raw, where, minimum_count=0):
    result = []
    for row in items(raw, where):
        keys(row, {"level", "count"}, where)
        level = number(row.get("level"), where, 1, 100)
        if result and result[-1]["level"] >= level:
            raise ValueError(f"{where}: schedule levels must be unique and ascending")
        result.append({"level": level, "count": number(row.get("count"), where, minimum_count, 100)})
    if not result:
        raise ValueError(f"{where}: empty schedule")
    return result


def _bullets(body, where):
    if not isinstance(body, str) or not (options := _bullet_options(body, allow_plain=True)):
        raise ValueError(f"{where}: expected a printed bullet list")
    return options


def _gate(group, name, where):
    return {"groupId": group["id"], "optionId": _named(group["options"], "name", name, where)["id"]}


def _literal(group_id, raw, where):
    keys(raw, {"name", "details", "cappedAbility"}, where)
    name = text(raw.get("name"), where)
    option, = _named_options(group_id, [(name, text(raw.get("details", name), where))])
    if "cappedAbility" in raw:
        cap = raw["cappedAbility"]
        keys(cap, {"ability", "amount", "maximum"}, where)
        if cap.get("ability") not in ability_codes():
            raise ValueError(f"{where}: unknown ability")
        option["effects"] = {"cappedAbilities": [{"ability": cap["ability"],
            "amount": number(cap.get("amount"), where, 1, 100), "maximum": number(cap.get("maximum"), where, 1, 100)}]}
    return option


def _group_rules(group, raw, feature_id, owner, locate, where):
    names = {option["name"] for option in group["options"]}
    if not names or len(names) != len(group["options"]):
        raise ValueError(f"{where}: expected a nonempty list of unique option names")
    if "automaticFrom" in raw:
        source = locate(raw["automaticFrom"], where)
        matches = obj(raw["matches"], where)
        if group["count"] or set(matches) != names:
            raise ValueError(f"{where}: automatic choices require count zero and a match for every option")
        for option in group["options"]:
            option["requiresChoice"] = _gate(source, text(matches[option["name"]], where), where)
    if "countByLevel" in raw:
        group["countByLevel"] = _schedule(raw["countByLevel"], where)
    if "repeatLimit" in raw:
        limit = number(raw["repeatLimit"], where, 1, 100)
        for option in group["options"]:
            option["repeatLimit"] = limit
    for name, schedule in obj(raw.get("repeatLimitByOption", {}), where).items():
        _named(group["options"], "name", name, where)["repeatLimitByLevel"] = _schedule(schedule, where, minimum_count=1)
    if "asiAlternative" in raw:
        group["asiAlternative"] = number(raw["asiAlternative"], where, 1, 100)
    if "bonusAlternative" in raw:
        if raw["bonusAlternative"] != "parentClass":
            raise ValueError(f"{where}: bonusAlternative requires parentClass")
        group["bonusAlternative"] = owner.get("className", owner["name"])
    if flag(raw.get("paired", False), where):
        if raw.keys() & {"nestedUnder", "branchesFrom", "automaticFrom"}:
            raise ValueError(f"{where}: paired groups require ordinary choices")
        if group["count"] < 1 or any(row["count"] < 1 for row in group.get("countByLevel", [])):
            raise ValueError(f"{where}: paired groups require a positive count at every level")
        group["pairedSet"] = feature_id


def _group(raw, feature, owner, sections, defaults, previous, locate, inherited, where):
    keys(raw, {"label", "count", "bullets", "section", "nestedUnder", "onlyChoice", "branchesFrom",
               "copyFrom", "options", "automaticFrom", "matches", "paired", "countByLevel",
               "repeatLimit", "repeatLimitByOption", "asiAlternative", "bonusAlternative"}, where)
    label = text(raw.get("label"), where)
    where += f" / {label}"
    modes = raw.keys() & {"bullets", "nestedUnder", "branchesFrom", "copyFrom"}
    if len(modes) > 1 or ("section" in raw and "bullets" not in raw) or ("onlyChoice" in raw and "nestedUnder" not in raw):
        raise ValueError(f"{where}: conflicting list sources or modifiers")
    if ("automaticFrom" in raw) != ("matches" in raw):
        raise ValueError(f"{where}: automaticFrom and matches belong together")
    group_id = node_id(feature["id"], "choice", label)
    existing = [g for g in defaults if g["label"] == label]
    group = {"id": group_id, "label": label, "options": []}
    if not modes and existing:
        group = _one(existing, where)
    if "automaticFrom" in raw:
        group["automatic"] = True
        group["count"] = 0
    group["count"] = number(raw.get("count", group.get("count")), where + ".count", 0, 100)
    if "bullets" in raw:
        if not flag(raw["bullets"], where):
            raise ValueError(f"{where}: bullets must be true to use the printed list")
        body = feature["details"]
        if "section" in raw:
            heading = text(raw["section"], where)
            body = _one([section_body for name, section_body, _ in sections if name == heading], f"{where}: {heading!r}")
        group["options"] = _named_options(group_id, _bullets(body, where))
    elif "nestedUnder" in raw:
        parent = raw["nestedUnder"]
        keys(parent, {"group", "option"}, where)
        main = _named(previous, "label", text(parent.get("group"), where), where)
        option = _named(main["options"], "name", text(parent.get("option"), where), where)
        group["options"] = _named_options(group_id, _bullets(option["details"], where))
        option["ownDetails"] = re.split(r"\n\s*\*", option["details"], maxsplit=1)[0]
        group["requiresChoice"] = {"groupId": main["id"], "optionId": option["id"]}
        if flag(raw.get("onlyChoice", False), where):
            group["requiresChoice"]["onlyChoice"] = True
    elif "branchesFrom" in raw:
        source = locate(raw["branchesFrom"], where)
        for heading, body in _bullets(feature["details"], where):
            prerequisite = _gate(source, heading.removeprefix("(").removesuffix(")").strip(), where)
            children = _named_options(group_id, _bullets("\n".join(body.splitlines()[1:]), where))
            group["options"].extend({**option, "requiresChoice": prerequisite} for option in children)
    elif "copyFrom" in raw:
        source = locate(raw["copyFrom"], where)
        if source.get("automatic") or source.get("requiresChoice") or any(
                o.get("requires") or o.get("requiresChoice") for o in source["options"]):
            raise ValueError(f"{where}: copyFrom requires an ordinary flat list")
        for original in source["options"]:
            option = {**deepcopy(original), "id": node_id(group_id, original["name"], 0)}
            group["options"].append(option)
            inherited.append((original, option))
    group["options"].extend(_literal(group_id, option, where) for option in items(raw.get("options", []), where))
    _group_rules(group, raw, feature["id"], owner, locate, where)
    return group


def apply_layouts(metadata, sections):
    """Build referenced menus first; YAML document and class-entry order do not affect links."""
    references = entry_lookup(sections)
    owners = {owner["id"]: owner for owner in metadata["classes"] + metadata["archetypes"]}
    layouts = {}
    for section in sections:
        for entry in section["entries"]:
            if not entry.get("choiceLayouts"):
                continue
            owner = owners[entry_id(section["key"], entry)]
            local_sections = _sections(entry["details"])
            for raw in entry["choiceLayouts"]:
                where = f'{entry["source"]}: {entry["name"]}.choice_layouts'
                keys(raw, {"feature", "level", "allLevels", "groups", "optionalPair"}, where)
                name = text(raw.get("feature"), where)
                where += f" / {name}"
                level = number(raw["level"], where, 1, 100) if "level" in raw else None
                features = [f for f in owner["features"] if f["name"] == name and (level is None or level == f["level"])]
                if flag(raw.get("allLevels", False), where):
                    if level or not features or len({f["level"] for f in features}) != len(features):
                        raise ValueError(f"{where}: allLevels requires distinct recurring levels")
                else:
                    _one(features, where)
                for feature in features:
                    if feature["id"] in layouts:
                        raise ValueError(f"{where}: duplicate layout for level {feature['level']}")
                    layouts[feature["id"]] = (feature, owner, raw, local_sections, where)

    inherited, active, finished = [], set(), set()
    def build(identity):
        if identity not in layouts or identity in finished:
            return
        feature, owner, raw, local_sections, where = layouts[identity]
        if identity in active:
            raise ValueError(f"{where}: circular list reference")
        active.add(identity)
        def locate(ref, label):
            keys(ref, {"entry", "feature", "level", "group"}, label)
            ref = selector(ref, label)
            target_owner = owner
            if "entry" in ref:
                entry = references.get(encoded(ref["entry"]))
                target_owner = owners.get(entry_id(*entry)) if entry else None
                if not target_owner:
                    raise ValueError(f"{label}: missing class entry {ref['entry']!r}")
            name = text(ref.get("feature"), label)
            target = _one([f for f in target_owner["features"] if f["name"] == name
                           and ("level" not in ref or f["level"] == ref["level"])], f"{label}: {ref!r}")
            build(target["id"])
            return _named(target["choices"], "label", text(ref.get("group"), label), label)
        groups = []
        for config in items(raw.get("groups"), where):
            group = _group(config, feature, owner, local_sections, feature["choices"], groups, locate, inherited, where)
            if any(previous["label"] == group["label"] for previous in groups):
                raise ValueError(f"{where}: duplicate group {group['label']!r}")
            groups.append(group)
        if not groups:
            raise ValueError(f"{where}: expected at least one group")
        paired = [g for g in groups if g.get("pairedSet")]
        if (paired or "optionalPair" in raw) and len(paired) != 2:
            raise ValueError(f"{where}: a pair requires two paired groups")
        if "optionalPair" in raw:
            gate = raw["optionalPair"]
            keys(gate, {"label", "option", "details"}, where)
            fields = {key: text(gate.get(key), where) for key in ("label", "option", "details")}
            for group in paired:
                group.update(optionalSet=identity, optionalGate=fields)
        feature["choices"] = groups
        active.remove(identity)
        finished.add(identity)

    for identity in layouts:
        build(identity)
    return inherited
