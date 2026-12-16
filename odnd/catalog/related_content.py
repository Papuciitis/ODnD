"""Resolve source-owned cross-references for compendium navigation."""
from odnd.character.character_automation import selector
from odnd.catalog.rule_identities import encoded, entry_id, entry_lookup


def attach(sections):
    references = entry_lookup(sections)
    linked = set()

    def describe(section, entry):
        return {"section": section, "group": entry.get("group", ""), "name": entry["name"],
                "entryId": entry_id(section, entry)}

    for section in sections.values():
        for entry in section["entries"]:
            details = entry["details"]
            if not isinstance(details, dict) or "related_entries" not in details:
                continue
            label = f"{entry['source']}: {entry['name']}.related_entries"
            source = describe(section["key"], entry)
            declarations = details.pop("related_entries")
            if not isinstance(declarations, list):
                raise ValueError(f"{label}: expected a list of entry references")
            for declaration in declarations:
                if not isinstance(declaration, list):
                    raise ValueError(f"{label}: each reference must be [section, group, name]")
                coordinate = selector({"entry": declaration}, label)["entry"]
                target = references.get(encoded(coordinate))
                if target is None:
                    raise ValueError(f"{label}: missing target {coordinate!r}")
                target_section, target_entry = target
                destination = describe(target_section, target_entry)
                if source["entryId"] == destination["entryId"]:
                    raise ValueError(f"{label}: cannot link an entry to itself")
                edge = frozenset((source["entryId"], destination["entryId"]))
                if edge in linked:
                    raise ValueError(f"{label}: duplicate related entry {destination['name']!r}")
                linked.add(edge)
                entry.setdefault("relatedEntries", []).append(destination)
                target_entry.setdefault("relatedEntries", []).append(source)
