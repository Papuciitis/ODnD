# Movement previews and opaque walls

Status: approved on 2026-12-17, with individual vision and shared reported-location markers. The preceding character/reader release and stable tabletop installation are complete.

## Requested behavior

Dragging a token shows its planned route and movement cost before committing. The GM can draw immovable wall lines and room outlines. Walls block ordinary movement and normal line of sight; light uses the same opaque geometry. Smooth interaction and low server cost take priority over expensive visual fidelity.

## Proposed interaction

- Keep ordinary drag-and-release movement: show a one-leg preview, destination footprint, cost and a clear blocked/over-budget state. Release submits the valid plan; Cancel/Escape/pointer cancellation submits nothing.
- Add a Plan route action for selected tokens. Click/tap waypoints, preview the next leg, then use Move or Cancel. This provides a deliberate route around corners with bounded, predictable work.
- GM-only wall tools draw a line, rectangle room outline or polyline. Outlines are hollow. Each edge becomes a persistent segment; the GM can select, move endpoints or delete an edge to leave a doorway. Ordinary token mode leaves walls locked.
- Wall vertices snap to grid edges by default, with a precision/free placement modifier. Zero-length or out-of-map segments are rejected.
- Navigation uses the token's round footprint of `gridSize * size / 2`, consistent with the existing footprint contact convention. Tangency is allowed; crossing or penetrating a wall is blocked. Existing center-coordinate map bounds remain unchanged.
- Walls are full-height opaque boundaries in this version. Existing Ethereal wall passage and explicit GM force movement remain exceptions to collision. These do not imply wall-penetrating sight.
- Preserve existing ownership, travel modes, turn restrictions, distance metrics, movement limits, fog permissions and trap decisions. The server replays the route and rechecks resumed segments after events.
- Normalize raw waypoints into the same snapped canonical route before preview and server replay. Preserve the exact committed start, trap-stop positions, Tiny/off-grid starts and altitude-only changes. Wall penetration rejects the submitted move without moving the token; existing range clamping and trap stops remain intact. A newly blocked continuation ends safely without undoing an already resolved event.
- Wall passage is a separate server-derived capability. Ethereal does not inherit GM force's trap/cost bypasses.

## State and limits

Persist `scene.walls` as segments `{id, groupId, a:{x,y}, b:{x,y}}`; no private notes or hidden-wall content. A draw batch has at most 32 segments; a scene has at most 512. A route has at most 256 points. Coordinates must be finite and inside the current map. Existing limits remain 10,000 grid cells, 128 tokens, 70 KB commands and 32 MB compact campaign backups.

Use a spatial geometry revision independent of HP/chat revisions. A map replacement clears map-anchored walls and freestanding lights; grid/scale changes keep pixel-anchored wall positions and invalidate geometry/range caches. Backups preserve validated geometry; imports fail atomically on invalid geometry.

## Authority and privacy

The client draft predicts known geometry and movement allowance. The server recomputes against current walls, permissions, fog and traps. Wall edits invalidate an in-progress draft. A player cannot use `force`, edit another actor's token or edit walls. Normal recipient visibility is evaluated separately from private-stat access and GM-hidden flags.

Animation uses accepted route segments, rather than a straight interpolation through walls. Projected motion, pending routes, logs and related IDs must not expose unseen movement or hidden traps. Saved previews remain read-only.

## Performance

No per-pointer network calls. Coalesce drawing with the existing animation-frame scheduler and evaluate route legs when snapped targets or waypoints change. Build an indexed, immutable wall representation for a semantic geometry key, not for each room object or room revision. Reuse this index for collision and visibility. Bound all caches and clear session-specific work on room/map/actor changes.

## Approved scope

Use lightweight drag/waypoint planning. Automatic pathfinding is outside this version. Individual observers and shared party markers are specified in the companion lighting design.
