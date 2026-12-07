# Applying Pending reviews feedback

Export decisions and notes from Pending reviews and supply that JSON with the changes you want applied. The browser notebook itself never edits game rules.

The currently applied author export is `reference/reviews/pending-review-feedback.json`. The untouched 7 December export and its application record are kept in `reference/reviews/2026-12-07/`, outside the site. Decisions use the review's source, group and name. Unambiguous capitalization differences are accepted; unrelated or missing identities are not guessed.

Approved rules are written directly into their normal spell YAML. The recorded approvals then leave Pending reviews, together with rejected cards. A rejected comparison keeps the existing site spell; direct corrections in its notes can still be applied. More review keeps the draft pending and displays the author's notes under **Author review**, separately from each browser's **Your review** notebook. A cleared decision stays pending. Original sources and worksheet coverage remain available.

When applying another export, update the normal approved rule sources and merge its records into the current feedback file by review identity. Keep earlier decisions that the new export does not include; an explicitly cleared record returns its card to Pending reviews. Retain each original export as dated evidence. The compiler uses feedback to maintain the queue and links; it does not rewrite game rules or infer unspecified mechanics. Removing or renaming source content does not make old unmatched feedback restore it or block the build.

The 7 December application publishes ten approved hex conversions in `data/spells/review-approved-hexes.yaml` and updates seven existing canonical spells from the spreadsheet decisions. The original hex system and its consumers remain until their independent reviews are decided. Rune of Savat's converted spell is **Savat's Desperate Rune**, Occult 4. **Assassin's Arrow** keeps the original Cursed Bolt ID and site rules.

Remaining review cards show requested comparison findings. Bloomguard displays its existing canonical Resilient Plant profile, including the separately labelled pending-draft differences. The spreadsheet preview formats explicit paragraph and named-upgrade delimiters while keeping the original worksheet cells unchanged.
