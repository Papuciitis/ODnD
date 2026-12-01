"""Combine independently authored character declarations in discovery order."""


LEGACY_PATH = "character-automation.yaml"
SOURCE_DIRECTORY = "character-automation/"


def is_automation_source(path):
    return path == LEGACY_PATH or path.startswith(SOURCE_DIRECTORY)


def merge_automation_sources(documents):
    """Validate every document while retaining each rule's diagnostic location."""
    if not documents:
        return None, []
    rules, labels = [], []
    for path, document in documents:
        if document is None:
            raise ValueError(f"{path}: character automation must not be empty")
        if not isinstance(document, dict) or document.keys() != {"version", "rules"}:
            raise ValueError(f"{path}: character automation must contain only version and rules")
        version = document["version"]
        if type(version) not in (int, str) or str(version) != "1":
            raise ValueError(f"{path}: automation version must be 1")
        rows = document["rules"]
        if not isinstance(rows, list):
            raise ValueError(f"{path}: automation rules must be a list")
        if not rows and path != LEGACY_PATH:
            raise ValueError(f"{path}: automation rules must not be empty")
        rules.extend(rows)
        labels.extend(f"{path} rule {index + 1}" for index in range(len(rows)))
    return {"version": 1, "rules": rules}, labels
