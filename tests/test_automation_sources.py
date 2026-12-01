"""Automation files are discovered without a manifest or content registration."""
from pathlib import Path
import shutil
import tempfile
import unittest

import yaml

from character_rules import compile_character_rules
from compiler import RulesLoader, compile_data


ROOT = Path(__file__).resolve().parents[1]


def declaration(name, amount=1):
    return {"entry": ["feats", "", name], "mechanics": {"effects": [{"add": {"restDice": amount}}]}}


class AutomationSourceTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.data = Path(temporary.name)
        self.write("entries.yaml", {"section": "feats", "entries": [
            {"name": "Legacy gift", "description": "Legacy rules."},
            {"name": "Local gift", "description": "Local rules."},
            {"name": "Future gift", "description": "Future rules."},
            {"name": "Inline gift", "description": "Inline rules.",
             "automation": {"effects": [{"add": {"hpFlat": 3}}]}},
        ]})

    def write(self, name, document):
        path = self.data / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(yaml.safe_dump(document, sort_keys=False), encoding="utf-8")

    def compile(self):
        return compile_data(self.data, allow_unregistered=True)

    def feats(self, sections):
        return {entry["name"]: entry for section in sections if section["key"] == "feats" for entry in section["entries"]}

    def test_new_nested_yaml_file_is_automatically_loaded_with_legacy_and_inline_rules(self):
        self.write("character-automation.yaml", {"version": 1, "rules": [declaration("Legacy gift")]})
        self.write("character-automation/feats/local.yaml", {"version": 1, "rules": [declaration("Local gift", 2)]})
        entries = self.feats(self.compile())
        self.assertEqual(entries["Legacy gift"]["automation"]["effects"][0]["add"], {"restDice": 1})
        self.assertEqual(entries["Local gift"]["automation"]["effects"][0]["add"], {"restDice": 2})
        self.assertEqual(entries["Inline gift"]["automation"]["effects"][0]["add"], {"hpFlat": 3})
        self.assertEqual(entries["Inline gift"]["details"], {"description": "Inline rules."})
        self.assertNotIn("automation", entries["Future gift"])

        # A new content author only adds a declaration file; no registry changes.
        self.write("character-automation/future/deep/unregistered.yml", {"version": 1, "rules": [declaration("Future gift", 4)]})
        sections = self.compile()
        self.assertEqual(self.feats(sections)["Future gift"]["automation"]["effects"][0]["add"], {"restDice": 4})
        self.assertEqual(sum(len(section["entries"]) for section in sections), 4)

    def test_legacy_document_is_optional_and_an_empty_legacy_rules_list_is_supported(self):
        self.write("character-automation/new.yaml", {"version": 1, "rules": [declaration("Local gift")]})
        self.assertIn("automation", self.feats(self.compile())["Local gift"])
        self.write("character-automation.yaml", {"version": 1, "rules": []})
        self.assertIn("automation", self.feats(self.compile())["Local gift"])

    def test_empty_and_malformed_domain_documents_report_their_path(self):
        path = self.data / "character-automation/feats/invalid.yaml"
        path.parent.mkdir(parents=True)
        invalid = ["", "[]", "version: 2\nrules: []\n", "version: 1\n",
                   "version: 1\nrules: {}\n", "version: 1\nrules: []\n",
                   "version: 1\nrules: []\nunknown: true\n",
                   "version: 1\nversion: 1\nrules: []\n", "version: [broken\n"]
        for document in invalid:
            with self.subTest(document=document):
                path.write_text(document, encoding="utf-8")
                with self.assertRaisesRegex(ValueError, "character-automation/feats/invalid.yaml"):
                    self.compile()

    def test_invalid_mechanics_and_duplicate_declarations_identify_the_domain_rule(self):
        bad = declaration("Local gift")
        bad["mechanics"] = {"execute": "unsupported"}
        self.write("character-automation/feats/invalid.yaml", {"version": 1, "rules": [bad]})
        with self.assertRaisesRegex(ValueError, "character-automation/feats/invalid.yaml rule 1.*unsupported"):
            self.compile()

        self.write("character-automation/feats/invalid.yaml", {"version": 1, "rules": [declaration("Local gift")]})
        self.write("character-automation/feats/second.yml", {"version": 1, "rules": [declaration("Local gift")]})
        with self.assertRaisesRegex(ValueError, "character-automation/feats/second.yml rule 1.*duplicate source selector"):
            self.compile()

    def test_inline_automation_conflicts_remain_rejected(self):
        self.write("character-automation/new.yaml", {"version": 1, "rules": [declaration("Inline gift")]})
        with self.assertRaisesRegex(ValueError, "character-automation/new.yaml rule 1.*inline automation"):
            self.compile()

    def test_real_catalog_and_character_metadata_match_one_consolidated_document(self):
        # Use the same real rules once as independent documents and once in the
        # legacy format. This catches missing discovered files and changed order.
        rules = []
        for source in sorted((ROOT / "data").rglob("*")):
            if not source.is_file() or source.suffix.lower() not in {".yaml", ".yml"}:
                continue
            relative = source.relative_to(ROOT / "data")
            if relative.as_posix() == "character-automation.yaml" or relative.parts[0] == "character-automation":
                document = yaml.load(source.read_text(encoding="utf-8-sig"), Loader=RulesLoader)
                rules.extend(document["rules"])
            else:
                target = self.data / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, target)
        (self.data / "entries.yaml").unlink()
        self.write("character-automation.yaml", {"version": 1, "rules": rules})

        modular = compile_data(ROOT / "data")
        consolidated = compile_data(self.data)
        self.assertEqual(modular, consolidated)
        self.assertEqual(compile_character_rules(modular), compile_character_rules(consolidated))


if __name__ == "__main__":
    unittest.main()
