"""Conservative character-builder metadata derived from the compiled house rules.

Rule prose remains attached to every feature. This module recognizes source
structure and explicit selections; it does not guess numerical effects from prose.
"""

import re
from odnd.catalog.rules_configuration import ability_codes, ability_names, skill_names, using
from odnd.catalog.rule_identities import entry_id as rule_entry_id, node_id, using_references
from odnd.sources.spell_source import spell_progression_kind


ABILITIES = ability_codes()
COUNTS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "a": 1, "an": 1}
COUNT_PATTERN = r"(?:\d+|one|two|three|four|five|six|an?)"
OPTION_SEPARATOR = r"\s+[-\u2013\u2014]\s+"


def _id(*parts):
    return node_id(*parts)


def _number(text):
    return int(text) if text.isdigit() else COUNTS.get(text.lower(), 1)


def _abilities(text):
    found = []
    names = ability_names()
    pattern = r"\b(?:" + "|".join(re.escape(name) for name in (*ABILITIES, *names.values())) + r")\b"
    for match in re.finditer(pattern, text, re.I):
        word = match.group().lower()
        code = next((code for code, name in names.items() if word in (code, name)), None)
        if code not in found:
            found.append(code)
    return found


def _text(value):
    """Read introductory prose only, rather than child-option rules."""
    if isinstance(value, str):
        return value
    if isinstance(value, dict):
        return "\n".join(str(value[key]) for key in ("desc", "description") if key in value)
    return ""


def _bonus_mode(text):
    amount = re.search(r"[+\-−]\s*\d+", text)
    if not amount:
        return None
    amount = int(amount.group().replace("−", "-").replace(" ", ""))
    non = re.search(r"\bnon[- ](str|dex|con|int|wis|cha)\b", text, re.I)
    options = _abilities(text)
    if non:
        options = [code for code in ABILITIES if code != non.group(1).lower()]
    elif not options:
        options = list(ABILITIES)
    count = re.search(r"\b(" + COUNT_PATTERN + r")\s+(?:non[- ]\w+\s+)?ability scores?", text, re.I)
    count = _number(count.group(1)) if count else 1
    return {"count": count, "amount": amount, "options": options,
            "repeat": bool(re.search(r"any combination", text, re.I)), "label": text.strip()}


def _race_bonuses(entry_id, raw):
    fixed, choices = {}, []
    for index, text in enumerate(raw if isinstance(raw, list) else [raw]):
        if not isinstance(text, str):
            continue
        # Only an 'or' followed by a new signed allocation starts an alternative.
        pieces = re.split(r"\s*,?\s+or\s+(?=[+\-−]\s*\d)", text, flags=re.I)
        modes = [mode for piece in pieces if (mode := _bonus_mode(piece))]
        if not modes:
            continue
        mode = modes[0]
        choice = len(mode["options"]) > 1 or len(modes) > 1 or bool(re.search(r"choice|one of", text, re.I))
        if not choice:
            code = mode["options"][0]
            fixed[code] = fixed.get(code, 0) + mode["amount"]
            continue
        mode = {"id": _id(entry_id, "ability", index), **mode}
        if len(modes) > 1:
            mode["alternatives"] = modes[1:]
        choices.append(mode)
    return fixed, choices


def _choice_count(text):
    text = re.split(r"(?m)^\s*\*\s", text, maxsplit=1)[0]
    match = re.search(r"\b(?:choos(?:e|ing)|pick|gain)\s+(?:any\s+)?(" + COUNT_PATTERN + r")\s+(?:upgrades?\b|abilities\b|from\b)", text, re.I)
    if not match:
        match = re.search(r"\b(?:choose|pick)\s+(?:any\s+)?(" + COUNT_PATTERN + r")\b", text, re.I)
    if not match:
        match = re.search(r"\b(?:gain|learn)\s+(" + COUNT_PATTERN + r")\s+(?:upgrades?|abilities)\s+from\b", text, re.I)
    if not match:
        match = re.search(r"\bgain\s+(" + COUNT_PATTERN + r")\s+of the following\b", text, re.I)
    if not match:
        match = re.search(r"\b(?:modify|in)\b[^.\n]*?\bin\s+(" + COUNT_PATTERN + r")\s+of the following ways", text, re.I)
    if not match:
        match = re.search(r"\blearn\s+(" + COUNT_PATTERN + r")\s+special metamagics from the list", text, re.I)
    if not match:
        match = re.search(r"\blearn\s+(" + COUNT_PATTERN + r")\s+(?:[\w-]+\s+){0,3}(?:upgrades?|abilities|discover(?:y|ies)|methods?|recipes?)\b", text, re.I)
    if not match:
        match = re.search(r"\blearn\s+(" + COUNT_PATTERN + r")\s+of the following\b", text, re.I)
    if not match and re.search(r"\bchoose once ability\b", text, re.I):
        return 1
    return _number(match.group(1)) if match else None


def _option_name(text):
    return re.split(OPTION_SEPARATOR, text.strip(), maxsplit=1)[0].strip()


def _options(raw):
    if isinstance(raw, dict):
        return list(raw.items())
    if isinstance(raw, list):
        result = []
        for item in raw:
            if isinstance(item, dict):
                result.extend(item.items())
            elif isinstance(item, str):
                result.append((_option_name(item), item))
        return result
    return []


def _repeat_limit(text):
    """Recognize permission to repeat the pick, not repetition of its action."""
    match = re.search(r"(?:can|may)\s+(?:be\s+)?(?:be\s+)?(?:taken|chosen|selected)\s+"
                      r"(?:(?:up to|a maximum of)\s+)?(twice|three|two|four|five|six|\d+)(?:\s+times)?", text, re.I)
    if match:
        return 2 if match[1].lower() == "twice" else _number(match[1])
    if re.search(r"(?:taken|chosen|selected) (?:an additional time|again)\b", text, re.I):
        return 2
    if re.search(r"\brepeatable\b|(?:take|taken|choose|chosen|select|selected)[^.\n]*multiple times", text, re.I):
        return 100
    return 1


def _named_options(group_id, options):
    occurrences = {}
    result = []
    for name, value in options:
        occurrence = occurrences.get(name, 0)
        occurrences[name] = occurrence + 1
        option_id = _id(group_id, name, occurrence)
        option = {"id": option_id, "name": name, "details": value}
        intro = re.split(r"(?m)^\s*\*\s", _text(value), maxsplit=1)[0]
        repeat = _repeat_limit(intro)
        if repeat > 1:
            option["repeatLimit"] = repeat
        result.append(option)
    return result


def _bullet_options(text, allow_plain=False):
    """Keep nested prerequisites in the parent's details instead of flattening."""
    lines = text.splitlines()
    bullets = [(index, len(match.group(1)), match.group(2)) for index, line in enumerate(lines)
               if (match := re.match(r"^(\s*)\*\s+(.*)", line))]
    if not bullets:
        return []
    indent = min(item[1] for item in bullets)
    top = [item for item in bullets if item[1] == indent]
    # Some source circles use consecutive '* The Fox' heading bullets with
    # their named benefits at the same indentation. Preserve that grouping.
    headings = [item for item in top if re.fullmatch(r"The [^.!?:]+", item[2])
                and not re.search(OPTION_SEPARATOR, item[2])]
    if headings and headings[0] == top[0]:
        return [(content.strip(), "\n".join(lines[index:(headings[offset + 1][0]
                 if offset + 1 < len(headings) else len(lines))]).rstrip())
                for offset, (index, _, content) in enumerate(headings)]
    result = []
    for offset, (index, _, content) in enumerate(top):
        # Plain effect bullet lists are prose, not named character options.
        if not allow_plain and not re.search(OPTION_SEPARATOR, content):
            continue
        end = top[offset + 1][0] if offset + 1 < len(top) else len(lines)
        details = "\n".join([content, *lines[index + 1:end]]).rstrip()
        name = _option_name(content)
        if allow_plain and name == content:
            name = content.split(". ")[0].rstrip(".")
        result.append((name, details))
    return result


def _heading_options(text):
    lines = text.splitlines()
    headings = [(index, line) for index, line in enumerate(lines)
                if re.match(r"^[\w][\w '\u2019()&/]{0,74}" + OPTION_SEPARATOR, line)]
    return [(_option_name(line), "\n".join(lines[index:headings[offset + 1][0]
                if offset + 1 < len(headings) else len(lines)]).rstrip())
            for offset, (index, line) in enumerate(headings)]


def _tree_options(group_id, text):
    """Expose named tree nodes, retaining their parent as a prerequisite.

    The source uses two-space tree indentation. One-space bullets inside
    Fighter's Make do describe crafted items, rather than fighting skills.
    """
    lines = text.splitlines()
    nodes = []
    for index, line in enumerate(lines):
        match = re.match(r"^(\s*)\*\s+(.*?" + OPTION_SEPARATOR + r".*)", line)
        if match:
            indent, content = len(match.group(1)), match.group(2)
            if indent % 2:
                continue
        elif re.match(r"^[\w][^\n]+" + OPTION_SEPARATOR, line):
            indent, content = 0, line
        else:
            continue
        nodes.append((index, indent, content))
    values = []
    for offset, (index, indent, content) in enumerate(nodes):
        end = next((other_index for other_index, other_indent, _ in nodes[offset + 1:]
                    if other_indent <= indent), len(lines))
        values.append((_option_name(content), "\n".join([content, *lines[index + 1:end]]).rstrip()))
    options = _named_options(group_id, values)
    parents = []
    for (_, indent, _), option in zip(nodes, options):
        while parents and parents[-1][0] >= indent:
            parents.pop()
        option["requires"] = [parents[-1][1]] if parents else []
        option["depth"] = len(parents)
        parents.append((indent, option["id"]))
    for offset, ((index, _, content), option) in enumerate(zip(nodes, options)):
        end = nodes[offset + 1][0] if offset + 1 < len(nodes) else len(lines)
        option["ownDetails"] = "\n".join([content, *lines[index + 1:end]]).rstrip()
        option["repeatLimit"] = _repeat_limit(option["ownDetails"])
    return options


def _choices(feature_id, details, allow_plain=False):
    intro = _text(details)
    count = _choice_count(intro)
    catalog_menu = count is None and bool(re.search(r"\bthe following upgrades are available\s*:", intro, re.I))
    if catalog_menu:
        # A printed menu is queryable without inventing its ordinary allowance.
        # Capacity formulas and item construction still follow the source text.
        count = 0
    if count is None:
        return []
    groups = []
    if isinstance(details, dict):
        for name, value in details.items():
            if name in ("desc", "description", "flavor", "name"):
                continue
            options = _options(value)
            if options:
                groups.append((name, options))
    elif isinstance(details, str):
        options = _bullet_options(details, allow_plain) or _heading_options(details)
        if options:
            alternative = re.search(r"\beither\b[^.\n]*\bor\s+learn\b", re.split(r"(?m)^\s*\*\s", details)[0], re.I)
            groups.append(("Upgrade list" if alternative else "Choose features", options))
    result = []
    for label, options in groups:
        group_id = _id(feature_id, "choice", label)
        tree = isinstance(details, str) and re.search(r"\btree\b", re.split(r"(?m)^\s*\*\s", details)[0], re.I)
        result.append({"id": group_id, "label": label, "count": count,
                       "options": _tree_options(group_id, details) if tree else _named_options(group_id, options)})
        if catalog_menu:
            result[-1]["optional"] = True
        if re.search(r"(?:take|choose|select) the same (?:one|option|upgrade) multiple times", intro.split("\n*", 1)[0], re.I):
            for option in result[-1]["options"]:
                option["repeatLimit"] = 100
    return result


def _explicit_levels(heading, details):
    heading_level = re.search(r"(?:\blvl\s+|\blevel\s+)(\d+)\b", heading, re.I)
    if heading_level:
        return [int(heading_level.group(1))]
    # A grant's opening clause can list recurring levels. Do not read costs,
    # spell levels, examples, or child options as the feature's required level.
    intro = _text(details)[:600]
    matches = list(re.finditer(r"\b(?:at|upon reaching|starting at|beginning at|when you reach)\s+"
                      r"((?:\d+(?:st|nd|rd|th)?(?:\s*,\s*|\s+and\s+|\s*,?\s*and\s+)?)+)"
                      r"(?:\s+[a-z-]+)?\s+levels?\b", intro, re.I))
    if matches:
        result = [int(number) for number in re.findall(r"\d+", matches[0].group(1))]
        if len(matches) > 1 and re.search(r"\bagain\b", intro[matches[0].end():matches[1].start()]):
            result.extend(int(number) for number in re.findall(r"\d+", matches[1].group(1)))
        return result
    return []


def _sections(details):
    if not isinstance(details, dict):
        return []
    result = []
    from odnd.character.character_automation import number
    for item in details.get("sections", []):
        if isinstance(item, dict):
            heading = item.get("heading", "")
            levels = [number(item["level"], f"{heading}.level", 1, 100)] if "level" in item else []
            result.append((heading, item.get("body", ""), levels))
    for heading, value in details.items():
        level = re.fullmatch(r"lvl\s+(\d+)", heading, re.I)
        if level and isinstance(value, dict):
            # A level container grants the feature even if the body only describes later improvements.
            result.extend((name, body, sorted({int(level.group(1)), *_explicit_levels(name, body)}))
                          for name, body in value.items())
    return result


def _progression(details):
    for heading, body, _ in _sections(details):
        if "progression" not in heading.lower() or not isinstance(body, dict):
            continue
        columns = body.get("columns", [])
        rows = body.get("rows", [])
        if columns and str(columns[0]).lower() == "level":
            return [{"level": int(row[0]), "values": dict(zip(columns[1:], row[1:]))}
                    for row in rows if row and str(row[0]).isdigit()]
    return []


def _progression_levels(name, progression):
    needle = re.sub(r"[^a-z0-9]", "", name.lower())
    return [row["level"] for row in progression for key, value in row["values"].items()
            if key.lower() == "features" and any(
                re.sub(r"[^a-z0-9]", "", part.lower()) == needle for part in str(value).split(","))]


def _features(entry_id, details, progression=(), default_level=1, origins=None):
    features = []
    occurrences = {}
    for position, (name, body, authored_levels) in enumerate(_sections(details)):
        if isinstance(body, dict) and "columns" in body and "rows" in body:
            continue
        if re.search(r"proficienc|equipment|reference", name, re.I):
            continue
        occurrence = occurrences.get(name, 0)
        occurrences[name] = occurrence + 1
        explicit = authored_levels or _explicit_levels(name, body)
        table_levels = _progression_levels(name, progression)
        # Repeated level identities make each explicitly recurring grant selectable.
        levels = explicit or table_levels or [default_level]
        for level in levels:
            feature_id = _id(entry_id, "feature", name, occurrence, level)
            choices = _choices(feature_id, body, allow_plain=name.lower() == "ability score improvement")
            features.append({"id": feature_id, "name": name, "level": level, "details": body,
                             "choices": choices,
                             "levelSource": "explicit" if explicit else "progression" if table_levels else "fallback"})
            if origins is not None:
                origins.setdefault(position, []).append(features[-1])
    return features


def _profile(details):
    parts = [value for key, value in details.items() if "proficienc" in key.lower() and isinstance(value, str)]
    parts.extend(body for name, body, _ in _sections(details) if "proficienc" in name.lower() and isinstance(body, str))
    fields = {}
    for line in "\n".join(parts).splitlines():
        if ":" in line:
            key, value = line.split(":", 1)
            fields[key.strip().lower()] = value.strip()
    die = re.search(r"\bd\d+\b", fields.get("hit dice", fields.get("hit die", "")), re.I)
    # The source writes 1d10; keep only its die size, with no HP formula.
    if not die:
        die = re.search(r"d\d+\b", fields.get("hit dice", fields.get("hit die", "")), re.I)
    skills = fields.get("skills", "")
    count = re.search(r"\b(" + COUNT_PATTERN + r")\b", skills, re.I)
    available = [skill for skill in skill_names() if re.search(r"\b" + re.escape(skill) + r"\b", skills, re.I)]
    if re.search(r"choose any", skills, re.I):
        available = list(skill_names())
    return {"hitDie": die.group().lower() if die else "", "saves": _abilities(fields.get("saving throws", "")),
            "proficiencies": {"armor": fields.get("armor", fields.get("armor proficiencies", "")),
                              "weapons": fields.get("weapons", ""), "tools": fields.get("tools", "")},
            "skillChoice": {"count": _number(count.group(1)), "options": available} if count and available else None}


def _casting(features):
    result = []
    for feature in features:
        if not re.search(r"spellcasting|magical talent|cantrips", feature["name"], re.I):
            continue
        for sentence in re.split(r"[.\n]", _text(feature["details"])):
            if re.search(r"casting (?:attribute|modifier|ability score)", sentence, re.I):
                result.extend(code for code in _abilities(sentence) if code not in result)
    return result


def _casting_metadata(details, progression, features, settings):
    from odnd.character.class_mechanics import compile_casting
    return compile_casting(settings.get("casting"), _sections(details), progression, features)


def _notes(details):
    return "\n".join(str(details[key]) for key in ("draft_note", "notes", "note") if details.get(key))


def _class(entry_id, entry, origins=None):
    details = entry["details"]
    progression = _progression(details)
    features = _features(entry_id, details, progression, origins=origins)
    settings = entry.get("classMechanics", {})
    table_levels = [row["level"] for row in progression
                    if any("archetype" in str(value).lower() for key, value in row["values"].items() if key.lower() == "features")]
    prose_levels = sorted({feature["level"] for feature in features
                           if "archetype" in feature["name"].lower() and feature["levelSource"] == "explicit"})
    notes = _notes(details)
    warnings = [notes] if notes else []
    if table_levels and prose_levels and table_levels != prose_levels:
        warnings.append("Archetype levels differ between progression table and explicit feature prose; review the source.")
    for name in ("Ability score improvement",):
        table = _progression_levels(name, progression)
        prose = [feature["level"] for feature in features if feature["name"].lower() == name.lower()
                 and feature["levelSource"] == "explicit"]
        if table and prose and table != prose:
            warnings.append("Ability score improvement levels differ between progression table and feature prose; review the source.")
    return {"id": entry_id, "entryId": entry_id, "name": entry["name"], **_profile(details),
            "castingAbilities": settings["casting"]["abilities"] if "casting" in settings else _casting(features),
            "casting": _casting_metadata(details, progression, features, settings),
            "multiclassTraining": settings.get("multiclassTraining"),
            "archetypeLevels": table_levels or prose_levels,
            "progression": progression, "features": features, "description": details.get("description", details.get("Description", "")),
            "notes": notes, "warnings": warnings}


def _race(entry_id, entry, origins=None):
    details = entry["details"]
    fixed, choices = _race_bonuses(entry_id, details.get("attribute_bonuses", []))
    traits = []
    occurrences = {}
    for position, trait in enumerate(details.get("traits", [])):
        name = trait.get("name", "")
        occurrence = occurrences.get(name, 0)
        occurrences[name] = occurrence + 1
        feature_id = _id(entry_id, "trait", name, occurrence)
        traits.append({"id": feature_id, "name": name, "level": 1, "details": trait,
                       "choices": _choices(feature_id, trait)})
        if origins is not None:
            origins[position] = [traits[-1]]
    speed = re.search(r"\d+(?:\.\d+)?", str(details.get("speed", "")))
    return {"id": entry_id, "entryId": entry_id, "name": entry["name"], "description": details.get("description", ""),
            "speed": float(speed.group()) if speed else None, "size": str(details.get("size", "")).lower(),
            "abilityBonuses": fixed, "abilityChoices": choices, "traits": traits,
            "proficiencies": details.get("proficiencies", []), "notes": _notes(details)}


def _level_notes(text):
    """Keep explicit level-dependent clauses for the active-rule summary."""
    if not isinstance(text, str):
        return []
    notes = []
    for paragraph in re.split(r"\n\s*\n", text):
        if not re.search(r"\b(?:at|reaching|every)\b.*?\blevel", paragraph, re.I):
            continue
        levels = sorted({int(n) for n in re.findall(r"\b(\d+)(?:st|nd|rd|th)\b", paragraph)})
        if levels:
            notes.append({"levels": levels, "text": paragraph.strip()})
    return notes


def _upgrade_choice_levels(text):
    levels = {int(n) for n in re.findall(r"\b(\d+)(?:st|nd|rd|th)\b", text)}
    number = r"\d+(?:st|nd|rd|th)?"
    level_list = rf"{number}(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+){number})*"
    unit = r"(?:character\s+)?(?:levels?|lvls?)"
    for pattern in (rf"\b({level_list})\s+{unit}\b", rf"\b{unit}\s+({level_list})\b"):
        for match in re.finditer(pattern, text, re.I):
            levels.update(int(n) for n in re.findall(r"\d+", match[1]))
    return sorted(levels)


def _spell_progressions(sections):
    profiles = []
    for section in sections:
        if section["key"] != "spells":
            continue
        for entry in section["entries"]:
            details = entry["details"]
            kind = spell_progression_kind(entry["group"])
            if not kind or not isinstance(details, dict):
                continue
            raw = details.get("upgrades", "")
            if not isinstance(raw, str) or not raw.strip():
                continue
            entry_id = rule_entry_id('spells', entry)
            structured = entry.get("spellUpgrades", {})
            # Ordinary slot-scaling prose is not a permanent upgrade list.
            if kind == 'spell' and not structured:
                continue
            profile = {"id": node_id(entry_id, 'upgrades'), "entryId": entry_id, "name": entry["name"],
                       "kind": kind, "source": raw}
            if "meta" in structured:
                meta = structured["meta"]
                prefix = meta["desc"]
                profile.update(id=meta["id"], label=meta["name"], intro=prefix)
                choices = [{"id": option["id"], "name": option["name"], "details": option["desc"],
                            "ownDetails": option["desc"], "repeatLimit": option["repeatLimit"],
                            **{field: option[field] for field in ("requires", "excludes") if field in option}}
                           for option in structured["items"]]
            else:
                if structured:
                    prefix = structured["description"]
                    options = structured["options"]
                else:
                    normalized = re.sub(r"(?<!\n)\s+\*\s+", "\n* ", raw)
                    if normalized.lstrip().startswith("*"):
                        normalized = "\n" + normalized.lstrip()
                    prefix = normalized.split("\n* ", 1)[0]
                    options = [
                        {"id": node_id(entry_id, 'upgrade', index), "description": chunk.strip()}
                        for index, chunk in enumerate(re.split(r"\n\s*\*\s+", normalized)[1:])
                    ]
                choices = []
                for option in options:
                    own = option["description"]
                    choices.append({"id": option["id"], "name": own, "details": own, "ownDetails": own,
                                    "repeatLimit": option.get("repeatLimit", _repeat_limit(own))})
            choice_clause = re.search(r"[^.\n]*(?:choose|pick)[^.\n]*upgrade[^.\n]*|[^.\n]*improved in one of two ways[^.\n]*", prefix, re.I)
            levels = []
            skill_unlock = structured.get('meta', {}).get('unlock')
            if skill_unlock:
                profile['skillUnlock'] = skill_unlock
            if choices and choice_clause and not skill_unlock and not re.search(r'\bspell(?: slot)? (?:levels?|lvls?)\b', choice_clause[0], re.I):
                levels = _upgrade_choice_levels(choice_clause[0])
                if not levels and re.search(r"those levels", choice_clause[0], re.I):
                    levels = _upgrade_choice_levels(prefix)
                if (not levels
                        and re.search(r"\b(?:choose|pick)\s+(?:one|an?|1)\s+upgrade\b", choice_clause[0], re.I)
                        and re.search(r"\bwhen\s+(?:you\s+learn|learning)\s+(?:this|the)\s+(?:spell|cantrip|hex)\b", choice_clause[0], re.I)):
                    # The builder offers this immediate pick only while the spell is known.
                    levels = [1]
            automatic = []
            for paragraph in re.split(r"(?<=\.)\s+|\n\s*\n", prefix):
                if kind == 'spell' and re.search(r'\bspell(?: slot)? levels?\b', paragraph, re.I):
                    continue
                if re.search(r"(?:choose|pick).*upgrade|improved in one of two ways", paragraph, re.I):
                    continue
                schedule = sorted({int(n) for n in re.findall(r"\b(\d+)(?:st|nd|rd|th)\b", paragraph)})
                if paragraph.strip():
                    automatic.append({"levels": schedule or [1], "text": paragraph.strip()})
            if kind == 'spell' and not choices and not automatic:
                continue
            profile.update(levels=levels, options=choices, automatic=automatic)
            profiles.append(profile)
    return profiles


def compile_character_rules(sections):
    with using(getattr(sections, 'configuration', None)), using_references(getattr(sections, 'references', None)):
        return _compile_character_rules(sections)


def _archetype_stage(entry, parent, features):
    """Resolve one parent-class slot without changing the feature progression."""
    from odnd.character.character_automation import number

    slots = sorted(set(parent["archetypeLevels"]))
    details = entry["details"]
    if "archetype_level" in details:
        level = number(details["archetype_level"], f"{entry['name']}.archetype_level", 1, 100)
        if level not in slots:
            raise ValueError(f"{entry['name']}.archetype_level must identify a {parent['name']} archetype slot")
        return level, "declared", []

    # Native parent menus can place a path before its first printed feature.
    # Match the named option, including ordinary spelling/spacing variations,
    # rather than maintaining a second registry of class or archetype names.
    identity = lambda value: re.sub(r"[\W_]+", "", value.casefold())
    menu_levels = {feature["level"] for feature in parent["features"]
                   if "archetype" in feature["name"].casefold() and feature["level"] in slots
                   and isinstance(feature["details"], str)
                   and any(identity(name) == identity(entry["name"])
                           for name, _ in _bullet_options(feature["details"], allow_plain=True))}
    if len(menu_levels) > 1:
        raise ValueError(f"{entry['name']}: conflicting parent archetype levels {sorted(menu_levels)}")
    if menu_levels:
        return next(iter(menu_levels)), "parent menu", []

    explicit = [feature["level"] for feature in features if feature["levelSource"] == "explicit"]
    if not explicit:
        return min(slots, default=1), "parent fallback", [
            "No explicit archetype stage; using the parent's earliest archetype slot. Review source status."]
    first = min(explicit)
    if first in slots:
        return first, "explicit", []
    # Preserve the first slot that the previous eligibility contract allowed.
    # A feature printed between slots does not authorize moving the archetype
    # into the earlier slot; leave that rules question for an author review.
    level = next((slot for slot in slots if slot >= first), None)
    if level is None:
        return None, "unresolved", [
            f"No {parent['name']} archetype slot can grant the first explicit feature at level {first}. "
            "Review the archetype's intended stage."]
    return level, "first legal slot", [
        f"The first explicit feature is at {parent['name']} level {first}, rather than an archetype slot. "
        f"Using the first previously eligible slot ({level}); review the archetype's intended stage."]


def compile_owners(sections, origins=None):
    """Build the actual class, archetype and ancestry rows, optionally tracing their source positions."""
    result = {"races": [], "classes": [], "archetypes": []}
    archetypes = []
    for section in sections:
        for entry in section["entries"]:
            source_id = rule_entry_id(section["key"], entry)
            trace = origins.setdefault(source_id, {}) if origins is not None else None
            if section["key"] == "races":
                result["races"].append(_race(source_id, entry, origins=trace))
            elif section["key"] == "classes":
                if entry["group"] == "Base class":
                    result["classes"].append(_class(source_id, entry, origins=trace))
                elif re.search(r" archetypes?$", entry["group"], re.I):
                    archetypes.append((source_id, entry))
    classes = {item['name'].lower(): item for item in result['classes']}
    for entry_id, entry in archetypes:
        parent_name = re.sub(r" archetypes?$", "", entry["group"], flags=re.I)
        parent = classes.get(parent_name.lower())
        if parent is None:
            raise ValueError(f"Archetype {entry['name']!r} has no base class {parent_name!r}")
        fallback = min(parent["archetypeLevels"], default=1)
        details = entry["details"]
        trace = origins.setdefault(entry_id, {}) if origins is not None else None
        features = _features(entry_id, details, default_level=fallback, origins=trace)
        level, level_source, warnings = _archetype_stage(entry, parent, features)
        notes = _notes(details)
        result["archetypes"].append({"id": entry_id, "entryId": entry_id, "name": entry["name"],
                                     "className": parent["name"], "archetypeLevel": level,
                                     "archetypeLevelSource": level_source, "features": features,
                                     "status": str(details.get("status", "")), "notes": notes,
                                     "description": details.get("description", ""),
                                     "warnings": warnings})
    return result


def _compile_character_rules(sections):
    """Return portable, deterministic metadata using compendium entry identities."""
    from odnd.character.character_automation import apply

    result = compile_owners(sections)
    result['spellProgressions'] = _spell_progressions(sections)
    from odnd.character.class_list_layouts import apply_layouts
    from odnd.character.class_mechanics import apply_recurring, resolve_modifiers
    inherited_options = apply_layouts(result, sections)
    settings_by_class = {rule_entry_id("classes", entry): entry.get("classMechanics", {})
                         for section in sections if section["key"] == "classes" for entry in section["entries"]}
    for cls in result["classes"]:
        apply_recurring(settings_by_class[cls["id"]], cls["features"], cls["progression"])
    for owner in result['classes'] + result['archetypes'] + result['races']:
        for feature in owner.get('features', owner.get('traits', [])):
            feature['levelNotes'] = _level_notes(feature.get('details', '').split('\n* ')[0] if isinstance(feature.get('details'), str) else '')
            for group in feature.get('choices', []):
                for option in group['options']:
                    option['levelNotes'] = _level_notes(option.get('ownDetails', option.get('details', '')))
    resolve_modifiers(result, inherited_options)
    apply(result, sections, inherited_options=inherited_options)
    return result
