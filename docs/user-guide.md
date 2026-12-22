# Using your field journal

## Scenes, runs and trials

A **scene** is a repeatable protocol. Give it a specific title and build/platform label. Record your configuration or mod set, conditions, trigger/reset steps and expected result. Exact build names are user-entered labels; the app never inspects a running game. A place link is optional.

Use **Start a run** to copy that protocol into a baseline/reference or candidate/changed-setup run. Adjust the copied context to describe the actual setup, then save it. Context is frozen for that run. Later edits to the scene, or its place, do not rewrite older run records.

Use **Record trial** once per attempt. Enter an observation and choose pass, fail or inconclusive. If you measured a duration, enter seconds. Blank is unmeasured; zero is a recorded zero. Counts include inconclusive trials, while mean duration uses only measured trials and shows their count. Expand **Frozen context & observations** for the full record. You may delete an erroneous trial after confirmation.

Deleting a scene also deletes its runs/trials after confirmation. Deleting a place unlinks current scene protocols and removes route waypoints, while old run location snapshots remain. Download backups before deleting evidence.

## Search and compare

Journal search includes protocol fields, run labels/context and trial observations. Build/platform filters include matching frozen runs even when the scene was later edited. Only matching runs are included in a journal view export.

In **Compare runs**, choose reference and changed-setup records. The ledger highlights differences in protocol, location, build, platform, configuration, conditions, trigger and expected behavior. Different scenes are also flagged. Compare raw observations as well as counts. The app does not infer causation, significance, verified runtime conditions or native support from the results.

Comparison view export contains just the selected visible runs and their scene/place references. Scene protocols in the packet reflect their current text; each run preserves its own frozen text.

## Places and maps

Use **Add place**, or click the map/grid. Coordinate fields provide a full keyboard alternative. X increases rightward and Y downward, each from 0 to 1000. These normalized image positions are not game coordinates. Categories are Test site, Vantage point, Landmark, Collectible and Other. Notes are searchable.

Mark a place **Discovered** to record a dated change. Unchecking resets progress and adds a log entry; it does not erase history. Search/category/progress filters apply to the current map revision. The discovered count is for the filtered visible places, not a game's total completion.

In **Data & setup**, add a local PNG, JPEG or WebP (up to 2 MB, at most 20,000 pixels on each axis). Name its map revision. The image stays in this browser; the app never uploads it. A new image always creates a new revision, with its own pins and coordinate frame. Switch the active revision to return to old pins. No alignment, map calibration or automatic coordinate conversion is assumed between revisions.

## Routes

Create a route for one map revision. Add waypoints, including repeated stops for a circuit. Move steps up/down with buttons, add per-step notes, and remove steps as needed. Waypoint notes save when focus leaves the field. Straight dashed lines indicate ordering only; the app has no road graph, distance calculation, travel time or live navigation. A route view export contains the selected route and all its visible places.

## Spoilers

Spoilers start hidden. Mark scenes, places or routes that contain them. Hidden places also hide linked scenes and entire routes containing those waypoints. Adding a spoiler waypoint carries the spoiler flag into the route; edit the route deliberately to clear that flag. Hidden scene/run records do not appear in comparison selectors, build options or view exports. A run copies its scene/place spoiler classification at creation, so unlinking it later does not expose that snapshot automatically.

**Show spoilers** is stored in the local notebook. With it enabled, view exports can include the visible spoilers. Imported and filtered packets open with spoilers hidden. A **full backup deliberately includes all hidden records**. Review a file before sharing; notes and image pixels may contain sensitive information that cannot be classified automatically.

## Backup and preferences

The only persistent display preference is spoiler visibility; view/search selections are session-only. Use **Export view** for a focused packet, and **Data & setup → Download full backup** for a complete portable notebook. Full backups include map images by default; uncheck the option to omit them. View exports always omit images. Import previews counts and offers new-record merge or an explicitly confirmed replacement. See [data and recovery](data-format.md).

Use Tab/Shift+Tab for navigation, Enter/Space for buttons, Escape to close dialogs and the skip link to reach the notebook. There are no global single-letter shortcuts. The layout supports narrow screens, visible focus and reduced-motion preferences.
