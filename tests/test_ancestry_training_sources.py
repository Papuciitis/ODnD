"""Current direct ancestry training stays source-owned without duplicating skills."""

from copy import deepcopy
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

import yaml

from odnd.catalog.compiler import compile_data
from odnd.character.character_rules import compile_character_rules


ROOT = Path(__file__).resolve().parents[1]
EXPECTED = {
    "Dragonborn": {"weapon-group": ("weapon-group", 1, "weaponGroups")},
    "Dwarf": {"tool": ("tool", 1, "proficiencies.tools")},
    "Elf": {"language": ("text", 2, "proficiencies.languages")},
    "Firbolg": {"tool": ("tool", 1, "proficiencies.tools"), "language": ("text", 1, "proficiencies.languages")},
    "Ginasi": {"language": ("text", 1, "proficiencies.languages")},
    "Gnome": {"language": ("text", 1, "proficiencies.languages")},
    "Griphir": {"language": ("text", 2, "proficiencies.languages")},
    "Half-Elf": {"tool": ("text", 1, "proficiencies.tools"), "language": ("text", 1, "proficiencies.languages")},
    "Half-Orc": {"tool": ("tool", 1, "proficiencies.tools"), "weapon-group": ("weapon-group", 1, "weaponGroups")},
    "Relic": {"crafted-tool": ("select", 1, "proficiencies.tools")},
}
SKILLS = {"Dragonborn": 1, "Dwarf": 1, "Elf": 2, "Firbolg": 1, "Ginasi": 1,
          "Gnome": 1, "Goblin": 1, "Griphir": 1, "Half-Elf": 1, "Half-Orc": 1,
          "Human": 2, "Kobold": 2, "Relic": 0, "Shadowling": 2}

DERIVE = r"""
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const input=JSON.parse(fs.readFileSync(0,'utf8')),ctx=vm.createContext({crypto:require('node:crypto').webcrypto,DND_RULES_CONFIG:input.configuration});
for(const name of ['rules-config','character-ability-scores','rule-identities','character-selections','character-training','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join('web',name+'.js'),'utf8'),ctx);
const rules=ctx.CharacterRules.create(input.metadata,input.catalog),plain=value=>JSON.parse(JSON.stringify(value)),result={};
function snapshot(c,d,id){return {skills:d.raceSkillCount,skillOptions:d.raceSkillOptions,arcana:d.skillRanks.Arcana || 0,proficiencies:d.proficiencies,groups:d.weaponGroups,sourceActive:!!d.featPlan.specs[id],missing:d.featPlan.specs[id]?.missing || [],fields:(d.featPlan.specs[id]?.fields || []).map(field=>({key:field.key,count:field.count,type:field.type,selected:d.featPlan.specs[id].values[field.key]})),custom:plain(c.proficiencies)};}
for(const race of input.metadata.races){
  let c=rules.enable(ctx.CharacterState.normalizeCharacter({proficiencies:{tools:'Custom glass',languages:'Custom speech',weapons:'Custom spear',armor:'Custom quilt'}}));c.build.raceId=race.id;const id=race.id+':automation';
  const empty=rules.derive(c);result[race.name]={empty:snapshot(c,empty,id)};
  if(input.answers[race.name]){
    c.build.featChoices[id]=input.answers[race.name];let d=rules.derive(c);result[race.name].active=snapshot(c,d,id);result[race.name].stable=JSON.stringify(d)===JSON.stringify(rules.derive(c));
    c.build.raceId=input.metadata.races.find(row=>row.name==='Human').id;d=rules.derive(c);result[race.name].inactive=snapshot(c,d,id);result[race.name].saved=plain(c.build.featChoices[id]);
    c=ctx.CharacterState.importCharacter(ctx.CharacterState.exportCharacter(c));c.build.raceId=race.id;d=rules.derive(c);result[race.name].restored=snapshot(c,d,id);
  }
  if(race.name==='Half-Elf'){c.build.raceSkills=['Arcana'];result[race.name].expertise=rules.derive(c).skillRanks.Arcana;c.build.featChoices[id]={'tool-kind':['instrument'],tool:['Local flute'],language:['Old speech']};result[race.name].instrument=snapshot(c,rules.derive(c),id);}
  if(race.name==='Dwarf'){const d=rules.derive(c);result[race.name].defense=input.catalog.find(section=>section.key==='items').entries.filter(entry=>/^(Light armor|Light shields)$/.test(entry.group)).map(entry=>ctx.CharacterEquipment.defenseTrained(entry,d));}
  if(race.name==='Goblin'){const d=rules.derive(c);result[race.name].weaponTraining=input.catalog.find(section=>section.key==='items').entries.filter(entry=>entry.details.damage).map(entry=>ctx.CharacterEquipment.weaponTrained(entry,{},d));}
}
console.log(JSON.stringify(result));
"""


class AncestryTrainingSourceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Compile only the actual root training fields. Trait declarations have
        # their own coverage and are not needed to prove this direct-field seam.
        cls.raw = []
        for source in ("data/races.yml", "data/draft-reference/shadowling.yaml"):
            cls.raw.extend(yaml.safe_load((ROOT / source).read_text(encoding="utf-8"))["entries"])
        roots = [{key: deepcopy(row[key]) for key in ("name", "proficiencies", "automation") if key in row}
                 for row in cls.raw]
        weapons = [{"name": "Simple training blade", "group": "Simple training blades", "details": {
            "type": "simple", "group": "blades", "damage": "1d4s", "properties": ["light"]}},
            {"name": "Martial training blade", "group": "Martial training blades", "details": {
                "type": "martial", "group": "blades", "damage": "1d6s", "properties": ["light"]}},
            {"name": "Training chisels", "group": "Tools", "description": "A source-owned synthetic tool kit."},
            {"name": "Training coat", "group": "Light armor", "details": {"Base AC": "11"}},
            {"name": "Training shield", "group": "Light shields", "details": {"AC bonus": "1"}}]
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            shutil.copyfile(ROOT / "data/rules-config.yaml", path / "rules-config.yaml")
            (path / "ancestries.yaml").write_text(yaml.safe_dump({"section": "races", "entries": roots},
                                                                allow_unicode=True, sort_keys=False), encoding="utf-8")
            (path / "items.yaml").write_text(yaml.safe_dump({"section": "items", "entries": weapons},
                                                           sort_keys=False), encoding="utf-8")
            cls.catalog = compile_data(path)
            cls.metadata = compile_character_rules(cls.catalog)
        answers = {name: {key: (["Old speech", "Trade speech"][:count] if key == "language" else
                               ["Simple training blades"] if kind == "weapon-group" else
                               ["Training chisels"] if kind == "tool" else
                               ["smith’s tools"] if key == "crafted-tool" else ["Local tool or instrument"])
                          for key, (kind, count, _) in fields.items()} for name, fields in EXPECTED.items()}
        answers["Half-Elf"].update({"tool-kind": ["tool"], "tool": ["Training chisels"]})
        answers["Relic"].update({"training-kind": ["skill"], "training": ["Arcana"]})
        process = subprocess.run(["node", "-e", DERIVE], cwd=ROOT, input=json.dumps({
            "configuration": cls.catalog.configuration, "catalog": cls.catalog,
            "metadata": cls.metadata, "answers": answers}), encoding="utf-8", capture_output=True, timeout=30)
        if process.returncode:
            raise AssertionError(process.stderr)
        cls.derived = json.loads(process.stdout)

    def test_missing_direct_training_clauses_compile_to_owned_counted_choices(self):
        added = 0
        for race in self.metadata["races"]:
            with self.subTest(race=race["name"]):
                expected = EXPECTED.get(race["name"], {})
                if not expected:
                    self.assertNotIn(race["id"] + ":automation", self.metadata["automation"]["sources"])
                    continue
                source_id = race["id"] + ":automation"
                traits = [trait for trait in race["traits"] if trait["id"] == source_id]
                self.assertEqual(len(traits), 1)
                rule = self.metadata["automation"]["sources"][source_id]
                choices = {choice["key"]: choice for choice in rule["choices"]}
                for key, (kind, count, target) in expected.items():
                    self.assertIn(key, choices)
                    self.assertEqual((choices[key]["type"], choices[key]["count"]), (kind, count))
                    self.assertTrue(any(effect.get("choice") == key and effect.get("target") == target
                                        for effect in rule["effects"]))
                    added += count
                if race["name"] != "Relic":
                    self.assertFalse(any(effect.get("target") == "skills" for effect in rule["effects"]))
        self.assertEqual(added, 15)

    def test_open_languages_and_half_elf_alternative_do_not_invent_catalog_values(self):
        for race in self.metadata["races"]:
            expected = EXPECTED.get(race["name"], {})
            if not expected:
                continue
            rule = self.metadata["automation"]["sources"][race["id"] + ":automation"]
            for field in rule["choices"]:
                if field["key"] == "language":
                    self.assertEqual(field["type"], "text")
                    self.assertNotIn("options", field)
        half_elf = self.derived["Half-Elf"]
        tool = next(field for field in half_elf["active"]["fields"] if field["key"] == "tool")
        self.assertEqual(tool["count"], 1)
        choices = {field["key"]: field for field in next(row for row in self.raw if row["name"] == "Half-Elf")["automation"]["choices"]}
        self.assertEqual([option["id"] for option in choices["tool-kind"]["options"]], ["tool", "instrument"])
        self.assertEqual(choices["tool"]["typeByChoice"], {"choice": "tool-kind", "types": {"tool": "tool", "instrument": "text"}})
        self.assertEqual(half_elf["active"]["proficiencies"]["tools"].count("Training chisels"), 1)
        self.assertNotIn("Local flute", half_elf["active"]["proficiencies"]["tools"])
        self.assertEqual(half_elf["instrument"]["proficiencies"]["tools"].count("Local flute"), 1)
        self.assertNotIn("Training chisels", half_elf["instrument"]["proficiencies"]["tools"])

    def test_selections_gain_lose_and_restore_without_copying_into_custom_fields(self):
        custom = {"tools": "Custom glass", "languages": "Custom speech", "weapons": "Custom spear", "armor": "Custom quilt"}
        for name, fields in EXPECTED.items():
            with self.subTest(race=name):
                row = self.derived[name]
                self.assertTrue(row["empty"]["missing"])
                self.assertTrue(row["active"]["sourceActive"])
                self.assertEqual(row["active"]["missing"], [])
                self.assertFalse(row["inactive"]["sourceActive"])
                self.assertEqual(row["inactive"]["proficiencies"], custom)
                self.assertEqual(row["restored"], row["active"])
                self.assertTrue(row["stable"])
                self.assertEqual(row["active"]["custom"], custom)
                for key, (_, count, target) in fields.items():
                    selected = next(field["selected"] for field in row["active"]["fields"] if field["key"] == key)
                    self.assertEqual(len(selected), count)
                    if target == "weaponGroups":
                        self.assertEqual(row["empty"]["groups"], [])
                        self.assertEqual(row["active"]["groups"], selected)
                    else:
                        category = target.split(".")[1]
                        for value in selected:
                            self.assertNotIn(value, row["empty"]["proficiencies"][category])
                            self.assertIn(value, row["active"]["proficiencies"][category])

    def test_existing_skill_budgets_expertise_and_fixed_training_are_unchanged(self):
        for race in self.metadata["races"]:
            self.assertEqual(self.derived[race["name"]]["empty"]["skills"], SKILLS[race["name"]])
            self.assertEqual(race["proficiencies"], next(row for row in self.raw if row["name"] == race["name"])["proficiencies"])
        self.assertEqual(self.derived["Half-Elf"]["expertise"], 2)
        self.assertEqual(self.derived["Dwarf"]["defense"], [True, True])
        self.assertEqual(self.derived["Goblin"]["weaponTraining"], [True, False])
        self.assertEqual(self.derived["Dragonborn"]["empty"]["skillOptions"], ["Athletics", "Arcana", "History", "Nature", "Survival", "Intimidation"])
        self.assertEqual(self.derived["Firbolg"]["empty"]["skillOptions"], ["History", "Nature", "Animal Handling", "Medicine", "Survival"])
        self.assertEqual(self.derived["Griphir"]["empty"]["skillOptions"], ["Investigation", "Insight", "Perception"])

    def test_relic_named_tool_is_independent_of_existing_mixed_training_choice(self):
        relic = next(race for race in self.metadata["races"] if race["name"] == "Relic")
        rule = self.metadata["automation"]["sources"][relic["id"] + ":automation"]
        choices = {field["key"]: field for field in rule["choices"]}
        self.assertEqual(list(choices), ["training-kind", "training", "crafted-tool"])
        self.assertEqual([option["id"] for option in choices["crafted-tool"]["options"]],
                         ["mechanic’s tools", "golemancer’s tools", "smith’s tools", "artificer’s tools"])
        self.assertEqual(self.derived["Relic"]["active"]["arcana"], 1)
        self.assertEqual(self.derived["Relic"]["inactive"]["arcana"], 0)
        self.assertEqual(self.derived["Relic"]["restored"]["arcana"], 1)


if __name__ == "__main__":
    unittest.main()
