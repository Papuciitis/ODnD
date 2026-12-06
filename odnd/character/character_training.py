"""Validate reusable sequential proficiency grants without source-name rules."""
from copy import deepcopy
from odnd.catalog.rules_configuration import ability_codes


def training_progressions(value, label, validate_effects):
    def mapping(raw, allowed, location):
        if not isinstance(raw, dict):
            raise ValueError(f"{location} must be a mapping")
        unknown = raw.keys() - allowed
        if unknown:
            raise ValueError(f"{location}: unsupported fields {', '.join(sorted(unknown))}")
        return deepcopy(raw)

    def text(raw, location):
        if not isinstance(raw, str) or not raw.strip():
            raise ValueError(f"{location} must be nonempty text")
        return raw.strip()

    def identifier(raw, location):
        result = text(raw, location)
        if (not result.replace("-", "").replace("_", "").isalnum()
                or result in {"__proto__", "constructor", "prototype"} or result.endswith("-sources")):
            raise ValueError(f"{location}: invalid or reserved identifier")
        return result

    def strings(raw, location):
        if not isinstance(raw, list) or not raw:
            raise ValueError(f"{location} must be a nonempty list")
        result = [text(item, location) for item in raw]
        if len(result) != len(set(result)):
            raise ValueError(f"{location}: duplicate values")
        return result

    def requirement(raw, location):
        row = mapping(raw, {"ability", "minimum"}, location)
        if row.get("ability") not in ability_codes():
            raise ValueError(f"{location}: unknown ability")
        minimum = row.get("minimum")
        try:
            number = int(minimum)
        except (ValueError, TypeError):
            raise ValueError(f"{location}: minimum must be an integer from 0 to 100") from None
        if isinstance(minimum, bool) or str(number) != str(minimum) or not 0 <= number <= 100:
            raise ValueError(f"{location}: minimum must be an integer from 0 to 100")
        return {"ability": row["ability"], "minimum": number}

    if not isinstance(value, list):
        raise ValueError(f"{label} must be a list")
    result, known_keys, known_choices = [], set(), set()
    for raw in value:
        row = mapping(raw, {"key", "proficiency", "tiers", "terminal", "choice", "rebase"}, label)
        row["key"] = identifier(row.get("key"), label + ".key")
        if row["key"] in known_keys:
            raise ValueError(f"{label}: duplicate progression key")
        known_keys.add(row["key"])
        if not isinstance(row.get("proficiency"), str) or row["proficiency"] not in {"armor", "weapons", "tools", "languages"}:
            raise ValueError(f"{label}: unsupported proficiency category")
        if "rebase" in row and row["rebase"] != "current-class":
            raise ValueError(f"{label}: unsupported training rebase")
        if "choice" in row:
            choice = mapping(row["choice"], {"key", "label"}, label + ".choice")
            choice["key"] = identifier(choice.get("key"), label + ".choice.key")
            choice["label"] = text(choice.get("label"), label + ".choice.label")
            if choice["key"] in known_choices:
                raise ValueError(f"{label}: duplicate training choice key")
            known_choices.add(choice["key"])
            row["choice"] = choice
        tiers = row.get("tiers")
        if not isinstance(tiers, list) or not tiers:
            raise ValueError(f"{label}: training tiers must be a nonempty list")
        normalized, known_ids = [], set()
        for index, raw_tier in enumerate([*tiers, row.get("terminal")]):
            terminal = index == len(tiers)
            location = label + (".terminal" if terminal else f".tiers[{index}]")
            allowed = {"id", "label", "requires"} | ({"effects"} if terminal else {"matches", "proficiencies"})
            tier = mapping(raw_tier, allowed, location)
            tier["id"] = identifier(tier.get("id"), location + ".id")
            tier["label"] = text(tier.get("label"), location + ".label")
            if tier["id"] in known_ids:
                raise ValueError(f"{label}: duplicate tier identifier")
            known_ids.add(tier["id"])
            if "requires" in tier:
                tier["requires"] = requirement(tier["requires"], location + ".requires")
            if terminal:
                tier["effects"] = validate_effects(tier.get("effects"), location + ".effects")
            else:
                tier["matches"] = strings(tier.get("matches"), location + ".matches")
                tier["proficiencies"] = strings(tier.get("proficiencies"), location + ".proficiencies")
            normalized.append(tier)
        row["tiers"], row["terminal"] = normalized[:-1], normalized[-1]
        result.append(row)
    return result
