# Tabletop responsiveness and flow checks

This pass starts from tabletop `ab59dba`. It profiles the tabletop interface itself,
using disposable rooms and browser contexts. Authored rules, numeric values,
permissions and the desktop slate layout remain the reference behavior.

## Measured work

Operation counts provide the regression contract. Native timings are supporting
evidence from this machine under concurrent development load, not a general
latency guarantee.

| Interaction | Baseline | Repair and focused evidence |
| --- | --- | --- |
| Open the saved-character compendium with 40 saved characters | 80 reconciliations and 40 derivations, although all result cards are closed | No character calculation until a result is opened; that result reconciles and derives once |
| Type 16 search characters in that list | 1,060 reconciliations and 530 derivations | Zero full character calculations for the collapsed results |
| Refresh utilities 20 times in a 100-token scene | 2,060 reads/parses of the links map | 80 reads; synchronous token scans share one freshly read map |
| Update HP without changing rule text | Four rule-list rebuilds in five refreshes | No rule-list rebuilds; stats still update and content/permission changes invalidate their own sections |
| Deliver 120 map input events in one browser task | 120 synchronous paints per hover/pan/zoom/drag/fog burst | Paints are coalesced to the next animation frame; explicit state/gesture completion still flushes |
| Repeat a fog brush over the same cell | 120 identical paints | No redraw for an unchanged stroke |
| Hit-test blank space 1,000 times with 96 tokens | 96,000 condition-layout slices | Only visible health bars need their condition offset; 1,000 slices in the selected-token case |
| Apply a 96-token scene update | 4,656 old-token ID reads | A per-update lookup needs 96 reads |

Compendium details are local to the rendered card. Link-map snapshots last only
for their synchronous scan. Quick-sheet sections key their actual content and
visibility. These changes do not introduce a global cache for mutable characters.

## Controlled flow cases

Deferred real requests and socket events exercise these cases:

- Place-token double clicks while the first submission is pending.
- Create/Join responses arriving after the user chose another table or server.
- An old command keeping a replacement table's save indicator busy.
- Map decoding/upload completion after leaving its initiating table.
- Replacement-map fetches and abandoned image callbacks, including failed-load
  retry when the next server snapshot has no other changes.
- Backup-file reads completing after leaving their initiating table.
- Repeated state acknowledgements and presence messages.
- An obsolete socket opening after its replacement connection exists.
- Pending chat/note requests blocking a replacement session or unlocking a newer
  submission when their old response arrives. Explicit reconnects retain drafts
  while releasing obsolete requests; automatic retries retain valid requests.
- Distinct arrow presses while a move acknowledgement is delayed, with later
  movement still checked against the authoritative current scene, including
  blur/refocus before the first acknowledgement.

The reference-panel regressions fail on the baseline and pass after the repairs.
The canvas regressions also check frame scheduling, explicit flushes and teardown,
while retaining fog, Tiny-token geometry and condition-marker hit behavior.
Combined source, browser and release checks are recorded after the final build.
