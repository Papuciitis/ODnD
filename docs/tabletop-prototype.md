# Tabletop prototype

This is an experimental, separate tabletop for ODnD. It lives on
`codex/tabletop-prototype`; nothing is merged or deployed to the main site.
The compendium remains separate. Players can optionally link saved character
sheets to their tabletop tokens.

See the [product and engineering audit](tabletop-audit-2026-12-18.md) for
workflow findings, design comparisons and a contributor's guide.

## Current prototype

- A DM creates a room, receives a private access key, and shares a player link.
- Players join with a nickname. No registration or external accounts.
- The DM uploads a map, creates and assigns tokens, tracks their creatures and
  reveals fog. Players edit the stats of their own characters and summons.
- Players preview routes and move their assigned tokens within the permitted map.
  Opaque walls block movement and ordinary sight. Hidden tokens and DM credentials
  are excluded from player updates by the server.
- Game changes save on the server; clients reconnect and request the latest state.
- Campaign JSON exports provide a backup independent of the hosting provider.
- Campaign backups support up to 32 MB of compact UTF-8 JSON, including the map.
  Changes that would exceed restore capacity are rejected before saving. Keep a
  backup before removing content to make room; exported backups are never truncated.
- Selected/hovered tokens show a combined health overlay with an AC shield and
  configurable extra bars. The larger utility panel below the map edits the same
  resources used by the linked statblock.
- Player stats are private by default. The player can share read-only access with
  the DM and revoke it; other players do not receive those stats.
- A high-contrast grid, feet/meters/squares ruler, right-click menus and shared
  circle, cone, line and square spell areas support encounter planning.
- The backend targets Cloudflare Workers with SQLite-backed Durable Objects on
  Workers Free. Dormant rooms load automatically when requested.

The event and trigger controls are described in [Tabletop events](tabletop-events.md).
Turn-based automatic effects, condition expiry, travel modes and interrupted
movement are supported. The source compendium includes main through
`bead67253af06aa7808d9e10834b7675fe49d29e` (18 December 2026), including the
current character client, draft recovery,
validated publication workflow, shared Lexend website styling and current
navigation, popup behavior, typed light/sense sources and shared character,
builder and reader improvements. This remains a separate prototype branch.

The tabletop loads the same generated rules configuration and ordered, versioned
character helpers as the full sheet. Linked-sheet conditions use the current
contextual roll flow, and resting refreshes casting resources after removing
Fatigue. Character and monster sources retain their normal browser storage.
Characters created with the full sheet's ability-score methods can be linked or
imported normally. Score-generation controls stay on the full character page.

The main screen contains create/join controls and tables remembered in this
browser. Select a table to preview its latest scene, token positions and turn,
then choose **Open table** to resume. Previews use that saved player's access
and refresh from the server each time they open. **Remove from list** forgets this browser's saved access; it does not
change the campaign. The DM's **Delete table** permanently removes the campaign
and its uploaded map from the server after confirmation. Save a campaign backup
first if you want to keep a copy. Failed server deletions keep the saved entry.

The tabletop uses the compendium's ODnD logo, embedded Lexend fonts and shared
green-and-cream theme tokens. Primary text uses 18px at 1.3 line height, with
compact secondary controls. The font license and Latvian character subset are
included. See [Typography](typography.md) for the shared contract. The
map-centered desktop layout and mobile drawers remain.

Dialogs close with their Close button, Escape or a click on the backdrop.
Clicks inside, dialog padding and selection drags keep them open. Dismissing an
unsaved form leaves the campaign unchanged.
Returning to the table list cancels pending tool openings and clears map actions;
late responses cannot change the active table.
Map gestures share the next animation frame. Separate arrow presses wait for the
previous move's server response before calculating the next position. Closed
saved-character details wait until opened before calculating their full sheet.
See [Tabletop responsiveness checks](audits/2026-12-17-tabletop-performance.md)
for the measured work and delayed-request regressions.

Full combat adjudication, a fully synchronized multi-device character library,
and public hosting at scale remain outside this prototype. Walls, lighting and
manual fog conceal the map on screen; they do not prevent a player from inspecting
the underlying map image in browser tools. Entity visibility and private creature
data are filtered separately on the server.

## Layout and isolation

The desktop layout follows [ai_tabletop_design.md](../ai_tabletop_design.md):
the left lobby slate holds **Table**, **Log**, **Notes**, **Turns** and **Events** tabs; the
right data slate holds **Token**, **Compendium** and GM **Scene** tabs; the bottom
utility panel holds health, AC, resources and ability scores. The map stays central.
Smaller screens use separate Campaign and Tools drawers for the two slates.

**Log** contains larger dice results and campaign chat. Messages use the
authenticated player's nickname. **Notes** lets the GM save private drafts,
publish handouts to the party, and revoke publication; private drafts are omitted
from player responses. Notes persist with the campaign and its backup.

The GM's **Compendium** lists creature templates and characters saved in this
browser. Drag an entry onto the map, or use **Place** at the current map center.
The resulting token links to that source. Each monster placement keeps its own
encounter HP and resource values. Players see only their controllable campaign
characters and summons. Dragging those moves the existing token.

In the GM's **Field guide**, combine **Type** with an encounter **Theme**.
Open **More filters** for family, size, challenge rating and sort order.
Search accepts several words, including family and theme names. Expand the
creature name for a quick look. **Clear** restores the whole list.

### Choosing artwork and captions

Below the illustration in the lobby, choose **Change artwork & text**. Pick
a PNG, JPEG or WebP, then adjust **Banner position** to frame the part you
want in the header. Each edge fades into the dark green. **Small heading**
and **Caption** are both optional. Leave either line blank to hide it.
You can change the text while keeping the original picture.

**Save artwork** remembers the lobby on this browser. To share a cover
with the party, open **Game settings → Change table artwork** as GM.
Choose **Use lobby artwork** or pick another image, then **Save for table**.
Players see the banner during play and the caption in Game settings. The
shared cover stays with the campaign when switching maps and is included in
its backup. **Restore original** followed by saving clears the shared cover
and lets each player use their own lobby artwork again.

The artwork is separate from the playable map. Use images everyone at the
table can see. The browser resizes them before saving. Headings, captions,
controls and token labels use the bundled Lexend font.

### Keeping several maps in one game

Open **Scene → Map & visibility → Add map**. Choose a PNG, JPEG or WebP.
The map opens for the whole table, with manual fog enabled. The arrows or
the map selector take everyone to another map without changing their links.
The GM can rename maps, replace the current image or delete inactive maps
under **Manage maps**. Replacing an image discards its drawn geometry,
free lights, areas, markers, traps and exploration. Use Add to keep them.

For a board without artwork, open **Scene → Map & visibility → Blank battlefield**.
Pick a side length in squares and click **Add battlefield**. Zoom in to see the
grid on large maps. At five feet per square a 1,000 × 1,000 board spans 5,000
feet on each side. Changing **Grid size** on an existing map resets painted fog
and everyone's explored squares on that map after confirmation.

Each map keeps its grid, visibility, explored areas per player, lights,
token positions, combat and notes. New maps start with independent copies
of current player pieces. These keep basic appearance, health and resources.
Link character sources on the new map to use private abilities and gear.
Changes to one copy do not automatically change the other maps' tokens.
The table can hold 12 maps within the shared 32 MB backup allowance.

**Save backup** exports the maps together. **Restore backup** replaces
the entire set and clears token assignments. Restored exploration belongs
to matching player IDs. Keep separate exports of private character sheets.
If the footer reads **Save unconfirmed**, choose **Refresh** to check
the current server state before repeating an action.

`tabletop/web/` contains an independent browser interface, built to
`site/tabletop/`. `tabletop/shared/` owns validation, permissions and room state.
`tabletop/server/` contains the Cloudflare adapter and a local preview server
using the same room service. No link is added to the main compendium.

The existing Pages workflow only deploys `main`. The prototype workflow validates
the branch and uploads a preview artifact, with no Pages or Cloudflare deploy step.

## Validation

Verify unauthorized moves, private data filtering, persistence, invalid imports,
and disconnect/reconnect behavior. Exercise two independent browser contexts as
DM and player, including map upload, fog, ownership, refresh and a mobile viewport.
Run the existing Python and JavaScript checks to detect regressions in the site.

## Open the local prototype

Double-click `Open-ODnD-Tabletop.cmd` **inside this prototype checkout**. The
launcher builds the site, starts the preview in the background, and opens
`http://127.0.0.1:8787/tabletop/`. It does not publish anything.

The launcher also locates the installed prototype under
`Documents/Vara-DnD/.task-tools/tabletop-prototype` when copied to Downloads.
For a custom checkout location, set `ODND_TABLETOP_PROJECT` to its folder.
`Open-ODnD-Tabletop.cmd --locate` prints the resolved startup script without
starting a server. Startup failures keep the window open and preserve the exit code.

Use a regular browser window as the DM and a private/incognito window as a player.
Create a game, choose **Invite players**, and open the invitation in the private
window. Enter a nickname to join. Both windows must be on this computer for the
local preview; online sharing needs the Cloudflare deployment below.

The DM can remove inactive guests from **At the table** to free their guest slots.
Their token positions remain on the map. Removing/reassigning a player clears
their private stats, so another player or the DM cannot inherit that character's
attributes. The returning player can relink their saved character.

Every new guest receives a sample hero token. The DM can reassign any token in
**Controlled by**, add creatures, and toggle **Hidden from players**. The DM
edits stats for unassigned tokens; players edit their assigned characters/summons.
Use the eye brushes to reveal/conceal map cells. In **Initiative**, enter a physical
dice total in **Total**, or check **Bonus** and click **Roll d20**. Linked characters
prefill their initiative bonus; the DM does not receive an unshared player bonus.
Players change their own tokens; the DM can enter totals for any participant.
**Start turns** uses the entered totals, highest first, without rolling dice.
Unrolled tokens stay last; ties keep their existing order. Editing or rerolling
a total immediately reorders the list while keeping the current creature's turn
and round. Clear a total to mark it unrolled. Values remain until edited or cleared.
The ruler supports **Feet**, **Meters** and **Squares**. The default map scale
is 5 ft per square; the DM can change it under **Map & visibility**. Meter/feet
conversions use 1 ft = 0.3048 m, rather than treating 5 ft as exactly 1.5 m.
Phones start zoomed into the party; **Fit map** shows the whole scene.

### Routes and walls

Drag a token to a destination. The highlighted tiles show where its centre will
travel, up to its remaining movement. Aim beyond a wall to preview a detour around
an end or through an opening. The token's visible body has to fit. A wall alongside
the token can touch its edge. Release to move or press **Escape** to cancel.

To guide the route, choose **Plan route** below the map or in the token's context
menu. Click waypoints, check the cost, then choose **Move** or **Cancel**. The map
keeps your waypoints and looks for a clear path between them. The search runs on
your device and has a work limit. If a complex route is blocked, try a nearer
waypoint. A route supports up to 256 points including the start and detour corners.
The server checks the path again. A trap can still stop you along the way.

The GM can press **W**, click the wall icon above the map or open **Scene → Walls**.
Choose **Line** or **Room** and drag on the map. **Path** (Polyline) adds corners with
clicks and saves them with **Finish**. Placement snaps to the grid unless you use
**Free placement (or Alt)**. Walls stay locked in ordinary selection mode.

Drag a **Room** over part of another closed rectangular room to merge their
outlines. You can extend the merged room again. Undo restores the previous
outline. A shared edge alone keeps the connection choices. Doors, trapped
walls, hidden walls and separate line partitions stay in place. Use **Cut box**
to remove a section or **Line** to divide the space again.

- **Cut door** creates an open, one-square door with a tap. Drag along a wall
  for a wider doorway. In **Select** or **Cut door**, click the door icon to
  open or close it. Green means open and amber means closed. Closing a door
  blocks ordinary movement, light and sight. The scene remembers its state.
- For an existing gap, choose **Fit door** (Place door in gap) and drag between the two
  ends. The GM alone sees the door buttons. Players see the opening or barrier.
- In **Erase**, click a door icon to remove the door and leave a gap.
- **Erase** removes the edge you click. In **Edit**, drag an endpoint to
  adjust the wall or select an edge and press **Delete** on the map.
- Middle-drag to pan while editing. **Done** or **Escape** returns to selection.

Right-click a wall to open **Edit**. **Split here** adds an endpoint.
**Hidden** suppresses the wall line on player maps while keeping collisions
and blocked sight. Players still receive the underlying collision geometry.
**Trapped** pauses an approaching piece when its base comes within a quarter
square. Resolve the event as GM. The wall applies no automatic damage.
Normal trigger rules apply, including the GM's explicit reposition override.

Use **Gap** for an opening without a door, or **Cut box** to erase parts of
several walls. A tap cuts one grid cell. Existing doors stay in place.
**Undo** and **Redo** cover up to 20 local geometry edits. With the map
focused, use Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z. Switching maps, reconnecting or
another editor changing the geometry invalidates the old undo history.

### Tracing a room from an image

1. Choose **Fill** and click a patch of floor. The browser traces the outside
   of connected pixels close to the clicked colour. No tracing data goes to
   the game server. The game receives the accepted wall segments.
2. Lower **Color tolerance** if the fill escapes into another room. Increase
   it for textured floors. **Simplify** reduces the number of corners. Check
   the preview, especially if it reaches the edge of the map. Drag corner
   handles to refine it. Use **Path** on heavily textured or open maps.
3. **Join distance** brings near-parallel edges together across the thickness
   of a printed wall. Select each shared edge in yellow. Keep the existing wall,
   open the shared stretch, insert an open door, or **Split at ends** to leave
   editable sections. Existing doors are preserved. Drawing a rectangle
   against an existing shared wall offers the same choices.
4. Choose **Apply outline** or **Discard**. The map can contain 512 edges
   including doors. A manual path supports 32 segments, a trace up to 128.

### Movement and visibility

Walls are opaque, full-height barriers in the 2D map: they block normal sight,
light and ordinary movement, including at a token's displayed elevation. A
supported wall-passage condition changes wall collision only; movement cost,
fog and triggers still apply. The GM's separate **GM reposition: ignore triggers
and movement cost** control provides an explicit movement exception; it does not
grant another player's sight.

### Individual vision and lighting

Each player sees from their own controlled, nonhidden tokens at their committed
positions. Drag previews do not scout ahead. The GM has a separate overview.
Under **Scene → Map & visibility**, **Reveal all squares** clears the manual fog
layer. Walls and lighting still determine what each player sees. A player without
a token providing sight gets an assignment hint. The GM can assign a token using
**Controlled by**.

**Remember explored terrain** starts on. A player sees the current view in
the colours of their active senses, previous terrain dimmed and unexplored areas in black. On longer
moves, the browser also samples ground along the approved path where the
token has continuous sight or carries a light it can see by. It narrows this
trail near walls and skips teleports. Only the base
map is remembered. Creatures, doors, spell areas and traps still require
current sight. Manual fog covers remembered areas too. Removing the fog
restores the player's previous exploration. Temporary whole-map reveals,
saved-table previews and the GM overview do not teach exploration.

For another device use **Game settings → Copy private player link**. Keep this
link secret. Anyone with it controls that player's tokens. Open it on a device
that can reach the same server. A new invitation creates a separate player
on a fresh device. A localhost preview is only reachable on its own computer.

The campaign stores a separate drawing of explored terrain for each player.
The browser caches up to eight maps. On new grids, each square takes one bit
of memory per player. A 1,000 × 1,000 map takes 125,000 bytes per player before
encoding. Older maps keep their original exploration resolution until the GM
resets exploration or resizes the grid. The browser batches
new progress during idle time and sends only additions when that is smaller.
The server merges these bits without broadcasting them or changing the room
revision. Allow a moment for the save before switching devices. Reopening or
reconnecting brings in progress from the other device. Live sight, tokens and
permissions are always computed separately from this drawing.

GM backups include the saved masks. Restore reuses them only for the same
player IDs still in the campaign. A new player with the same name starts
fresh. Keep backups private. If the backup predates this feature, exploration
starts empty.
The GM can pause remembering to show only current sight, then turn it back on
to resume. **Clear exploration** starts fresh for everyone on this map.
Players immediately remember their current view again if remembering is on.
Uploading a replacement map starts fresh.

For a map overview, turn on **Reveal whole map to everyone**. Everyone can see
the terrain, even without a token. Creatures, traps and private stats keep their
usual visibility rules. Walls and manual fog still restrict movement. Turn the
switch off to restore individual terrain vision and the saved fog pattern.

For a selected token whose stats you can edit, open **Token → Lights & senses**.
Eligible automatic senses apply directly; **Activate** and **Deactivate** control
manual light or sense sources. The linked character's current equipment,
quantity, attunement and selected options determine eligibility. Removing a source
or transferring ownership removes its activation. Known temporary capabilities
are available controls, not automatically cast spells. Shared player stats remain
read-only for the GM, including these source controls.

Equipping a **Torch** lights a **20 ft radius** around its carrier. Use
**Extinguish** or **Light** in the token panel. An extinguished torch stays
off through unrelated sheet updates. Unequipping removes it and equipping it
again lights it. A torch burns for ten minutes and each attack with it costs
one minute. Track fuel, attack time and inventory consumption at the table.
The display uses printed light bands and applies no roll modifier.

The GM chooses **Scene → Scene lighting → Ambient light**. Daylight gives
ordinary sight to the map edge along clear lines. Dim light darkens the scene
while low-light vision restores detail in range. Darkness requires a light or
a suitable sense. Magical darkness suppresses ordinary lights and darkvision.
Press **L** or click the sun icon above the map. Click to place a
light at the displayed radius (initially 20 ft), drag out from an empty spot to
set the radius, or drag an existing light by its pin to move it. Click a pin
to select that light's radius in **Scene lighting** and edit or delete it. The gold
outlines show where the light reaches after walls block it. **Scene lighting**
also provides exact coordinates and **Update light** and **Delete light** controls.
A scene permits 64 active lights in total, including carried lights.

Under **Token → Lights & senses → GM senses & target traits**, the GM can add
a sense and range or change how the selected creature registers. Living,
warm, scented and blood-bearing start on for ordinary creatures and off for
identified constructs and undead. The GM can override these defaults.

| Sense | What the player sees |
| --- | --- |
| Darkvision and darksight | Grey terrain in darkness, colour where lit. Darksight also works in magical darkness. |
| Truesight | Colour in range, including invisible creatures and magical darkness. |
| Blindsight and echosight | A muted teal view of terrain and creatures. Echosight requires hearing. |
| Tremorsense | Creatures in ground contact when the observer also has ground contact. No extra terrain. |
| Aura vision | A violet outline sized to the GM-marked creature. Range reaches the near edge of its base. Its centre must still pass sight and fog checks. |
| Heat, life, blood, movement and ethereal senses | An outline for warm, living, blood-bearing, marked moving or ethereal targets respectively. |
| Web sense and woodsense | Outlines when both creatures have the corresponding connected web or vegetation trait. |
| Electrolocation | Living targets when both tokens are underwater. |
| Dead-air sense and scent of weakness | Outlines for undead and wounded creatures respectively. Wounded follows current HP unless the GM overrides it. |
| Scent, metal detection and imprecise detection | A nearby cue without a location, name or count. |
| See invisibility and mist-sight | Sight of otherwise visible targets through invisibility or GM-marked mist respectively. |

These are tabletop display conventions. Opaque walls, closed doors, manual
fog and GM hiding still apply. A target outline alone never reveals terrain.
Blind Oracle replaces ordinary sight with 40 ft aura vision and 120 ft
echosight at character level 1. Each character level after the first adds
5 ft of aura vision and 20 ft of echosight, including levels in other classes.
At level 12 the ranges are 95 ft and 340 ft. Echosight requires hearing.
For an unknown or “perfect” range use **Set range**. **Clear range** returns
it to unresolved. Conditional abilities and special circumstances may need
manual activation or GM adjudication. Inventory comes from the owner's browser.

### Party markers and pings

Right-click a map point and choose **Mark for party**, select a kind and short
label, then **Save marker**. **Campaign → Table → Party markers** lists these
reported locations. Jumping to a marker moves only your camera. Select a marker
there, then use **Move selected marker here** at a new map point to update its
location. Players can edit or remove their own markers; the GM can manage any.
Label edits and deletion remain possible after the author loses sight, while a
new position must be currently visible to the acting player. Shift-click sends
a temporary quick ping under the same placement rule; the GM can report any point.

Markers and pings remain visible through a teammate's individual darkness, walls
and manual fog, including when that teammate has no observer. They share only a
reported location and label: they reveal no terrain, hidden body or private stats.
A creature marker does not track the creature when it moves. Each scene supports
64 static markers with labels up to 120 characters. Replacing the map clears its
map-anchored walls, free lights and markers.

### Personal and campaign creatures in Entity Builder

The GM can open **Field guide → Entity Builder** in a second tab. Start from a
blank creature, use **Build a copy** on a template or open a configured card
in the manual. Edit the stats, copy individual traits and actions from other
creatures and select any material options in the live preview. **Save entity**
keeps the result in a separate library in this browser.

In **Field guide → Saved entities**, drag a card onto the map or choose **Place**.
Each token gets its own combat stats and rules. Editing or deleting the library
entry leaves existing encounters alone. Treat conditional rules as GM reminders.
When a card has no usable maximum HP, enter one for the encounter.

Choose **Save to campaign** on a saved creature to keep a reusable copy on the
game server. Only the GM can open **Field guide → Campaign entities**. On a
second device, open the same game with the link from **Game → Private DM access**.
Both devices must be able to reach that server. A localhost address only works
on the host computer. Keep this link private.

Campaign entities work on every map. Choose **Place** or drag a card directly.
For edits, choose **Copy to browser**, edit the new personal copy and save it
back to the campaign. Confirm replacement for a matching name. Use **Refresh**
to pick up changes from another device. Removing a campaign template leaves
all placed tokens and personal copies intact.

The library allows 256 templates, up to 128 KiB per template and 1.5 MiB
combined, within the campaign backup limit. Backups include the campaign
library. Restoring a backup replaces the library, including clearing it for
older backups that contain no templates.

The published site and a local game have different browser storage. Use
**Export JSON** on the first site, then **Import JSON** and **Save entity**
in the builder opened from the game. An import always starts a new draft.
Personal drafts stay on that device until you explicitly save a campaign copy.

### Token resources, statblocks and privacy

Select a token to edit its HP in the larger panel below the map. In the inspector,
expand **Token settings → Optional bars**, enable either bar, choose a resource, and set its label
and values. AC can be shown as a single number; custom values can use a maximum
or a blank maximum. The two bars can track Temp HP, Arcane Health, AC, Block,
Temp Block or custom resources. The token and statblock share these values.

The main health track has a fixed width: red HP, white temporary HP, and light-blue
arcane health. Its capacity is maximum HP + current temporary HP + current arcane
health; its filled total uses current HP plus those extra pools. Unused HP remains
empty. AC appears as a shield at the left, never as a progress bar. Block and other
enabled resources stay separate. Temp/arcane health and AC are not duplicated as
additional bars when selected in the optional-bar settings. Changing the display
does not change the rules for applying damage.

Map overlays appear only when a token is selected or hovered, and only when that
viewer has permission to read its stats. The bottom utility remains available
for the selected token. Existing private/shared player-stat controls still apply.

The initial bar presets are:

| Token / linked sheet | Bar 2 | Bar 3 |
| --- | --- | --- |
| Playable character | Block | Temp HP |
| Monster, summon or NPC | Block | AC |

Linking fills the resource values from the sheet. Manually saving a different
bar configuration preserves that choice across relinking. Older untouched
default bars migrate to these presets; older customized bars stay intact.

Choose **Link character** or **Link monster** directly beneath the selected
token's heading in the right sidebar, then **Use this character/monster**.
Character links read this
browser's saved characters and use the existing character rule calculations for
HP, AC and abilities. Edits to resource values sync in both directions with an
open character-sheet tab on the same origin. The first two custom character
resources can use Custom resource 1/2. Derived HP maximum, AC and attributes
should be changed on the original sheet. A different browser/device needs its
own character import and link; a character snapshot in a room is not a complete
character-sheet backup.

If no characters appear, use **Create / open character sheet** in the picker.
Create or import a character on that page, then return to the map; the saved
character list refreshes automatically. Saves on another website or in a private
browser window need to be imported into this browser's tabletop copy first.

Character **Attacks** appear as visible sidebar cards with attack bonus, damage,
range/reach notes and Block DC when supplied by an equipped weapon. Equipped
weapon attacks and manually added sheet attacks update from the linked sheet.
These cards stay visible when **Abilities & actions** is minimized, and follow
the same private/shared access as the rest of the character.

Linked sheets also set token size automatically. Character size uses an explicit
sheet size when present, otherwise its ancestry. Monster size comes from its
statblock. Tiny tokens use half a square in each dimension (one quarter of its
area); Small and Medium use one square;
Large, Huge, Gargantuan and Colossal use two, three, four and six squares across
respectively. Colossal therefore defaults to a 6 by 6 square footprint. Small
tokens draw slightly smaller than Medium within the same square. Size is public
on the map; it does not grant access to the underlying private stats.

Tiny tokens snap to the four quarter-cell centres, so four can occupy one normal
grid square. This applies to compendium placement, dragging and player token
drops. Arrow keys move Tiny tokens half a square. Existing Tiny tokens realign
inside their current cell when loaded or linked; map and grid changes preserve
alignment. Fog still uses the normal grid, and player ownership still controls
movement. Clicks on a token take priority over nearby resource bars.

The sidebar's **Abilities & actions** panel shows searchable expandable
rules/actions and notes. Ability scores are in the bottom utility. Click its heading
to minimize it without losing the selected token or hiding the map. **Open
character sheet** opens the exact linked character on the full sheet page.
**Edit statblock** opens the larger editor. Token appearance, ownership, resource
configuration and sharing are under the separate **Token settings** disclosure.

Monster links read the compendium and browser monster edits. HP, AC, abilities
and actions populate an encounter statblock. Resource damage remains specific to
each token; it does not damage every creature using that monster template.
HP accepts printed totals before or after dice, such as `13 (2d8+4)` and
`2d8+4(13)`. Dice-only HP uses its average, rounded down; `2d6` becomes 7 HP.
Printed totals take precedence and source rules are not rewritten. If HP depends
on a controller or another unresolved value, placement asks for encounter HP.

The GM can edit monster maximum HP, scores, resource maxima, notes and rules in
**Edit statblock**. Those choices persist with that token, including across reloads
and campaign backups. Unmodified fields still update from the template; encounter
overrides and current damage are preserved. Other instances and the compendium
template stay unchanged. Linked player-character attributes stay on the full sheet.

Temporary HP and Arcane Health with an initial maximum of zero automatically
establish capacity when a positive amount is entered. A deliberately configured
nonzero capacity still applies; increase that maximum when needed.

Right-click a GM-controlled token and choose **Apply damage** (also available in
the bottom **Actions** menu). Enter damage remaining after Block, resistance and
other reductions. The preview shows **Arcane Health, then Temp HP, then HP**;
applying damage spends those pools in that order and clamps HP at zero. AC and
Block are not spent automatically. The pool breakdown is private to the GM.
Player-controlled tokens retain manual owner editing and read-only DM sharing.

Only the token's owning player can enable **Share this character / summon with
the DM**. Shared stats are read-only for the DM. Private HP, resources, abilities,
notes and rules are stripped out of DM/other-player responses and DM campaign
exports by the server. Revoking sharing removes those fields from subsequent
updates. These are application access controls, not encryption against the
operator of the server.

Right-click a token or its bars to inspect it, adjust your HP, configure bars,
center the map or begin a measurement. DM menus also control visibility.
The GM can remove a selected token using **Remove token** near the top of the
Token tab, **Remove token** in its right-click menu, or **Delete** while the map
has keyboard focus. Removal asks for confirmation and keeps the source sheet or
compendium entry intact.
Right-clicking empty map space offers placement, measurement and fog actions.
Touch users can hold the map or use the token's **Actions** button.

### Spell area rulers

Press **A** or choose the spell-area tool beside the ruler. Choose **Circle**,
**Cone**, **Line** or **Square**, a size and units. Circles use radius, squares
use side length, cones use length plus angle, and lines use length plus width.
Drag on the map to set the origin and direction. The translucent preview is local
until **Place for table** saves it for everyone. These tools illustrate geometry;
they do not roll damage, choose targets or adjudicate cover.

Placed areas appear under **Spell areas** in the inspector. Players remove their
own areas; the DM can remove any area. Fog hides areas whose origins are concealed
from other players. Each scene permits 32 areas; changing the map clears them.
Right-click inside a placed area and choose **Remove spell area**. Overlapping
areas are listed separately by their shape/dimensions. Players get removal
actions for their own areas, and DMs can remove any visible area. Right-click
inside a local preview and choose **Clear spell preview** to dismiss it.

Local saves live in `.tabletop-data/`, outside Git. Keep the private DM link from
**Game → Private DM access** to recover control on another browser/device. Player
invitations never contain that key. Campaign backups contain map pixels, tokens,
campaign entities, DM-accessible stats and revealed areas, without authentication credentials.
Unshared player stats are omitted; keep personal character-sheet backups.
Restoring a backup clears token ownership and sharing so the DM can assign the
current players. Tokens whose stats were private restore with placeholder HP.

The launcher needs Python 3.12+ with `requirements.txt` and Node 22+. On this
machine it can reuse the existing project's Python environment and installed
preview runtime. For an ordinary clone, install the requirements and run:

```sh
python -m pip install -r requirements.txt
python -m odnd.build
cd tabletop
npm install
npm start
```

To stop a launcher-started local preview, inspect `.tabletop-data/preview.pid`
and stop that specific process. Local games are retained after the process stops.
Reopening the launcher detects backend source changes and restarts the tracked
preview process when needed. It finds the live port owner and verifies the exact
prototype script before stopping it; a stale PID file does not block recovery.
A normal browser refresh loads updated map tools.

## Separate online preview on Cloudflare Free

Only the project owner needs a Cloudflare account. DMs and players use room links
and guest identities. This is independent of the live GitHub Pages deployment.
`tabletop/wrangler.jsonc` defines the separate `vara-tabletop-prototype` Worker,
the SQLite-backed room storage, and static assets from the built `site/` directory.
It has no production domain routes, paid storage bindings, or R2 requirement.

After building from the prototype branch, the owner can run:

```sh
cd tabletop
npm install
npx wrangler login
npm run check:cloudflare
npm run deploy:prototype
```

Choose the Workers **Free** plan. Then open the resulting Worker's address with
`/tabletop/` appended. The page discovers its own API automatically, so no API key
or account token belongs in `web/config.js`. Assets use the static-asset service;
game state uses SQLite-backed Durable Objects. Changing source and redeploying the
same Worker preserves those room stores. Dormant rooms read their saved state on
the next request; no owner-operated resume action is part of this application.

If the interface is later hosted separately, set the public HTTPS backend address
in `tabletop/web/config.js` and add the interface's exact origin to
`ALLOWED_ORIGINS`. Guest invitations also carry the public server address. Private
keys travel in an Authorization header or the initial WebSocket authentication
message, and private recovery links keep the key in the URL fragment.

Free-tier quotas still apply. The prototype caps new games at 40/day for the whole
installation, 12 guest players/game, 32 authenticated socket connections/game,
4 sockets awaiting authentication/game, 128 tokens/scene,
and 1,048,576 squares per scene. On grids above 10,000 squares, manual fog
stores one default and blocks of exceptions. Revealing or concealing the
entire grid resets the default and clears the exceptions. Uploaded maps are compressed in the browser to at most 2,048
pixels on their longest side, with a maximum encoded payload of 1.5 MB. Replacing
maps removes the old asset. There is no periodic keep-alive job.

On connection or a map switch, the server sends the recipient's full permitted
view. Clients that request incremental updates then receive changes relative
to their last revision. The server compares filtered views separately for each
recipient. A command returns a short acknowledgement while the socket delivers
the visible changes. On a revision gap or conflict the client requests its own
current view without repeating the action. Socket baselines live in memory.
After a server wakes up it sends fresh views.

A new socket must complete its initial `hello` authentication within 10 seconds
of acceptance. Pings do not restart that deadline. Only one authentication attempt
can run on a socket, and validation finishing after closure or expiry cannot join
the game. The authenticated limit is checked again after asynchronous validation.
Connections completing a close handshake still occupy their pool until disconnected.

The local server clears its unreferenced deadline timer on authentication, close
and shutdown. Cloudflare stores the fixed deadline in the hibernating socket
attachment and uses a Durable Object alarm for the earliest pending deadline.
Alarm updates are ordered across overlapping upgrades and authentication; expired
closing sockets do not repeatedly schedule an alarm. Existing authenticated
players remain connected when pending sockets expire. Deleting a table marks its
sockets closed and cancels pending authentication alarms after any older queued
alarm writes finish.

Cloudflare references: [Durable Object pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/),
[hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/),
[static-asset configuration](https://developers.cloudflare.com/workers/static-assets/binding/),
and [asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).
The connection deadline uses the documented [hibernating socket state](https://developers.cloudflare.com/durable-objects/api/state/)
and [Durable Object alarms](https://developers.cloudflare.com/durable-objects/api/alarms/).

## Checks and current limits

Affected tokens show a colored, segmented ring and small condition markers directly
underneath them. Markers show stack counts; hover for a full name and click to
select the token and expand its condition information. They stay visible when
the token is unselected, including for private player sheets. At small scales a
**+N** marker opens any effects that do not fit. Resource bars sit below the markers.

Right-click a token and choose **Conditions**, or expand its bottom Conditions row.
The GM can add, remove or set stacks of any published condition, even on a private
player character. Conditions and their counts are public; HP and other private
attributes stay protected. Click a badge to read its source rules. Badges wrap
without overlapping, and repeated applications share one badge with a count.

**Custom effect** provides a name, count, notes and an explicit **Movement becomes
0** option. Custom names have no inferred mechanics. Conditions synchronize with
linked characters in this browser and update their effective speed and supported
sheet-roll restrictions. Version checks prevent stale sheet updates from removing
newer table effects. Monster conditions remain encounter data rather than edits
to the compendium template.

Players cannot move a zero-speed token with dragging, arrow keys or compendium
placement; the server also rejects such moves. The GM can reposition it for forced
movement or a rules exception. Reduced-speed conditions do not enforce a per-turn
movement budget. Hobbled still allows its printed standard-action movement, while
Frostbite does not independently reduce speed.

The main character sheet handles supported condition advantage/disadvantage,
penalty dice, automatic save failures, casting restrictions, healing and damage
adjustments. The tabletop supports an explicit subset of printed turn-based
condition rules, configured turn durations and explicit event triggers; see
[Tabletop events](tabletop-events.md). Pending saves and ambiguous source cases
require a player or GM decision. Free-form tabletop dice, real-world timed checks
and unrepresented contextual rules remain manual. Source text and reminders are available in the
condition controls. Only explicitly stacked rules multiply; repeated Hobbled or
Chilled does not repeatedly reduce speed. Fatigue follows the current eight-level
track, including the printed penalty dice at levels 6 and 7.

Collapse the campaign or reference panel using the chevron in its heading; use
the labelled edge rail to reopen it. The utility heading has its own collapse
button. The reference panel's left border can be dragged wider or narrower;
arrow keys resize it, and double-click resets its width. These choices are saved
in this browser. Narrow screens keep their existing drawers, and opening a token
condition marker restores the utility details even if they were collapsed.

Build the site, then run the existing Python and JavaScript suites and:

```sh
node --test tests/tabletop-*.test.mjs
npm --prefix tabletop run test:browser
```

Browser QA uses separate DM/player contexts and the actual room service through
intercepted routes or a disposable local HTTP/WebSocket server. It checks guest joining, ownership, fog filtering,
private stats, read-only sharing/revocation, optional bars, character resource
updates in both directions, monster links, right-click menus, ruler units, all
four shared spell shapes, dice, map upload, backups, restore, refresh, reconnect
and mobile width. The spatial script adds native route/wall controls, carried
and free lights, source/range changes, individual vision, static party reports,
read-only previews and 390px layouts. Run it only after the completed integrated
site build; preparing the script alone is not native acceptance.
It records screenshots and an explicit result for native browser downloads under
`.qa/`. On Windows application sandboxes, loopback sockets and browser download
writes can be blocked; those limitations are recorded rather than reported as
passing network/download tests. The CI workflow additionally installs Wrangler
and checks a Cloudflare dry-run bundle without deploying it.

Cloudflare account login, a real deployment, and physical-device/remote
multi-device checks remain necessary before treating this as ready for a scheduled
game. Online service load and unsupported rule prose remain validation boundaries;
local checks do not establish a universal frame-rate or hosting guarantee. The
prototype has one scene per room. Guest access is tied to the browser; the DM can
reassign tokens if a player changes devices. The sample watchtower is an original
SVG demonstration map, not rules data or a map imported from a commercial source.
