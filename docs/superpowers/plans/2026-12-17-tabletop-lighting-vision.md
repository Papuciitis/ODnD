# Lighting and Vision Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add inventory/GM lights and source-derived sight ranges with cached client masks and lightweight authoritative server checks.

**Architecture:** A narrow typed source channel follows current character selection and equipment gates. The tabletop stores bounded capabilities/activation, while public DTOs reveal only rendering inputs. Server entity checks use the shared wall index; client masks are cached world-space textures.

**Tech Stack:** Existing Python compiler, classic character JavaScript, tabletop ES modules, Canvas 2D and optional browser worker/offscreen support. No new runtime package.

**Spec:** [Lightweight lighting and vision](../specs/2026-12-17-tabletop-lighting-vision-design.md). Consumes the geometry and normal-occlusion interfaces from the [movement plan](2026-12-17-tabletop-movement-walls.md).

**Approval:** User approved the design on 2026-12-17, choosing individual vision and shared static tags/pings for reported points of interest.

## Global Constraints

- Torch has a 20-foot illuminated radius; no invented bright/dim split.
- At most 64 active lights. Client mask longest side is at most 512 pixels.
- Bounded cache payloads: 8 MB per service, 16 MB per board; never cache whole projected views.
- Individual owned-token observers are approved; GM overview remains separate. Manual fog remains an extra concealment mask. Party tags/pings share reported locations, without sharing vision or tracking hidden targets.
- Missing/unknown/perfect ranges stay unresolved for GM/table entry. Temporary spells do not activate from knowledge alone.
- Character/reader QoL release stays independent. A coordinator-released, peer-reviewed exact local source commit may be merged for feature development before main publication; never copy WIP. Final main must be pushed and pass CI/Pages before the final feature push/install gate.

## Review Focus

- Unselected options, unmet prerequisites, unattuned magic and depleted/unequipped inventory cannot grant active capabilities (Tasks 1–2).
- Grants/extensions and unspecified ranges must not silently inflate sight or light (Tasks 1–2).
- Removed/reassigned sources and revoked ownership must remove activation without exposing private bindings (Task 3).
- Hidden tokens, log/turn IDs, motion and saved previews remain recipient-filtered after a cached visibility answer (Task 4).
- Late mask work, camera changes and unrelated state updates must not repaint another session or introduce repeated computation (Tasks 4–6).
- A teammate's tag stays visible above their mask while its unseen target, motion, private fields and terrain remain unavailable (Task 5).

### Task 1: Typed, selected character source projection

**Files:** Modify `odnd/character/character_automation.py`, `odnd/character/character_selections.py`, `web/character-automation.js`, `web/character-feats.js`, `web/character-checks.js`, `web/character-rules.js`, `web/character.html`, `odnd/build.py`; create `web/character-vision.js`, `tests/character-vision.test.cjs`, `tests/test_vision_sources.py`.

**Interfaces:** Strict `automation.vision` records have a local `key`; `kind` is a named sense or `light`; `range` is `{mode:'feet',feet:number}`, `{mode:'unbounded'}` or `{mode:'unknown'}`; `operation` is `grant`, `extend` or explicitly printed `gain-or-extend`; `activation` is `automatic` or `manual`. Optional existing `when`, hearing/grounded constraints and authored band details preserve source meaning. Provenance is attached during projection. Extend actual `mechanics(...)`, `apply(...)`, `CharacterAutomation.project(...)` and `CharacterFeats.plan(...)`. Add `CharacterChecks.activeSources(character,catalog)` by extracting existing source gates, reused by rulesFor and `CharacterVision.derive(character,derived,catalog,metadata={}) -> {automaticSenses,activatableSenses,lightSources,unresolved}`. Light capabilities include explicit sourceType/activation and inventory binding only for inventory; the unreleased old inventoryLights name has no compatibility alias.

- [ ] Write controlled tests for selected/inactive leaves, prerequisites, equipped/positive quantity, mundane base versus unattuned magic, current conditions, known temporary spells and input immutability. Assert two 60-foot grants remain 60, an explicit 30-foot extension makes 90, a 120-foot gain-or-extend alone makes 120 and added to 30 makes 150, and extension-only with no base stays unresolved.
- [ ] Run the new Python/Node tests and confirm missing typed projection fails.
- [ ] Implement only the vision channel, including selected-option/facet projection and signatures. Keep item/condition allowance narrow; do not unlock generic effects. Combine grants with MAX and explicit extensions once per source. Preserve existing Checks source behavior through shared traversal. Register CharacterVision after Checks in both the source HTML template and build/portable/compact lists.
- [ ] Run configuration/automation/checks and new vision tests plus hosted/portable/compact script-order tests. Frozen corpus stays frozen; synthetic tests supply new source records explicitly.
- [ ] Commit and independently review shared source support before its main release.

### Task 2: Canonical source declarations and manual activation boundaries

**Files:** Modify the existing source-local YAML records identified by the read-only senses inventory, including Torch in `data/weapons.yaml`; append `data_tweaks_report.md`; update `docs/shared-rule-definitions.md`; add controlled source/projection cases to the new tests.

**Interfaces:** Torch emits a manual-activation, 20-foot light record with unspecified intensity. Unambiguous permanent selected numeric senses emit automatic records. Temporary/transformation/conditional capabilities remain activatable with constraints. Explicit “gain or extend” sources carry their printed fallback. Unknown-range/nonvisual sources remain represented as unresolved or constrained rather than terrain-revealing defaults.

- [ ] Write source tests using synthetic declared records for Torch-like light, selected 30-foot darkvision, a 120-foot gain/extension, hearing/ground constraints and an unknown perfect range.
- [ ] Run the tests and confirm missing metadata/gates fail.
- [ ] Add minimal declarations beside unchanged printed rules. Do not infer light emission from the weapon property named `light`; do not activate all parent prose or infer a 40-foot Torch band.
- [ ] Build/validate current data and record a current compiled inventory of supported/unresolved records. Native-check a selected finite sense, its removal and a temporary capability remaining inactive.
- [ ] Commit the canonical declarations and report; no save migrations or new author rulings.

### Task 3: Bounded tabletop profiles and owned light controls

**Files:** Modify `tabletop/web/resources.mjs`, `tabletop/web/sources.mjs`, `tabletop/shared/state.mjs`, `tabletop/shared/adventure.mjs`; create `tabletop/web/spatial-sources.mjs`, `tabletop/web/light-tools.mjs`, `tests/tabletop-light-permissions.test.mjs`.

**Interfaces:** `spatialProfile` carries bounded automatic/activatable sense and inventory-light capabilities. Carried-light activation references an eligible source on an editable token; public light proxies use opaque light IDs and omit private source/item references. GM-only commands create/update/delete freestanding lights and set scene ambient light. Explicit active source IDs intersect current capabilities after each source update.

- [ ] Write RoomService tests for own versus other tokens, player-forged free lights, GM inventory/free lights, equipped/quantity/attunement eligibility, removal/reassignment and stale source updates. Assert GM-hidden and unseen-carrier light DTOs disclose no concealed origin/private binding. Rejected actions leave state unchanged.
- [ ] Run the new file and confirm missing profile/light handling fails.
- [ ] Normalize profiles/activation and implement owner/DM controls. Preserve browser-local inventory trust and current stat-sharing rules; lighting does not consume item quantities or implement an exploration fuel clock. Clear private bindings on reassignment.
- [ ] Run source push/pull preservation, profile normalization, backup/import and permission tests with real follow-up pulls.
- [ ] Commit the integrated capability/activation unit.

### Task 4: Exact entity visibility and cached visual masks

**Files:** Extend `tabletop/web/spatial-visibility.mjs`, `tabletop/web/vision-layer.mjs`, `tabletop/shared/state.mjs`, `tabletop/shared/adventure.mjs`; create optional `tabletop/web/vision-worker.mjs`, `tests/tabletop-light-visibility.test.mjs`, `tests/tabletop-vision-performance.test.mjs`.

**Interfaces:** Indexed `lightAtPoint(index,lights,point,ambient)` and `canActorSeeEntity(context,actor,entity)` are server-side point queries, with fresh hidden/stat/ownership filtering afterward. `VisionLayer` consumes a permitted spatial DTO, committed observer origins and semantic keys; it never serializes a per-viewer mask into campaign state.

- [ ] Write tests for lit/unlit ranges, wall shadows and ordinary LOS, manual fog, invisible versus GM-hidden entities, source constraints and private field/ID redaction across HTTP/WS/previews. A token entering sight cannot expose the unseen origin or hidden route through motion/pendingMove. Never project private spatialProfile/source bindings.
- [ ] Run visibility tests and confirm the absent lighting rules fail.
- [ ] Add bounded geometry/LOS/light caches scoped by room/map/actor and relevant committed state. Use exactly the same recipient-permitted emitter set for entity checks and mask DTOs. Final illumination keys include the emitter set and ambient mode; only per-light physical LOS work may be shared without those recipient keys. Test A/B cache reuse when only A may receive a carried emitter, plus daylight/darkness invalidation. Build/composite a low-resolution mask; coalesce to the latest key and discard late results on replacement/destroy. No server rasterization or mask updates from drag ghosts.
- [ ] Prove 120 pointer/pan/zoom events and HP/chat changes cause zero unchanged-key rebuilds, one changed key causes at most one coalesced job, permissions remain fresh and aggregate cache budgets evict safely. Bound caster rays to 4,096 per origin; profile indexed candidate work at 512 walls/64 lights/128 tokens/12 players and confirm the server performs no raster work.
- [ ] Commit and obtain independent privacy/performance review.

### Task 5: Shared party reports with individual vision

**Files:** Modify `tabletop/shared/adventure.mjs`, `tabletop/shared/state.mjs`, `tabletop/web/app.mjs`, `tabletop/web/board.mjs` and the existing slate controls; create `tests/tabletop-awareness-tags.test.mjs`; extend `tabletop/qa/spatial-qa.cjs`.

**Interfaces:** `scene.tags` contains at most 64 static markers with server IDs/author identity, bounded map position, kind (`interest`, `creature`, `trap`, `danger`) and label at most 120 characters. `tag.add`, `tag.update`, `tag.delete` authorize the current actor; no persistent target token/trap ID is accepted. Existing quick pings use the same shared-awareness policy and retain their TTL. Authorizing placement uses current individual point visibility, or GM overview. Authors manage their own tags; GM manages any.

- [ ] Write actual RoomService/projection tests: A sees a point/creature behind a wall relative to B, places a tag, B receives only the static report above their mask. B receives no target/private fields/terrain/hidden motion; moving the creature does not move the tag. Forged author IDs, hidden/unseen destinations, another author's edits and over-limit inputs fail unchanged. Label edits/deletion remain possible after sight is lost.
- [ ] Confirm missing commands/shared-ping behavior fail. Implement strict normalization, ownership and projection; clear map anchors on replacement and roundtrip valid backups.
- [ ] Add Mark for party, concise type/label controls and an accessible marker list with camera-only jump. Draw tag/ping rings above darkness/manual fog without broadening the visible entity set. Preserve token drag hit priority.
- [ ] Run awareness/privacy/native tests, including individual A/B/DM and saved previews. Prove tag/ping changes cause zero geometry/mask rebuilds and verify late-session actions cannot mark a replacement room.
- [ ] Commit and obtain independent authority/privacy review.

### Task 6: Native acceptance and release integration

**Files:** Extend `tabletop/qa/spatial-qa.cjs`, existing browser QA wiring, `tests/test_tabletop_build.py`, `scripts/open-tabletop.ps1`, `docs/tabletop-prototype.md` and the release report.

**Interfaces:** Build and launcher publish/fingerprint every new backend dependency. Existing stable source-push/QoL behavior remains intact; feature integration uses committed tested main/stable refs only.

- [ ] Add native DM/player cases for carried Torch, free GM light, range/activation changes, darkvision source removal, opaque rooms, shared static party tags through individual darkness/walls, ownership revocation, saved previews and 390px controls.
- [ ] Run completed builds, full CJS/MJS/Python CI, post-build Cloudflare dry run and browser suites; profile controlled realistic/stress scenes with operation counts and machine-qualified timing.
- [ ] Fix confirmed failures, then push the exact reviewed candidate and require its CI to pass.
- [ ] Update the installed prototype through the launcher and independently verify current bytes, served modules, source config/profile exports, fingerprint and public/player behavior.
- [ ] Publish the final acceptance receipt with honest unknown-range, image-mask and physical-device/service limits.
