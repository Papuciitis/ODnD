"""Validate the readable, source-owned feat requirement tree without rewriting it."""


def validate_requirements(value, traditions, label="requirements"):
    """Accept common strings, confirmations, and a small finite predicate tree."""
    allowed_traditions = set(traditions)
    count = 0

    def fail(message):
        raise ValueError(f"{label}: {message}")

    def text(item):
        return isinstance(item, str) and bool(item.strip())

    def node(item, root=True, depth=0):
        nonlocal count
        count += 1
        if count > 100 or depth > 8:
            fail("requirement tree is too large or deeply nested")
        if text(item):
            return
        if not isinstance(item, dict):
            fail("requirement must be nonempty text or an annotated requirement")
        if set(item) == {"confirm"} and text(item["confirm"]):
            return
        predicates = set(item) & {"all", "any", "casting", "nativeUpgrade"}
        if len(predicates) != 1 or set(item) - predicates - {"text"}:
            fail("requirement needs exactly one supported predicate")
        if (root or "text" in item) and not text(item.get("text")):
            fail("a root annotated requirement needs its original text")
        key = next(iter(predicates))
        rule = item[key]
        if key in {"all", "any"}:
            if not isinstance(rule, list) or not rule:
                fail(f"{key} needs a nonempty requirement list")
            for child in rule:
                node(child, False, depth + 1)
        elif key == "nativeUpgrade":
            if rule != "cantrip":
                fail("nativeUpgrade supports only cantrip")
        else:
            if not isinstance(rule, dict) or set(rule) != {"kind", "traditions"}:
                fail("casting needs only kind and traditions")
            if rule["kind"] not in ("spell", "cantrip", "either"):
                fail("unsupported casting kind")
            ids = rule["traditions"]
            if not isinstance(ids, list) or any(not isinstance(item, str) or item not in allowed_traditions for item in ids) or len(ids) != len(set(ids)):
                fail("casting traditions must be distinct configured IDs")

    if isinstance(value, list):
        for item in value:
            node(item)
    else:
        node(value)
