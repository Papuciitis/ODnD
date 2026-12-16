"""Validate source-owned resources and explicitly activated roll benefits."""
from copy import deepcopy
from odnd.character.check_rules import effects, predicate


def _mapping(value, allowed, label):
    if not isinstance(value, dict):
        raise ValueError(f"{label} must be a mapping")
    if value.keys() - set(allowed):
        raise ValueError(f"{label}: unsupported fields {', '.join(sorted(value.keys() - set(allowed)))}")


def _text(value, label):
    if not isinstance(value, str) or not value.strip() or len(value) > 1000:
        raise ValueError(f"{label} must be nonempty text")
    return value


def _key(value, label):
    value = _text(value, label)
    if value in {"__proto__", "constructor", "prototype"}:
        raise ValueError(f"{label}: unsupported key")
    return value


def _integer(value, label, minimum=0, maximum=1000000):
    if isinstance(value, str):
        try:
            parsed = int(value)
        except ValueError:
            parsed = None
        value = parsed if parsed is not None and str(parsed) == value else value
    if isinstance(value, bool) or not isinstance(value, int) or not minimum <= value <= maximum:
        raise ValueError(f"{label} must be an integer from {minimum} to {maximum}")
    return value


def _rows(value, label):
    if not isinstance(value, list) or len(value) > 1000:
        raise ValueError(f"{label} must be a list of at most 1000 records")
    return value


def resources(value, label):
    """Normalize pool definitions; the caller validates source-level when."""
    result, seen = [], set()
    for raw in _rows(value, label):
        _mapping(raw, {"key", "label", "maximum", "restoreOn", "when"}, label)
        key = _key(raw.get("key"), label)
        if key in seen:
            raise ValueError(f"{label}: duplicate resource key {key!r}")
        seen.add(key)
        row = {"key": key, "label": _text(raw.get("label", key), label),
               "maximum": _integer(raw.get("maximum"), label), "restoreOn": []}
        for kind in _rows(raw.get("restoreOn", []), label):
            if not isinstance(kind, str) or kind not in {"short", "long"}:
                raise ValueError(f"{label}: resource recovery must name short or long rest")
            if kind in row["restoreOn"]:
                raise ValueError(f"{label}: duplicate resource recovery")
            row["restoreOn"].append(kind)
        if "when" in raw:
            row["when"] = deepcopy(raw["when"])
        result.append(row)
    return result


def actions(value, label, resource_keys):
    """Validate costs and shared check operations; source conditions stay with the caller."""
    result, seen = [], set()
    for raw in _rows(value, label):
        _mapping(raw, {"key", "label", "costs", "roll", "when", "notes"}, label)
        key = _key(raw.get("key"), label)
        if key in seen:
            raise ValueError(f"{label}: duplicate action key {key!r}")
        seen.add(key)
        row = {"key": key, "label": _text(raw.get("label", key), label), "costs": []}
        for cost in _rows(raw.get("costs", []), label):
            _mapping(cost, {"resource", "amount"}, label)
            resource = cost.get("resource")
            _mapping(resource, {"kind", "key"}, label)
            kind = resource.get("kind")
            if kind == "declared":
                resource_key = _key(resource.get("key"), label)
                if resource_key not in resource_keys:
                    raise ValueError(f"{label}: unknown declared resource {resource_key!r}")
                normalized = {"kind": kind, "key": resource_key}
            elif kind == "restDice" and set(resource) == {"kind"}:
                normalized = {"kind": kind}
            else:
                raise ValueError(f"{label}: unsupported action cost resource")
            row["costs"].append({"resource": normalized, "amount": _integer(cost.get("amount"), label, 1)})
        roll = raw.get("roll")
        _mapping(roll, {"match", "effects"}, label + ".roll")
        roll_effects = effects(roll.get("effects"), label + ".roll")
        if roll_effects.keys() - {"advantage", "disadvantage", "rollBonus", "rollDice"}:
            raise ValueError(f"{label}: an action roll must declare roll effects only")
        row["roll"] = {"match": predicate(roll.get("match"), label + ".roll"), "effects": roll_effects}
        if "when" in raw:
            row["when"] = deepcopy(raw["when"])
        if "notes" in raw:
            notes = raw["notes"]
            row["notes"] = _text(notes, label) if isinstance(notes, str) else [_text(item, label) for item in _rows(notes, label)]
        result.append(row)
    return result
