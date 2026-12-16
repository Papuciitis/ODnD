"""Expand readable hex quantities into the existing character choice controls.

Authors state the packages and tier requirements once. The browser continues to
use ordinary select, hex, ability and known-count operations; no feat names are
recognized here.
"""
from copy import deepcopy

from odnd.character.character_automation import items, keys, number, obj, text
from odnd.catalog.rules_configuration import ability_codes, configuration


TIERS = ("minor", "major", "greater")


def fields(value, allowed, label):
    obj(value, label)
    if any(not isinstance(key, str) for key in value):
        raise ValueError(f"{label}: field names must be text")
    keys(value, allowed, label)


def expand_hex_grants(value, label):
    """Return a new mechanics mapping with its hex-grant bookkeeping derived."""
    result = deepcopy(value)
    location = label + ".hex_grants"
    grants = result.pop("hex_grants")
    fields(grants, {"casting_ability", "tiers"}, location)
    casting = grants.get("casting_ability")
    fields(casting, {"choices", "default"}, location + ".casting_ability")
    abilities = items(casting.get("choices"), location + ".casting_ability.choices")
    if not abilities or any(not isinstance(code, str) or code not in ability_codes() for code in abilities) or len(abilities) != len(set(abilities)):
        raise ValueError(f"{location}: casting ability choices must be distinct supported abilities")
    default = casting.get("default")
    if default not in abilities:
        raise ValueError(f"{location}: default casting ability must be one of the allowed choices")
    tiers = grants.get("tiers")
    fields(tiers, TIERS, location + ".tiers")
    if not tiers:
        raise ValueError(f"{location}: include at least one tier of options")

    options, quantities, bonuses = [], {}, {}
    for tier in TIERS:
        if tier not in tiers:
            continue
        tier_location = location + ".tiers." + tier
        tier_rule = tiers[tier]
        fields(tier_rule, {"requires", "options"}, tier_location)
        gate = None
        if "requires" in tier_rule:
            requirement = tier_rule["requires"]
            fields(requirement, {"more", "than", "by"}, tier_location + ".requires")
            left, right = requirement.get("more"), requirement.get("than")
            if left not in TIERS or right not in TIERS or left == right:
                raise ValueError(f"{tier_location}: compare two different supported hex tiers")
            gate = {"knownCountDifference": {"left": {"hexTier": left}, "right": {"hexTier": right},
                    "minimum": number(requirement.get("by"), tier_location + ".requires.by", 0, 100), "excludeSource": True}}
        tier_options = items(tier_rule.get("options"), tier_location + ".options")
        if not tier_options:
            raise ValueError(f"{tier_location}: include at least one option")
        for index, option in enumerate(tier_options, 1):
            option_location = f"{tier_location}.options[{index}]"
            fields(option, {"name", "hexes", "ability_bonus"}, option_location)
            name = text(option.get("name"), option_location + ".name")
            hexes = option.get("hexes")
            fields(hexes, TIERS, option_location + ".hexes")
            if not hexes:
                raise ValueError(f"{option_location}: an option must grant at least one hex")
            counts = {kind: number(count, option_location + ".hexes." + kind, 1, 100) for kind, count in hexes.items()}
            bonus = number(option.get("ability_bonus", 0), option_location + ".ability_bonus", 0, 100)
            parts = [kind + (str(counts[kind]) if counts[kind] != 1 else "") for kind in reversed(TIERS) if kind in counts]
            if bonus:
                parts.append("ability" + (str(bonus) if bonus != 1 else ""))
            identity = "-".join(parts)
            if identity in quantities:
                raise ValueError(f"{option_location}: duplicate grant quantities produce {identity!r}; keep one option for that package")
            options.append({"id": identity, "name": name, **({"when": deepcopy(gate)} if gate else {})})
            quantities[identity] = counts
            if bonus:
                bonuses[identity] = bonus

    def selected(identities):
        return {"any": [{"choice": "bundle", "includes": identity} for identity in identities]}

    controls = [
        {"key": "bundle", "label": "Hex grant", "type": "select", "options": options},
        {"key": "casting-ability", "label": f"Hex casting ability (defaults to {configuration()['abilities'][default]})",
         "type": "ability", "abilities": abilities, "optional": True},
    ]
    for tier in TIERS:
        counts = {identity: amounts[tier] for identity, amounts in quantities.items() if tier in amounts}
        if counts:
            controls.append({"key": "hex-" + tier.capitalize(), "label": "Learn " + tier + " hexes", "type": "hex", "tier": tier,
                "when": selected(counts), "countByChoice": {"choice": "bundle", "counts": counts, "default": 0},
                "grantSpell": {"ability": default, "abilityChoice": "casting-ability", "resource": "manual"}})
    effects = items(result.get("effects", []), label + ".effects")
    if bonuses:
        if any(isinstance(effect, dict) and effect.get("target") == "abilities" and effect.get("choice") == "ability" for effect in effects):
            raise ValueError(f"{location}: state the chosen ability bonus in ability_bonus, without repeating it in effects")
        amounts = list(dict.fromkeys(bonuses.values()))
        controls.append({"key": "ability", "label": "Ability score +" + str(amounts[0]) if len(amounts) == 1 else "Ability score bonus",
                         "type": "ability", "abilities": list(ability_codes()), "when": selected(bonuses)})
        for amount in amounts:
            effect = {"target": "abilities", "choice": "ability", "amount": amount}
            if len(amounts) > 1:
                effect["when"] = selected(identity for identity, bonus in bonuses.items() if bonus == amount)
            effects.append(effect)
    existing = items(result.get("choices", []), label + ".choices")
    generated_keys = {row["key"] for row in controls}
    collisions = generated_keys & {row["key"] for row in existing if isinstance(row, dict) and isinstance(row.get("key"), str)}
    if collisions:
        raise ValueError(f"{location}: generated choice keys collide with an existing choice: {', '.join(sorted(collisions))}")
    result["choices"] = [*existing, *controls]
    result["effects"] = effects
    return result
