# Wider creature builder and inline score controls

User requests: use laptop/desktop width, keep the live sheet on the left while choices scroll, put score arrows in that sheet, and allow long/caster statblocks to use two columns. User explicitly chose one-for-one score trades with floor8/cap20 and starting budgets2/4/8 by tier.

Use a builder-only wider route, sticky independently scrollable sheet pane on desktop, and normal single-column/mobile/print flow. Long sheets gain two content columns only when their actual pane is wide enough. Regular compendium entries retain their reading layout.

Replace +2 boost slots with sparse signed abilityAdjustments maps. Each +1 spends one point; each -1 below the source+ancestry baseline refunds one. Derive refunds from current choices (no persistent bank), process negatives before positives, enforce integer budgets/bounds and repair over-budget inputs deterministically. Keep source baselines immutable. Update the Siegebreaker recipe to {str:2,con:4,dex:2}, retaining STR20.

Add accessible arrows and a live remaining-point budget directly in the preview's ability row. Keep focus and pane scroll stable through redraws. Reset restores baseline scores; saves/export/reopen retain adjusted scores and recipes. These are GM customization limits, not new ancestry/player rules.

- [x] RED/GREEN core budget/trade/bounds and live UI/save regressions.
- [x] Responsive wider layout, sticky left pane and long-sheet columns.
- [x] Canonical human-readable data/test/documentation updates.
- [x] Focused verification, normal/portable build and independent review.
- [ ] Publish to main and verify exact deployment.


Latest user steering: V supplied a tabbed sheet sketch. Keep a fixed desktop sheet top: name/meta, HP/AC/Block left and Speed/Spell slots/Rest dice right, then full-width ability controls and Traits/Actions/Spells/Items tabs. Active tab content scrolls within the pane; long content can use two columns. Traits contains skills, senses, defenses, languages, proficiency, traits and closed calculation/source notes. Actions contains physical/source powers and bonus/reactions; Spells contains selected catalog-spell effects and casting information; Items links equipped catalog gear. Keep all resolved/exported data unchanged by presentation.

Further steering: manually track spent spell slots with checkboxes and remaining/maximum counts. Use readable category badges plus distinct UI colors from the canonical Arcane/Oath/Occult/Mystic taxonomy. Preserve one shared source pool even across categories. Remember usage in the local draft and explicit saved/exported recipe, reset it for a new example/archetype/tier, and keep it separate from fresh-creature CR. No automatic casting, recharge, rest-die expenditure or tabletop combat engine is added.

Verification: 37 core builder tests, 99 reader/browser-event tests, 112 shared rendering/editor/ability/CR tests and 10 Python definition tests pass. The core suite covers 2,723 legal magic sets and 387 loadouts. Normal and portable sites build successfully. Real-browser checks at 1366×768, 1920×1080 and 390×844 verify desktop sticky placement, two-column long panels, working point/slot controls and a mobile layout without horizontal overflow. The compact laptop header leaves a 251px active content panel. Independent review found no point/save/resource issues; its print-panel finding was fixed, and browser print-media inspection confirms all four panels are visible with natural height and overflow.
