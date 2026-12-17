# Character builder audit follow-up

This bounded pass starts from `cd0b1b0`, including the delivered `0035845` character-performance changes. It fixes current workflow defects and extends the original audit's live-data integration checks. Authored rules, numeric values and save compatibility are unchanged.

## Confirmed defects and repairs

| Workflow | Reproduction before repair | Result |
| --- | --- | --- |
| Required backup downloads | A valid feature-spell backup was imported while its spell-section download failed. The loader caught the error, then import persisted an incomplete copy and reported success. | Import explicitly requires successful section loading. Failure reaches the existing import error route before saving or switching sheets; retry retains the granted spell. Other pickers retain their existing error handling. |
| Delayed builder requests | Start Builder or New on one sheet, select another sheet before rule loading completes, then finish the old request. It unexpectedly opened a builder on the newly selected sheet. | Changing the active identity invalidates pending dialog requests. A later fresh request remains usable. |
| Removed or disabled action controls | Choosing a feature restored focus onto disabled **Already selected**; removing a chosen option/item or consuming the last **Show more** page left no usable replacement. | Keep an equivalent usable control when possible; otherwise focus the related chosen/available option, remaining item, newly revealed item, or task/stage heading. Ordinary input, selection, scroll and external close behavior stay intact. No additional rules derivation is introduced. |
| Review and score proposals | An unassigned array or ready but unapplied proposal was invisible in Review, which could claim no incomplete selections. | Review reports the selected proposal's actual status and links to Abilities. Applied status requires explicit matching provenance and current base values. Incomplete saving remains available; dormant Manual proposals produce no warning. |
| Starting-class options | An already-owned secondary class remained selectable even though the existing setter rejected it silently. | The menu labels and disables that unsupported replacement, preserving existing class-order behavior. |
| Manual-to-builder spells | A class-less manual spell counted against known-spell capacity, but the builder still offered to learn it again, creating a duplicate class row. | Preview badges, learning availability and the action guard reuse the casting selection's own chosen rows. Feature grants and independent other-class routes remain separate. |

The new regressions use controlled inputs. Original behavior was reproduced before implementing the respective repairs. Independent agents reviewed each other's production changes; no remaining concrete blocker was found.

## Integration coverage

`tests/character-live-smoke.test.cjs` derives its cases from current compiled metadata and configuration. It checks finite resource previews, matching reconciliation, backup roundtrips, preserved wounds/spent rest dice, and manual sheets with current upgrade-bearing spells. Detailed numeric mechanics remain in frozen/synthetic engine tests. There are no fixed live names, counts or expected game values.

At this revision the four smoke groups exercise 24 class/level cases, 14 ancestries, 11 adjacent multiclass pairs and 56 upgrade-bearing spells. The multiclass set is representative, not exhaustive. Missing player choices are allowed; these checks do not claim rule balance, complete automation or every class combination.

## Verification before integration

- The affected JavaScript set passed **200 tests**, including the four live smoke groups above. Zero failures, cancellations or skips.
- The built publication passed: 13 sections, 2,565 entries and 10 pages. Counts record this snapshot, not an authoring contract.
- Real native browser checks covered unfinished, ready/unapplied and applied Review states; keyboard navigation back to Abilities; disabled secondary-class options; choosing/removing a feature; removing the sole owned item; and final-page equipment focus. On the current 226-item gear filter, successive pages preserved the Show-more control until the final activation focused the first newly revealed item.
- At 390px, page and dialog widths did not overflow; the new Review action was 44px high. Cancel restored focus to Build character. The temporary viewport was reset. No browser errors were observed.
- Served assets matched current source: builder `fe142ead0e77`, controller `da30f7241807`; catalog `a0743e8ed3dc`, client `004345cc3647`.

Network-failure, request-order and storage assertions are controlled delegated-event tests; they are not claims about every real network condition. Narrow desktop checks are not physical-phone or screen-reader tests. Full combined checks, final CI and live acceptance belong to the coordinating release revision.
