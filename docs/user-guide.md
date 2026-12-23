# Configure and use the notebook

## Journal and templates

Create a scene with a title, exact build/platform labels, configuration, conditions, trigger/reset steps and expected result. Add notes, tags, a repeat target and one preflight step per line. A place link is optional. **Save template** stores a reusable copy; **Protocol templates → Use template** creates an independent scene that can be adjusted before saving.

Start a baseline/reference run, then a candidate/changed-setup run. Each copies the protocol and freezes its own context, checklist and target. Later scene/template/place edits do not rewrite that evidence. Build names and all results are manual labels, never runtime verification.

Record a separate trial for each repeat. Choose outcome/severity, describe the event and observation, add tags if useful, and confirm the preflight steps actually completed. Unconfirmed steps are retained as incomplete evidence. Duration is optional seconds; blank is unmeasured and zero is measured zero. The browser stopwatch is an optional elapsed-time aid. It does not observe the game.

Expand a run for raw observations and frozen context. Add follow-up notes without replacing the original observation. Deleting an erroneous trial requires confirmation. Deleting a scene deletes its runs/trials; a template deletion preserves all copied scenes. Keep backups before removing evidence.

## Observation filters and analysis

The Observations page filters trial text/event/follow-ups, outcome, severity, scene, build, platform, tag and UTC dates. There are 50 rows per page. Export view JSON includes matching trials and required context; **Export filtered CSV** uses the same filters. Clear filters to restore the complete visible ledger.

Compare two runs to inspect context differences, repeat counts, conclusive pass rates and measured-duration distributions. Inconclusive attempts remain visible and are excluded from the pass-rate denominator. Duration summaries use measured attempts, including measured failures/inconclusive attempts. The plot and measurement table are bounded previews; exports retain all matching records. Summaries do not imply causal or statistical significance. See the [feature guide](features.md).

Study overview displays outcomes by build, repeat-plan progress and owned-place discoveries. Journal search/build/platform filters also scope its experiment summary; discovery counts include visible owned places across maps.

## Places, layers and maps

Use **Add place** or click the map. Coordinate inputs provide a complete keyboard alternative. X increases rightward and Y downward, from 0 to 1000 independently on each axis. These are image/notebook positions, not native game coordinates. Enter a suggested or custom category, choose an owned layer, and add notes/tags. Search includes title, category, notes and tags. Pin lists have 50 places per page and the map shows at most 400 markers at a time.

A discovery checkbox adds a dated history entry. Resetting it records another entry rather than erasing history. External overlay references are read-only; view their source details or make an owned study copy to track personal progress. The original remains intact, with provenance retained in the copy's JSON metadata.

Open **Overlay layers** for visibility toggles and settings. Higher priority draws on top; the list is available when pins overlap. Owned layers can be named/colored/classified as spoilers. External layer settings adjust local color, priority and visibility while source records stay read-only. **Import neutral overlay** accepts only the documented namespaced format and requires target-frame confirmation. See [overlays and fog](overlays-and-fog.md).

**Data & setup → Add local map image** accepts PNG/JPEG/WebP up to 2 MB. Name the new revision. Existing pins/routes/tracks stay on their original map, with no automatic conversion. Switch active map to return to them. Missing image bytes can be restored by merging a matching full backup. The app never uploads images or fetches proprietary maps.

## Notebook fog and profiles

The map's background visibility starts at **Preserve exploration fog**. **Note explored areas** adds a cell by click or normalized coordinates. **Reveal entire background** removes the notebook shade; switching back restores the same noted areas. No toggle marks pins discovered, changes collectibles or affects spoilers.

Profiles store only their fog mode and per-map noted areas. Create one in **Data & setup → Visibility profile**, then select it above a map. Observations and discovery progress remain the same when switching profiles. Full backup/import preserves profiles; filtered evidence packets intentionally omit unrelated exploration history. No control removes in-game fog.

## Routes and tracks

A route belongs to one map revision. Add ordered/repeated places, move them up/down, and save per-stop notes by leaving the field. **Visited on this route** records circuit progress independently of place discovery and fog history. Removing a waypoint preserves its place.

Switch to **Manual tracks** to create a named path. Append points by map click or X/Y form, undo the last point, or reverse the order. Points remain tied to the chosen map revision and owned layer. Lines represent manual order only; normalized grid length is not distance, travel time, roads or live navigation.

## Spoilers and exports

Spoilers begin hidden. Classify scenes, places, routes and layers that contain them. Hidden places/layers hide linked scene/run references; a route containing a hidden spoiler waypoint is hidden in full. Runs retain their own copied spoiler classification. Hiding a layer is a display choice; marking it as a spoiler is a distinct filtering rule.

Show spoilers deliberately when needed. Filtered exports follow the view's current spoiler setting and omit local image bytes. Full backups deliberately contain all hidden records and images by default. Image pixels and free-form metadata cannot be automatically classified; review any file before sharing.

## Persistence and recovery

Saved settings include spoiler visibility, layer display preferences and all visibility profiles. Search, page, selected run and current map-marking modes are session-only UI choices. The active map/profile and notebook data are stored locally for this browser profile and exact host/port.

Download full JSON backups regularly. Imports show a preview and offer additive merge or separately confirmed replacement. Conflicting records refuse the entire merge. Recovery history contains up to five preceding snapshots and, after an upgrade, the original version-one snapshot. Restoring is explicit and atomic. **Stored recovery bundle** downloads raw diagnostic snapshots, including private/hidden records, and is not a normal import file.

Tab/Shift+Tab navigate actions, Enter/Space activate them, and Escape closes dialogs. Coordinate inputs and route buttons work without a pointer. The skip link reaches the notebook. The map marker list is the keyboard alternative to overlapping spatial pins. There are no global single-letter shortcuts; reduced-motion preferences are respected.


## Gameplay field-study exchange

The optional [ViceHook adapter](game-adapter.md) records timed attempts and world positions in an offline session. In **Data & setup**, export a visible scene as `study.json`; import that procedure from the mod's **Study setup**. Bring its `export-session.json` back through **Import JSON**, then merge the new read-only snapshot and compare its runs. Game and real clock labels remain in notes/tags. The import creates its own abstract captured-world grid; it never relocates your existing map pins. Exported captured-world pins retain XYZ and can form a namespaced world overlay. Schematic pins have no inferred game coordinates. Keep source exports as complete evidence and back up before updating/removing the mod.


Captured event probes show their frozen rule in **Compare runs → Context ledger → SDK event probe**. Observations retain match/deadline/manual-override reasons and counted trace truncation. Saving an imported scene as a template and exporting it as a version-two study retains its rule. Configure/arm probes in the game adapter; browser manual trials do not automatically observe SDK events. The delivery monitor and probe outcomes concern received SDK events, with no proof of native origin.
