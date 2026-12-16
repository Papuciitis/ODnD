# Cross-chat coordination — 16 December 2026

The three workstreams are integrated, tested and pushed at the code revisions below. The website is deployed and the installed tabletop is updated. Both final code revisions passed full CI and independent release checks.

## Delivery state

| Workstream | Code revision | Verified state |
| --- | --- | --- |
| Website design, character/audit improvements and V's follow-up | `1d4afce2636073b9fcb4fbaeb3f6b4d606d4f87f` on main | Includes accepted `eb394e6` UI plus score methods, responsiveness fixes and author's Rogue correction. Pushed/deployed; full CI and live checks passed. |
| Tabletop and current shared client | `e3f59634b9f20678efb322faa010ebdc5e56660b` on `codex/tabletop-prototype` | Includes exact `1d4afce`; pushed, local checks and full CI passed. |
| Installed tabletop | `.task-tools/tabletop-prototype`, `e3f5963` | Clean, updated and running; all 96 fresh-output files, current HTTP assets, helper ordering, server fingerprint and public lobby probe passed. |
| Ability-score methods and builder responsiveness | `4f72849`, combined with author's `aaab716` as `1d4afce` | Main acceptance complete; also integrated into tabletop with the pure-helper dependency and metadata regression. |

## Delivered behavior

- The homepage uses Lexend and three compact, bordered category groups with person/pawn, ring and book icons. The four quick tiles and ornamental intro are removed. Counted links, keyboard navigation and phone gutters remain.
- Clearing a global query retains the search view, scope and focus, including while earlier loading is pending. Patch-note navigation starts in normal flow and remains visible when scrolling.
- Actual popup backdrops dismiss through existing cancellation and close routes. Inside clicks, padding and selection drags preserve the dialog. Nested previews retain the underlying editor; close controls, Escape and focus restoration remain. Floating More-menu behavior is distinct from inline rule/tool disclosures.
- Builder recovery keeps separate immutable snapshots and preserves saved-character identity, wounds, spent resources and other tabs' newer work. Review bodies render lazily, prepare fully for print, and provide keyboard-accessible coverage and exact-source question links.
- Builds validate a staged output before a recoverable handoff. Cleanup is explicit, conservative and hash/identity checked. The frozen test corpus remains separate from live authoring data.
- Tabletop retains ODnD branding, saved-table preview/deletion, current rules/client integration and shared licensed fonts. Backups preserve restore capacity; connection deadlines and deletion races are guarded. Dialog intent/session guards reject stale loading and command continuations, clear obsolete menus and restore visible focus.

## Approved builder follow-up

The author approved four base-score methods: Manual; 27-point buy with scores 8–15 and costs 0/1/2/3/4/5/7/9; the 15/14/13/12/10/8 array; and six rolls of 4d6 dropping the lowest die. Proposed scores remain separate until explicitly applied. Repeated pool values use distinct slots, and draft/save/backup recovery retains the workspace without changing ancestry bonuses or spent resources.

The reported builder delay exposed two confirmed defects. Feat prerequisites repeatedly derived complete equipment results just to check training; a bounded reuse of the existing training predicate preserves defensive equipment behavior and reduces controlled Fighter 12 equipment calls from 1,418 to 10 per derivation, with identical derived results. Native Chrome also reproduced blur/change replacing a navigation button before its click, and Tab losing focus. All 12 final native navigation, dismissal and focus cases passed on the frozen combined build. An earlier parallel local preview bootstrap failure did not recur on the sequential final replay; its cause remains unconfirmed.

Timing is recorded as a controlled measurement, not a universal guarantee: the coordinator measured the shipped Chrome builder engine opening a Fighter 12 with four feat choices in 2.28–2.48 seconds before the fix, 0.196–0.258 seconds with the preview fix, and 0.520–0.630 seconds on the deployed final client under concurrent local work. This excludes network and DOM layout. Operation counts and behavioral equivalence are the regression contract. The initial page/rules download still uses the existing loading feedback and inert controls until initialization completes.

## Verification evidence

| Check | Result / evidence |
| --- | --- |
| UI baseline full CI | [Run 49888657305](https://github.com/Papuciitis/ODnD/actions/runs/49888657305) passed: 834 Python cases completed with 12 platform skips; all 1,295 JavaScript cases passed, with zero failures, cancellations or skips. Coordinator independently fetched the workflow and job log. |
| Main publication | [Pages 49901826176](https://github.com/Papuciitis/ODnD/actions/runs/49901826176) passed at `1d4afce`, following accepted [UI baseline publication](https://github.com/Papuciitis/ODnD/actions/runs/49888657146). The [live site](https://papuciitis.github.io/ODnD/) was checked after deployment. |
| Builder follow-up | 259 affected JavaScript and 48 Python build/config checks passed; focused score/state and prerequisite reviews passed. Hosted-style and portable native checks covered four methods, overspending, duplicate rolls, explicit Apply, recovery, cancellation and keyboard/pointer focus. [Full CI 49901826255](https://github.com/Papuciitis/ODnD/actions/runs/49901826255) passed at exact `1d4afce`: 840 Python cases completed with 12 platform skips; all 1,346 JavaScript cases passed, zero failures/cancellations/skips. All twelve Ubuntu-skipped cases also passed on Windows (nine launchers, three publication cases). Coordinator independently fetched job status/logs and read the platform receipt. |
| Main focused/native checks | 391 combined UI JavaScript regressions passed. Hosted and portable builds validated. The coordinator's final local main build passed 13 sections, 2,565 entries and 28 pages, retaining existing previews. Native checks covered search clearing, sticky navigation after scrolling, narrow layout, outside/inside/drag dismissal, nested editor preservation, builder cancellation and focus. |
| Shared popup lifecycle | The Chromium final-click event difference was reproduced and fixed with a regression. Independent garbage-collection checks released detached menus while document listener count stayed bounded. Generated tabletop loads the exact canonical helper once before startup and excludes it from later lazy loading. |
| Final tabletop local checks | 148 tabletop tests, 94 affected JavaScript checks, 11 focused Python checks, build contract, real build/publication, Cloudflare dry run and all four browser scripts passed. Native checks include fixed/factory dialogs, privacy, reconnects, backups, previews, deletion, stale requests/actions, mobile layout and visible focus. Tests used disposable campaigns. A transient Windows publication error rolled back without residue; one serial retry passed without code changes. |
| Stable tabletop baseline CI | [Run 49893353912](https://github.com/Papuciitis/ODnD/actions/runs/49893353912) passed for exact commit `592a7bb`: 841 Python cases completed with 18 platform skips; all 1,307 CJS and 147 tabletop cases passed. Build, Cloudflare dry run and browser QA passed. Coordinator independently fetched job status and logs. |
| Final tabletop full CI | [Run 49904813268](https://github.com/Papuciitis/ODnD/actions/runs/49904813268) passed at exact `e3f5963`: 847 Python cases completed with 18 platform skips; all 1,358 CJS and 148 tabletop cases passed, zero failures/cancellations/skips. Build, Cloudflare dry run and all four browser scripts passed. Coordinator independently fetched job status and logs. |
| Integration integrity | Git ancestry confirms final main code is included in tabletop; authored `data/` is identical between those revisions. Source worktrees were clean at their pushes. |
| Initial installed acceptance | The `102d233` installation was updated to green `592a7bb`. All 95 fresh-output files matched; 131 historical generated files were retained under existing policy. Campaign file baseline and after-state were both empty; 16 storage directories remained. The five original source edits are retained in exact backup and named stash `c7f96b7`. |
| Final installed acceptance | Clean `592a7bb` fast-forwarded to exact `e3f5963`; launcher build passed and all 96 fresh-output files match. The unchanged server fingerprint allowed reuse of the verified backend. Coordinator independently matched all 96 files, Git HEAD/clean state, current HTTP index/app/board/preview/sources/fonts/catalog/full-character page, canonical score/popup helpers and all 11 fingerprint parts. The pure score helper precedes state; compact helpers exclude builder/draft/controller UI. Public fresh-context checks at desktop 1440 and viewport 390 passed branding, loaded Lexend, no overflow/errors and no room/catalog/WebSocket access. |

## Preservation and ownership

The website chat owned layout/search/navigation, the audit chat owned character/review/publication and shared popup behavior, and the tabletop chat owned its server/client integration and installed update. Independent reviews checked the shared-file merges and concrete regressions. Tabletop remains a separate branch; it was not merged into main.

The main paths `Documents/ChatGPT/Vara DnD` and `Documents/Vara-DnD` are one checkout through a junction. The coordinator's final documentation commit changes only this report and the testing map; the validated runtime source remains unchanged and needs no additional tabletop merge.

The initial installed update verified hashes of the five handed-off source paths, retained an exact backup and named path-specific Git stash, then fast-forwarded, rebuilt and restarted the verified launcher backend. Already-integrated old auth edits were not reapplied. Recovery backups/stashes remain; campaign storage was outside source cleanup. The final clean builder sync rebuilt current assets and reused the matching backend.

The author subsequently confirmed that current saves/settings are disposable development data. The final builder sync adds no migration or historical-compatibility programme; it checks current workflows and runtime assets.

## Coverage and accepted limits

Use the [testing map](../testing.md) for expected behavior, representative checks and manual limits. Existing detailed evidence remains in the [original audit](../audits/2026-12-16-full-system-audit.md), [repair matrix](../audits/2026-12-16-audit-fixes.md), [functional continuation](../audits/2026-12-16-functional-continuation.md), [popup verification](../audits/2026-12-16-popup-dismissal.md) and [ability-score methods](../audits/2026-12-16-ability-score-methods.md).

Physical-phone and screen-reader testing are outside the completed evidence. Unspecified game rulings and supported manual exceptions remain author/table decisions. The historical cold-monster native-print question is unverified and is separate from completed review-card printing; it is not a new automatic implementation queue. The completed authoring cleanup remains closed under `FOR_AI.md`.
