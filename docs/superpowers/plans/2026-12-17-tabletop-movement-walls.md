# Movement and Walls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preview and commit deliberate token routes, with GM-authored walls blocking movement and ordinary view.

**Architecture:** A browser-published pure geometry layer serves previews and authoritative server replay. Persist bounded wall segments; keep drafts local. Add normal wall-occlusion through the same visibility seam later extended by lighting.

**Tech Stack:** Existing vanilla JavaScript modules, Canvas 2D, Node/Cloudflare adapters and Node tests; no new runtime dependency.

**Spec:** [Movement previews and opaque walls](../specs/2026-12-17-tabletop-movement-walls-design.md).

**Approval:** User approved the design on 2026-12-17, choosing individual vision with shared static reported-location tags/pings.

## Global Constraints

- 512 scene wall segments; 32 segments per draw batch; 256 route points.
- Preserve existing 10,000 grid-cell, 128-token, 70 KB command and 32 MB backup limits.
- Footprint radius is `gridSize * size / 2`; tangent contact is allowed, penetration is blocked.
- Existing GM force and Ethereal wall passage remain collision exceptions; neither grants wall-penetrating sight. Wall-passage capability is separate from force and never bypasses trap/cost checks.
- Canonicalize raw waypoints with the same snapping before preview/server evaluation; preserve exact committed/trap-stop/Tiny off-grid starts and altitude-only changes. Wall penetration rejects without moving; existing range clamping/trap stops remain. Blocked continuation safely ends without rolling back a resolved event.
- New backend module dependencies join the launcher fingerprint. Stable QoL delivery remains independent.

## Review Focus

- Large/Tiny footprints at corners and exact-width doorways must agree in preview/server replay (Task 1).
- An ownership or wall change after preview must invalidate the draft and reject stale/forged requests (Tasks 2–3).
- Trap interruption/resumption must retain route cost and revalidate the remaining path (Task 3).
- Hidden motion, turn/log IDs and saved previews must obey recipient visibility (Tasks 3–4).
- Pointer cancellation and stationary clicks must not submit an unintended route (Task 4).

### Task 1: Shared indexed geometry and route evaluation

**Files:** Create `tabletop/web/spatial-geometry.mjs`, `tabletop/web/route-preview.mjs`, `tests/tabletop-spatial-geometry.test.mjs`, `tests/tabletop-route-preview.test.mjs`. Modify `tabletop/shared/route-geometry.mjs` only to share/re-export existing distance/point helpers.

**Interfaces:** `createSpatialIndex({walls,bounds,revision})`; `firstWallContact(index,{from,to,radius})`; `rayHit(index,{origin,direction,maxDistance})`; `lineOfSight(index,from,to)`; `clipPath(points,{segmentIndex,t})`; `normalizeRoute({scene,token,start,points,altitudeOnly})`; `evaluateRoute({scene,token,start,points,footprint,metric,multiplier,remaining,force,wallPassage}) -> {points,cost,stop}`. `token.size` selects the existing full/half-grid snapping policy; never derive snapping from a decorative radius. `stop` is null or `{segmentIndex,t,point,reason}`. Geometry has no DOM, storage, actor or event effects. The server derives force/wallPassage from current authority/capabilities.

- [ ] Write tests for a wall from `(20,0)` to `(20,40)`: a route `(10,10)→(30,10)` is blocked, normal LOS is false, and a route parallel at footprint-radius clearance is allowed. Cover joined corners, exact-width gaps, Tiny/Large bodies, zero-length legs and metric/unit conversion.
- [ ] Run `node --test tests/tabletop-spatial-geometry.test.mjs tests/tabletop-route-preview.test.mjs`; confirm missing APIs fail.
- [ ] Implement the indexed primitives and pure leg-by-leg evaluator, preserving current distance math. Bound indices and reject nonfinite geometry.
- [ ] Run the two files; require all cases to pass and candidate-segment counts to remain bounded under 512 walls.
- [ ] Commit this independently testable geometry unit.

### Task 2: Wall state, permissions and persistence

**Files:** Modify `tabletop/shared/state.mjs`, `tabletop/server/room-service.mjs`, `scripts/open-tabletop.ps1`; create `tests/tabletop-walls.test.mjs`; update `tests/test_tabletop_build.py` and launcher fixture expectations.

**Interfaces:** `walls.add {segments:[{a,b}]}`, `wall.update {id,a,b,expectedSpatialRevision}`, `wall.delete {id,expectedSpatialRevision}`. Server assigns IDs/group IDs. `scene.walls` and a semantic spatial revision survive read normalization; replacements/imports invalidate prior spatial keys without trusting imported revision values.

- [ ] Write real RoomService tests: player wall edits return 403 without mutation; invalid/out-of-bounds/zero-length/over-limit segments fail atomically; roundtrip preserves geometry; map replacement clears anchors; grid/scale edits retain pixel geometry and invalidate keys.
- [ ] Run `node --test tests/tabletop-walls.test.mjs`; confirm the new command cases fail.
- [ ] Add strict normalization/DM-only commands and replacement/revision rules. Add every new server dependency to the literal launcher source list; publish browser modules through the existing build path.
- [ ] Run wall, build-contract and launcher dependency tests; require current-reference bytes and source fingerprint coverage.
- [ ] Commit validated wall persistence and commands.

### Task 3: Authoritative polyline movement and continuation

**Files:** Modify `tabletop/shared/adventure.mjs`, `tabletop/shared/state.mjs`, `tabletop/web/board.mjs`; create `tests/tabletop-wall-movement.test.mjs` and extend existing route/event tests.

**Interfaces:** Extend `token.move` with bounded `points` and `expectedSpatialRevision`; legacy destination callers become one-leg routes. Extend `pendingMove` with its remaining route and `motion` with accepted route points. Server permissions precede force handling.

- [ ] Write tests proving every leg receives current fog/footprint/collision/cost/trap checks, player-forged force fails, Ethereal/DM force retain their explicit exceptions, and resumed routes stop safely after a wall edit without losing a resolved event.
- [ ] Run `node --test tests/tabletop-wall-movement.test.mjs`; confirm missing polyline/collision behavior fails.
- [ ] Replay legs through existing Adventure movement/events and retain ordered remaining segments. Animate accepted segments only; redact motion that exposes unseen areas to its recipient.
- [ ] Run movement, event and privacy tests, including a changed wall between preview and commit and a changed owner during a pending route. An entity entering sight from unseen space must not disclose its old origin, hidden waypoints or pending route through HTTP, WebSocket or saved-preview motion.
- [ ] Commit authoritative route replay.

### Task 4: GM wall tools, route drafts and normal occlusion

**Files:** Create `tabletop/web/wall-tools.mjs`, `tabletop/web/spatial-visibility.mjs`, `tabletop/web/vision-layer.mjs`; modify `tabletop/web/app.mjs`, `tabletop/web/board.mjs`, `tabletop/web/index.html`, `tabletop/shared/state.mjs`, `tabletop/shared/adventure.mjs`; create `tests/tabletop-spatial-projection.test.mjs` and `tabletop/qa/spatial-qa.cjs`.

**Interfaces:** `WallTools` owns DM line/room/polyline drafts and selected-edge edits. `createVisibilityContext({scene,index,cache})`, `canActorSeeEntity(context,actor,entity)` and `castVisibility(index,{origin,radius,bounds})` share opaque segments. `VisionLayer.update(view)` / `draw(ctx,camera)` / `destroy()` scopes cached masks and late work. State projection remains the sole entity-visibility authority.

- [ ] Write interaction tests for drag/release/Cancel, explicit route waypoints/Move, wall-mode locking, stale draft cancellation, player A/B/DM normal LOS, hidden flags, private stats, logs/turns/areas/traps/pings and read-only previews.
- [ ] Run the new projection and board cases; confirm current walls/view controls fail the requested behavior.
- [ ] Add concise controls and cached normal-vision masking. Preserve existing manual fog as an extra mask, existing ownership and stat sharing. Never update observer vision from a drag ghost.
- [ ] Run the full MJS suite, completed build, native spatial QA at desktop/390 widths and post-build Cloudflare dry run. Verify pointer/camera/HP/chat updates do not rebuild unchanged visibility.
- [ ] Commit and obtain independent whole-feature review before stable integration.
