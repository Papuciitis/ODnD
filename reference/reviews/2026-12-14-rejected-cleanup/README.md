# Rejected proposal cleanup

The user requested removal of every rejected proposal and pointed out three visible rejected cards in Pending reviews. Those cards were Giant-Owl Bond, Mounted Training, and Natural Armor: Bone or Scales. Their inline source status was rejected, but the publication filter previously handled exported decisions only.

Removed 45 native proposal records: 28 elf reuse proposals, ten retired-hex proposals, six creature-source spell proposals and one rule question. Two further questions targeted rejected hex drafts with no current spell, so those were removed as well. All 186 retained peer records in the edited collections are identical. The feedback registry remains unchanged and continues suppressing 248 generated rejected spreadsheet comparisons.

The original hex rule fields are preserved here without their rejected conversions. Previous complete source versions remain in baseline Git commit `2883a2af0da4d3f1cb473955c24694fea19134bd`. This cleanup changes the proposal collections and rejection filter; source-creature and ordinary spell rules remain their own content.

The removal manifest identifies each deleted record and dependent question. Regression checks reproduced the publication and inventory problems before their fixes. All 16 focused review-feedback, ability-publication and inventory checks pass. The independent source audit cleared the removals; its inventory-helper finding was corrected and tested. Publication verification follows on main.
