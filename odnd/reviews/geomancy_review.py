"""Attach pending author annotations and drafts; approved spells live in normal data."""

from copy import deepcopy
from odnd.catalog.rules_configuration import configuration


SNAPSHOT_DIRECTORY = "geomancy-review-but-like-reviewed-this-time/"
STATUSES = {"draft", "merge", "rejected", "needs-design"}
VERDICT_FIELDS = {"review", "revirew", "revidew"}


def apply_geomancy_review(snapshots, decisions, sections):
    """Keep one source identity, with independently editable review metadata."""
    entries = sections["geomancy-review"]["entries"]
    inline = []
    for entry in entries:
        review = entry["details"].get("review")
        if isinstance(review, dict):
            if "name" in review:
                raise ValueError(f"{entry.get('source', 'geomancy review')}: inline review uses its owning entry name")
            entry["details"].pop("review")
            inline.append((entry, {"name": entry["name"], **review}))
    if inline:
        if decisions is not None:
            raise ValueError("review decisions must be authored on their owning entries")
    originals = {(entry["group"], entry["name"]): entry for entry in entries}
    names = {entry["name"]: entry for entry in entries}
    if (snapshots or decisions is not None) and len(names) != len(entries):
        raise ValueError("Geomancy review names must be unambiguous across groups")
    annotated = set()
    for path, document in snapshots:
        try:
            if not isinstance(document, dict) or set(document) != {"section", "entries"}:
                raise ValueError("review snapshots require section and entries")
            if document["section"] != "geomancy-review" or not isinstance(document["entries"], list):
                raise ValueError("review snapshots must contain geomancy-review entries")
            for record in document["entries"]:
                if not isinstance(record, dict):
                    raise ValueError("review snapshot entry must be a mapping")
                identity = (record.get("group", ""), record.get("name"))
                if identity not in originals:
                    raise ValueError(f"unknown original review entry {identity!r}")
                if identity in annotated:
                    raise ValueError(f"duplicate review snapshot for {identity!r}")
                annotated.add(identity)
                entry = originals[identity]
                source = {"name": entry["name"], "group": entry["group"], **entry["details"]}
                body = {key: value for key, value in record.items() if key not in {"review", "revidew"}}
                if body != source:
                    raise ValueError(f"review snapshot changes original rules for {entry['name']!r}")
                review_keys = set(record) & {"review", "revidew"}
                if len(review_keys) > 1:
                    raise ValueError(f"multiple review fields for {entry['name']!r}")
                if review_keys:
                    key = next(iter(review_keys))
                    review = record[key]
                    if not isinstance(review, str) or not review.strip():
                        raise ValueError("review text must be nonempty")
                    entry["details"]["review"] = review
                    entry["details"]["review_source"] = path
        except (KeyError, ValueError, TypeError) as exc:
            raise ValueError(f"{path}: {exc}") from exc

    for entry in entries:
        details = entry["details"]
        details["review_status"] = ("source-missing" if "description missing" in details.get("draft_note", "")
                                    else "needs-design" if "review" in details else "unreviewed")
    if decisions is None and not inline:
        return
    source_label = "geomancy review"
    try:
        if inline:
            records = inline
        else:
            if not isinstance(decisions, dict) or set(decisions) != {"geomancy_decisions"}:
                raise ValueError("expected only geomancy_decisions")
            records = decisions["geomancy_decisions"]
            if not isinstance(records, list):
                raise ValueError("geomancy_decisions must be a list")
            records = [(None, record) for record in records]
        seen, proposal_names = set(), set()
        spells = {(entry["group"], entry["name"]) for entry in sections["spells"]["entries"]}
        for owner, record in records:
            if not isinstance(record, dict) or record.keys() - {
                "name", "status", "decision", "conversion", "related_spells", "questions", "author_response", "final-answer",
                "reference", "builder", *VERDICT_FIELDS
            }:
                raise ValueError("invalid decision fields")
            name, status = record.get("name"), record.get("status")
            if name not in names:
                raise ValueError(f"unknown decision target {name!r}")
            owner = owner if owner is not None else names[name]
            source_label = owner.get("source", "geomancy review")
            identity = (owner.get("group", ""), name)
            if identity in seen:
                raise ValueError(f"duplicate decision for {name!r}")
            seen.add(identity)
            details = owner["details"]
            if status not in STATUSES:
                raise ValueError(f"invalid review status {status!r}")
            if not isinstance(record.get("decision"), str) or not record["decision"].strip():
                raise ValueError(f"missing decision explanation for {name!r}")
            conversion = record.get("conversion")
            if (status == "draft") != (conversion is not None):
                raise ValueError(f"only drafted entries require a conversion: {name!r}")
            if conversion is not None:
                validate_conversion(conversion, name)
                identity = conversion["name"].casefold()
                if identity in proposal_names:
                    raise ValueError(f"duplicate proposed spell {conversion['name']!r}")
                proposal_names.add(identity)
            related = record.get("related_spells", [])
            if not isinstance(related, list):
                raise ValueError("related_spells must be a list")
            for spell in related:
                if (not isinstance(spell, dict) or spell.keys() - {"name", "group", "notes"}
                        or (spell.get("group"), spell.get("name")) not in spells):
                    raise ValueError(f"unknown related current spell for {name!r}: {spell!r}")
                if "notes" in spell and (not isinstance(spell["notes"], str) or not spell["notes"].strip()):
                    raise ValueError(f"related spell notes must be nonempty text for {name!r}")
            questions = record.get("questions", [])
            if not isinstance(questions, list) or any(not isinstance(item, str) or not item.strip() for item in questions):
                raise ValueError("questions must be a list of nonempty text")
            response = latest_author_response(record, conversion)
            verdict = author_verdict(record)
            conversion_verdict = author_verdict(conversion or {})
            if "reference" in record:
                validate_reference(record["reference"])
            if "builder" in record:
                validate_review_builder(record["builder"])
            source_review = details.get("review")
            user_source_draft = status == "draft" and details.get("review_kind") == "source-spell"
            if not (user_source_draft or (isinstance(source_review, str) and source_review.strip())
                    or response is not None or verdict is not None or conversion_verdict is not None):
                raise ValueError(f"decision for {name!r} has no author review")
            details.update(review_status=status, review_decision=record["decision"])
            for key in ("related_spells", "questions", "reference", "builder"):
                if key in record:
                    details["review_" + key] = deepcopy(record[key])
            if conversion is not None:
                details["review_conversion"] = deepcopy({key: value for key, value in conversion.items()
                                                         if key not in {"final-answer", *VERDICT_FIELDS}})
            if response is not None:
                details["review_author_response"] = response
            if verdict is not None:
                details["review_author_verdict"] = verdict
            if conversion_verdict is not None:
                details["review_conversion_verdict"] = conversion_verdict
    except (KeyError, ValueError, TypeError) as exc:
        raise ValueError(f"{source_label}: {exc}") from exc


def latest_author_response(record, conversion):
    responses = []
    for mapping, key in ((record, "author_response"), (record, "final-answer"),
                         (conversion or {}, "final-answer")):
        if key in mapping:
            value = mapping[key]
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"{key} must be nonempty text")
            responses.append(value)
    if len(set(responses)) > 1:
        raise ValueError("conflicting author responses; keep one latest final-answer")
    return responses[0] if responses else None


def author_verdict(record):
    """Normalize comment spellings separately from supplied spell specifications."""
    verdicts = []
    for key in ("review", "revirew", "revidew"):
        if key in record:
            value = record[key]
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"{key} must be nonempty text")
            verdicts.append(value)
    if len(set(verdicts)) > 1:
        raise ValueError("conflicting author review aliases; keep one latest review")
    return verdicts[0] if verdicts else None


def validate_review_builder(builder):
    """Reference an existing interactive component without redefining its rules."""
    required = {"kind", "target"}
    if (not isinstance(builder, dict) or required - builder.keys()
            or builder.keys() - required - {"title"}):
        raise ValueError("builder requires kind and target, with only title as an optional field")
    if builder["kind"] != "monster-infusions":
        raise ValueError("unknown review builder kind")
    if "title" in builder and (not isinstance(builder["title"], str) or not builder["title"].strip()):
        raise ValueError("builder title must be nonempty text")
    target = builder["target"]
    if not isinstance(target, dict) or target.keys() != {"source", "group", "name"}:
        raise ValueError("builder target requires source, group and name")
    for key in ("source", "group", "name"):
        if not isinstance(target[key], str) or (key != "group" and not target[key].strip()):
            raise ValueError(f"builder target {key} must be text")


def resolve_review_builders(sections):
    """Embed final canonical profiles so review controls work without extra fetches."""
    monsters = sections.get("monsters", {}).get("entries", [])
    for entry in sections.get("geomancy-review", {}).get("entries", []):
        builder = entry["details"].get("review_builder")
        if builder is None:
            continue
        try:
            validate_review_builder({key: value for key, value in builder.items() if key != "entry"})
            target = builder["target"]
            identity = tuple(target[key].strip() for key in ("source", "group", "name"))
            matches = []
            for monster in monsters:
                original = monster.get("monster_target", monster)
                actual = (original.get("source", monster["source"]), original["group"], original["name"])
                naming = monster['details'].get('source_naming', {})
                names = {monster['name'], original['name'], naming.get('original_name'),
                         *naming.get('previous_names', [])} - {None}
                if actual[:2] == identity[:2] and identity[2] in names:
                    matches.append(monster)
            if len(matches) != 1:
                raise ValueError(f"builder target must resolve to one monster: {identity!r}")
            profile = matches[0]
            options = profile["details"].get("material_options")
            if not isinstance(options, list) or not any(isinstance(option, dict) and option.get("name") for option in options):
                raise ValueError(f"builder target has no material infusion options: {identity!r}")
            builder["entry"] = deepcopy(profile)
        except (KeyError, ValueError, TypeError) as exc:
            raise ValueError(f"{entry.get('source', 'geomancy review')}: builder for {entry['name']!r}: {exc}") from exc


def validate_reference(reference):
    """Check editorial source material without assigning it gameplay effects."""
    required = {"title", "source_ref"}
    allowed = required | {"blocks", "tables"}
    if not isinstance(reference, dict) or required - reference.keys() or reference.keys() - allowed:
        raise ValueError("reference requires title and source_ref, with only blocks and tables as optional fields")
    for key in required:
        if not isinstance(reference[key], str) or not reference[key].strip():
            raise ValueError(f"reference {key} must be nonempty text")
    blocks, tables = reference.get("blocks", []), reference.get("tables", [])
    if not isinstance(blocks, list) or not isinstance(tables, list):
        raise ValueError("reference blocks and tables must be lists")
    if not blocks and not tables:
        raise ValueError("reference must contain at least one block or table")
    for block in blocks:
        if not isinstance(block, dict) or block.keys() != {"title", "text"}:
            raise ValueError("reference blocks require only title and text")
        for key in ("title", "text"):
            if not isinstance(block[key], str) or not block[key].strip():
                raise ValueError(f"reference block {key} must be nonempty text")
    for table in tables:
        if not isinstance(table, dict) or table.keys() != {"title", "columns", "rows"}:
            raise ValueError("reference tables require only title, columns and rows")
        if not isinstance(table["title"], str) or not table["title"].strip():
            raise ValueError("reference table title must be nonempty text")
        columns, rows = table["columns"], table["rows"]
        if (not isinstance(columns, list) or not columns
                or any(not isinstance(value, str) or not value.strip() for value in columns)):
            raise ValueError("reference table columns must be a nonempty list of nonempty text")
        if not isinstance(rows, list) or any(
                not isinstance(row, list) or len(row) != len(columns)
                or any(not isinstance(value, str) for value in row) for row in rows):
            raise ValueError("reference table rows must contain text cells matching the column count")


def validate_conversion(conversion, source_name):
    required = {"name", "magic_class", "level", "casting", "components", "range", "duration", "effect"}
    optional = {"higher_levels", "upgrades", "design_notes", "final-answer", *VERDICT_FIELDS}
    if not isinstance(conversion, dict) or required - conversion.keys() or conversion.keys() - required - optional:
        raise ValueError(f"incomplete or unknown proposed spell fields for {source_name!r}")
    for key, value in conversion.items():
        if key == "magic_class" and isinstance(value, list):
            continue
        if key == "upgrades" and isinstance(value, dict):
            from odnd.sources.spell_source import normalize_upgrades
            preview = {"name": conversion["name"], "group": "Pending spell drafts",
                       "source": source_name, "details": {}}
            normalize_upgrades(preview, value)
            continue
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"proposed {key} must be nonempty text for {source_name!r}")
    traditions = conversion["magic_class"]
    if isinstance(traditions, str):
        traditions = [traditions]
    known = {row['name'] for row in configuration()['magicTraditions']}
    if (not traditions or any(not isinstance(value, str) or value not in known for value in traditions)
            or len(set(traditions)) != len(traditions)):
        raise ValueError(f"proposed magic class must specify distinct known traditions for {source_name!r}")
    if conversion["level"] not in {"Unspecified", *(str(level) for level in range(7))}:
        raise ValueError(f"proposed spell level must be 0-6 or explicitly Unspecified for {source_name!r}")
