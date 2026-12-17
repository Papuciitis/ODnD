"""Validate and compile references to existing character choice lists."""
from copy import deepcopy


CHOICE_FIELDS = {"query", "availability", "excludeOwned", "excludeOptions", "allowFeatGrants", "project", "projectWhen"}
FACET_FIELDS = {"label", "notes", "effects", "contextRules", "vision"}


def choice(row, label, selector, flag, text, items):
    queries = items(row.get("query"), label + ".query")
    if not queries or len(queries) > 100:
        raise ValueError(f"{label}: core query needs one to 100 group selectors")
    row["query"] = [selector(value, label + ".query") for value in queries]
    if any("group" not in query or "option" in query or "choice" in query for query in row["query"]):
        raise ValueError(f"{label}: core query must identify choice groups")
    row["availability"] = text(row.get("availability", "owned"), label)
    if row["availability"] not in {"owned", "catalog"}:
        raise ValueError(f"{label}: core availability must be owned or catalog")
    for key in ("excludeOwned", "allowFeatGrants"):
        row[key] = flag(row.get(key, False), label + "." + key)
    if "excludeOptions" in row:
        exclusion_label = label + ".excludeOptions"
        names = [text(value, exclusion_label) for value in items(row["excludeOptions"], exclusion_label)]
        if len(names) != len(set(names)):
            raise ValueError(f"{exclusion_label}: duplicate option names")
        row["excludeOptions"] = names
    if "project" in row:
        name = text(row["project"], label + ".project")
        if not name.replace("-", "").replace("_", "").isalnum() or name in {"__proto__", "constructor", "prototype"}:
            raise ValueError(f"{label}: invalid projection facet")
    elif "projectWhen" in row:
        raise ValueError(f"{label}: projectWhen requires a facet projection")


def facets(value, label, parse_mechanics, obj, keys, text):
    result = {}
    for name, raw in obj(value, label + ".facets").items():
        text(name, label + ".facet")
        if not name.replace("-", "").replace("_", "").isalnum() or name in {"__proto__", "constructor", "prototype"}:
            raise ValueError(f"{label}: invalid facet key")
        keys(raw, FACET_FIELDS, label + ".facet." + name)
        result[name] = parse_mechanics(raw, label + ".facet." + name)
    return result


def compile_groups(field, own_entry, locate, owners):
    """Keep permanent group/option IDs and real metadata, never copied name rules."""
    result, seen = [], set()
    for query in field["query"]:
        group, owner_id = locate(query, own_entry)
        if "options" not in group or group.get("kind") == "feat" or group.get("automatic"):
            raise ValueError(f"automation: core query must resolve to an ordinary choice group: {query!r}")
        if group["id"] in seen:
            continue
        seen.add(group["id"])
        owner = owners[owner_id]
        feature = next(feature for feature in owner.get("features", owner.get("traits", []))
                       if any(current["id"] == group["id"] for current in feature.get("choices", [])))
        result.append({"groupId": group["id"], "featureId": feature["id"], "featureName": feature["name"],
                       "parent": owner["name"], "ownerId": owner_id,
                       "ownerKind": "archetype" if owner.get("className") else "class" if "features" in owner else "race",
                       "level": feature.get("level", 1), "options": deepcopy(group["options"]),
                       "details": feature.get("details", ""),
                       **{key: deepcopy(group[key]) for key in ("requiresChoice", "pairedSet") if key in group},
                       **({"classId": owner["id"]} if "features" in owner and not owner.get("className") else {}),
                       **({"className": owner["className"]} if owner.get("className") else {})})
    field["groups"] = result
    if "excludeOptions" in field:
        excluded_ids = []
        for name in field["excludeOptions"]:
            matches = [option["id"] for group in result for option in group["options"] if option["name"] == name]
            if len(matches) != 1:
                raise ValueError(f"automation: {own_entry} choice {field['key']} excludeOptions name {name!r} "
                                 f"must resolve once, found {len(matches)}")
            excluded_ids.append(matches[0])
        field["excludedOptionIds"] = excluded_ids
