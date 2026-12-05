# Tabletop refresh implementation plan

**Goal:** Update `codex/tabletop-prototype` with current `main` and repair the integrations while keeping the prototype separate.

**Requirements:** Preserve existing tabletop rooms, privacy, token links, conditions, events and layout. Reuse the current rules and character client. Keep deployment restricted to `main`; updating this branch must not publish the prototype. Do not change authored game rules.

**Architecture:** Merge `origin/main` at `c738d2b` into the existing prototype checkout. Resolve shared character files by retaining both the current character calculations and tabletop condition hooks. Update the prototype build and reference loader to use the current character dependencies and generated rules configuration.

**Tech stack:** Python static build, shared browser JavaScript, Node room service, Playwright browser checks.

## Tasks

- [x] Establish the old prototype baseline, fetch current branches and inspect overlapping changes.
- [x] Merge current `main`, retaining both branches' documentation and functionality.
- [x] Reproduce missing character dependencies with build/runtime regression coverage, then repair the build and loader.
- [x] Check current character and monster links, resource round trips, condition handling and the renamed Windows launcher.
- [x] Run Python, character JavaScript, tabletop, browser and Cloudflare validation; review the final diff.
- [x] Commit and push only `codex/tabletop-prototype`; verify the main checkout and remote main were not changed by this work.

## Review focus

- A freshly loaded tabletop can derive a current character with the generated rules configuration and all helper modules.
- Conditions retain their base speed, stack effects and shared-sheet controls after the merge.
- Linked character resource updates preserve equipment, build choices and unrelated notes.
- Current monster families remain discoverable and encounter resources remain independent of templates.
- Both the local and copied ODnD launcher locate the prototype, and its workflow validates without deployment.

## Execution record

- Initial checkout is clean at `8e4074f`; it matches the remote prototype branch and has a separate `.git` directory from the main checkout.
- Current `main` is 106 commits ahead of the merge base; the prototype has 20 commits of its own.
- Old tabletop baseline: 99 tests passed. The broad old-client baselines were stopped so validation could focus on the refreshed branch.
- Built-runtime regression reproduced the missing helper bootstrap; the repaired current-character and condition checks pass.
- Browser QA reproduced bypassed condition save failures in the new contextual roll flow; that flow is now connected and the complete two-context browser scenario passes with no page errors.
- Independent read-only review found two current-source adapter defects: spell rules looked up old identities and monster edits watched the retired storage key. Both were reproduced by failing tests, fixed and verified; all 110 tabletop and condition checks pass.
- A newer main commit, `4ee9d43`, landed during validation. Its unified Pending reviews update was merged cleanly in `16a9198`.
- Complete branch validation passed at `be9a566`: 618 Python tests, 1,053 character/compendium JavaScript tests, 101 tabletop tests, Cloudflare dry-run, two-context browser QA and preview-artifact upload. [Validation run](https://github.com/Papuciitis/ODnD/actions/runs/47575298403).
- The final local build/launcher suite passed all 21 tests, including copied launchers, verified server restart handling and deployable browser assets. The real launcher opened the preview and both health and tabletop HTTP checks passed.
- The local Wrangler dependency install could not execute its Windows esbuild binary (`EFTYPE`); the clean Linux validation successfully installed dependencies and verified the Cloudflare bundle. The local tabletop uses its existing preview runtime.
- Superseded broad local test runs were stopped after their current equivalents passed in branch validation. The separate prototype checkout and local preview are retained; no merge or deployment to main was performed.
