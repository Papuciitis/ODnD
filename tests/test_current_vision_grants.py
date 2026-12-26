"""Current source bindings preserve actual ownership, printed ranges and manual limits."""
from pathlib import Path
import json
import subprocess
import unittest
import yaml

from odnd.catalog.compiler import compile_data
from odnd.character.character_rules import compile_character_rules

ROOT = Path(__file__).resolve().parents[1]


def sight(key, kind, feet=None, activation="automatic", operation="grant", **extra):
    radius = {"mode": feet} if feet in ("unknown", "unbounded") else {"mode": "unknown"} if feet is None else {"mode": "feet", "feet": feet}
    return {"key": key, "kind": kind, "range": radius, "operation": operation, "activation": activation, **extra}


# Literal source examples; none of these numbers is inferred by the client.
DECLARATIONS = [
    ("races.yml", ("Ginasi", "Native Elemental Descendant"), [sight("native-elemental-darkvision", "darkvision", 120)]),
    ("races.yml", ("Goblin", "Big Eyes"), [sight("big-eyes-darkvision", "darkvision", 60)]),
    ("races.yml", ("Griphir", "The Stargazer"), [sight("stargazer-darkvision", "darkvision", 120)]),
    ("races.yml", ("Kobold", "Thieving Kobold"), [sight("nocturnal-darkvision", "darkvision", 120)]),
    ("races.yml", ("Half-Orc", "Snout"), [sight("snout-scent", "scent")]),
    ("draft-reference/shadowling.yaml", ("Shadowling", "Vampirism Rejection"), [sight("vampirism-rejection-darkvision", "darkvision", 60)]),
    ("feats.yaml", ("Cave Explorer",), [sight("cave-explorer-darkvision", "darkvision", 30)]),
    ("feats.yaml", ("Mutant Kobold",), [sight("cavebold-echosight", "echosight", 100, constraints={"hearing": True}, when={"choice": "upgrade", "includes": "cavebold"}), sight("troglodyte-darkvision", "darkvision", 60, operation="extend", when={"choice": "upgrade", "includes": "troglodyte"})]),
    ("draft-reference/background-options.yaml", ("Cave Dweller", "Adapted to the Dark"), [sight("cave-dweller-darkvision", "darkvision", 60)]),
    ("draft-reference/background-options.yaml", ("Cave Dweller", "Primal"), [sight("primal-scent", "scent")]),
    ("draft-reference/background-options.yaml", ("Test Subject", "Success"), [sight("test-subject-darkvision", "darkvision", 60, operation="gain-or-extend")]),
    ("draft-reference/background-options.yaml", ("Underdark Traveler", "Attuned to the Dark"), [sight("underdark-traveler-darkvision", "darkvision", 60)]),
    ("draft-reference/background-options.yaml", ("Watchman", "Owl-Sighted"), [sight("owl-sighted-darkvision", "darkvision", 60)]),
    ("classes/barbarian/base.yaml", ("Barbarian", "Eagle Eyes"), [sight("eagle-eyes-darkvision", "darkvision", 60)]),
    ("classes/barbarian/savage.yaml", ("Savage", "Natural Perfection"), [sight("natural-perfection-darkvision", "darkvision", 60)]),
    ("classes/barbarian/warlord.yaml", ("Warlord", "Beast King"), [sight("beast-king-darkvision", "darkvision", 100), sight("beast-king-echosight", "echosight", 20, constraints={"hearing": True})]),
    ("classes/barbarian/warg.yaml", ("Warg", "Warg Transformation"), [sight("transformed-scent", "scent", activation="manual")]),
    ("classes/barbarian/shaman.yaml", ("Shaman", "Shaman’s Hex"), [sight("lesser-elixir-darkvision", "darkvision", activation="manual")]),
    ("classes/cleric/black-priest.yaml", ("Black Priest", "Crypt Priest"), [sight("crypt-priest-darkvision", "darkvision")]),
    ("classes/cleric/black-priest.yaml", ("Black Priest", "Penitent Priest"), [sight("penitent-darkvision", "darkvision", 100), sight("penitent-echosight", "echosight", 100, constraints={"hearing": True})]),
    ("classes/monk/ki-channeler.yaml", ("Ki Channeler", "Transformed Eyes"), [sight("transformed-eyes-aura", "aurasight", 30), sight("transformed-eyes-darkvision", "darkvision", 90)]),
    ("classes/monk/ki-channeler.yaml", ("Ki Channeler", "Siphon Auras"), [sight("siphon-auras", "aurasight", 500, "manual")]),
    ("classes/monk/disciple.yaml", ("Disciple", "Sense Aura"), [sight("focused-aura", "aurasight", 50, "manual")]),
    ("classes/ranger/monster-slayer.yaml", ("Monster Slayer", "Owlseye"), [sight("owlseye-darkvision", "darkvision", 120), sight("focused-owlseye-echo", "echosight", 90, "manual", constraints={"hearing": True})]),
    ("classes/ranger/monster-slayer.yaml", ("Monster Slayer", "Wolfsfang"), [sight("wolfsfang-darkvision", "darkvision", 60), sight("wolfsfang-scent", "scent")]),
    ("classes/ranger/base.yaml", ("Ranger", "Novice Alchemy"), [sight("cats-eye-potion", "darkvision", 90, "manual")]),
    ("classes/ranger/huntsman.yaml", ("Huntsman", "Prepare for the Hunt"), [sight("potion-of-the-cat", "darkvision", 60, "manual")]),
    ("classes/rogue/assassin.yaml", ("Assassin", "Stalker"), [sight("stalker-darkvision", "darkvision")]),
    ("classes/occultist/shadow-mage.yaml", ("Shadow Mage", "Shadow Magic"), [sight("shadow-mage-darksight", "darksight")]),
    ("classes/occultist/base.yaml", ("Occultist", "Sky Scry"), [sight("sky-scry-aura", "aurasight", activation="manual")]),
    ("classes/sorcerer/ascended-sorcerer.yaml", ("Ascended Sorcerer", "Odd Aura"), [sight("ethereal-odd-aura", "aurasight", 300, "manual")]),
    ("classes/sorcerer/graymage.yaml", ("Graymage", "Cursed Insight"), [sight("overcharge-" + kind, kind, activation="manual", **({"constraints": {"hearing": True}} if kind == "echosight" else {})) for kind in ("echosight", "scent", "etherealsight", "aurasight", "truesight")]),
    ("classes/alchemist/experimenter.yaml", ("Experimenter", "Spectral-Goggles"), [sight("spectral-goggles-darkvision", "darkvision", 100, "manual"), sight("spectral-goggles-heat", "heatvision", 30, "manual"), sight("spectral-goggles-aura", "aurasight", 50, "manual")]),
    ("classes/alchemist/mycologist.yaml", ("Mycologist", "Fungal Alchemy"), [sight("magebloom-darkvision", "darkvision", 90, "manual"), sight("magebloom-aura", "aurasight", 90, "manual")]),
    ("classes/alchemist/mycologist.yaml", ("Mycologist", "Magestool Brew"), [sight("magestool-ethereal", "etherealsight", activation="manual"), sight("magestool-aura", "aurasight", activation="manual")]),
    ("classes/druid/base.yaml", ("Druid", "The Mushroom"), [sight("mystery-elixir-aura", "aurasight", "unbounded", "manual")]),
    ("classes/druid/base.yaml", ("Druid", "The Wolf"), [sight("moon-pact-darkvision", "darkvision", 100, "manual")]),
    ("classes/occultist/devotee.yaml", ("Devotee", "Occult Patronage"), [sight("hunger-lifesight", "lifesight", activation="manual", when={"choice": "patron", "includes": "the-hunger"}), sight("mana-adaptation-aura", "aurasight", 30, "manual", when={"choice": "patron", "includes": "arcane-sentience"})]),
    ("spells/workbook-occult.yaml", ("Forbidden Rune of Insight",), [sight("rune-of-insight-aura", "aurasight", 30, "manual"), sight("rune-of-insight-darksight", "darksight", 30, "manual")]),
    ("spells/workbook-oath-levels-0-3.yaml", ("Open Eyes",), [sight("open-eyes-aura", "aurasight", 100, "manual")]),
    ("spells/workbook-oath-levels-4-6.yaml", ("Oath and Blessing of the World Tree",), [sight("world-tree-aura", "aurasight", 100, "manual")]),
    ("spells/geomancy-approved.yaml", ("Geomantic Ascendancy",), [sight("geomantic-tremorsense", "tremorsense", 60, "manual", constraints={"grounded": True}), sight("geomantic-aura", "aurasight", 60, "manual")]),
    ("magic-items/rare.yaml", ("Blackthorn Spear of the Moonless Hunter",), [sight("moonless-hunter-darksight", "darksight", 120, "manual")]),
    ("magic-items/rare.yaml", ("Mistwalker Armor (Light Armor)",), [sight("mistwalker-mistsight", "mistsight")]),
    ("conditions.yaml", ("Ethereal",), [sight("ethereal-darkvision", "darkvision")]),
]

OPTION_DECLARATIONS = [
    ("classes/wizard/scholar.yaml", ("Scholar", "Arcane School Secret"), "Self-Modification", [sight("self-modification-darkvision", "darkvision", 90)]),
    ("classes/druid/wildshaper.yaml", ("Wildshaper", "Wildshape Traits"), "Echolocation", [sight("rodent-echolocation", "echosight", 100, "manual", constraints={"hearing": True})]),
    ("classes/druid/wildshaper.yaml", ("Wildshaper", "Wildshape Traits"), "Cat's Eyes", [sight("felid-aura", "aurasight", activation="manual")]),
    ("classes/druid/wildshaper.yaml", ("Wildshaper", "Wildshape Traits"), "Hyper Scent", [sight("wildshape-scent", "scent", activation="manual")]),
]


def named(value, name):
    found = []
    def visit(child):
        if isinstance(child, dict):
            if child.get("name") == name:
                found.append(child)
            for key, item in child.items():
                if key not in ("automation", "automation_rules", "choice_layout", "option_automation"):
                    visit(item)
        elif isinstance(child, list):
            for item in child:
                visit(item)
    visit(value)
    if len(found) != 1:
        raise AssertionError((name, len(found)))
    return found[0]


class CurrentVisionGrantTests(unittest.TestCase):
    def test_explicit_current_sources_own_their_typed_records(self):
        for source, names, expected in DECLARATIONS:
            node = yaml.safe_load((ROOT / "data" / source).read_text(encoding="utf-8"))
            for name in names:
                node = named(node, name)
            rows = node.get("vision", []) if source == "feats.yaml" else node.get("automation", {}).get("vision", [])
            for row in expected:
                with self.subTest(source=source, names=names, key=row["key"]):
                    self.assertIn(row, rows)
        for source, names, option, expected in OPTION_DECLARATIONS:
            node = yaml.safe_load((ROOT / "data" / source).read_text(encoding="utf-8"))
            for name in names:
                node = named(node, name)
            self.assertEqual(node.get("option_automation", {}).get(option, {}).get("vision"), expected)

    def test_current_model_binds_records_and_character_level_senses_roundtrip(self):
        catalog = compile_data(ROOT / "data")
        metadata = compile_character_rules(catalog)
        all_records = [(source_id, row) for source_id, rule in metadata["automation"]["sources"].items() for row in rule.get("vision", [])]
        for source, names, rows in DECLARATIONS:
            for expected in rows:
                with self.subTest(source=source, key=expected["key"]):
                    found = [(source_id, row) for source_id, row in all_records if row["key"] == expected["key"]]
                    self.assertEqual(len(found), 1)
                    self.assertEqual(found[0][1], expected)
                    if source.startswith("classes/") or source == "races.yml":
                        self.assertIn(names[-1], found[0][0])
        for source, names, option, rows in OPTION_DECLARATIONS:
            for expected in rows:
                found = [(source_id, row) for source_id, row in all_records if row["key"] == expected["key"]]
                self.assertEqual(len(found), 1)
                self.assertEqual(found[0][1], expected)
                self.assertIn(option, found[0][0])
        scent = [(source_id, row) for source_id, row in all_records if row["key"] == "enhanced-scent"]
        self.assertEqual(len(scent), 3)
        self.assertEqual(len({source_id for source_id, _ in scent}), 3)
        self.assertTrue(all(row == sight("enhanced-scent", "scent") for _, row in scent))
        # Discover the option that disables ordinary sight by its runtime key.
        # Its current owner, labels and distances come from the authored rule.
        for path in (ROOT / 'data/classes').rglob('*.yaml'):
            source = path.read_text(encoding='utf-8')
            if 'blind-oracle-echo' not in source:
                continue
            for entry in yaml.safe_load(source)['entries']:
                for feature in entry.get('sections', []):
                    for option in feature.get('options', []):
                        rows = option.get('automation', {}).get('vision', [])
                        if any(row['key'] == 'blind-oracle-echo' for row in rows):
                            self.check_level_senses(catalog, metadata, entry['name'], option['name'], rows)

    def check_level_senses(self, catalog, metadata, owner, option, rows):
        driver = r'''
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),input=JSON.parse(fs.readFileSync(0,'utf8'));
const b=vm.createContext({crypto:require('node:crypto').webcrypto,DND_RULES_CONFIG:input.configuration});
for(const name of ['rules-config','rule-identities','character-ability-scores','entry-order','item-views','magic-items','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-selections','character-training','character-automation','character-feats','character-rules','character-checks','character-vision'])vm.runInContext(fs.readFileSync(path.join('web',name+'.js'),'utf8'),b);
const rules=b.CharacterRules.create(input.metadata,input.catalog);
let c=rules.enable(b.CharacterState.normalizeCharacter({level:1}));
c.build.classId=input.metadata.classes.find(row=>row.name===input.owner).id;
const group=rules.derive(c).choices.find(row=>row.options.some(option=>option.name===input.option));
const choice=group.options.find(row=>row.name===input.option);
const declarations=input.metadata.automation.sources[choice.automationId].vision;
const snap=()=>{
  const v=b.CharacterVision.derive(c,rules.derive(c),input.catalog,input.metadata);
  const senses=v.automaticSenses.filter(row=>row.sources.some(source=>source.declarationEntryId===choice.automationId));
  return {normalVision:v.normalVision,ranges:Object.fromEntries(senses.map(row=>[row.kind,row.range.feet]))};
};
c.build.choices[group.id]=[choice.id];const once=snap();
c.level=12;const leveled=snap();
c.build.choices[group.id].push(choice.id);const duplicate=snap();
c=b.CharacterState.importCharacter(b.CharacterState.exportCharacter(rules.reconcile(c)));const restored=snap();
c.build.choices[group.id]=[];const removed=snap();
process.stdout.write(JSON.stringify({declarations,once,leveled,duplicate,restored,removed}));
'''
        payload = {"catalog": catalog, "metadata": metadata, "configuration": catalog.configuration, "owner": owner, "option": option}
        result = subprocess.run(["node", "-e", driver], input=json.dumps(payload), cwd=ROOT, text=True, capture_output=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)
        output = json.loads(result.stdout)
        self.assertEqual(output["declarations"], rows)
        for label, level in (("once", 1), ("leveled", 12)):
            expected = {row["kind"]: row["range"]["feet"] + (level - 1) * row["feetPerCharacterLevel"] for row in rows}
            self.assertEqual(output[label], {"normalVision": False, "ranges": expected})
        self.assertEqual(output["duplicate"], output["leveled"])
        self.assertEqual(output["restored"], output["leveled"])
        self.assertEqual(output["removed"], {"ranges": {}})


if __name__ == "__main__":
    unittest.main()
