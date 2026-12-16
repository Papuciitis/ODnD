# Outside popup dismissal

The shared `web/popup-dismissal.js` binds four native-dialog owners: reader entry previews, the character editor/builder, the monster editor and review requests. The floating character More menu uses `bindMenu`. Inline rules, Monster tools and Magic item tool panels keep their existing disclosure behavior. Browser-owned selects and file/confirmation prompts keep their native controls.

`PopupDismissal.bind(dialog, {dismiss})` dispatches a cancelable, non-bubbling cancel event before invoking the existing close route. Prevented cancellation is respected. A full primary pointer-down/up sequence must stay outside the dialog border box; the matching click checks button, pointer identity and position. Chromium reports `click.isPrimary=false` after a valid primary pointer sequence, so primary status is checked on down/up. Inside padding and selection/drag crossings do not dismiss. Close buttons, Escape, async invalidation, recovery cancellation and focus return remain in their owning controllers.

`bindMenu(menu, {dismiss})` uses one document dispatcher with a WeakMap and current live nodes. It releases pending gesture references and dismisses only the appropriate top menu. The module also supports a side-effect import for the separate tabletop bundle. Both main templates and hosted/portable build declarations load it before consumers.

Validation:

- 37 publication/build tests passed; the final build validated 13 sections, 2,565 entries and 10 pages, without fixed live-inventory assertions.
- 153 reader tests and 85 character-event tests passed during implementation; all eight character dismissal targets passed again against the lifecycle correction.
- The final helper/editor/review run passed 80 tests. A final focused reader/character/helper run passed 27 tests. Regressions include prevented cancellation, nested dialogs, unsaved editor isolation, unrelated recovery, async cancellation, focus return, bounded listeners over 300 renders and detached-menu garbage collection.
- Native Chromium checks passed for inside clicks, selection crossing the backdrop, actual outside dismissal, keyboard-opened nested preview/editor isolation, unsaved monster/review cancellation, builder original name/4 HP preservation, unrelated recovery retention, More outside focus and Escape.
- Native portable-page dismissal passed with zero external scripts. No console errors appeared. The built helper exactly matched source SHA256 `3116b00b3c6747606cb566ac49da28fcc35d2067dfc5b409832a28a24eaa5c27`.

This branch is held for combination with the separately owned homepage/search/patch-notes batch. It has not been pushed to main or deployed independently.
