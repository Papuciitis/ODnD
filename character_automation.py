"""Validate declarative character mechanics without interpreting rule prose.

Declarations may be inline on a compendium entry or in character-automation.yaml.
The character compiler resolves their references after creating stable source IDs.
"""

from copy import deepcopy
import json
from rules_configuration import ability_codes, tradition_ids


ABILITIES = set(ability_codes())
NUMERIC_EFFECTS = {
    "ac", "block", "combatBlock", "blockCheck", "dexBlock", "hpFlat", "hpPerLevel",
    "restDice", "speed", "initiative", "weaponAttack", "weaponDamage", "damage",
    "spellAttack", "spellSave", "deathSaveSlots", "deathSaveBonus", "knownSpells",
    "occultSlots", "fullSlots", "eachSlotLevel", "metamagicMaximum",
    "armorBulkReduction", "armorSlowReduction",
}
MAP_EFFECTS = {"abilities", "skills", "skillBonuses", "saveBonuses", "abilitySkillBonuses", "slots", "reductions"}
LIST_EFFECTS = {"resistances", "immunities", "languages"}
BOOLEAN_EFFECTS = {"offHandAbilityDamage", "ignoreArmorSlow"}
EQUIPMENT_PREDICATES = {'armor', 'no-armor', 'light-or-no-armor', 'medium-or-heavy-armor', 'heavy-armor', 'shield', 'no-weapons-or-shield', 'weapons-or-shield', 'armor-and-rest-dice'}
EQUIPMENT_BONUSES = {'ac', 'armorBlock', 'combatBlock', 'blockCheck', 'speed', 'strSave', 'dexSave'}
PROFICIENCIES = {"armor", "weapons", "tools", "languages"}
CHOICE_TYPES = {"select", "text", "ability", "skill", "spell", "upgrade-target", "weapon-group", "derived-count"}


def obj(value, label):
    if not isinstance(value, dict):
        raise ValueError(f"{label} must be a mapping")
    return value


def keys(value, allowed, label):
    obj(value, label)
    unexpected = value.keys() - set(allowed)
    if unexpected:
        raise ValueError(f"{label}: unsupported fields {', '.join(sorted(unexpected))}")


def text(value, label):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{label} must be nonempty text")
    return value


def items(value, label):
    if not isinstance(value, list):
        raise ValueError(f"{label} must be a list")
    return value


def number(value, label, minimum=-1000000, maximum=1000000):
    if isinstance(value, bool):
        raise ValueError(f"{label} must be an integer")
    try:
        result = int(value)
    except (TypeError, ValueError):
        raise ValueError(f"{label} must be an integer") from None
    if str(result) != str(value) or not minimum <= result <= maximum:
        raise ValueError(f"{label} must be an integer from {minimum} to {maximum}")
    return result


def flag(value, label):
    if value is True or value == "true":
        return True
    if value is False or value == "false":
        return False
    raise ValueError(f"{label} must be true or false")


def condition(value, label):
    keys(value, {"all", "any", "not", "choice", "includes", "level", "basis", "ability", "minimum", "skill", "rank", "class"}, label)
    if "all" in value or "any" in value:
        if len(value) != 1:
            raise ValueError(f"{label}: all/any cannot mix with another condition")
        key = next(iter(value))
        rows = items(value[key], label)
        if not rows:
            raise ValueError(f"{label}: all/any conditions must not be empty")
        return {key: [condition(row, label + "." + key) for row in rows]}
    if "not" in value:
        if len(value) != 1:
            raise ValueError(f"{label}: not needs one condition")
        return {"not": condition(value["not"], label + ".not")}
    if "choice" in value:
        keys(value, {"choice", "includes"}, label)
        return {"choice": text(value["choice"], label), "includes": text(value.get("includes"), label)}
    if "class" in value:
        keys(value, {"class", "level"}, label)
        return {"class": text(value["class"], label), "level": number(value.get("level", 1), label, 1, 100)}
    if "level" in value:
        keys(value, {"level", "basis"}, label)
        basis = value.get("basis", "source")
        if basis not in {"source", "character"}:
            raise ValueError(f"{label}: level basis must be source or character")
        return {"level": number(value["level"], label, 1, 100), "basis": basis}
    if "ability" in value:
        keys(value, {"ability", "minimum"}, label)
        if value["ability"] not in ABILITIES:
            raise ValueError(f"{label}: unknown ability")
        return {"ability": value["ability"], "minimum": number(value.get("minimum"), label, 0, 100)}
    if "skill" in value:
        keys(value, {"skill", "rank"}, label)
        return {"skill": text(value["skill"], label), "rank": number(value.get("rank", 1), label, 0, 3)}
    raise ValueError(f"{label}: unsupported condition")


def dependencies(value):
    if not value:
        return set()
    if "choice" in value:
        return {value["choice"]}
    return set().union(*(dependencies(child) for key in ("all", "any") for child in value.get(key, [])),
                       dependencies(value["not"]) if "not" in value else set())


def per_choice(value, label):
    keys(value, {"choice", "includes"}, label)
    return {"choice": text(value.get("choice"), label), "includes": text(value.get("includes"), label)}


def effects(value, label):
    result = {}
    for key, raw in obj(value, label).items():
        if key == 'equipmentRules':
            result[key] = []
            for rule in items(raw, label):
                keys(rule, {'source', 'when', 'effects', 'upgrades'}, label)
                if rule.get('when') not in EQUIPMENT_PREDICATES:
                    raise ValueError(f'{label}: unsupported equipment predicate')
                row = {'when': rule['when'], 'effects': equipment_effects(rule.get('effects'), label)}
                if 'source' in rule:
                    row['source'] = text(rule['source'], label)
                if 'upgrades' in rule:
                    row['upgrades'] = []
                    previous = 0
                    for upgrade in items(rule['upgrades'], label):
                        keys(upgrade, {'level', 'effects'}, label)
                        level = number(upgrade.get('level'), label, 1, 100)
                        if level <= previous:
                            raise ValueError(f'{label}: equipment upgrade levels must be ascending and unique')
                        previous = level
                        row['upgrades'].append({'level': level, 'effects': equipment_effects(upgrade.get('effects'), label)})
                result[key].append(row)
        elif key in NUMERIC_EFFECTS:
            result[key] = number(raw, label + "." + key)
        elif key in MAP_EFFECTS:
            result[key] = {text(name, label): number(amount, label) for name, amount in obj(raw, label).items()}
            if key in {"abilities", "saveBonuses", "abilitySkillBonuses"} and result[key].keys() - ABILITIES:
                raise ValueError(f"{label}.{key}: unknown ability")
        elif key in LIST_EFFECTS:
            result[key] = [text(item, label) for item in items(raw, label)]
        elif key in BOOLEAN_EFFECTS:
            result[key] = flag(raw, label)
        elif key == "castingTradition" and raw in set(tradition_ids()) | {"any"}:
            result[key] = raw
        else:
            raise ValueError(f"{label}: unsupported effect {key!r}")
    return result


def equipment_effects(value, label):
    keys(value, EQUIPMENT_BONUSES, label)
    if not value:
        raise ValueError(f'{label}: equipment bonus must not be empty')
    return {key: number(amount, label) for key, amount in value.items()}


def selector(value, label):
    keys(value, {"entry", "feature", "level", "group", "option", "choice"}, label)
    result = deepcopy(value)
    if "entry" in result:
        entry = items(result["entry"], label + ".entry")
        if len(entry) != 3 or any(not isinstance(part, str) for part in entry):
            raise ValueError(f"{label}: entry must be [section, group, name]")
    for key in {"feature", "group", "option", "choice"} & result.keys():
        text(result[key], label + "." + key)
    if "level" in result:
        result["level"] = number(result["level"], label, 1, 100)
    return result


def mechanics(value, label):
    keys(value, {"label", "choices", "effects", "grants", "baseGrants", "featGrants", "grantsFeat", "featRestriction", "notes", "proficiencies", "repeatLimit", "repeatRequirements", "prerequisites", "abilityIncrease", "manual"}, label)
    result = deepcopy(value)
    if "manual" in result:
        text(result["manual"], label + ".manual")
        if result.keys() - {"manual", "label", "notes"}:
            raise ValueError(f"{label}: a manual rule cannot also declare automatic mechanics")
    for key in ("notes", "repeatRequirements"):
        if key in result:
            result[key] = [text(item, label + "." + key) for item in items(result[key], label)]
    if "repeatLimit" in result:
        result["repeatLimit"] = number(result["repeatLimit"], label, 1, 100)
    if "abilityIncrease" in result:
        result["abilityIncrease"] = flag(result["abilityIncrease"], label)
    if "grantsFeat" in result:
        result["grantsFeat"] = number(result["grantsFeat"], label + ".grantsFeat", 1, 100)
        if "prerequisites" in result:
            raise ValueError(f"{label}: existing-picker feat grants are unconditional; use featGrants for prerequisites")
    if "featRestriction" in result:
        if "grantsFeat" not in result or result["featRestriction"] != "no-ability-increase":
            raise ValueError(f"{label}: featRestriction requires grantsFeat and the supported no-ability-increase restriction")
    if "prerequisites" in result:
        result["prerequisites"] = condition(result["prerequisites"], label + ".prerequisites")
        if dependencies(result["prerequisites"]):
            raise ValueError(f"{label}: prerequisites cannot depend on the source's own choices")
        if result.get("baseGrants"):
            raise ValueError(f"{label}: conditional rules must use grants, not unconditional baseGrants")
    if "label" in result:
        text(result["label"], label + ".label")
    if "proficiencies" in result:
        keys(result["proficiencies"], PROFICIENCIES, label + ".proficiencies")
        result["proficiencies"] = {key: [text(item, label) for item in items(values, label)] for key, values in result["proficiencies"].items()}
    choices = []
    for raw in items(result.get("choices", []), label + ".choices"):
        keys(raw, {"key", "label", "type", "count", "countByLevel", "countFrom", "excludeChoices", "satisfiedBy", "levelBasis", "options", "abilities", "includeCastingAbilities", "rankBelow", "rankAtLeast", "basis", "divisor", "rounding", "when", "perChoice", "optional", "upgradeable", "repeat", "level", "maximumLevel", "traditions", "grantSpell", "targetMode", "baseFeature"}, label + ".choice")
        row = deepcopy(raw)
        text(row.get("key"), label + ".choice.key")
        if not row["key"].replace("-", "").replace("_", "").isalnum() or row["key"].endswith("-sources"):
            raise ValueError(f"{label}: invalid or reserved choice key")
        text(row.get("label"), label + ".choice.label")
        row["type"] = row.get("type", "select")
        if row["type"] not in CHOICE_TYPES:
            raise ValueError(f"{label}: unsupported choice type {row['type']!r}")
        common = {"key", "label", "type", "count", "countByLevel", "countFrom", "excludeChoices", "satisfiedBy", "levelBasis", "when", "perChoice", "optional", "upgradeable", "repeat"}
        specific = {"select": {"options"}, "text": set(), "ability": {"abilities", "includeCastingAbilities"}, "skill": {"rankBelow", "rankAtLeast"}, "spell": {"level", "maximumLevel", "traditions", "grantSpell"}, "upgrade-target": {"targetMode", "baseFeature"}, "weapon-group": set(), "derived-count": {"basis", "divisor", "rounding"}}
        unexpected = row.keys() - common - specific[row["type"]]
        if unexpected:
            raise ValueError(f"{label}: unsupported fields for {row['type']}: {', '.join(sorted(unexpected))}")
        if row["key"] in {"__proto__", "constructor", "prototype"}:
            raise ValueError(f"{label}: reserved choice key")
        row["count"] = number(row.get("count", 1), label, 0, 100)
        for key in ("excludeChoices", "satisfiedBy"):
            if key in row:
                row[key] = [text(value, label + "." + key) for value in items(row[key], label)]
                if len(row[key]) != len(set(row[key])) or row["key"] in row[key]:
                    raise ValueError(f"{label}: duplicate or self-referencing {key}")
        if "countFrom" in row:
            text(row["countFrom"], label + ".countFrom")
            if any(key in raw for key in ("count", "countByLevel", "perChoice")) or flag(row.get("upgradeable", False), label):
                raise ValueError(f"{label}: countFrom cannot also expand or declare a count")
        for key in ("optional", "upgradeable", "repeat"):
            if key in row:
                row[key] = flag(row[key], label)
        if "when" in row:
            row["when"] = condition(row["when"], label + ".when")
        if "perChoice" in row:
            row["perChoice"] = per_choice(row["perChoice"], label + ".perChoice")
        if row.get("levelBasis", "source") not in {"source", "character"}:
            raise ValueError(f"{label}: unknown level basis")
        if "countByLevel" in row:
            rows = items(row["countByLevel"], label)
            row["countByLevel"] = []
            for count in rows:
                keys(count, {"level", "count"}, label)
                row["countByLevel"].append({"level": number(count.get("level"), label, 1, 100), "count": number(count.get("count"), label, 0, 100)})
            levels = [item["level"] for item in row["countByLevel"]]
            if levels != sorted(set(levels)):
                raise ValueError(f"{label}: countByLevel levels must be unique and ascending")
        if row["type"] == "select":
            options = []
            for item in items(row.get("options"), label + ".options"):
                keys(item, {"id", "name", "details", "requires", "repeatLimit", "effects"}, label + ".option")
                item = deepcopy(item)
                text(item.get("id"), label + ".option.id")
                text(item.get("name"), label + ".option.name")
                if "effects" in item:
                    item["effects"] = effects(item["effects"], label + ".option.effects")
                if "repeatLimit" in item:
                    item["repeatLimit"] = number(item["repeatLimit"], label, 1, 100)
                item["requires"] = [text(name, label) for name in items(item.get("requires", []), label)]
                options.append(item)
            ids = [item["id"] for item in options]
            if len(ids) != len(set(ids)):
                raise ValueError(f"{label}: duplicate option ID")
            for item in options:
                if set(item["requires"]) - set(ids) or item["id"] in item["requires"]:
                    raise ValueError(f"{label}: unknown or self-referencing option prerequisite")
            checked, pending = set(), set()
            def check_option(key):
                if key in pending:
                    raise ValueError(f"{label}: circular option prerequisite")
                if key in checked:
                    return
                pending.add(key)
                for required in next(item for item in options if item["id"] == key)["requires"]:
                    check_option(required)
                pending.remove(key)
                checked.add(key)
            for key in ids:
                check_option(key)
            row["options"] = options
        if row["type"] == "ability":
            row["abilities"] = items(row.get("abilities", sorted(ABILITIES)), label)
            if set(row["abilities"]) - ABILITIES:
                raise ValueError(f"{label}: unknown ability choice")
            if "includeCastingAbilities" in row:
                row["includeCastingAbilities"] = flag(row["includeCastingAbilities"], label)
        if "rankBelow" in row:
            row["rankBelow"] = number(row["rankBelow"], label, 1, 3)
        if "rankAtLeast" in row:
            row["rankAtLeast"] = number(row["rankAtLeast"], label, 1, 3)
            if "rankBelow" in row and row["rankAtLeast"] >= row["rankBelow"]:
                raise ValueError(f"{label}: skill rank range is empty")
        if row["type"] == "derived-count":
            if row.get("basis") != "proficiency" or row.get("rounding", "choice") != "choice":
                raise ValueError(f"{label}: unsupported derived count basis or rounding")
            row["divisor"] = number(row.get("divisor"), label + ".divisor", 1, 100)
            row["rounding"] = "choice"
            if row["count"] != 1 or any(key in raw for key in ("countFrom", "countByLevel", "perChoice")) or row.get("upgradeable") or row.get("repeat"):
                raise ValueError(f"{label}: a derived count cannot expand")
        if row["type"] == "spell":
            row["level"] = number(row.get("level"), label, 0, 20)
            if isinstance(row.get("maximumLevel"), dict):
                maximum = row["maximumLevel"]
                keys(maximum, {"castingTradition", "fallback"}, label + ".maximumLevel")
                if maximum.get("castingTradition") not in tradition_ids():
                    raise ValueError(f"{label}: unknown maximum casting tradition")
                maximum["fallback"] = number(maximum.get("fallback", 1), label + ".fallback", 0, 20)
            elif "maximumLevel" in row and row["maximumLevel"] != "casting":
                row["maximumLevel"] = number(row["maximumLevel"], label + ".maximumLevel", row["level"], 20)
            row["traditions"] = items(row.get("traditions", sorted(tradition_ids())), label)
            if set(row["traditions"]) - set(tradition_ids()):
                raise ValueError(f"{label}: unknown spell tradition")
            if "grantSpell" in row:
                grant = row["grantSpell"]
                keys(grant, {"ability", "abilityChoice", "abilityMaximum", "resource", "notes"}, label + ".grantSpell")
                if grant.get("ability", "wis") not in ABILITIES:
                    raise ValueError(f"{label}: unknown spellcasting ability")
                if "abilityMaximum" in grant:
                    abilities = items(grant["abilityMaximum"], label + ".abilityMaximum")
                    if not abilities or set(abilities) - ABILITIES or len(abilities) != len(set(abilities)):
                        raise ValueError(f"{label}: invalid highest-ability selection")
                    if "ability" in grant or "abilityChoice" in grant:
                        raise ValueError(f"{label}: conflicting spellcasting ability sources")
                if "abilityChoice" in grant:
                    text(grant["abilityChoice"], label + ".abilityChoice")
                if "notes" in grant:
                    text(grant["notes"], label + ".grantSpell.notes")
                if grant.get("resource", "manual") not in {"manual", "restDice", "free"}:
                    raise ValueError(f"{label}: unsupported spell resource")
        if row["type"] == "upgrade-target":
            mode = row.get("targetMode", "upgrades")
            if mode not in {"upgrades", "ancestry-or-feat", "earlier-archetype"}:
                raise ValueError(f"{label}: unknown target selector")
            row["targetMode"] = mode
            if "baseFeature" in row:
                text(row["baseFeature"], label + ".baseFeature")
        choices.append(row)
    by_key = {row["key"]: row for row in choices}
    if len(by_key) != len(choices):
        raise ValueError(f"{label}: duplicate choice key")
    ordered, visiting = [], set()
    def visit(key):
        if key in visiting:
            raise ValueError(f"{label}: circular choice dependency at {key!r}")
        if any(item["key"] == key for item in ordered):
            return
        if key not in by_key:
            raise ValueError(f"{label}: missing choice {key!r}")
        visiting.add(key)
        field = by_key[key]
        count_from = field.get("countFrom")
        if count_from and (count_from not in by_key or by_key[count_from]["type"] != "derived-count"):
            raise ValueError(f"{label}: countFrom must reference a derived-count choice")
        if set(field.get("satisfiedBy", [])) - by_key.keys():
            raise ValueError(f"{label}: satisfiedBy references a missing choice")
        ability_choice = field.get("grantSpell", {}).get("abilityChoice")
        if ability_choice:
            target = by_key.get(ability_choice, {})
            if target.get("type") != "ability" or target.get("count") != 1 or target.get("countFrom") or target.get("perChoice") or target.get("upgradeable") or any(row["count"] != 1 for row in target.get("countByLevel", [])):
                raise ValueError(f"{label}: spellcasting ability must reference a single ability choice")
        if ability_choice and "ability" in field["grantSpell"] and field["grantSpell"]["ability"] not in by_key[ability_choice]["abilities"]:
            raise ValueError(f"{label}: default spellcasting ability is not an allowed choice")
        for dependency in dependencies(field.get("when")) | dependencies(field.get("perChoice")) | set(field.get("excludeChoices", [])) | ({count_from} if count_from else set()) | ({ability_choice} if ability_choice else set()):
            visit(dependency)
        visiting.remove(key)
        ordered.append(by_key[key])
    for key in by_key:
        visit(key)
    result["choices"] = ordered
    def check_condition(test):
        if not test:
            return
        if "choice" in test:
            if test["choice"] not in by_key:
                raise ValueError(f"{label}: missing condition choice {test['choice']!r}")
            field = by_key[test["choice"]]
            options = [item["id"] for item in field.get("options", [])] if field["type"] == "select" else field.get("abilities") if field["type"] == "ability" else None
            if options is not None and test["includes"] not in options:
                raise ValueError(f"{label}: unknown condition option {test['includes']!r}")
        for key in ("all", "any"):
            for child in test.get(key, []):
                check_condition(child)
        if "not" in test:
            check_condition(test["not"])
    for field in choices:
        check_condition(field.get("when"))
        check_condition(field.get("perChoice"))
    declared = []
    for raw in items(result.get("effects", []), label + ".effects"):
        keys(raw, {"add", "target", "choice", "amount", "when", "suffix"}, label + ".effect")
        row = deepcopy(raw)
        if "add" in row:
            if row.keys() - {"add", "when"}:
                raise ValueError(f"{label}: fixed and selected effects cannot be mixed")
            row["add"] = effects(row["add"], label)
        else:
            if row.get("target") not in MAP_EFFECTS | {"proficiencies." + name for name in PROFICIENCIES} | {"weaponGroups", "removedSkills"}:
                raise ValueError(f"{label}: unsupported selected effect target")
            if row.get("choice") not in by_key:
                raise ValueError(f"{label}: selected effect references a missing choice")
            row["amount"] = number(row.get("amount", 1), label)
            if row["target"] in {"weaponGroups", "removedSkills"} and row["amount"] != 1:
                raise ValueError(f"{label}: selected training effects do not support a numeric amount")
            if "suffix" in row:
                if not row["target"].startswith("proficiencies."):
                    raise ValueError(f"{label}: suffix requires a selected proficiency target")
                text(row["suffix"], label + ".suffix")
        if "when" in row:
            row["when"] = condition(row["when"], label)
            check_condition(row["when"])
            if dependencies(row["when"]) - by_key.keys():
                raise ValueError(f"{label}: effect references a missing condition choice")
        declared.append(row)
    result["effects"] = declared
    feat_grants = []
    for raw in items(result.get("featGrants", []), label + ".featGrants"):
        keys(raw, {"key", "label", "count", "when", "perChoice", "noAbilityIncrease"}, label + ".featGrant")
        row = deepcopy(raw)
        text(row.get("key"), label + ".featGrant.key")
        row["count"] = number(row.get("count", 1), label, 1, 20)
        if "noAbilityIncrease" in row:
            row["noAbilityIncrease"] = flag(row["noAbilityIncrease"], label)
        if "when" in row:
            row["when"] = condition(row["when"], label)
            check_condition(row["when"])
            if dependencies(row["when"]) - by_key.keys():
                raise ValueError(f"{label}: feat grant references a missing choice")
        if "perChoice" in row:
            row["perChoice"] = per_choice(row["perChoice"], label)
            check_condition(row["perChoice"])
        feat_grants.append(row)
    if len({row["key"] for row in feat_grants}) != len(feat_grants):
        raise ValueError(f"{label}: duplicate feat grant key")
    result["featGrants"] = feat_grants
    for key in ("grants", "baseGrants"):
        grants = []
        for raw in items(result.get(key, []), label + "." + key):
            keys(raw, {"target", "from", "count", "countByLevel", "when", "perChoice", "ownerKey"}, label + ".grant")
            row = deepcopy(raw)
            row["count"] = number(row.get("count", 1), label, 1, 100)
            if "countByLevel" in row:
                progression = []
                for step in items(row["countByLevel"], label):
                    keys(step, {"level", "count"}, label)
                    progression.append({"level": number(step.get("level"), label, 1, 100), "count": number(step.get("count"), label, 0, 100)})
                levels = [step["level"] for step in progression]
                if levels != sorted(set(levels)):
                    raise ValueError(f"{label}: grant levels must be unique and ascending")
                row["countByLevel"] = progression
            if row.get("ownerKey", "grant") not in {"source", "grant"}:
                raise ValueError(f"{label}: unknown grant ownership mode")
            if ("target" in row) == ("from" in row):
                raise ValueError(f"{label}: grant needs exactly one target or selection")
            if "target" in row:
                row["target"] = selector(row["target"], label)
            elif row["from"] not in by_key or by_key[row["from"]]["type"] != "upgrade-target":
                raise ValueError(f"{label}: grant must reference an upgrade-target choice")
            if key == "baseGrants" and ("from" in row or "when" in row or "perChoice" in row):
                raise ValueError(f"{label}: base grants must be unconditional static targets")
            if "when" in row:
                row["when"] = condition(row["when"], label)
                check_condition(row["when"])
                if dependencies(row["when"]) - by_key.keys():
                    raise ValueError(f"{label}: grant references a missing condition choice")
            if "perChoice" in row:
                row["perChoice"] = per_choice(row["perChoice"], label)
                check_condition(row["perChoice"])
            grants.append(row)
        result[key] = grants
    return result


def attach(sections, document=None):
    """Move mechanics out of readable details; attach validated sidecar declarations."""
    entries = {(section["key"], entry["group"], entry["name"]): entry
               for section in sections.values() for entry in section["entries"]}
    for identity, entry in entries.items():
        details = entry["details"]
        if isinstance(details, dict) and "automation" in details:
            entry["details"] = {key: value for key, value in details.items() if key != "automation"}
            entry["automation"] = mechanics(details["automation"], f"{entry['source']}: {identity}")
    from rule_identities import entry_lookup
    entries = {tuple(json.loads(reference)): entry for reference, (_, entry) in entry_lookup(sections).items()}
    if document is None:
        return
    keys(document, {"version", "rules"}, "character-automation.yaml")
    if number(document.get("version"), "automation version", 1, 1) != 1:
        raise ValueError("unsupported automation version")
    seen = set()
    for index, raw in enumerate(items(document.get("rules"), "automation rules")):
        label = f"character-automation.yaml rule {index + 1}"
        keys(raw, {"entry", "feature", "level", "group", "option", "mechanics"}, label)
        select = selector({key: value for key, value in raw.items() if key != "mechanics"}, label)
        identity = tuple(select.get("entry", []))
        if identity not in entries:
            raise ValueError(f"{label}: missing entry {identity!r}")
        signature = json.dumps(select, sort_keys=True)
        if signature in seen:
            raise ValueError(f"{label}: duplicate source selector")
        seen.add(signature)
        entry = entries[identity]
        definition = mechanics(raw.get("mechanics"), label)
        if not (select.keys() - {"entry"}):
            if "automation" in entry:
                raise ValueError(f"{label}: source already has inline automation")
            entry["automation"] = definition
        else:
            entry.setdefault("automationRules", []).append({"select": select, "mechanics": definition})


def apply(metadata, sections):
    """Resolve feature/group references against the complete compiled snapshot."""
    from rule_identities import entry_id as rule_entry_id, entry_lookup
    entries = {rule_entry_id(section['key'], entry): (section["key"], entry)
               for section in sections for entry in section["entries"]}
    references = entry_lookup(sections)
    owners = {owner["entryId"]: owner for key in ("classes", "archetypes", "races") for owner in metadata[key]}
    feature_ids = {feature["id"] for owner in owners.values()
                   for feature in owner.get("features", owner.get("traits", []))}
    option_ids = {option["id"] for owner in owners.values()
                  for feature in owner.get("features", owner.get("traits", []))
                  for group in feature.get("choices", []) for option in group["options"]}
    sources, pending, status, seen_sources = {}, [], [], set()
    def locate(select, default_entry):
        requested = json.dumps(select["entry"], ensure_ascii=False, separators=(",", ":")) if "entry" in select else default_entry
        pair = references.get(requested)
        target_entry_id = rule_entry_id(*pair) if pair else requested
        if target_entry_id not in entries:
            raise ValueError(f"automation: missing target entry {requested}")
        owner = owners.get(target_entry_id)
        candidates = owner.get("features", owner.get("traits", [])) if owner else []
        if "feature" in select:
            candidates = [feature for feature in candidates if select["feature"] in {feature["name"], feature.get("displayName")} and ("level" not in select or feature["level"] == select["level"])]
        elif owner:
            candidates = list(candidates)
        else:
            source_entry = entries[target_entry_id][1]
            candidates = [{"id": target_entry_id, "name": source_entry.get('canonicalName', source_entry['name']), **({'displayName': source_entry['name']} if 'canonicalName' in source_entry else {}), "choices": []}]
        if "group" in select or "option" in select:
            groups = [group for feature in candidates for group in feature.get("choices", []) if "group" not in select or select["group"] in {group["label"], group.get("displayLabel")}]
            if "option" in select:
                candidates = [option for group in groups for option in group["options"] if select["option"] in {option["name"], option.get("displayName")}]
            else:
                candidates = groups
        if len(candidates) != 1:
            raise ValueError(f"automation: target must resolve once, found {len(candidates)} for {select!r}")
        return candidates[0], target_entry_id
    for entry_id, (section, entry) in entries.items():
        declarations = list(entry.get("automationRules", []))
        if "automation" in entry:
            definition = entry["automation"]
            if section in {"feats", "backgrounds"}:
                declarations.insert(0, {"select": {"entry": json.loads(entry_id)}, "mechanics": definition})
            elif entry_id in owners:
                owner = owners[entry_id]
                feature = {"id": entry_id + ":automation", "name": definition.get("label", entry["name"]), "level": owner.get("minLevel", 1), "details": "", "choices": []}
                owner.setdefault("traits" if section == "races" else "features", []).append(feature)
                feature_ids.add(feature["id"])
                declarations.insert(0, {"resolved": feature, "mechanics": definition})
            else:
                raise ValueError(f"automation: unsupported declaration source section {section!r}")
        for declaration in declarations:
            source, _ = (declaration["resolved"], entry_id) if "resolved" in declaration else locate(declaration["select"], entry_id)
            definition = deepcopy(declaration["mechanics"])
            if "grantsFeat" in definition:
                if source["id"] not in feature_ids | option_ids:
                    raise ValueError("automation: an existing-picker feat grant must target a feature or option")
                if "featRestriction" in definition and source["id"] not in option_ids:
                    raise ValueError("automation: an existing-picker feat restriction must target an option")
            if source["id"] in seen_sources:
                raise ValueError(f"automation: duplicate declaration for {source['id']}")
            seen_sources.add(source["id"])
            pending.append((source, entry_id, definition))
            if any(definition.get(key) for key in ("choices", "effects", "grants", "featGrants", "manual", "proficiencies", "repeatLimit", "repeatRequirements", "prerequisites")):
                source["automationId"] = source["id"]
                sources[source["id"]] = definition
            status.append({"source": source["id"], "name": source["name"], "status": "manual" if definition.get("manual") else "declared"})
    option_groups = {option["id"]: group["id"] for owner in owners.values()
                     for feature in owner.get("features", owner.get("traits", []))
                     for group in feature.get("choices", []) for option in group["options"]}
    graph = {}
    for source, entry_id, definition in pending:
        if "grantsFeat" in definition:
            source["grantsFeat"] = definition["grantsFeat"]
            if "featRestriction" in definition:
                source["featRestriction"] = definition["featRestriction"]
    for source, entry_id, definition in pending:
        for key in ("grants", "baseGrants"):
            for grant in definition[key]:
                if "target" not in grant:
                    continue
                select = {name: value for name, value in grant["target"].items() if name != "choice"}
                target, _ = locate(select, entry_id)
                if "choice" in grant["target"]:
                    choice = grant["target"]["choice"]
                    target_rule = sources.get(target["id"])
                    if key == "baseGrants" or not target_rule or not any(field["key"] == choice and field.get("upgradeable") for field in target_rule["choices"]):
                        raise ValueError(f"automation: missing upgradeable target choice {grant['target']!r}")
                    grant["targetSource"], grant["targetChoice"] = target["id"], choice
                    graph.setdefault(source["id"], set()).add(target["id"])
                    continue
                if "options" not in target:
                    raise ValueError(f"automation: a static grant must target a choice group: {grant['target']!r}")
                if key != "baseGrants" and target.get("kind") == "feat":
                    raise ValueError("automation: upgrade grants cannot grant feats; use featGrants explicitly")
                if key != "baseGrants":
                    grant["allowed"] = [option["id"] for option in target["options"] if not option.get("grantsFeat")]
                grant["groupId"] = target["id"]
                if key == "baseGrants":
                    addition = {"count": grant["count"]}
                    if "countByLevel" in grant:
                        addition["countByLevel"] = grant["countByLevel"]
                    if source["id"] in option_groups:
                        addition["requiresChoice"] = {"groupId": option_groups[source["id"]], "optionId": source["id"]}
                    else:
                        addition["featureId"] = source["id"]
                    target.setdefault("additionalGrants", []).append(addition)
    checked, visiting = set(), set()
    def visit_source(source):
        if source in visiting:
            raise ValueError(f"automation: circular static upgrade grant at {source}")
        if source in checked:
            return
        visiting.add(source)
        for target in graph.get(source, []):
            visit_source(target)
        visiting.remove(source)
        checked.add(source)
    for source in graph:
        visit_source(source)
    declared_ids = {item["source"] for item in status}
    for entry_id, (section, entry) in entries.items():
        if section in {"feats", "backgrounds"} and entry_id not in declared_ids:
            status.append({"source": entry_id, "name": entry["name"], "status": "legacy"})
    metadata["automation"] = {"version": 1, "sources": sources, "coverage": status}
