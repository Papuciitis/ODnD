"""Typed, data-only predicates and operations for contextual rolls and damage."""
from copy import deepcopy
import math
import re

_ABILITIES = ["str", "dex", "con", "int", "wis", "cha"]
FIELDS = {
    "roll.kind": {"type": "string", "label": "Roll", "options": ["ability", "skill", "save", "attack", "initiative", "block", "death-save"]},
    "roll.ability": {"type": "string", "label": "Ability", "options": _ABILITIES},
    "roll.skill": {"type": "string", "label": "Skill", "caseInsensitive": True},
    "roll.tags": {"type": "string[]", "label": "Roll circumstances", "caseInsensitive": True},
    "attack.mode": {"type": "string", "label": "Attack", "options": ["melee", "ranged", "thrown", "unarmed", "spell"]},
    "attack.inventoryId": {"type": "string", "label": "Inventory weapon"},
    "attack.entryId": {"type": "string", "label": "Weapon or spell rule"},
    "target.kind": {"type": "string", "label": "Target", "options": ["creature", "object", "structure"]},
    "target.magical": {"type": "boolean", "label": "Magical target"},
    "target.attended": {"type": "boolean", "label": "Attended target"},
    "target.size": {"type": "string", "label": "Target size", "caseInsensitive": True},
    "target.creatureTypes": {"type": "string[]", "label": "Creature types", "caseInsensitive": True},
    "target.tags": {"type": "string[]", "label": "Target circumstances", "caseInsensitive": True},
    "target.distance": {"type": "number", "label": "Target distance (ft)"},
    "actor.level": {"type": "number", "label": "Character level"},
    **{f"actor.abilities.{ability}": {"type": "number", "label": f"{ability.upper()} score"} for ability in _ABILITIES},
}


def fields():
    return deepcopy(FIELDS)


def _mapping(value, allowed, label):
    if not isinstance(value, dict):
        raise ValueError(f"{label} must be a mapping")
    unexpected = value.keys() - set(allowed)
    if unexpected:
        raise ValueError(f"{label}: unsupported fields {', '.join(sorted(unexpected))}")


def _text(value, label):
    if not isinstance(value, str) or not value.strip() or len(value) > 1000:
        raise ValueError(f"{label} must be nonempty text")
    return value


def _number(value, label):
    if isinstance(value, bool) or not isinstance(value, (str, int, float)):
        raise ValueError(f"{label} must be a finite number")
    if isinstance(value, str) and not re.fullmatch(r"[+-]?\d+(?:\.\d+)?", value):
        raise ValueError(f"{label} must be a finite number")
    result = float(value)
    if not math.isfinite(result) or abs(result) > 1000000:
        raise ValueError(f"{label} must be a finite number within 1000000")
    return int(result) if result.is_integer() else result


def _scalar(value, definition, label):
    kind = definition["type"]
    if kind == "number":
        return _number(value, label)
    if kind == "boolean":
        if value is True or value == "true":
            return True
        if value is False or value == "false":
            return False
        raise ValueError(f"{label} must be true or false")
    result = _text(value, label)
    if definition.get("options") and result not in definition["options"]:
        raise ValueError(f"{label}: unsupported value {result!r}")
    return result


def predicate(value, label, depth=0):
    if depth > 32:
        raise ValueError(f"{label}: predicate nesting is too deep")
    _mapping(value, {"all", "any", "not", "field", "equals", "in", "minimum", "maximum"}, label)
    logical = set(value) & {"all", "any", "not"}
    if logical:
        if len(value) != 1:
            raise ValueError(f"{label}: boolean predicates require exactly one operation")
        operation = next(iter(logical))
        if operation == "not":
            return {operation: predicate(value[operation], label, depth + 1)}
        children = value[operation]
        if not isinstance(children, list) or not children or len(children) > 1000:
            raise ValueError(f"{label}: {operation} must be a nonempty list")
        return {operation: [predicate(child, label, depth + 1) for child in children]}
    field = value.get("field")
    if not isinstance(field, str) or field not in FIELDS:
        raise ValueError(f"{label}: unknown context field {field!r}")
    operations = set(value) - {"field"}
    if not operations or len(operations) > 1 and operations != {"minimum", "maximum"}:
        raise ValueError(f"{label}: choose equals, in, or numeric bounds")
    definition = FIELDS[field]
    result = {"field": field}
    for operation in operations:
        raw = value[operation]
        if operation in {"minimum", "maximum"}:
            if definition["type"] != "number":
                raise ValueError(f"{label}: numeric bounds require a number field")
            result[operation] = _number(raw, label)
        elif operation == "in":
            if not isinstance(raw, list) or not raw or len(raw) > 1000:
                raise ValueError(f"{label}: in must be a nonempty list")
            result[operation] = [_scalar(item, definition, label) for item in raw]
        else:
            result[operation] = _scalar(raw, definition, label)
    if "minimum" in result and "maximum" in result and result["minimum"] > result["maximum"]:
        raise ValueError(f"{label}: minimum cannot exceed maximum")
    return result


def effects(value, label):
    _mapping(value, {"advantage", "disadvantage", "rollBonus", "rollDice", "damageBonus", "damageMultiplier"}, label)
    if not value:
        raise ValueError(f"{label}: effects must not be empty")
    result = {}
    for key, raw in value.items():
        if key in {"advantage", "disadvantage"}:
            if raw is not True and raw != "true":
                raise ValueError(f"{label}: {key} must be true")
            result[key] = True
        elif key == "rollBonus":
            result[key] = _number(raw, label)
        elif key == "rollDice":
            if not isinstance(raw, list) or not raw or len(raw) > 100:
                raise ValueError(f"{label}: rollDice must be a nonempty list of at most 100 dice groups")
            result[key] = []
            for die in raw:
                _mapping(die, {"count", "sides", "sign"}, label)
                normalized = {}
                for field, minimum, maximum, default in (("count", 1, 20, None), ("sides", 2, 1000, None), ("sign", -1, 1, 1)):
                    amount = die.get(field, default)
                    if isinstance(amount, str):
                        try:
                            parsed = int(amount)
                        except ValueError:
                            parsed = None
                        amount = parsed if parsed is not None and str(parsed) == amount else amount
                    if isinstance(amount, bool) or not isinstance(amount, int) or not minimum <= amount <= maximum or field == "sign" and amount == 0:
                        raise ValueError(f"{label}: invalid bonus die {field}")
                    normalized[field] = amount
                result[key].append(normalized)
        elif key == "damageBonus":
            _mapping(raw, {"amount", "type"}, label)
            result[key] = {"amount": _number(raw.get("amount"), label)}
            if "type" in raw:
                result[key]["type"] = _text(raw["type"], label)
        else:
            _mapping(raw, {"factor", "scope"}, label)
            factor = _number(raw.get("factor"), label)
            if factor <= 0 or raw.get("scope") != "total":
                raise ValueError(f"{label}: damage multiplier needs a positive factor and explicit total scope")
            result[key] = {"factor": factor, "scope": "total"}
    return result


def context_rule(value, label):
    """Validate one rule; the owning character schema validates source-level when."""
    _mapping(value, {"label", "scope", "match", "effects"}, label)
    result = {"match": predicate(value.get("match"), label), "effects": effects(value.get("effects"), label)}
    if "label" in value:
        result["label"] = _text(value["label"], label)
    if "scope" in value:
        if not isinstance(value["scope"], str) or value["scope"] not in {"actor", "item"}:
            raise ValueError(f"{label}: context scope must be actor or item")
        result["scope"] = value["scope"]
    return result


def rules(value, label):
    if not isinstance(value, list) or len(value) > 1000:
        raise ValueError(f"{label}: context rules must be a list of at most 1000 rules")
    return [context_rule(rule, f"{label} rule {index + 1}") for index, rule in enumerate(value)]
