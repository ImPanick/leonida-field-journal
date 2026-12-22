import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import {
  blankNotebook,
  syntheticNotebook,
  validateNotebook,
  migrateNotebook,
  parsePacket,
  exportPacket,
  mergeNotebooks,
  filteredObservations,
  filteredPins,
  filteredScenes,
  DEFAULT_LAYER,
  activeProfile,
  fogCells,
  noteExploredArea,
  importOverlay,
  exportOverlay,
  isReadOnlyPin,
  trackVisible,
  validateExtensions,
  deletePin,
  compareSessions,
} from "../src/model.js";
import {
  durationStats,
  trialStats,
  csvCell,
  observationsCSV,
  gridTrackLength,
} from "../src/analysis.js";
import {
  runtimeCapabilities,
  requestNativeFogOverride,
} from "../src/capabilities.js";
const legacy = () =>
  JSON.parse(
    readFileSync(new URL("./fixtures/v1-notebook.json", import.meta.url)),
  );
const overlay = (namespace = "community-a") => ({
  format: "leonida-overlay",
  schemaVersion: 1,
  coordinateSystem: "normalized-1000",
  namespace,
  source: {
    name: "Synthetic source only",
    url: "https://example.invalid/fixture",
    license: "Invented test data, MIT",
    revision: "fixture-1",
  },
  layers: [
    {
      id: "sites",
      name: "Synthetic foreign sites",
      color: "#4b648c",
      priority: 30,
      spoiler: false,
      pins: [
        {
          id: "site-1",
          title: "Foreign reference",
          category: "Observation marker",
          x: 100,
          y: 200,
          notes: "Synthetic, not a real mod dataset.",
          spoiler: false,
          tags: ["qa"],
        },
      ],
    },
  ],
});

test("v1 migration is pure, deterministic and preserves all legacy observations", () => {
  const input = legacy(),
    copy = structuredClone(input),
    a = parsePacket(JSON.stringify(input)),
    b = parsePacket(JSON.stringify(input));
  assert.deepEqual(input, copy);
  assert.deepEqual(a, b);
  assert.equal(a.schemaVersion, 2);
  assert.equal(a.pins[0].id, input.notebook.pins[0].id);
  assert.equal(
    a.sessions[0].trials[0].observations,
    input.notebook.sessions[0].trials[0].observations,
  );
  assert.deepEqual(a.sessions[0].checklist, []);
  assert.equal(activeProfile(a).fogMode, "preserve");
  assert.equal(a.layers[0].namespace, "local");
  assert.deepEqual(
    parsePacket(JSON.stringify(exportPacket(a, { full: true, images: true }))),
    a,
  );
});
test("migration refuses invalid legacy references, version mismatch and future schemas", () => {
  const p = legacy();
  p.notebook.pins[0].mapId = "missing";
  assert.throws(() => parsePacket(JSON.stringify(p)), /missing map/);
  const q = legacy();
  q.schemaVersion = 2;
  assert.throws(() => parsePacket(JSON.stringify(q)), /supported/);
  assert.throws(
    () => migrateNotebook({ ...q.notebook, schemaVersion: 99 }),
    /Unsupported/,
  );
});
test("frozen checklists and repeat targets validate every trial snapshot", () => {
  let n = syntheticNotebook();
  n.sessions[0].checklist = [
    { id: "reset", label: "Reset scene", checked: false },
  ];
  n.sessions[0].trials.forEach(
    (t) => (t.checks = [{ id: "reset", label: "Reset scene", checked: true }]),
  );
  n = validateNotebook(n);
  assert.equal(trialStats(n.sessions[0].trials).incompleteChecks, 0);
  n.sessions[0].trials[0].checks[0].checked = false;
  assert.equal(trialStats(n.sessions[0].trials).incompleteChecks, 1);
  n.sessions[0].trials[0].checks[0].label = "changed";
  assert.throws(() => validateNotebook(n), /frozen run/);
});
test("checklist/goal/tag bounds reject malformed data", () => {
  const n = syntheticNotebook();
  n.scenes[0].targetRepeats = 1.5;
  assert.throws(() => validateNotebook(n), /integer/);
  n.scenes[0].targetRepeats = 3;
  n.scenes[0].tags = ["QA", "qa"];
  assert.throws(() => validateNotebook(n), /unique/);
  n.scenes[0].tags = [];
  n.sessions[0].checklist = Array.from({ length: 41 }, (_, i) => ({
    id: "check-" + i,
    label: "Check",
    checked: false,
  }));
  assert.throws(() => validateNotebook(n), /40/);
});
test("descriptive statistics handle empty, zero, missing, singleton and known samples", () => {
  const t = (v) => ({ duration: v, outcome: "pass", checks: [] });
  assert.equal(durationStats([]).mean, null);
  assert.equal(durationStats([t(null), t(0)]).mean, 0);
  assert.equal(durationStats([t(2)]).sampleDeviation, null);
  const s = durationStats([1, 2, 3, 4].map(t));
  assert.equal(s.mean, 2.5);
  assert.equal(s.median, 2.5);
  assert(Math.abs(s.p90 - 3.7) < 1e-10);
  assert(Math.abs(s.sampleDeviation - Math.sqrt(5 / 3)) < 1e-10);
  const counts = trialStats([
    { ...t(1), outcome: "pass" },
    { ...t(null), outcome: "inconclusive" },
    { ...t(3), outcome: "fail" },
  ]);
  assert.equal(counts.passRate, 0.5);
  assert.equal(counts.conclusive, 2);
  assert.equal(counts.total, 3);
});
test("observation filters include follow-up notes and UTC dates without leaking unmatched attempts", () => {
  const n = syntheticNotebook(),
    r = n.sessions[0],
    t = r.trials[0];
  t.event = "Crossing event";
  t.severity = "major";
  t.tags = ["regression"];
  t.annotations = [
    { id: "note", text: "Follow-up café 🌿", createdAt: t.createdAt },
  ];
  const f = {
    observationQuery: "Follow-up",
    outcome: "pass",
    severity: "major",
    tag: "regression",
    build: r.build,
    platform: r.platform,
    sceneId: r.sceneId,
    from: t.createdAt.slice(0, 10),
    to: t.createdAt.slice(0, 10),
  };
  assert.equal(filteredObservations(n, f).length, 1);
  const p = exportPacket(n, { view: "observations", filters: f });
  assert.equal(p.notebook.sessions.length, 1);
  assert.equal(p.notebook.sessions[0].trials.length, 1);
  assert.equal(p.notebook.sessions[0].trials[0].id, t.id);
  assert.equal(filteredObservations(n, { ...f, to: "1900-01-01" }).length, 0);
});
test("observation export scopes trial IDs to their run", () => {
  const n = syntheticNotebook();
  n.sessions[1].trials[0].id = n.sessions[0].trials[0].id;
  n.sessions[0].trials[0].event = "chosen";
  n.sessions[1].trials[1].event = "chosen";
  const p = exportPacket(n, {
    view: "observations",
    filters: { observationQuery: "chosen" },
  });
  assert.equal(p.notebook.sessions[1].trials.length, 1);
  assert.equal(p.notebook.sessions[1].trials[0].id, n.sessions[1].trials[1].id);
});
test("CSV quotes text and neutralizes formula/whitespace prefixes, while preserving raw JSON", () => {
  for (const value of ["=1+1", " +SUM(A1)", "\t@cmd", "\n=2", "-3"])
    assert(csvCell(value).startsWith("\"'"));
  assert.equal(csvCell('Café "field"'), '"Café ""field"""');
  const n = syntheticNotebook();
  n.sessions[0].trials[0].observations =
    '=HYPERLINK("https://example.invalid")';
  const csv = observationsCSV(filteredObservations(n));
  assert(csv.startsWith("\uFEFF"));
  assert.match(csv, /\'=HYPERLINK/);
  assert(n.sessions[0].trials[0].observations.startsWith("="));
});
test("layer spoiler classification hides linked scenes and scoped exports", () => {
  const n = syntheticNotebook();
  n.layers.push({
    ...DEFAULT_LAYER,
    id: "secret",
    name: "SECRET-LAYER",
    spoiler: true,
  });
  n.pins[0].layerId = "secret";
  n.pins[0].title = "SECRET-PLACE";
  assert.equal(filteredScenes(n).length, 0);
  for (const view of ["places", "journal", "observations", "routes"])
    assert.doesNotMatch(JSON.stringify(exportPacket(n, { view })), /SECRET-/);
  n.layers[0].name = "PRIVATE-UNUSED";
  n.layers[0].spoiler = true;
  assert.doesNotMatch(
    JSON.stringify(exportPacket(n, { view: "templates" })),
    /PRIVATE-UNUSED/,
  );
});
test("display layer visibility and priority preserve all source records", () => {
  const n = syntheticNotebook();
  n.layers.push({ ...DEFAULT_LAYER, id: "top", name: "Top", priority: 100 });
  n.pins[1].layerId = "top";
  assert.equal(filteredPins(n)[0].id, n.pins[1].id);
  n.layers[1].visible = false;
  assert.equal(filteredPins(n).length, 1);
  assert.equal(n.pins.length, 2);
  n.layers[1].visible = true;
  assert.equal(filteredPins(n).length, 2);
});
test("neutral overlays coexist by namespace, import idempotently and never overwrite conflicts", () => {
  const n = syntheticNotebook(),
    a = importOverlay(n, overlay(), n.activeMapId),
    b = importOverlay(a, overlay("community-b"), n.activeMapId);
  assert.equal(n.pins.length, 2);
  assert.equal(b.pins.length, 4);
  assert(isReadOnlyPin(b.pins.at(-1), b));
  assert(b.layers.at(-1).readOnly);
  assert.deepEqual(importOverlay(b, overlay(), n.activeMapId), b);
  const changed = overlay();
  changed.layers[0].pins[0].x = 999;
  assert.throws(
    () => importOverlay(b, changed, n.activeMapId),
    /Conflicting pins/,
  );
  assert.equal(
    b.pins.find((p) => p.id === "community-a__sites__site-1").x,
    100,
  );
});
test("overlay round trip retains exact external provenance and independent local preferences", () => {
  const a = importOverlay(blankNotebook(), overlay(), "field-grid-v1");
  const layer = a.layers.find((l) => l.namespace === "community-a");
  layer.visible = false;
  layer.priority = -10;
  const p = exportOverlay(a, layer.id);
  assert.deepEqual(p.source, overlay().source);
  assert.deepEqual(importOverlay(a, p, "field-grid-v1"), a);
  assert.equal(a.layers.find((l) => l.id === layer.id).priority, -10);
});
test("unsafe namespaces, URLs, duplicate keys and missing frame proof are refused", () => {
  for (const namespace of ["local", "../foreign", "Foo", "__proto__"]) {
    const p = overlay(namespace);
    assert.throws(() => importOverlay(blankNotebook(), p, "field-grid-v1"));
  }
  let p = overlay();
  p.source.url = "javascript:alert(1)";
  assert.throws(
    () => importOverlay(blankNotebook(), p, "field-grid-v1"),
    /HTTP/,
  );
  p = overlay();
  p.layers[0].pins.push(p.layers[0].pins[0]);
  assert.throws(
    () => importOverlay(blankNotebook(), p, "field-grid-v1"),
    /unique/,
  );
  p = overlay();
  p.coordinateSystem = "game-native";
  assert.throws(
    () => importOverlay(blankNotebook(), p, "field-grid-v1"),
    /coordinate frame/,
  );
});
test("fog reveal is independent of discoveries, trials, spoilers and cell history", () => {
  const n = syntheticNotebook(),
    before = structuredClone({
      pins: n.pins,
      scenes: n.scenes,
      sessions: n.sessions,
      settings: n.settings,
    });
  assert.equal(activeProfile(n).fogMode, "preserve");
  noteExploredArea(n, n.activeMapId, 0, 0);
  noteExploredArea(n, n.activeMapId, 1000, 1000);
  noteExploredArea(n, n.activeMapId, 0, 0);
  assert.deepEqual(fogCells(n), [0, 399]);
  activeProfile(n).fogMode = "reveal";
  assert.deepEqual(
    {
      pins: n.pins,
      scenes: n.scenes,
      sessions: n.sessions,
      settings: n.settings,
    },
    before,
  );
  activeProfile(n).fogMode = "preserve";
  assert.deepEqual(fogCells(n), [0, 399]);
  const restored = parsePacket(JSON.stringify(exportPacket(n, { full: true })));
  assert.deepEqual(restored.profiles, n.profiles);
});
test("visibility profiles preserve independent areas and additive merge unions history", () => {
  const n = blankNotebook();
  noteExploredArea(n, n.activeMapId, 0, 0);
  n.profiles.push({ id: "qa", name: "QA", fogMode: "reveal", fog: [] });
  n.activeProfileId = "qa";
  assert.deepEqual(fogCells(n), []);
  noteExploredArea(n, n.activeMapId, 900, 900);
  n.activeProfileId = "default-profile";
  assert.deepEqual(fogCells(n), [0]);
  const other = structuredClone(n);
  noteExploredArea(other, other.activeMapId, 500, 500);
  const merged = mergeNotebooks(n, other);
  assert.equal(fogCells(merged).length, 2);
  assert.equal(activeProfile(merged).fogMode, "preserve");
});
test("tracks retain map/layer binding and normalized lengths", () => {
  const n = blankNotebook();
  n.tracks.push({
    id: "track",
    title: "Manual loop",
    mapId: n.activeMapId,
    layerId: DEFAULT_LAYER.id,
    notes: "",
    spoiler: false,
    createdAt: new Date().toISOString(),
    points: [
      { id: "a", x: 0, y: 0, recordedAt: new Date().toISOString() },
      { id: "b", x: 3, y: 4, recordedAt: new Date().toISOString() },
    ],
  });
  assert.equal(gridTrackLength(n.tracks[0].points), 5);
  assert(trackVisible(n.tracks[0], n));
  assert.equal(
    exportPacket(validateNotebook(n), { view: "tracks", trackId: "track" })
      .notebook.tracks.length,
    1,
  );
  n.tracks[0].mapId = "missing";
  assert.throws(() => validateNotebook(n), /missing map/);
});
test("native fog capability remains unavailable and cannot mutate user state", () => {
  const n = syntheticNotebook(),
    copy = structuredClone(n);
  assert.equal(runtimeCapabilities.nativeIntegration, false);
  assert.equal(runtimeCapabilities.fogOverride.available, false);
  assert.throws(() => requestNativeFogOverride(), /unavailable/);
  assert.deepEqual(n, copy);
});
test("large synthetic notebook reference/filter validation stays bounded", () => {
  const n = syntheticNotebook(),
    template = n.pins[0];
  for (let i = 0; i < 2498; i++)
    n.pins.push({
      ...template,
      id: "perf-pin-" + i,
      x: i % 1000,
      y: (i * 3) % 1000,
      title: "Synthetic " + i,
    });
  const started = performance.now(),
    valid = validateNotebook(n),
    rows = filteredPins(valid, { pinQuery: "Synthetic" }),
    elapsed = performance.now() - started;
  assert.equal(valid.pins.length, 2500);
  assert.equal(rows.length, 2500);
  assert(elapsed < 5000, `Measured validation/filter took ${elapsed}ms`);
});

test("bounded overlay extension metadata round-trips without execution or prototype keys", () => {
  const p = overlay();
  p.layers[0].extensions = {
    tool: { revision: 2, flags: [true, null, "<script>text only</script>"] },
  };
  p.layers[0].pins[0].extensions = {
    sourceKey: "original-1",
    attributes: { sample: 1.5 },
  };
  const n = importOverlay(blankNotebook(), p, "field-grid-v1"),
    result = exportOverlay(n, "community-a__sites");
  assert.deepEqual(result.layers[0].extensions, p.layers[0].extensions);
  assert.deepEqual(
    result.layers[0].pins[0].extensions,
    p.layers[0].pins[0].extensions,
  );
  assert.throws(
    () => validateExtensions(JSON.parse('{"__proto__":{"polluted":true}}')),
    /Unsafe/,
  );
  assert.equal({}.polluted, undefined);
  assert.throws(() => validateExtensions({ x: "x".repeat(8001) }), /8000/);
});
test("deleting an owned pin inherits layer spoiler privacy into retained protocols and routes", () => {
  const n = syntheticNotebook();
  n.layers.push({
    ...DEFAULT_LAYER,
    id: "hidden-layer",
    name: "Hidden",
    spoiler: true,
  });
  n.pins[0].layerId = "hidden-layer";
  deletePin(n, n.pins[0].id);
  assert.equal(n.scenes[0].spoiler, true);
  assert.equal(n.routes[0].spoiler, true);
});
test("checklist and repeat-goal changes are explicit comparison context differences", () => {
  const n = syntheticNotebook(),
    a = n.sessions[0],
    b = n.sessions[1];
  b.checklist = [
    { id: "reset", label: "Different reset step", checked: false },
  ];
  b.targetRepeats = 10;
  const result = compareSessions(a, b);
  assert(result.differences.includes("checklist"));
  assert(result.differences.includes("targetRepeats"));
});

test("explicit timestamp offsets normalize to UTC and invalid calendar dates are rejected", () => {
  const n = syntheticNotebook();
  n.sessions[0].trials[0].createdAt = "2026-12-23T00:15:00+02:00";
  n.sessions[0].trials[0].event = "timezone-test";
  const valid = validateNotebook(n);
  assert.equal(
    valid.sessions[0].trials[0].createdAt,
    "2026-12-22T22:15:00.000Z",
  );
  assert.equal(
    filteredObservations(valid, {
      observationQuery: "timezone-test",
      from: "2026-12-22",
      to: "2026-12-22",
    }).length,
    1,
  );
  n.sessions[0].trials[0].createdAt = "2026-02-30T00:00:00Z";
  assert.throws(() => validateNotebook(n), /calendar/);
  n.sessions[0].trials[0].createdAt = "2026-12-22T00:00:00";
  assert.throws(() => validateNotebook(n), /timezone/);
});
