import test from "node:test";
import assert from "node:assert/strict";
import {
  blankNotebook,
  syntheticNotebook,
  validateNotebook,
  exportPacket,
  parsePacket,
  mergeNotebooks,
  filteredScenes,
  filteredPins,
  compareSessions,
  summarize,
  deletePin,
  visibleRoute,
} from "../src/model.js";

test("100 Unicode pins and discovery history survive a complete JSON round trip", () => {
  const n = syntheticNotebook(),
    template = n.pins[0];
  for (let i = 0; i < 100; i++)
    n.pins.push({
      ...structuredClone(template),
      id: `pin-${i}`,
      title: `Café 🌿 ${i}`,
      notes: "日本語 / العربية / <script>text only</script>",
      x: i * 10,
      y: 1000 - i * 10,
      discovered: true,
      discoveryLog: [{ at: "2026-12-22T00:00:00.000Z", discovered: true }],
    });
  assert.deepEqual(
    parsePacket(JSON.stringify(exportPacket(n, { full: true, images: true }))),
    n,
  );
});
test("duplicate imports are idempotent and conflicting IDs refuse the entire merge", () => {
  const n = syntheticNotebook();
  assert.deepEqual(mergeNotebooks(n, n), n);
  const changed = structuredClone(n);
  changed.sessions[0].notes = "edited elsewhere";
  assert.throws(() => mergeNotebooks(n, changed), /Conflicting sessions/);
  assert.notEqual(n.sessions[0].notes, "edited elsewhere");
});
test("invalid and future imports fail without accepting partial records", () => {
  assert.throws(() => parsePacket("{"), /valid JSON/);
  assert.throws(() => parsePacket("null"), /supported/);
  const packet = exportPacket(syntheticNotebook(), { full: true });
  packet.schemaVersion = 99;
  assert.throws(() => parsePacket(JSON.stringify(packet)), /supported/);
  const n = syntheticNotebook();
  n.routes[0].steps[0].pinId = "missing";
  assert.throws(() => validateNotebook(n), /waypoint/);
  assert.throws(() => parsePacket(" ".repeat(12_000_001)), /too large/);
});
test("validation rejects duplicates, nonfinite coordinates, oversized fields and invalid outcomes", () => {
  const n = syntheticNotebook();
  n.pins.push(n.pins[0]);
  assert.throws(() => validateNotebook(n), /Duplicate/);
  n.pins.pop();
  n.pins[0].x = NaN;
  assert.throws(() => validateNotebook(n), /coordinate/);
  n.pins[0].x = 1;
  n.scenes[0].title = "x".repeat(121);
  assert.throws(() => validateNotebook(n), /120/);
  n.scenes[0].title = "Scene";
  n.sessions[0].trials[0].outcome = "unknown";
  assert.throws(() => validateNotebook(n), /outcome/);
});
test("map revisions cannot silently move route waypoints", () => {
  const n = syntheticNotebook();
  n.maps.push({ ...n.maps[0], id: "new-map", name: "New revision" });
  n.activeMapId = "new-map";
  assert.equal(filteredPins(n).length, 0);
  assert.equal(n.pins[0].mapId, "field-grid-v1");
  n.pins[0].mapId = "new-map";
  assert.throws(() => validateNotebook(n), /another map revision/);
});
test("filtered packets omit spoilers, their linked scenes and entire affected routes", () => {
  const n = syntheticNotebook();
  n.pins[0].spoiler = true;
  n.pins[0].title = "SECRET-PLACE";
  n.scenes[0].title = "SECRET-SCENE";
  n.routes[0].title = "SECRET-ROUTE";
  assert.equal(filteredScenes(n).length, 0);
  assert.equal(visibleRoute(n.routes[0], n), false);
  for (const view of ["journal", "places", "routes", "compare"]) {
    const p = exportPacket(n, {
      view,
      sessionIds: n.sessions.map((s) => s.id),
    });
    assert.doesNotMatch(JSON.stringify(p), /SECRET-/);
  }
  assert.match(JSON.stringify(exportPacket(n, { full: true })), /SECRET-PLACE/);
});
test("frozen run spoiler labels survive scene unlinking; deletion retains inherited privacy", () => {
  const n = syntheticNotebook();
  n.sessions[0].spoiler = true;
  n.sessions[0].notes = "SECRET-OBSERVATION";
  assert.doesNotMatch(JSON.stringify(exportPacket(n)), /SECRET-OBSERVATION/);
  n.pins[0].spoiler = true;
  deletePin(n, n.pins[0].id);
  assert.equal(n.scenes[0].spoiler, true);
  assert.equal(n.scenes[0].pinId, null);
  assert.equal(validateNotebook(n).routes[0].steps.length, 1);
  assert.equal(visibleRoute(n.routes[0], n), false);
});
test("build and platform filters apply to frozen runs and comparison exports only selected runs", () => {
  const n = syntheticNotebook();
  n.sessions[1].build = "B";
  n.sessions[1].platform = "PC";
  const p = exportPacket(n, { filters: { build: "B", platform: "PC" } });
  assert.equal(p.notebook.sessions.length, 1);
  assert.equal(p.notebook.sessions[0].id, n.sessions[1].id);
  assert.equal(p.notebook.pins.length, 1);
  assert.equal(
    exportPacket(n, { view: "compare", sessionIds: [n.sessions[0].id] })
      .notebook.sessions.length,
    1,
  );
});
test("measured zero, missing durations and inconclusive trials retain honest counts", () => {
  const n = syntheticNotebook(),
    a = n.sessions[0],
    b = n.sessions[1];
  a.trials[0].duration = 0;
  a.trials[1].duration = null;
  a.trials[2].duration = 2;
  a.trials[2].outcome = "inconclusive";
  assert.deepEqual(summarize(a), {
    pass: 2,
    fail: 0,
    inconclusive: 1,
    total: 3,
    meanDuration: 1,
    measured: 2,
  });
  b.build = "different";
  const c = compareSessions(a, b);
  assert.equal(c.durationDelta, 15);
  assert.deepEqual(c.differences, ["build", "configuration"]);
  b.trials.forEach((t) => (t.duration = null));
  assert.equal(compareSessions(a, b).durationDelta, null);
});
test("unknown fields are discarded and non-raster map payloads are refused", () => {
  const n = blankNotebook();
  n.__unrecognized = "discard";
  assert.equal(validateNotebook(n).__unrecognized, undefined);
  n.maps[0].kind = "image";
  n.maps[0].image = "data:image/svg+xml;base64,PHN2Zz4=";
  assert.throws(() => validateNotebook(n), /PNG/);
});
test("a map without an embedded image merges into its original without losing the image", () => {
  const n = blankNotebook();
  n.maps[0].kind = "image";
  n.maps[0].image = "data:image/png;base64,AAAA";
  const missing = exportPacket(n, { full: true, images: false }).notebook;
  assert.equal(mergeNotebooks(n, missing).maps[0].image, n.maps[0].image);
  assert.equal(mergeNotebooks(missing, n).maps[0].image, n.maps[0].image);
});
test("the complete notebook stays within its own portable import budget", () => {
  const n = blankNotebook();
  n.maps = Array.from({ length: 5 }, (_, i) => ({
    ...n.maps[0],
    id: `map-${i}`,
    kind: "image",
    image: "data:image/png;base64," + "A".repeat(2_700_000),
  }));
  n.activeMapId = "map-0";
  assert.throws(() => validateNotebook(n), /portable size budget/);
});
