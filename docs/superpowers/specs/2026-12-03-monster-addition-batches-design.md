# Newest creature additions: short design

## Request

Make the newest Monster manual additions easy to review, with a toggle and clear boundaries between batches. Show batch identity without visible dates or timestamps.

## Approach

Add a visible **Newest additions** toggle to the monster browsing controls. This follows the user's requested interaction and makes the feature easy to find. A new Display-menu option was considered; it would save one control but be less obvious. The recommended toggle uses the existing expandable creature list.

## Behavior

- Off: retain the ordinary family/list/page browsing behavior.
- On: show addition batches newest first, with a descriptive heading, creature count, spacing and a horizontal separator between batches.
- The first current batch is **Elven creatures & other monsters**, containing the 67 recent profiles.
- Older entries with a recorded addition batch retain their separate group; entries without trustworthy batch membership appear under **Earlier additions**.
- Keep search, family, creature type, CR and theme filters working. Headings/counts reflect the filtered results, and empty batches disappear.
- Preserve the selected normal sorting within each batch. Opening, editing and exporting a creature continue to use its existing canonical record.
- Put the toggle state in the reader URL so navigation, refresh and links preserve the selected view. Turning it off restores normal browsing with the active filters.
- Do not display internal batch IDs, dates or timestamps in the batch headings or creature statblocks.

## Batch data

The archive currently identifies 67 elven-batch creatures through `source_completion.batch` and 87 older conversion-batch creatures through `source_conversion.batch`; 243 entries lack an explicit batch marker. Use recorded addition membership, not source-writing dates, filesystem timestamps or the time a creature was edited. Editing, renaming or moving an existing creature must not make it a new addition.

Keep descriptive batch labels and ordering as small, explicit authoring metadata, with a documented way to assign future batches. Preserve source evidence and all current creature mechanics. Do not invent historical batches or dates for unmarked entries, and do not require a separate creature-family registry.

## Scope and verification

This changes browsing and batch metadata only. It adds no creature statistics or player rules. Verify grouping/order, the unmarked fallback, escaping of labels, filtered counts, toggle navigation, normal browsing when off, and preservation of editing/export data. Build and inspect both wide and narrow layouts, including the separators and keyboard-accessible toggle.

Approved by the user; implemented through the linked addition-batches plan.
