"""Validate declarative character mechanics without interpreting rule prose.

Declarations live on their compendium entry as automation or automation_rules.
The character compiler resolves local selectors after creating source IDs.
"""

from copy import deepcopy
import json
import math
import re
from odnd.catalog.rules_configuration import ability_codes, skill_names, tradition_ids
from odnd.character import character_selections


ABILITIES = set(ability_codes())
NUMERIC_EFFECTS = {
    "ac", "block", "combatBlock", "combatTempBlock", "blockCheck", "dexBlock", "hpFlat", "hpPerLevel",
    "restDice", "speed", "initiative", "weaponAttack", "weaponDamage", "damage",
    "spellAttack", "spellSave", "deathSaveSlots", "deathSaveBonus", "knownSpells",
    "occultSlots", "fullSlots", "eachSlotLevel", "metamagicMaximum",
    "armorBulkReduction", "armorBulkStrength", "armorSlowReduction", "rangedBlockDC", "untrainedSkillBonus",
}
MAP_EFFECTS = {
    "abilities", "skills", "skillBonuses", "saveBonuses", "abilitySkillBonuses", "slots", "reductions",
    "weaponGroupAttack", "weaponGroupDamage", "weaponGroupProficiency", "weaponGroupBlockDC",
}
LIST_EFFECTS = {"resistances", "immunities", "removeResistances", "removeImmunities", "languages"}
BOOLEAN_EFFECTS = {"offHandAbilityDamage", "ignoreArmorSlow"}
EQUIPMENT_PREDICATES = {
    'armor', 'no-armor', 'light-or-no-armor', 'medium-or-heavy-armor', 'heavy-armor', 'shield',
    'no-weapons-or-shield', 'weapons-or-shield', 'armor-and-rest-dice', 'armor-at-zero-bulk', 'shield-at-zero-bulk',
}
EQUIPMENT_BONUSES = {'ac', 'armorBlock', 'combatBlock', 'blockCheck', 'speed', 'strSave', 'dexSave'}
PROFICIENCIES = {"armor", "weapons", "tools", "languages"}
CHOICE_TYPES = {"select", "text", "ability", "skill", "spell", "hex", "owned-target", "weapon-group", "weapon", "tool", "maneuver", "derived-count", "core-option"}
HEX_TIERS = {"minor", "major", "greater"}
NATIVE_UPGRADE_CAPABILITIES = {"upgradeable-cantrip", "upgradeable-hex", "upgradeable-spell"}
TARGET_CAPABILITIES = NATIVE_UPGRADE_CAPABILITIES
SPELL_RESOURCES = {"manual", "restDice", "free", "classSlots"}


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
    except (TypeError, ValueError, OverflowError):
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


def proficiency_grants(value, label):
    keys(value, PROFICIENCIES, label)
    return {key: [text(item, label) for item in items(values, label)] for key, values in value.items()}


def target_filter(value, label):
    if isinstance(value, str):
        if value not in TARGET_CAPABILITIES:
            raise ValueError(f"{label}: unsupported target capability")
        return value
    keys(value, {"all", "any"}, label)
    if len(value) != 1:
        raise ValueError(f"{label}: target filter requires one all/any expression")
    key = next(iter(value))
    rows = items(value[key], label)
    if not rows:
        raise ValueError(f"{label}: target filter must not be empty")
    return {key: [target_filter(row, label) for row in rows]}


def filter_requires(value, capabilities):
    if not value:
        return False
    if isinstance(value, str):
        return value in capabilities
    if "all" in value:
        return any(filter_requires(child, capabilities) for child in value["all"])
    return all(filter_requires(child, capabilities) for child in value["any"])


def count_reference(value, label):
    if isinstance(value, str):
        return text(value, label)
    keys(value, {"choice", "offset", "minimum", "maximum"}, label)
    result = {"choice": text(value.get("choice"), label),
              "offset": number(value.get("offset", 0), label, -100, 100),
              "minimum": number(value.get("minimum", 0), label, 0, 100),
              "maximum": number(value.get("maximum", 100), label, 0, 100)}
    if result["minimum"] > result["maximum"]:
        raise ValueError(f"{label}: count bounds are reversed")
    return result


def condition(value, label):
    keys(value, {"all", "any", "not", "choice", "includes", "minimumSelected", "targetMatches", "knownCountDifference", "level", "basis", "ability", "minimum", "skill", "rank", "class", "selectedGroup", "conditionTerms"}, label)
    if "selectedGroup" in value:
        keys(value, {"selectedGroup"}, label)
        result = selector(value["selectedGroup"], label)
        if "group" not in result or "option" in result or "choice" in result:
            raise ValueError(f"{label}: selectedGroup must identify one choice group")
        return {"selectedGroup": result}
    if "conditionTerms" in value:
        keys(value, {"conditionTerms"}, label)
        terms = [text(term, label).strip().casefold() for term in items(value["conditionTerms"], label)]
        if not terms or len(terms) != len(set(terms)):
            raise ValueError(f"{label}: condition terms must be nonempty and distinct")
        return {"conditionTerms": terms}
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
        if "minimumSelected" in value:
            keys(value, {"choice", "minimumSelected"}, label)
            return {"choice": text(value["choice"], label), "minimumSelected": number(value["minimumSelected"], label, 1, 100)}
        keys(value, {"choice", "includes"}, label)
        return {"choice": text(value["choice"], label), "includes": text(value.get("includes"), label)}
    if "targetMatches" in value:
        keys(value, {"targetMatches"}, label)
        row = value["targetMatches"]
        keys(row, {"choice", "capability"}, label)
        capability = text(row.get("capability"), label)
        if capability not in TARGET_CAPABILITIES:
            raise ValueError(f"{label}: unsupported target capability")
        return {"targetMatches": {"choice": text(row.get("choice"), label), "capability": capability}}
    if "knownCountDifference" in value:
        keys(value, {"knownCountDifference"}, label)
        row = value["knownCountDifference"]
        keys(row, {"left", "right", "minimum", "excludeSource"}, label)
        result = {"minimum": number(row.get("minimum"), label, -100, 100),
                  "excludeSource": flag(row.get("excludeSource", True), label)}
        for side in ("left", "right"):
            keys(row.get(side), {"hexTier"}, label)
            tier = text(row[side].get("hexTier"), label)
            if tier not in HEX_TIERS:
                raise ValueError(f"{label}: unknown hex tier")
            result[side] = {"hexTier": tier}
        return {"knownCountDifference": result}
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
    if "targetMatches" in value:
        return {value["targetMatches"]["choice"]}
    return set().union(*(dependencies(child) for key in ("all", "any") for child in value.get(key, [])),
                       dependencies(value["not"]) if "not" in value else set())


def uses_known_counts(value):
    return bool(value) and ("knownCountDifference" in value or any(uses_known_counts(child) for key in ("all", "any") for child in value.get(key, [])) or uses_known_counts(value.get("not")))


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
        elif key == "restDiceMinimum":
            result[key] = number(raw, label + "." + key, minimum=0)
        elif key == "saves":
            result[key] = {ability: flag(trained, label) for ability, trained in obj(raw, label).items()}
            if result[key].keys() - ABILITIES:
                raise ValueError(f"{label}.{key}: unknown ability")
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
    keys(value, {"entry", "feature", "level", "group", "option", "choice", "occurrence"}, label)
    result = deepcopy(value)
    if "entry" in result:
        entry = items(result["entry"], label + ".entry")
        if len(entry) != 3 or any(not isinstance(part, str) for part in entry):
            raise ValueError(f"{label}: entry must be [section, group, name]")
    for key in {"feature", "group", "option", "choice"} & result.keys():
        text(result[key], label + "." + key)
    if "level" in result:
        result["level"] = number(result["level"], label, 1, 100)
    if "occurrence" in result:
        if "option" not in result or "entry" in result:
            raise ValueError(f"{label}: occurrence needs a local option selector")
        result["occurrence"] = number(result["occurrence"], label + ".occurrence", minimum=1)
    return result


def vision_records(value, label, check_condition):
    """Keep authored spatial facts typed; no distance is inferred from prose."""
    def identifier(value, location):
        if not isinstance(value, str) or not re.fullmatch(r"[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*", value):
            raise ValueError(f"{location}: expected a lowercase named identifier")
        return value

    def distance(value, location):
        obj(value, location)
        mode = value.get("mode")
        if mode not in ("feet", "unknown", "unbounded"):
            raise ValueError(f"{location}: expected feet, unknown or unbounded range")
        keys(value, {"mode", "feet"} if mode == "feet" else {"mode"}, location)
        if mode == "feet":
            feet = value.get("feet")
            try:
                if isinstance(feet, bool) or not isinstance(feet, (int, float, str)):
                    raise ValueError
                feet = float(feet) if isinstance(feet, str) else feet
                valid = math.isfinite(feet) and feet >= 0
            except (ValueError, OverflowError):
                valid = False
            if not valid:
                raise ValueError(f"{location}.feet: expected a finite nonnegative number")
            return {"mode": "feet", "feet": int(feet) if isinstance(feet, float) and feet.is_integer() else feet}
        return deepcopy(value)

    result, seen = [], set()
    for index, raw in enumerate(items(value, label), 1):
        location = f"{label}[{index}]"
        keys(raw, {"key", "kind", "range", "operation", "activation", "activationKey", "feetPerCharacterLevel", "when", "constraints", "bands"}, location)
        row = deepcopy(raw)
        key = identifier(row.get("key"), location + ".key")
        if key in seen:
            raise ValueError(f"{location}: duplicate vision key {key!r}")
        seen.add(key)
        identifier(row.get("kind"), location + ".kind")
        row["range"] = distance(row.get("range"), location + ".range")
        if row.get("operation") not in ("grant", "extend", "gain-or-extend"):
            raise ValueError(f"{location}: unsupported vision operation")
        if row.get("activation") not in ("automatic", "manual"):
            raise ValueError(f"{location}: vision activation must be automatic or manual")
        if "feetPerCharacterLevel" in row:
            if (row["kind"] == "light" or row["activation"] != "automatic" or
                    row["operation"] != "grant" or row["range"]["mode"] != "feet"):
                raise ValueError(f"{location}: feetPerCharacterLevel requires a finite automatic sense grant")
            row["feetPerCharacterLevel"] = distance(
                {"mode": "feet", "feet": row["feetPerCharacterLevel"]}, location + ".feetPerCharacterLevel")["feet"]
        if "activationKey" in row:
            identifier(row["activationKey"], location + ".activationKey")
            if row["activation"] != "manual":
                raise ValueError(f"{location}: activationKey requires manual activation")
        if "constraints" in row:
            keys(row["constraints"], {"hearing", "grounded"}, location + ".constraints")
            row["constraints"] = {key: flag(value, location + ".constraints." + key)
                                  for key, value in row["constraints"].items()}
        if "bands" in row:
            if row["kind"] != "light" or row["range"]["mode"] != "feet":
                raise ValueError(f"{location}: light bands require a finite light radius")
            previous, names = -1, set()
            for band in items(row["bands"], location + ".bands"):
                keys(band, {"key", "range"}, location + ".band")
                name = identifier(band.get("key"), location + ".band.key")
                radius = distance(band.get("range"), location + ".band.range")
                if name in names or radius["mode"] != "feet" or not previous < radius["feet"] <= row["range"]["feet"]:
                    raise ValueError(f"{location}: band outer radii must be distinct, increasing and within the light range")
                band["range"] = radius
                names.add(name)
                previous = radius["feet"]
        if "when" in row:
            row["when"] = condition(row["when"], location + ".when")
            if uses_known_counts(row["when"]):
                raise ValueError(f"{location}: vision cannot depend on known-entry counts")
            check_condition(row["when"])
        result.append(row)
    return result


def mechanics(value, label):
    if isinstance(value, dict) and "hex_grants" in value:
        from odnd.character.character_hex_grants import expand_hex_grants
        value = expand_hex_grants(value, label)
    keys(value, {"label", "choices", "effects", "contextRules", "vision", "resources", "actions", "castingClass", "spellModifiers", "targetable", "grants", "baseGrants", "featGrants", "grantsFeat", "featRestriction", "notes", "proficiencies", "repeatLimit", "repeatRequirements", "prerequisites", "abilityIncrease", "manual", "facets", "trainingProgressions"}, label)
    result = deepcopy(value)
    if "facets" in result:
        result["facets"] = character_selections.facets(result["facets"], label, mechanics, obj, keys, text)
    if "castingClass" in result:
        target = selector({"entry": result["castingClass"]}, label)["entry"]
        if target[0] != "classes":
            raise ValueError(f"{label}: castingClass must identify a class entry")
        result["castingClass"] = target
    if "manual" in result:
        text(result["manual"], label + ".manual")
        if result.keys() - {"manual", "label", "notes", "targetable"}:
            raise ValueError(f"{label}: a manual rule cannot also declare automatic mechanics")
    if "targetable" in result:
        result["targetable"] = flag(result["targetable"], label)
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
        if uses_known_counts(result["prerequisites"]):
            raise ValueError(f"{label}: known-entry counts are supported on selection controls, not feat prerequisites")
        if dependencies(result["prerequisites"]):
            raise ValueError(f"{label}: prerequisites cannot depend on the source's own choices")
        if result.get("baseGrants"):
            raise ValueError(f"{label}: conditional rules must use grants, not unconditional baseGrants")
    if "label" in result:
        text(result["label"], label + ".label")
    if "proficiencies" in result:
        result["proficiencies"] = proficiency_grants(result["proficiencies"], label + ".proficiencies")
    choices = []
    for raw in items(result.get("choices", []), label + ".choices"):
        keys(raw, {"key", "label", "type", "typeByChoice", "count", "countByLevel", "countFrom", "countByChoice", "includeChoices", "excludeChoices", "satisfiedBy", "slotLabels", "levelBasis", "options", "abilities", "includeCastingAbilities", "includeCombatAbility", "fallbackAbilities", "rankBelow", "rankAtLeast", "basis", "divisor", "rounding", "when", "perChoice", "optional", "upgradeable", "repeat", "level", "levelByChoice", "maximumLevel", "traditions", "excludeSchools", "knownOnly", "tier", "scope", "filter", "groupSource", "trainedOnly", "weaponTypes", "weaponScopes", "weaponGroups", "weaponProperties", "excludeGroupTerms", "allowGroupTerms", "grantSpell"} | character_selections.CHOICE_FIELDS, label + ".choice")
        row = deepcopy(raw)
        text(row.get("key"), label + ".choice.key")
        if not row["key"].replace("-", "").replace("_", "").isalnum() or row["key"].endswith("-sources"):
            raise ValueError(f"{label}: invalid or reserved choice key")
        text(row.get("label"), label + ".choice.label")
        row["type"] = row.get("type", "select")
        if not isinstance(row["type"], str) or row["type"] not in CHOICE_TYPES:
            raise ValueError(f"{label}: unsupported choice type {row['type']!r}")
        common = {"key", "label", "type", "count", "countByLevel", "countFrom", "countByChoice", "includeChoices", "excludeChoices", "satisfiedBy", "slotLabels", "levelBasis", "when", "perChoice", "optional", "upgradeable", "repeat"}
        specific = {"select": {"options", "includeCastingAbilities"}, "text": {"typeByChoice"}, "ability": {"abilities", "includeCastingAbilities", "includeCombatAbility", "fallbackAbilities"}, "skill": {"rankBelow", "rankAtLeast"}, "spell": {"level", "levelByChoice", "maximumLevel", "traditions", "excludeSchools", "knownOnly", "grantSpell"}, "hex": {"tier", "grantSpell"}, "owned-target": {"scope", "filter"}, "weapon-group": {"groupSource", "trainedOnly", "weaponTypes", "excludeGroupTerms", "allowGroupTerms"}, "weapon": {"weaponTypes", "weaponScopes", "weaponGroups", "weaponProperties"}, "tool": set(), "maneuver": {"trainedOnly"}, "derived-count": {"basis", "divisor", "rounding"}}
        specific["core-option"] = character_selections.CHOICE_FIELDS
        unexpected = row.keys() - common - specific[row["type"]]
        if unexpected:
            raise ValueError(f"{label}: unsupported fields for {row['type']}: {', '.join(sorted(unexpected))}")
        if row["type"] == "core-option":
            character_selections.choice(row, label, selector, flag, text, items)
            if "projectWhen" in row:
                row["projectWhen"] = condition(row["projectWhen"], label)
        if row["key"] in {"__proto__", "constructor", "prototype"}:
            raise ValueError(f"{label}: reserved choice key")
        row["count"] = number(row.get("count", 1), label, 0, 100)
        for key in ("includeChoices", "excludeChoices", "satisfiedBy"):
            if key in row:
                row[key] = [text(value, label + "." + key) for value in items(row[key], label)]
                if len(row[key]) != len(set(row[key])) or row["key"] in row[key]:
                    raise ValueError(f"{label}: duplicate or self-referencing {key}")
        if "countFrom" in row:
            row["countFrom"] = count_reference(row["countFrom"], label + ".countFrom")
            if any(key in raw for key in ("count", "countByLevel", "countByChoice", "perChoice")) or flag(row.get("upgradeable", False), label):
                raise ValueError(f"{label}: countFrom cannot also expand or declare a count")
        if "countByChoice" in row:
            rule = row["countByChoice"]
            keys(rule, {"choice", "counts", "default"}, label + ".countByChoice")
            row["countByChoice"] = {"choice": text(rule.get("choice"), label),
                                    "counts": {text(key, label): number(count, label, 0, 100) for key, count in obj(rule.get("counts"), label).items()},
                                    "default": number(rule.get("default", 0), label, 0, 100)}
            if any(key in raw for key in ("count", "countByLevel", "countFrom", "perChoice")) or flag(row.get("upgradeable", False), label):
                raise ValueError(f"{label}: countByChoice cannot also expand or declare a count")
        for key in ("optional", "upgradeable", "repeat"):
            if key in row:
                row[key] = flag(row[key], label)
        if "slotLabels" in row:
            row["slotLabels"] = [text(value, label + ".slotLabels") for value in items(row["slotLabels"], label)]
            if len(row["slotLabels"]) != row["count"] or any(row.get(key) for key in ("countByLevel", "countFrom", "countByChoice", "perChoice", "upgradeable")):
                raise ValueError(f"{label}: slot labels must match a fixed choice count")
        if "typeByChoice" in row:
            rule = row["typeByChoice"]
            keys(rule, {"choice", "types"}, label + ".typeByChoice")
            variants = obj(rule.get("types"), label)
            if not variants or any(not isinstance(value, str) or value not in {"skill", "weapon-group", "weapon", "tool", "text"} for value in variants.values()):
                raise ValueError(f"{label}: typeByChoice requires literal skill, weapon-group, weapon, tool or text types")
            row["typeByChoice"] = {"choice": text(rule.get("choice"), label), "types": {text(key, label): value for key, value in variants.items()}}
        if row["type"] == "weapon":
            for key, allowed in (("weaponTypes", {"simple", "martial"}), ("weaponScopes", {"melee", "ranged", "thrown"}),
                                 ("weaponProperties", {"agile", "balanced"}), ("weaponGroups", None)):
                if key not in row:
                    continue
                values = [text(value, label + "." + key).strip().casefold() for value in items(row[key], label + "." + key)]
                if not values or len(values) != len(set(values)) or allowed is not None and set(values) - allowed:
                    raise ValueError(f"{label}: {key} must contain distinct supported scopes")
                row[key] = values
        if row["type"] in {"weapon-group", "maneuver"} and "trainedOnly" in row:
            row["trainedOnly"] = flag(row["trainedOnly"], label)
        if row["type"] == "weapon-group":
            if text(row.get("groupSource", "catalog"), label + ".groupSource") not in {"catalog", "profile"}:
                raise ValueError(f"{label}: unsupported weapon group source")
            for key in ("weaponTypes", "excludeGroupTerms", "allowGroupTerms"):
                if key in row:
                    row[key] = [text(value, label + "." + key) for value in items(row[key], label)]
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
            if "includeCastingAbilities" in row:
                row["includeCastingAbilities"] = flag(row["includeCastingAbilities"], label)
            options = []
            for item in items(row.get("options"), label + ".options"):
                keys(item, {"id", "name", "details", "requires", "repeatLimit", "effects", "when"}, label + ".option")
                item = deepcopy(item)
                text(item.get("id"), label + ".option.id")
                text(item.get("name"), label + ".option.name")
                if "effects" in item:
                    item["effects"] = effects(item["effects"], label + ".option.effects")
                if "when" in item:
                    item["when"] = condition(item["when"], label + ".option.when")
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
            if "includeCombatAbility" in row:
                row["includeCombatAbility"] = flag(row["includeCombatAbility"], label)
            if "fallbackAbilities" in row:
                row["fallbackAbilities"] = items(row["fallbackAbilities"], label)
                if not row["fallbackAbilities"] or set(row["fallbackAbilities"]) - ABILITIES or len(set(row["fallbackAbilities"])) != len(row["fallbackAbilities"]):
                    raise ValueError(f"{label}: invalid fallback ability choices")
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
            if row["count"] != 1 or any(key in raw for key in ("countFrom", "countByLevel", "countByChoice", "perChoice")) or row.get("upgradeable") or row.get("repeat"):
                raise ValueError(f"{label}: a derived count cannot expand")
        if row["type"] == "owned-target":
            if row.get("scope") not in {"sources", "spells"}:
                raise ValueError(f"{label}: unsupported owned-target scope")
            if "filter" in row:
                row["filter"] = target_filter(row["filter"], label + ".filter")
        if row["type"] == "hex" and row.get("tier") not in HEX_TIERS:
            raise ValueError(f"{label}: unknown hex tier")
        if row["type"] == "spell":
            row["level"] = number(row.get("level", 0 if "levelByChoice" in row else None), label, 0, 20)
            if "levelByChoice" in row:
                rule = row["levelByChoice"]
                keys(rule, {"choice", "levels"}, label + ".levelByChoice")
                levels = {text(key, label): number(value, label, 0, 20) for key, value in obj(rule.get("levels"), label).items()}
                if not levels or "maximumLevel" in row:
                    raise ValueError(f"{label}: levelByChoice requires levels and cannot also set maximumLevel")
                row["levelByChoice"] = {"choice": text(rule.get("choice"), label), "levels": levels}
            if "excludeSchools" in row:
                row["excludeSchools"] = [text(value, label).strip().casefold() for value in items(row["excludeSchools"], label)]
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
            if "knownOnly" in row:
                row["knownOnly"] = flag(row["knownOnly"], label)
        if row["type"] in {"spell", "hex"}:
            if "grantSpell" in row:
                grant = row["grantSpell"]
                keys(grant, {"ability", "abilityChoice", "abilityMaximum", "skillChoice", "resource", "resourceByChoice", "manualAlternative", "poolKinds", "when", "notes"}, label + ".grantSpell")
                if "manualAlternative" in grant:
                    grant["manualAlternative"] = flag(grant["manualAlternative"], label)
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
                if "skillChoice" in grant:
                    text(grant["skillChoice"], label + ".skillChoice")
                    if {"ability", "abilityChoice", "abilityMaximum"} & grant.keys():
                        raise ValueError(f"{label}: conflicting spellcasting modifier sources")
                if "when" in grant:
                    grant["when"] = condition(grant["when"], label + ".grantSpell.when")
                    if uses_known_counts(grant["when"]):
                        raise ValueError(f"{label}: grant conditions do not support known-entry counts")
                if "notes" in grant:
                    text(grant["notes"], label + ".grantSpell.notes")
                if not isinstance(grant.get("resource", "manual"), str) or grant.get("resource", "manual") not in SPELL_RESOURCES:
                    raise ValueError(f"{label}: unsupported spell resource")
                if "resourceByChoice" in grant:
                    rule = grant["resourceByChoice"]
                    keys(rule, {"choice", "resources"}, label + ".resourceByChoice")
                    resources = obj(rule.get("resources"), label)
                    if "resource" in grant or not resources or any(not isinstance(value, str) or value not in SPELL_RESOURCES for value in resources.values()):
                        raise ValueError(f"{label}: invalid or conflicting selected spell resources")
                    grant["resourceByChoice"] = {"choice": text(rule.get("choice"), label), "resources": {text(key, label): value for key, value in resources.items()}}
                resources = set(grant.get("resourceByChoice", {}).get("resources", {}).values()) | {grant.get("resource", "manual")}
                if "poolKinds" in grant:
                    pools = items(grant["poolKinds"], label)
                    if not pools or any(not isinstance(value, str) or value not in {"slot", "occult", "full"} for value in pools) or "classSlots" not in resources:
                        raise ValueError(f"{label}: poolKinds requires compatible classSlots resources")
                    grant["poolKinds"] = pools
                elif "classSlots" in resources:
                    raise ValueError(f"{label}: classSlots must declare permitted poolKinds")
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
        count_key = count_from.get("choice") if isinstance(count_from, dict) else count_from
        def fixed_single(target):
            return target.get("count") == 1 and not any(target.get(name) for name in ("countFrom", "countByChoice", "perChoice", "upgradeable")) and all(row["count"] == 1 for row in target.get("countByLevel", []))
        if count_from:
            target = by_key.get(count_key, {})
            if isinstance(count_from, dict):
                if target.get("type") != "select" or not fixed_single(target) or not target.get("options"):
                    raise ValueError(f"{label}: numeric countFrom must reference a single numeric selection")
                for option in target["options"]:
                    number(option["id"], label + ".numeric count option", 0, 1000000)
            elif target.get("type") != "derived-count":
                raise ValueError(f"{label}: countFrom must reference a derived-count choice")
        count_by_choice = field.get("countByChoice")
        count_choice_key = count_by_choice.get("choice") if count_by_choice else None
        if count_by_choice:
            target = by_key.get(count_choice_key, {})
            if target.get("type") != "select" or not fixed_single(target):
                raise ValueError(f"{label}: countByChoice must reference a single select choice")
            if set(count_by_choice["counts"]) - {option["id"] for option in target["options"]}:
                raise ValueError(f"{label}: countByChoice contains an unknown option")
        type_by_choice = field.get("typeByChoice")
        type_choice_key = type_by_choice.get("choice") if type_by_choice else None
        if type_by_choice:
            target = by_key.get(type_choice_key, {})
            if target.get("type") != "select" or not fixed_single(target):
                raise ValueError(f"{label}: typeByChoice must reference a single select choice")
            if set(type_by_choice["types"]) - {option["id"] for option in target["options"]}:
                raise ValueError(f"{label}: typeByChoice contains an unknown option")
        if set(field.get("satisfiedBy", [])) - by_key.keys():
            raise ValueError(f"{label}: satisfiedBy references a missing choice")
        ability_choice = field.get("grantSpell", {}).get("abilityChoice")
        if ability_choice:
            target = by_key.get(ability_choice, {})
            if target.get("type") != "ability" or not fixed_single(target):
                raise ValueError(f"{label}: spellcasting ability must reference a single ability choice")
        if ability_choice and "ability" in field["grantSpell"] and field["grantSpell"]["ability"] not in by_key[ability_choice]["abilities"]:
            raise ValueError(f"{label}: default spellcasting ability is not an allowed choice")
        grant = field.get("grantSpell", {})
        skill_choice = grant.get("skillChoice")
        if skill_choice:
            target = by_key.get(skill_choice, {})
            if not fixed_single(target) or target.get("type") not in {"skill", "select"} or target.get("type") == "select" and (not target.get("options") or any(option["id"] not in skill_names() for option in target["options"])):
                raise ValueError(f"{label}: casting skill must reference a single canonical skill selection")
        mapping_dependencies = set()
        for rule, mapping in ((field.get("levelByChoice"), "levels"), (grant.get("resourceByChoice"), "resources")):
            if rule:
                target = by_key.get(rule["choice"], {})
                if target.get("type") != "select" or not fixed_single(target) or set(rule[mapping]) - {option["id"] for option in target.get("options", [])}:
                    raise ValueError(f"{label}: {mapping} mapping requires a fixed single select and known options")
                mapping_dependencies.add(rule["choice"])
        option_dependencies = set().union(*(dependencies(option.get("when")) for option in field.get("options", [])))
        for dependency in dependencies(field.get("when")) | dependencies(field.get("perChoice")) | option_dependencies | mapping_dependencies | set(field.get("includeChoices", [])) | set(field.get("excludeChoices", [])) | ({count_key} if count_key else set()) | ({count_choice_key} if count_choice_key else set()) | ({type_choice_key} if type_choice_key else set()) | ({ability_choice} if ability_choice else set()) | ({skill_choice} if skill_choice else set()):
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
            if options is not None and "includes" in test and test["includes"] not in options:
                raise ValueError(f"{label}: unknown condition option {test['includes']!r}")
        if "targetMatches" in test:
            target = by_key.get(test["targetMatches"]["choice"], {})
            if target.get("type") != "owned-target":
                raise ValueError(f"{label}: targetMatches must reference an owned-target choice")
        for key in ("all", "any"):
            for child in test.get(key, []):
                check_condition(child)
        if "not" in test:
            check_condition(test["not"])
    for field in choices:
        check_condition(field.get("when"))
        check_condition(field.get("projectWhen"))
        check_condition(field.get("perChoice"))
        check_condition(field.get("grantSpell", {}).get("when"))
        for option in field.get("options", []):
            check_condition(option.get("when"))
    declared = []
    for raw in items(result.get("effects", []), label + ".effects"):
        keys(raw, {"add", "proficiencies", "target", "choice", "countFrom", "amountFrom", "amount", "when", "suffix", "slot"}, label + ".effect")
        row = deepcopy(raw)
        if "proficiencies" in row:
            if row.keys() != {"proficiencies", "when"}:
                raise ValueError(f"{label}: fixed training bundles require only proficiencies and a condition")
            row["proficiencies"] = proficiency_grants(row["proficiencies"], label + ".effect.proficiencies")
        elif "add" in row:
            if row.keys() - {"add", "when"}:
                raise ValueError(f"{label}: fixed and selected effects cannot be mixed")
            row["add"] = effects(row["add"], label)
        elif "amountFrom" in row:
            if row.keys() - {"target", "amountFrom", "when"} or not isinstance(row.get("target"), str) or row["target"] not in NUMERIC_EFFECTS:
                raise ValueError(f"{label}: dynamic amounts require a scalar target")
            amount = row["amountFrom"]
            keys(amount, {"ability", "basis"}, label)
            if not isinstance(amount.get("ability"), str) or amount["ability"] not in ABILITIES or amount.get("basis") != "modifier":
                raise ValueError(f"{label}: amountFrom requires a known ability modifier")
        elif "countFrom" in row:
            if row.keys() - {"target", "countFrom", "amount", "when"} or row.get("target") not in NUMERIC_EFFECTS:
                raise ValueError(f"{label}: counted effects need only a scalar target and countFrom")
            keys(row["countFrom"], {"basis"}, label)
            if text(row["countFrom"].get("basis"), label) not in {"classes", "archetypes"}:
                raise ValueError(f"{label}: unsupported effect count basis")
            row["amount"] = number(row.get("amount", 1), label)
        else:
            if row.get("target") not in MAP_EFFECTS | {"proficiencies." + name for name in PROFICIENCIES} | {"weaponGroups", "removedSkills", "sacrificedSpells"}:
                raise ValueError(f"{label}: unsupported selected effect target")
            if row.get("choice") not in by_key:
                raise ValueError(f"{label}: selected effect references a missing choice")
            row["amount"] = number(row.get("amount", 1), label)
            if "slot" in row:
                row["slot"] = number(row["slot"], label + ".slot", 0, 99)
                target = by_key[row["choice"]]
                if not any(target.get(key) for key in ("countByLevel", "countFrom", "countByChoice", "perChoice", "upgradeable")) and row["slot"] >= target["count"]:
                    raise ValueError(f"{label}: selected effect slot exceeds its fixed choice count")
            if row["target"] in {"weaponGroups", "removedSkills", "sacrificedSpells"} and row["amount"] != 1:
                raise ValueError(f"{label}: selected training effects do not support a numeric amount")
            if row["target"] == "sacrificedSpells":
                target = by_key[row["choice"]]
                if target["type"] not in {"spell", "hex"} and not (target["type"] == "owned-target" and target["scope"] == "spells"):
                    raise ValueError(f"{label}: sacrificedSpells requires a spell selection")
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
    if "trainingProgressions" in result:
        from odnd.character.character_training import training_progressions
        result["trainingProgressions"] = training_progressions(result["trainingProgressions"], label, effects)
        if any(row.get("choice", {}).get("key") in by_key for row in result["trainingProgressions"]):
            raise ValueError(f"{label}: training choices must have independent keys")
    from odnd.character.check_rules import context_rule
    contextual = []
    for raw in items(result.get("contextRules", []), label + ".contextRules"):
        obj(raw, label + ".contextRule")
        row = context_rule({key: value for key, value in raw.items() if key != "when"}, label + ".contextRule")
        if "when" in raw:
            row["when"] = condition(raw["when"], label + ".contextRule.when")
            if uses_known_counts(row["when"]):
                raise ValueError(f"{label}: known-entry counts are supported on selection controls, not context rules")
            check_condition(row["when"])
        contextual.append(row)
    result["contextRules"] = contextual
    if "vision" in result:
        result["vision"] = vision_records(result["vision"], label + ".vision", check_condition)
    from odnd.character.character_actions import resources, actions
    result["resources"] = resources(result.get("resources", []), label + ".resources")
    result["actions"] = actions(result.get("actions", []), label + ".actions", {row["key"] for row in result["resources"]})
    for row in [*result["resources"], *result["actions"]]:
        if "when" in row:
            row["when"] = condition(row["when"], label)
            if uses_known_counts(row["when"]):
                raise ValueError(f"{label}: resources/actions cannot depend on known-entry counts")
            check_condition(row["when"])
    modifiers = []
    for raw in items(result.get("spellModifiers", []), label + ".spellModifiers"):
        keys(raw, {"targetChoice", "when", "attack", "save", "notes"}, label + ".spellModifier")
        row = deepcopy(raw)
        if by_key.get(row.get("targetChoice"), {}).get("type") not in {"owned-target", "spell", "hex"}:
            raise ValueError(f"{label}: spell modifier must reference an owned-target or spell choice")
        for name in ("attack", "save"):
            if name in row:
                row[name] = number(row[name], label + "." + name)
        if "notes" in row:
            row["notes"] = [text(note, label + ".modifier note") for note in items(row["notes"], label)]
        if not {"attack", "save"} & row.keys() and not row.get("notes"):
            raise ValueError(f"{label}: spell modifier must declare a value or note")
        if "when" in row:
            row["when"] = condition(row["when"], label + ".spellModifier.when")
            if uses_known_counts(row["when"]):
                raise ValueError(f"{label}: known-entry counts are supported on selection controls, not spell modifiers")
            check_condition(row["when"])
        modifiers.append(row)
    result["spellModifiers"] = modifiers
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
            keys(raw, {"target", "from", "count", "countByLevel", "when", "perChoice", "ownerKey", "select"}, label + ".grant")
            row = deepcopy(raw)
            row["count"] = number(row.get("count", 1), label, 1, 100)
            if "select" in row:
                row["select"] = flag(row["select"], label)
                target = by_key.get(row.get("from"), {})
                if key != "grants" or not row["select"] or target.get("type") != "core-option" or target.get("project") or row["count"] != 1 or any(name in row for name in ("target", "countByLevel", "perChoice")):
                    raise ValueError(f"{label}: exact selection grants require one core-option selection")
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
            else:
                target = by_key.get(row["from"], {})
                native_upgrade_target = (target.get("type") == "owned-target" and target.get("scope") == "spells"
                                         and filter_requires(target.get("filter"), NATIVE_UPGRADE_CAPABILITIES))
                if not native_upgrade_target and not (target.get("type") == "core-option" and row.get("select")):
                    raise ValueError(f"{label}: grant must reference an upgradeable spell or exact core-option choice")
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


def attach(sections):
    """Extract entry mechanics and relative feature rules from their owning source."""
    for section in sections.values():
        for entry in section["entries"]:
            details = entry["details"]
            if not isinstance(details, dict):
                continue
            label = f"{entry['source']}: {entry['name']}"
            if "automation" in details:
                entry["automation"] = mechanics(details.pop("automation"), label + ".automation")
            if "automation_rules" not in details:
                continue
            seen = set()
            for index, raw in enumerate(items(details.pop("automation_rules"), label + ".automation_rules")):
                location = f"{label}.automation_rules[{index + 1}]"
                keys(raw, {"feature", "level", "group", "option", "occurrence", "mechanics"}, location)
                select = selector({key: value for key, value in raw.items() if key != "mechanics"}, location)
                if not select:
                    raise ValueError(f"{location}: entry mechanics belong in automation")
                signature = json.dumps(select, sort_keys=True)
                if signature in seen:
                    raise ValueError(f"{location}: duplicate source selector")
                seen.add(signature)
                entry.setdefault("automationRules", []).append({"select": select, "mechanics": mechanics(raw.get("mechanics"), location)})


def apply(metadata, sections, *, inherited_options=()):
    """Resolve feature/group references against the complete compiled snapshot."""
    from odnd.catalog.rule_identities import entry_id as rule_entry_id, entry_lookup
    entries = {rule_entry_id(section['key'], entry): (section["key"], entry)
               for section in sections for entry in section["entries"]}
    references = entry_lookup(sections)
    owners = {owner["entryId"]: owner for key in ("classes", "archetypes", "races") for owner in metadata[key]}
    feature_ids = {feature["id"] for owner in owners.values()
                   for feature in owner.get("features", owner.get("traits", []))}
    option_ids = {option["id"] for owner in owners.values()
                  for feature in owner.get("features", owner.get("traits", []))
                  for group in feature.get("choices", []) for option in group["options"]}
    spell_profiles = {profile["entryId"]: profile for profile in metadata.get("spellProgressions", [])}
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
            candidates = [feature for feature in candidates if select["feature"] == feature["name"] and ("level" not in select or feature["level"] == select["level"])]
        elif owner:
            candidates = list(candidates)
        else:
            source_entry = entries[target_entry_id][1]
            candidates = [{"id": target_entry_id, "name": source_entry["name"], "choices": []}]
        if "group" in select or "option" in select:
            groups = [group for feature in candidates for group in feature.get("choices", []) if "group" not in select or select["group"] == group["label"]]
            if "option" in select:
                candidates = [option for group in groups for option in group["options"] if select["option"] == option["name"]]
            else:
                candidates = groups
        if "occurrence" in select:
            occurrence = select["occurrence"]
            if occurrence > len(candidates):
                raise ValueError(f"automation: option occurrence {occurrence} exceeds {len(candidates)} matches for {select!r}")
            return candidates[occurrence - 1], target_entry_id
        if len(candidates) != 1:
            raise ValueError(f"automation: target must resolve once, found {len(candidates)} for {select!r}")
        return candidates[0], target_entry_id
    for entry_id, (section, entry) in entries.items():
        declarations = list(entry.get("automationRules", []))
        if entry_id in spell_profiles and "spellUpgrades" in entry:
            upgrades = entry["spellUpgrades"]
            options = {option["id"]: option for option in spell_profiles[entry_id]["options"]}
            for annotation in upgrades.get("items", upgrades.get("options", [])):
                if "automation" in annotation:
                    declarations.append({"resolved": options[annotation["id"]], "mechanics": annotation["automation"]})
        if "automation" in entry:
            definition = entry["automation"]
            if section in {"feats", "backgrounds", "conditions", "items", "magic-items", "spells"}:
                declarations.insert(0, {"select": {"entry": json.loads(entry_id)}, "mechanics": definition})
            elif entry_id in owners:
                owner = owners[entry_id]
                feature = {"id": entry_id + ":automation", "name": definition.get("label", entry["name"]), "level": owner.get("archetypeLevel", 1), "details": "", "choices": []}
                owner.setdefault("traits" if section == "races" else "features", []).append(feature)
                feature_ids.add(feature["id"])
                declarations.insert(0, {"resolved": feature, "mechanics": definition})
            else:
                raise ValueError(f"automation: unsupported declaration source section {section!r}")
        for declaration in declarations:
            source, _ = (declaration["resolved"], entry_id) if "resolved" in declaration else locate(declaration["select"], entry_id)
            definition = deepcopy(declaration["mechanics"])
            if section in {"conditions", "items", "magic-items"}:
                unsupported = {key for key, value in definition.items() if value and key not in {"contextRules", "vision", "label", "notes", "prerequisites", "targetable"}}
                if unsupported:
                    raise ValueError(f"automation: {section} sources currently support context rules only: {', '.join(sorted(unsupported))}")
            if section == "spells" and source["id"] == entry_id:
                unsupported = {key for key, value in definition.items() if value and key not in {"vision", "label", "notes", "prerequisites", "targetable"}}
                if unsupported:
                    raise ValueError(f"automation: spell roots support vision only: {', '.join(sorted(unsupported))}")
            if "grantsFeat" in definition:
                if source["id"] not in feature_ids | option_ids:
                    raise ValueError("automation: an existing-picker feat grant must target a feature or option")
                if "featRestriction" in definition and source["id"] not in option_ids:
                    raise ValueError("automation: an existing-picker feat restriction must target an option")
            if source["id"] in seen_sources:
                raise ValueError(f"automation: duplicate declaration for {source['id']}")
            seen_sources.add(source["id"])
            pending.append((source, entry_id, definition))
            executable = any(definition.get(key) for key in ("choices", "effects", "contextRules", "vision", "resources", "actions", "spellModifiers", "grants", "featGrants", "manual", "proficiencies", "repeatLimit", "repeatRequirements", "prerequisites", "trainingProgressions"))
            if executable or definition.get("facets"):
                if executable:
                    source["automationId"] = source["id"]
                sources[source["id"]] = definition
            status.append({"source": source["id"], "name": source["name"], "status": "manual" if definition.get("manual") else "declared"})
    graph = {}
    def resolve_conditions(value, own_entry):
        if isinstance(value, dict):
            if "selectedGroup" in value:
                target, _ = locate(value["selectedGroup"], own_entry)
                if "options" not in target:
                    raise ValueError("automation: selectedGroup must resolve to a choice group")
                value["selectedGroup"] = {"groupId": target["id"]}
            for key, child in value.items():
                if key != "selectedGroup":
                    resolve_conditions(child, own_entry)
        elif isinstance(value, list):
            for child in value:
                resolve_conditions(child, own_entry)
    for _, entry_id, definition in pending:
        resolve_conditions(definition, entry_id)
        if "castingClass" in definition:
            reference = json.dumps(definition["castingClass"], ensure_ascii=False, separators=(",", ":"))
            pair = references.get(reference)
            identity = rule_entry_id(*pair) if pair else reference
            owner = next((row for row in metadata["classes"] if row["entryId"] == identity), None)
            if not owner or not owner.get("casting"):
                raise ValueError(f"automation: castingClass must resolve to a spellcasting class: {definition['castingClass']!r}")
            definition["castingClassId"] = owner["id"]
    for source, entry_id, definition in pending:
        if "targetable" in definition:
            source["targetable"] = definition["targetable"]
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
                    if source["id"] in option_ids:
                        source.setdefault("choiceGrants", []).append({"groupId": target["id"], **addition})
                    else:
                        addition["featureId"] = source["id"]
                        target.setdefault("additionalGrants", []).append(addition)
    # Generated options keep their own selection identity and reuse the source rule.
    for original, copy in inherited_options:
        for field in ("automationId", "grantsFeat", "featRestriction", "targetable", "choiceGrants"):
            if field in original:
                copy[field] = deepcopy(original[field])
    # Borrowed option queries snapshot metadata, including downstream option grants.
    for _, entry_id, definition in pending:
        for field in definition["choices"]:
            if field["type"] == "core-option":
                character_selections.compile_groups(field, entry_id, locate, owners)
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
