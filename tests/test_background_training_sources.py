"""Current background training declarations exercise the ordinary source pipeline.

The engine scenarios rename their source and use controlled item names.  They
therefore cannot pass through a special case for one published background.
"""

import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

import yaml

from odnd.catalog.compiler import compile_data
from odnd.character.character_automation import mechanics
from odnd.character.character_rules import compile_character_rules


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data/draft-reference/background-options.yaml"
DRIVER = r"""
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const input=JSON.parse(fs.readFileSync(0,'utf8'));
const ctx=vm.createContext({crypto:require('node:crypto').webcrypto,DND_RULES_CONFIG:input.configuration});
for(const name of ['rules-config','rule-identities','character-ability-scores','entry-order','item-views','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-selections','character-training','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(process.cwd(),'web',name+'.js'),'utf8'),ctx,{filename:name+'.js'});
const entry={name:'Unregistered origin',group:'Controlled source',details:{proficiencies:'Source text remains display-only.'},automation:input.automation};
const data=[{key:'backgrounds',entries:[entry]},{key:'items',entries:input.items || []}];
const metadata={races:[],classes:[{id:'controlled-class',name:'Controlled class',hitDie:'d8',saves:[],proficiencies:{},castingAbilities:[],features:[]}],archetypes:[],automation:{version:1,sources:{}}};
const rules=ctx.CharacterRules.create(metadata,data),State=ctx.CharacterState;
let c=rules.enable(State.normalizeCharacter({level:3,proficiencies:input.custom || {}}));
c.build.classId='controlled-class';c.build.backgroundId=JSON.stringify(['backgrounds','Controlled source','Unregistered origin']);
const source=rules.derive(c).featPlan.sources.find(source=>source.name==='Unregistered origin');
if(source)c.build.featChoices[source.id]=input.choices || {};
function snapshot(){const d=rules.derive(c),spec=source && d.featPlan.specs[source.id];return {proficiencies:d.proficiencies,skills:d.skillRanks,saves:d.saves,fields:spec?.fields || [],values:spec?.values || {},missing:spec?.missing || [],trained:Object.fromEntries((input.items || []).map(item=>[item.name,ctx.CharacterEquipment.weaponTrained(item,{},d)]))};}
const active=snapshot();c=rules.reconcile(c);c=State.importCharacter(State.exportCharacter(c));
const reloaded=snapshot(),backgroundId=c.build.backgroundId;c.build.backgroundId='';
const removed=snapshot();c.build.backgroundId=backgroundId;
process.stdout.write(JSON.stringify({active,reloaded,removed,restored:snapshot(),custom:c.proficiencies}));
"""


class BackgroundTrainingSourceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.entries = {entry["name"]: entry for entry in yaml.safe_load(SOURCE.read_text(encoding="utf-8"))["entries"]}
        cls.configuration = yaml.safe_load((ROOT / "data/rules-config.yaml").read_text(encoding="utf-8"))

    def run_source(self, name, choices=None, items=None, custom=None):
        field = self.entries[name]["proficiencies"]
        payload = {"configuration": self.configuration, "automation": field.get("automation", {}) if isinstance(field, dict) else {},
                   "choices": choices or {}, "items": items or [], "custom": custom or {}}
        result = subprocess.run(["node", "-e", DRIVER], input=json.dumps(payload), text=True, capture_output=True, cwd=ROOT, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout)

    @staticmethod
    def weapon(name, kind="simple", group="axes", properties=None):
        return {"name": name, "group": group, "details": {"type": kind, "group": group,
                "damage": "1d4s", "properties": properties or []}}

    def test_every_positive_current_background_owns_a_valid_declaration(self):
        missing = [name for name, entry in self.entries.items()
                   if not isinstance(entry["proficiencies"], dict) and entry["proficiencies"].strip().lower() != "none."]
        self.assertEqual(missing, [], "Direct background training must be executable or explicitly source-owned.")
        for name, entry in self.entries.items():
            if isinstance(entry["proficiencies"], dict):
                with self.subTest(background=name):
                    mechanics(entry["proficiencies"]["automation"], "background " + name)

    def test_source_compiler_attaches_current_owned_training_without_exposing_declarations(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            shutil.copyfile(SOURCE, path / "backgrounds.yaml")
            shutil.copyfile(ROOT / "data/rules-config.yaml", path / "rules-config.yaml")
            catalog = compile_data(path)
            metadata = compile_character_rules(catalog)
        entries = next(section for section in catalog if section["key"] == "backgrounds")["entries"]
        positive = [entry for entry in entries if entry["details"]["proficiencies"].strip().lower() != "none."]
        self.assertEqual(len(entries), len(self.entries))
        declared = {row["name"] for row in metadata["automation"]["coverage"] if row["status"] == "declared"}
        for entry in positive:
            with self.subTest(background=entry["name"]):
                self.assertIn(entry["name"], declared)
                self.assertTrue(entry.get("automation"))
                self.assertNotIn("automation", entry["details"])
                self.assertEqual(entry["details"]["proficiencies"], self.entries[entry["name"]]["proficiencies"]["rules"])

    def test_fixed_armor_and_weapon_group_training_reaches_equipment_predicates(self):
        result = self.run_source("Bounty Hunter", items=[self.weapon("Controlled crossbow", group="crossbows"), self.weapon("Controlled axe")], custom={"weapons": "Custom spear", "armor": "Custom quilt"})
        self.assertTrue(result["active"]["trained"]["Controlled crossbow"])
        self.assertFalse(result["active"]["trained"]["Controlled axe"])
        self.assertIn("Light armor", result["active"]["proficiencies"]["armor"])
        self.assertEqual(result["active"]["skills"]["Investigation"], 1)
        self.assertFalse(result["removed"]["trained"]["Controlled crossbow"])
        self.assertEqual(result["custom"]["weapons"], "Custom spear")
        self.assertEqual(result["custom"]["armor"], "Custom quilt")

    def test_fixed_tools_and_bounded_selected_skills_survive_reload_and_reselect(self):
        result = self.run_source("Apprentice Alchemist", {"skills": ["Nature", "Arcana", "Medicine"]}, custom={"tools": "Custom glass", "languages": "Custom language"})
        for stage in ("active", "reloaded", "restored"):
            self.assertIn("Alchemist's tools", result[stage]["proficiencies"]["tools"])
            self.assertEqual(result[stage]["skills"]["Nature"], 1)
            self.assertEqual(result[stage]["skills"]["Arcana"], 1)
            self.assertEqual(result[stage]["skills"].get("Medicine", 0), 0)
        self.assertNotIn("Alchemist's tools", result["removed"]["proficiencies"]["tools"])
        self.assertEqual(result["custom"]["tools"], "Custom glass")
        self.assertEqual(result["custom"]["languages"], "Custom language")

    def test_prisoner_has_two_total_mixed_skill_and_language_picks(self):
        result = self.run_source("Prisoner", {"training-kind": ["skill", "language", "language"], "skills": ["Stealth"], "languages": ["Controlled tongue", "Extra tongue"]})["active"]
        self.assertEqual(result["skills"].get("Survival", 0), 1)
        self.assertEqual(result["skills"].get("Stealth", 0), 1)
        self.assertIn("Controlled tongue", result["proficiencies"]["languages"])
        self.assertNotIn("Extra tongue", result["proficiencies"]["languages"])
        self.assertEqual(result["values"]["training-kind"], ["skill", "language"])

    def test_runaway_exclusive_bundle_does_not_grant_dormant_branch_answers(self):
        choices = {"training": ["survival-instrument", "tool-instrument"], "instruments": ["Controlled lute"], "tools": ["Controlled tools"]}
        result = self.run_source("Runaway", choices)["active"]
        self.assertEqual(result["skills"].get("Survival", 0), 1)
        self.assertEqual(result["skills"].get("Stealth", 0), 0)
        self.assertIn("Controlled lute", result["proficiencies"]["tools"])
        self.assertNotIn("Controlled tools", result["proficiencies"]["tools"])
        choices["training"] = ["Stealth"]
        result = self.run_source("Runaway", choices)["active"]
        self.assertEqual(result["skills"]["Stealth"], 1)
        self.assertEqual(result["skills"].get("Survival", 0), 0)
        self.assertNotIn("Controlled lute", result["proficiencies"]["tools"])

    def test_sewer_rat_has_fixed_tools_in_addition_to_three_skills(self):
        result = self.run_source("Sewer Rat", {"skills": ["Stealth", "Survival", "Deception", "Performance"]})["active"]
        self.assertIn("Thieves' tools", result["proficiencies"]["tools"])
        for name in ("Stealth", "Survival", "Deception"):
            self.assertEqual(result["skills"][name], 1)
        self.assertEqual(result["skills"].get("Performance", 0), 0)

    def test_mercenary_weapon_bundles_enforce_counts_and_exact_individual_targets(self):
        items = [self.weapon("Simple " + suffix) for suffix in ("One", "Two", "Three", "Four")]
        items += [self.weapon("Martial " + suffix, "martial") for suffix in ("One", "Two", "Three")]
        choices = {"training": ["simple-weapons", "martial-weapons", "Light armor", "Survival"],
                   "simple-weapons": ["Simple One", "Simple Two", "Simple Three", "Simple Four"],
                   "martial-weapons": ["Martial One", "Martial Two", "Martial Three"]}
        result = self.run_source("Mercenary", choices, items)["active"]
        for name in ("Simple One", "Simple Two", "Simple Three", "Martial One", "Martial Two"):
            self.assertTrue(result["trained"][name], name)
        self.assertFalse(result["trained"]["Simple Four"])
        self.assertFalse(result["trained"]["Martial Three"])
        self.assertIn("Light armor", result["proficiencies"]["armor"])
        self.assertEqual(result["skills"].get("Survival", 0), 0)

    def test_skill_expertise_and_save_training_use_existing_rank_and_boolean_contracts(self):
        expert = self.run_source("Expert", {"expertise": ["Arcana"]})
        self.assertEqual(expert["active"]["skills"].get("Arcana", 0), 2)
        self.assertEqual(expert["removed"]["skills"].get("Arcana", 0), 0)
        subject = self.run_source("Test Subject", {"skills": ["Insight"], "save": ["wis", "str"]})
        self.assertTrue(subject["active"]["saves"]["wis"])
        self.assertFalse(subject["active"]["saves"]["str"])
        self.assertFalse(subject["removed"]["saves"]["wis"])


if __name__ == "__main__":
    unittest.main()
