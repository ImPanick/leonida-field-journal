# Field-study workflows

## Define a reproducible experiment

A scene protocol records exact build, platform, configuration, conditions, trigger/reset steps, expected result, notes, tags, a repeat target and a preflight checklist. Link a personal place or an external reference if useful. Save a scene as a reusable template, or start with a new template. Using a template creates an independent editable scene; deleting or editing the template does not rewrite that scene or any previous evidence.

A run freezes its own copy of the procedure and location text. Label it baseline/reference or candidate/changed setup. Change one relevant setting where possible and write down any other differences. Editing the source scene later leaves the run unchanged. The comparison ledger highlights differences, including checklist and repeat target changes.

## Record each attempt

Each trial records pass/fail/inconclusive, observations, an event label, severity, tags, optional duration and the checklist items confirmed for that attempt. An unchecked preflight item is retained as incomplete evidence; the app still permits recording the attempt rather than suppressing an inconvenient result. The optional browser stopwatch fills the duration field from browser elapsed time. It is not game telemetry. Blank and zero durations remain distinct.

Original observations are kept intact. Add dated follow-up notes for later findings. An erroneous trial can be explicitly deleted after confirmation. The notebook is an editable personal record, not a tamper-proof or independently verified evidence system.

## Review evidence

The Observations ledger filters raw trials and notes by text, result, severity, scene, build, platform, tag and UTC date range. Lists show 50 records per page. Filtered JSON includes exactly matching trials with the run/scene/place context needed to interpret them. CSV quotes every cell and neutralizes common spreadsheet formula prefixes. Original JSON text is preserved.

Comparison shows raw outcome counts and measured-duration samples. Descriptive analysis includes conclusive pass rate, median, range, interpolated 90th percentile and sample deviation. Pass rate excludes inconclusive attempts; duration summaries include every attempt with a recorded duration, whatever its outcome. These are separate run records; independence and causal attribution are not established. No significance test or uncertainty model is supplied. Matching recorded context is not proof that runtime conditions actually matched.

Measurement plots use distinct point shapes and have a measurement table. Plot/table previews show up to 200 attempts per run; exports retain complete matching data. Study overview shows outcomes by build, repeat-plan progress and owned-place discoveries. It follows the journal's build/platform/search filters; discovery totals cover visible owned places, not a game's completion percentage.

## Explore and return

Personal pins support custom categories, tags, notes and dated discovery changes. Add normalized coordinates by keyboard or click the schematic/local image. Layers have colors, display priority and visibility controls. Higher priority renders on top; the paginated list remains an alternative for overlapping pins. Up to 400 map markers are rendered at once; use filters and list pages to reach all records.

Routes keep ordered/repeated waypoints and per-stop notes. Route visit checkboxes are separate from place discovery. Manual tracks keep revision-bound points; append by clicking or coordinates, undo the last point or reverse the order. Track length is measured in normalized grid units, not real-world distance. There is no road routing, GPS or live player position.

Notebook exploration fog records areas you explicitly note in a visibility profile. Reveal-all changes background visibility only. Neither fog mode changes discoveries, observations, collectible progress or spoiler classifications. See [overlays and fog](overlays-and-fog.md).


## Experimental gameplay adapter (0.3)

| Workflow | Browser notebook | ViceHook 0.16 adapter | Evidence |
| --- | --- | --- | --- |
| Baseline/candidate procedure | Templates, frozen context, full comparisons | Import/edit context; checklist and timed attempts; latest-role comparison | Lua entry fixture + browser exchange |
| Pins/routes/discoveries | Schematic/local-image maps and explicit captured-world snapshots | Player XYZ capture, ordered stops, own waypoint, explicit discoveries | Synthetic SDK bindings; no native runtime validation |
| Tracks | Manual plotting and projected imported tracks | Twice-second maximum movement sampling, bounded points | Fixture timing/limits |
| Layers | Namespaced read-only imports, provenance/priority | World overlay namespaces, hidden external layers, local priority | Additive/idempotence/conflict fixtures |
| Fog/spoilers | Per-profile journal background reveal/preserve | Per-profile own grid reveal/preserve | Progress equivalence and persistence fixtures; no game fog override |
| Portability/recovery | Version-two JSON, migrations, recovery history | Version-one game journal; atomic scoped files/backup; explicit recovery | Synthetic failures + browser real JSON import |

The adapter's native bindings, SDK menu/HUD rendering and exact game-build/coexistence behavior require authorized runtime execution. See [controls and formats](game-adapter.md).


## Gameplay experimentation (0.4)

Frozen expect/avoid event probes, wanted-level predicates, exact event/deadline timestamps, per-repeat checklist reset, explicit manual overrides, counted trace truncation and an ephemeral SDK delivery monitor extend field QA. The browser compares probe-rule differences and retains structured evidence/settings through templates and study exports. This uses documented event/time interfaces; fixture success does not establish a native event provider or game-state assertion.


## Safety and attribution guardrails (0.5)

The modular gameplay capture/probe/marker implementation remains in source, but production game operations are blocked because the reviewed SDK has no host offline-story authorization capability. Pure preparation, manual real-time notes, profiles, additive imports/exports and the offline browser remain usable. Tests distinguish synthetic positive providers from the fail-closed production entry. Root notices, a closed recursive archive policy and negative CI fixtures preserve licensing/provenance/distribution requirements without treating tests as live compatibility proof.
