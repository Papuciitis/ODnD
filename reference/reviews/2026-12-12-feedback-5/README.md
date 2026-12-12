# Feedback export 5

The untouched incoming export contains fifty records and no entry requests. Thirty records repeat already-applied feedback and were skipped. Twenty are new or revised. The effective decisions are eight approvals, nine More review and three unselected; the raw export has Animal Companion unselected, but its note says approved and the subsequent chat instruction confirms “fix punctuation and publish that”. That clarification is recorded separately without editing the original export.

The merged decision file contains 408 records. All 388 previous records outside the twenty changed identities remain identical. Approved cards leave Pending reviews; explicit rule corrections on open cards are applied while their questions and notes remain available. Existing correct approved rules are retained rather than duplicated.

The application renames Bloomguard to Rapid Growth and Baseline Eidolon to Lesser Eidolon while retaining their existing identities and canonical summon links. The Eidolon has fourteen checkbox upgrades alongside clearly labelled base statistics and an adjusted-stat/rule summary. Its spell still prints the upgrade list. Both Cleanse traditions and the other specified spells receive the supplied corrections. The wider editorial pass formats named labels and GM parentheses, and follows explicit spell prose when copied metadata conflicts.

The baseline source version is Git commit `5671467b93c98854e38680031f71d147f6deb677`. The new author note permits Git history to retain previous versions for these incremental changes, so no additional bulk source-copy archive is created. Existing backup folders remain intact. The original export's SHA-256 is `3a8da2df53134c67a32541c427277cde9649f8929550b070e1baf64fee2e92d8`.

`feedback-merge.json` records every changed and skipped identity. `animal-companion-decision.json` preserves the chat clarification. The spell-rule, Eidolon and editorial reports document the source changes, unchanged mechanics and remaining questions. Integration verification and independent review reports record the compiled result; the source-rendering report documents the bounded UI regression fixes and escaping checks.

Lesser Eidolon's isolated Dire +1 and Critter/Dire size interaction, Cleanse's unspecified save outcomes and repeat timing, Polarize's copied materials and Pseudolycanthropy's reaction/attribute conflicts remain review questions. Missing numerical rules are not supplied.
