# Catalog updates in open pages

The hosted compendium and character sheet load a small manifest containing versioned section URLs and a builder-metadata URL. A deployment can remove an old hashed file while a tab still remembers its address. Retrying that address used to repeat the failure.

## Missing old files

On HTTP 404 or 410, the loader requests the manifest once with browser caching bypassed. Concurrent requests share that refresh. It can adopt current URLs and retry the failed resource once when all of these are true:

- The browser code version matches.
- Already loaded sections still have the same source URLs/counts, and any loaded builder metadata is unchanged.
- Section keys, order and titles remain the same.
- The character session has not pinned its rules.

This covers an updated pending-review section without replacing unchanged definitions or local editor overrides. New counts come from the refreshed manifest. Section objects and entry arrays retain their identities. An older response still in flight cannot overwrite an adopted URL's current data. Empty sections count as loaded too.

If the page cannot adopt the definitions safely, it keeps its current version and displays **Reload latest rules**. Server errors, connectivity failures and malformed data retain normal error/retry behavior. A still-missing current URL does not trigger a retry loop.

The manifest is validated before adoption. Section summaries cannot replace entry arrays, and asset URLs must point to relative JSON files under `data/`.

## Open sheets and editors

A sheet pins its rules after initial loading. New definitions are offered deliberately rather than applied in the middle of a character build or resource calculation. A visible update notice does not navigate, close an editor, change stored characters or reset spending.

**Reload latest rules** first saves ordinary pending sheet edits. Finish or cancel an open sheet/builder dialog before using it. If device storage is unavailable or saving fails, the page stays open and asks for a backup. Existing cross-tab conflict handling still applies when saving.

The reader keeps an edited form open when an update is detected. Save the changes or close that editor before reloading. Ordinary search/filter inputs do not block a reload. The reload keeps the current reader URL and route.

When a hosted tab becomes visible again, it can check for updates, at most once per minute; it does not continuously poll or reload automatically. The sheet's **More → Check for rule updates** action also checks explicitly. Failed background checks do not interrupt editing.

Portable/direct-file pages keep their bundled rules and make no update requests. Rebuild those pages or open the published site to obtain new definitions.

## Build fingerprints

`clientVersion` fingerprints browser JavaScript and HTML separately from the rule payloads. The catalog version includes that fingerprint, so a browser-code-only deployment is detectable even when the JSON rules are unchanged. Missing/changed client fingerprints require a reload rather than assuming old code can interpret new data. No character backup schema or source rule is changed.

After deploying this updater, reload older tabs once so they run the new loader. Cross-tab changes to locally edited monster/magic-item overrides still require reloading that tab; this batch detects deployed catalog/client versions.

Validation: the modular/portable build, all 234 Python checks and all 495 JavaScript checks passed. The new cases exercise stale URLs/counts, concurrent requests, version boundaries, late responses, invalid manifests, failed retries, update notices, draft retention and device-storage failures. UI behavior was checked through DOM interactions; no live character saves were edited.
