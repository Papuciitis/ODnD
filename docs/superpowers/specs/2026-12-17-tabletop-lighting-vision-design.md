# Lightweight lighting and vision

Status: approved on 2026-12-17, with individual vision and shared reported-location markers.

## Requested behavior

Torches illuminate their area. Players use their character inventory; the GM can use inventory sources or place free scene lights. Current sight abilities supply their actual ranges. Walls block normal view and light. The design prioritizes smooth interaction and a lightweight future server.

## Approved behavior

- Each player sees from their own controlled, nonhidden tokens. The GM retains full overview. Existing saved-table previews keep their actual permissions. A player can share a reported-location marker without sharing vision.
- A player lights/extinguishes an equipped inventory torch carried by an owned token. It follows committed token positions. Lighting does not consume an item; fuel/time and attack-duration reductions remain explicit until an exploration clock or source-linked attack system exists. GM lights can also be freestanding.
- Torch uses its authored **20-foot illuminated radius**. Its text does not define a bright/dim split; retain that distinction as unspecified. Sources that explicitly define bands retain them. A custom GM light has an explicit editable range.
- Scene ambient light has daylight/darkness controls. Default daylight preserves existing scenes. Manual fog remains an additional GM concealment mask; Reveal all is available when the GM wants walls and lighting to determine visibility alone.
- Normal view, finite vision ranges and illumination are clipped by opaque walls. GM-hidden tokens remain hidden regardless of senses. Unknown or unspecified sight ranges require a GM/table entry; do not assume that “perfect” means unlimited distance.
- Automatic grants come from active, selected source declarations. Temporary spells and transformations require explicit activation. Merely knowing a spell or reading an unselected option never grants sight.
- Finite grants of the same sense use the maximum range. Explicit extensions add once per source. A printed “gain or extend” record supplies its own fallback; an extension alone does not invent a base range. Nonvisual aura/detection senses retain their constraints and must not automatically reveal full terrain.

## Typed source projection

Add a narrow `automation.vision` channel beside existing conditional/context records. Records identify their source/local key, sense or light, explicit range/operation, activation and constraints. Extend current selection/attunement/positive-quantity/equipped source gates; do not parse whole feature prose to activate every listed benefit.

`CharacterVision.derive(character, derived, catalog, metadata={})` returns `{automaticSenses, activatableSenses, lightSources, unresolved}`. Each light capability has an explicit `sourceType` (`inventory`, `spell`, `feature` or `condition`) and activation; only inventory sources carry inventory bindings. This keeps temporary spell lights separate from inventory without mixing lights into sense arrays. Source-local declarations preserve printed prose and numbers. Inventory remains browser-local, as current HP/gear sources do; the server can enforce token ownership and bounded claimed capabilities, not independently audit that private inventory.

The tabletop stores only a bounded capability profile and explicit active source IDs. Public light DTOs exclude private inventory references and source details. Removing/reassigning a source or losing access invalidates its active effect. Existing private-stat and read-only DM-sharing rules stay independent of lighting.

A GM-hidden carrier never contributes a public light proxy. Other carried-light origins are disclosed only when the recipient can see the emitter point or owns the carrier. Otherwise their lighting contribution may be conservatively omitted for that recipient; this avoids disclosing a concealed entity's coordinates and avoids costly server-side clipping of hidden emitters. Freestanding GM lights are public map geometry, separate from private entity bindings.

## Shared reports without shared vision

A player can ping or mark a point currently visible to them, including the location of a visible creature, trap or other point of interest. The GM can mark any map point. Teammates see the marker and its short label above their own darkness, wall and manual-fog masks. The marker does not reveal terrain, grant sight or expose the underlying entity, statistics or private source data.

Persistent tags record a static last-known position until their author updates or clears them. They never track a creature after it leaves sight. Persist no target entity reference: store only server-assigned author identity, position, a kind (`interest`, `creature`, `trap`, `danger`) and a label of at most 120 characters. A scene has at most 64 tags. Existing quick pings remain ephemeral and use the same shared-awareness policy. Authors can change or remove their own tags; the GM can manage any. Moving a tag requires a newly visible destination; label edits and removal do not require continuing sight.

Provide an accessible party-marker list and a Mark for party action. Jumping to a marker moves the camera only. Marker hit targets must not steal token dragging. Clear map-anchored markers on map replacement and validate them in backups. Marker/ping changes must not invalidate geometry or lighting masks.

## Rendering and server work

- The server performs indexed, bounded point/entity visibility checks. It does not render shadow images or rasterize the map for every viewer. It freshly filters tokens, combat, logs, events, areas and traps through actor visibility and existing permissions. Explicit party tags/pings use the separately authorized shared-report policy above.
- The client builds a cached low-resolution world-space mask, capped at 512 pixels on its longest side. It reuses that texture during pan, zoom and ordinary redraws. Static wall geometry, light fields and observer masks have separate semantic keys.
- Drag ghosts update path previews only. Visibility uses committed positions, so moving a pointer does not trigger lighting work or reveal scenery before a move is committed.
- Work is coalesced to the latest relevant state. A worker/offscreen path may be used, with a bounded fallback. Late results must match room, server, map, actor and generation before painting.
- Geometry/LOS cache payloads are bounded to 8 MB per service with an explicit entry limit; aggregate masks and cached polygons are bounded to 16 MB per browser board. This is a total budget, not one full texture per light. Eviction changes performance, never permissions. At most 64 active lights are accepted per scene.
- Client visibility casting uses an indexed endpoint sweep bounded to 4,096 rays per origin, including boundary/corner rays. Server entity checks share memoized exact point LOS and illumination answers across recipients. No per-pixel LOS or unbounded sampling loop is permitted. Stress receipts include 512 walls, 64 lights, 128 tokens and 12 players.
- HP, chat, fuel text and unrelated notes do not rebuild geometry or visual masks. Wall, committed observer/source position, sense, fog, activation and range changes invalidate the relevant keys.
- Ambient daylight/darkness also invalidates illumination and viewer masks. Entity checks and each client's mask consume the exact same recipient-permitted emitter set. Cache reusable per-light LOS freely, but a final illumination answer must include that emitter set and ambient mode in its key; an emitter disclosed to A must not illuminate B through a shared cached answer when it was omitted from B's DTO.

Cached drawing follows [MDN's canvas optimization guidance](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas). A smaller light bitmap is an established option in [Red Blob Games' visibility discussion](https://www.redblobgames.com/articles/visibility/). [OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas) can move rendering work away from the main thread; it is an optional implementation tool, not a required new dependency.

## Boundaries

The current map asset is delivered whole to authenticated actors; the visual mask does not claim secure image cropping. Server filtering still protects hidden entities and private data. No comparison to another product's performance is claimed. Exploration memory, inventory consumption, spell-resource payment, automatic fuel clocks and unrestricted sense interpretation are separate rules/features.

## Acceptance

Walls occlude normal view and light; range/activation changes update visibility; manual concealment and GM-hidden flags remain effective. A seer's party marker appears for teammates without revealing its target or tracking later movement. Owned inventory and GM light controls have correct permissions. Unchanged camera/pointer/HP/chat/marker updates produce zero mask/geometry rebuilds. Changed keys produce one coalesced rebuild, stale work is discarded and cache limits hold. Native and controlled load receipts report this implementation and machine, without a universal frame-rate guarantee.
