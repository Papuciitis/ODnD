# Authoring cleanup completion and accepted boundaries

Status: complete. The final planned authoring cleanup is delivered. The accepted boundaries below do not form another cleanup round.

## Fixed scope

The final inventory contained 225 relative declarations across 67 owners in 13 source files, including 13 Shadowling ancestry declarations. Of these, 223 used local forms beside their own feature or option: 101 existing wrappers and 122 option entries across 60 short local maps. At completion, two functioning occurrence selectors remained as accepted exceptions. That cleanup inventory reconciled to 225 without omissions.

The author removed Fighter's arcane ward and Vital strike branches on 6 December 2026, including both Hex training III upgrade declarations. Those declarations are no longer published. The counts above record the completed cleanup, rather than a current catalog inventory.

The five prose-filtered target menus are Great warrior, Offensive magic, Stable magic, Toxomancy and Violent magic. Their ownership comes from actual selected features/spells. Questions requiring interpretation use explicit player decisions tied to the selected target. Offensive magic's four word-based target predicates are replaced; native cantrip/hex upgrade selectors continue using actual progression data.

## Accepted boundaries

| Boundary | Final treatment |
| --- | --- |
| Fighter's former Hex training III options | The author removed both options on 6 December 2026. Their declarations and occurrence selectors are retired with those rules. |
| Open-ended upgrades and transformations | More upgrades, Meta-break, Deep past, special talents and arbitrary spell alterations remain usable through player records, printed rules and table adjustments. |
| Unclear or incomplete game rules | Improved warmage method's later pick, Scholar/Shadow passages, Wildshaper details, embedded Oath of power and Bounty armor wording retain their current rules until an author decision. See the existing author notes. |
| Runtime implementation | Shared arithmetic, dice, ordinary requirement checks, configuration, casting pools and UI controls remain reusable code. They are accepted implementation rather than a hardcoding backlog. |
| Existing compatibility paths | No new save compatibility is required before version 1. Removing unchanged compatibility code is not a new task for this cleanup. |

## Authoring after this batch

Edit the owning YAML. Keep readable rules, straightforward numbers and supported choices together. Structured options can place automation beside their rules. Plain-text lists can use a short local option map without repeating the owning feature and level. The build reports missing or ambiguous names instead of guessing.

For target qualities such as damage, duration, attack rolls or saving throws, use a clear player question when the existing structured fields cannot settle the rule. A confirmation belongs to the actual selected target and benefit. There is no requirement to tag every spell or simulate every power.

Start with [the author recipes](character-automation.md) and [source collections](source-collections.md). The [field reference](character-automation-reference.md) is available for implementation details.

## Stop condition

The build succeeds; all 417 Python tests and 843 JavaScript tests pass. Independent review reconciled every migrated declaration, original printed shape and comment order. Complete catalog and unaffected character metadata comparisons preserve all 1,930 entries and existing mechanics. Isolated Chrome verified target/mode deactivation and restoration, the numerical spell bonus, and save/reload with zero page errors.

This delivery closes the planned authoring/hardcoding cleanup. Further game content, new mechanics, tabletop features and later concrete bug reports are separate user requests. The accepted boundaries above do not require another automatic refactoring cycle.
