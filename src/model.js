export const FORMAT = "leonida-field-journal";
export const SCHEMA_VERSION = 1;
export const CATEGORIES = [
  "Test site",
  "Vantage point",
  "Landmark",
  "Collectible",
  "Other",
];
export const PLATFORMS = [
  "PC",
  "PlayStation 5",
  "Xbox Series X|S",
  "Other / unspecified",
];
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
const fail = (message) => {
  throw new Error(message);
};
const object = (value, label) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? value
    : fail(`${label} must be an object.`);
const text = (value, label, max = 6000, required = false) => {
  if (
    typeof value !== "string" ||
    value.length > max ||
    (required && !value.trim())
  )
    fail(
      `${label} must be ${required ? "nonempty " : ""}text, up to ${max} characters.`,
    );
  return value;
};
const id = (value) =>
  typeof value === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(value)
    ? value
    : fail("Invalid record ID.");
const bool = (value) =>
  typeof value === "boolean" ? value : fail("Invalid boolean.");
const num = (value, min, max, label) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= min &&
  value <= max
    ? value
    : fail(`Invalid ${label}.`);
const date = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d\d-\d\dT/.test(value) &&
  Number.isFinite(Date.parse(value))
    ? value
    : fail("Invalid date.");
const list = (value, max, label, fn) =>
  Array.isArray(value) && value.length <= max
    ? value.map(fn)
    : fail(`${label} must be an array with at most ${max} records.`);
const choice = (value, choices, label) =>
  choices.includes(value) ? value : fail(`Invalid ${label}.`);
const unique = (items, label) => {
  if (new Set(items.map((item) => item.id)).size !== items.length)
    fail(`Duplicate IDs in ${label}.`);
  return items;
};
export const blankNotebook = () => ({
  format: FORMAT,
  schemaVersion: SCHEMA_VERSION,
  settings: { spoilers: false },
  activeMapId: "field-grid-v1",
  maps: [
    {
      id: "field-grid-v1",
      name: "Field grid",
      revision: "Original schematic · v1",
      kind: "schematic",
      image: "",
      width: 1000,
      height: 1000,
    },
  ],
  pins: [],
  scenes: [],
  sessions: [],
  routes: [],
});

/** Reject unknown versions and invalid references; copy only recognized fields. */
export function validateNotebook(input) {
  const n = object(input, "Notebook");
  if (n.format !== FORMAT || n.schemaVersion !== SCHEMA_VERSION)
    fail(
      "Unsupported notebook format or schema version. Your current notebook was not changed.",
    );
  const maps = unique(
    list(n.maps, 32, "Maps", (item) => {
      const m = object(item, "Map");
      const kind = choice(m.kind, ["schematic", "image"], "map kind");
      const image = text(m.image, "Map image", 2_800_000);
      if (
        image &&
        !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(image)
      )
        fail("Only embedded PNG, JPEG or WebP map images are supported.");
      if (kind === "schematic" && image)
        fail("A schematic cannot contain an image.");
      return {
        id: id(m.id),
        name: text(m.name, "Map name", 120, true),
        revision: text(m.revision, "Map revision", 120, true),
        kind,
        image,
        width: num(m.width, 1, 20000, "map width"),
        height: num(m.height, 1, 20000, "map height"),
      };
    }),
    "maps",
  );
  if (!maps.length) fail("At least one map is required.");
  const mapIds = new Set(maps.map((m) => m.id));
  const activeMapId = id(n.activeMapId);
  if (!mapIds.has(activeMapId)) fail("Active map is missing.");
  const pins = unique(
    list(n.pins, 5000, "Pins", (item) => {
      const p = object(item, "Pin");
      if (!mapIds.has(p.mapId)) fail("A pin references a missing map.");
      const history = list(p.discoveryLog, 1000, "Discovery log", (e) => ({
        at: date(e.at),
        discovered: bool(e.discovered),
      }));
      if (history.length && history.at(-1).discovered !== p.discovered)
        fail("Discovery history does not match pin progress.");
      return {
        id: id(p.id),
        mapId: id(p.mapId),
        title: text(p.title, "Pin title", 120, true),
        category: choice(p.category, CATEGORIES, "category"),
        x: num(p.x, 0, 1000, "x coordinate"),
        y: num(p.y, 0, 1000, "y coordinate"),
        notes: text(p.notes, "Pin notes"),
        spoiler: bool(p.spoiler),
        discovered: bool(p.discovered),
        discoveryLog: history,
        createdAt: date(p.createdAt),
        updatedAt: date(p.updatedAt),
      };
    }),
    "pins",
  );
  const pinIds = new Set(pins.map((p) => p.id));
  const context = (s) => ({
    build: text(s.build, "Build", 80, true),
    platform: text(s.platform, "Platform", 80, true),
    configuration: text(s.configuration, "Configuration", 1000),
    conditions: text(s.conditions, "Conditions"),
    trigger: text(s.trigger, "Trigger", 6000, true),
    expected: text(s.expected, "Expected result"),
  });
  const scenes = unique(
    list(n.scenes, 2000, "Scenes", (item) => {
      const s = object(item, "Scene");
      if (s.pinId !== null && !pinIds.has(s.pinId))
        fail("A scene references a missing pin.");
      return {
        id: id(s.id),
        title: text(s.title, "Scene title", 120, true),
        pinId: s.pinId === null ? null : id(s.pinId),
        ...context(s),
        notes: text(s.notes, "Scene notes"),
        spoiler: bool(s.spoiler),
        createdAt: date(s.createdAt),
        updatedAt: date(s.updatedAt),
      };
    }),
    "scenes",
  );
  const sceneIds = new Set(scenes.map((s) => s.id));
  const sessions = unique(
    list(n.sessions, 4000, "Sessions", (item) => {
      const s = object(item, "Session");
      if (!sceneIds.has(s.sceneId))
        fail("A session references a missing scene.");
      return {
        id: id(s.id),
        sceneId: id(s.sceneId),
        label: text(s.label, "Run label", 120, true),
        role: choice(s.role, ["baseline", "candidate"], "run role"),
        ...context(s),
        protocolTitle: text(s.protocolTitle, "Protocol title", 120, true),
        location: text(s.location, "Location", 500),
        notes: text(s.notes, "Run notes"),
        spoiler: bool(s.spoiler),
        createdAt: date(s.createdAt),
        trials: unique(
          list(s.trials, 1000, "Trials", (t) => ({
            id: id(t.id),
            outcome: choice(
              t.outcome,
              ["pass", "fail", "inconclusive"],
              "trial outcome",
            ),
            observations: text(t.observations, "Observations", 6000, true),
            duration:
              t.duration === null
                ? null
                : num(t.duration, 0, 86400, "duration"),
            createdAt: date(t.createdAt),
          })),
          "trials",
        ),
      };
    }),
    "sessions",
  );
  const routes = unique(
    list(n.routes, 500, "Routes", (item) => {
      const r = object(item, "Route");
      if (!mapIds.has(r.mapId)) fail("A route references a missing map.");
      const steps = unique(
        list(r.steps, 500, "Route steps", (s) => {
          if (!pins.some((p) => p.id === s.pinId && p.mapId === r.mapId))
            fail(
              "A route waypoint is missing or belongs to another map revision.",
            );
          return {
            id: id(s.id),
            pinId: id(s.pinId),
            note: text(s.note, "Waypoint note", 1000),
          };
        }),
        "route steps",
      );
      return {
        id: id(r.id),
        title: text(r.title, "Route title", 120, true),
        mapId: id(r.mapId),
        notes: text(r.notes, "Route notes"),
        spoiler: bool(r.spoiler),
        steps,
        createdAt: date(r.createdAt),
      };
    }),
    "routes",
  );
  const result = {
    format: FORMAT,
    schemaVersion: SCHEMA_VERSION,
    settings: { spoilers: bool(object(n.settings, "Settings").spoilers) },
    activeMapId,
    maps,
    pins,
    scenes,
    sessions,
    routes,
  };
  if (new TextEncoder().encode(JSON.stringify(result)).byteLength > 11_500_000)
    fail(
      "Notebook exceeds the 11.5 MB portable size budget. Export a backup and use a separate notebook.",
    );
  return result;
}

export const pinVisible = (p, spoilers) => spoilers || !p.spoiler;
export function sceneVisible(scene, n, spoilers) {
  return (
    (spoilers || !scene.spoiler) &&
    (!scene.pinId ||
      pinVisible(
        n.pins.find((p) => p.id === scene.pinId),
        spoilers,
      ))
  );
}
const matches = (query, ...values) =>
  !query ||
  values
    .join(" ")
    .toLocaleLowerCase()
    .includes(query.toLocaleLowerCase().trim());
export function matchingSessions(n, scene, f) {
  return n.sessions.filter(
    (s) =>
      s.sceneId === scene.id &&
      (n.settings.spoilers || !s.spoiler) &&
      (!f.build || s.build === f.build) &&
      (!f.platform || s.platform === f.platform) &&
      matches(
        f.query,
        scene.title,
        scene.notes,
        s.protocolTitle,
        s.label,
        s.build,
        s.platform,
        s.configuration,
        s.conditions,
        s.trigger,
        s.expected,
        s.notes,
        ...s.trials.map((t) => t.observations),
      ),
  );
}
export function filteredScenes(n, f = {}) {
  return n.scenes.filter(
    (s) =>
      sceneVisible(s, n, n.settings.spoilers) &&
      (((!f.build || s.build === f.build) &&
        (!f.platform || s.platform === f.platform) &&
        matches(
          f.query,
          s.title,
          s.notes,
          s.build,
          s.platform,
          s.configuration,
          s.conditions,
          s.trigger,
          s.expected,
        )) ||
        matchingSessions(n, s, f).length),
  );
}
export function filteredPins(n, f = {}) {
  return n.pins.filter(
    (p) =>
      pinVisible(p, n.settings.spoilers) &&
      p.mapId === n.activeMapId &&
      (!f.category || p.category === f.category) &&
      (!f.discovery || p.discovered === (f.discovery === "found")) &&
      matches(f.pinQuery, p.title, p.notes, p.category),
  );
}
export function visibleRoute(route, n) {
  // A hidden waypoint also hides its route title, notes and geometry.
  return (
    n.settings.spoilers ||
    (!route.spoiler &&
      route.steps.every((s) =>
        pinVisible(
          n.pins.find((p) => p.id === s.pinId),
          false,
        ),
      ))
  );
}
export function exportPacket(
  n,
  {
    view = "journal",
    filters = {},
    routeId = "",
    sessionIds = [],
    full = false,
    images = false,
  } = {},
) {
  let result = structuredClone(n);
  if (!full) {
    if (view === "places") {
      result.pins = filteredPins(n, filters);
      result.scenes = [];
      result.sessions = [];
      result.routes = [];
    } else if (view === "routes") {
      result.routes = n.routes.filter(
        (r) => (!routeId || r.id === routeId) && visibleRoute(r, n),
      );
      const ids = new Set(
        result.routes.flatMap((r) => r.steps.map((s) => s.pinId)),
      );
      result.pins = n.pins.filter((p) => ids.has(p.id));
      result.scenes = [];
      result.sessions = [];
    } else if (view === "compare") {
      const safe = new Set(
        n.scenes
          .filter((s) => sceneVisible(s, n, n.settings.spoilers))
          .map((s) => s.id),
      );
      result.sessions = n.sessions.filter(
        (s) =>
          sessionIds.includes(s.id) &&
          safe.has(s.sceneId) &&
          (n.settings.spoilers || !s.spoiler),
      );
      result.scenes = n.scenes.filter((s) =>
        result.sessions.some((r) => r.sceneId === s.id),
      );
      result.pins = n.pins.filter((p) =>
        result.scenes.some((s) => s.pinId === p.id),
      );
      result.routes = [];
    } else {
      result.scenes = filteredScenes(n, filters);
      const ids = new Set(result.scenes.map((s) => s.id));
      result.sessions = result.scenes.flatMap((s) =>
        matchingSessions(n, s, filters),
      );
      result.pins = n.pins.filter((p) =>
        result.scenes.some((s) => s.pinId === p.id),
      );
      result.routes = [];
      result.scenes = result.scenes.filter((s) => ids.has(s.id));
    }
    const maps = new Set(
      result.pins.map((p) => p.mapId).concat(result.routes.map((r) => r.mapId)),
    );
    maps.add(n.activeMapId);
    result.maps = n.maps.filter((m) => maps.has(m.id));
    // The portable packet opens with spoilers hidden, even when explicitly exported with them visible.
    result.settings = { spoilers: false };
  }
  if (!images) result.maps = result.maps.map((m) => ({ ...m, image: "" }));
  return {
    format: FORMAT,
    schemaVersion: SCHEMA_VERSION,
    scope: full ? "full" : view,
    exportedAt: now(),
    notebook: validateNotebook(result),
  };
}
export function parsePacket(raw) {
  if (
    typeof raw !== "string" ||
    new TextEncoder().encode(raw).byteLength > 12_000_000
  )
    fail("Import is too large (12 MB maximum).");
  let p;
  try {
    p = JSON.parse(raw);
  } catch {
    fail("This file is not valid JSON.");
  }
  if (
    !p ||
    Array.isArray(p) ||
    p.format !== FORMAT ||
    p.schemaVersion !== SCHEMA_VERSION ||
    !p.notebook
  )
    fail("This is not a supported Field Journal export.");
  return validateNotebook(p.notebook);
}
export function mergeNotebooks(existing, incoming) {
  const result = structuredClone(existing);
  for (const key of ["maps", "pins", "scenes", "sessions", "routes"]) {
    for (const record of incoming[key]) {
      const old = result[key].find((r) => r.id === record.id);
      // A packet without a local image can merge back into its original notebook.
      const compare =
        key === "maps" && old && (!old.image || !record.image)
          ? [
              { ...old, image: "" },
              { ...record, image: "" },
            ]
          : [old, record];
      if (old && JSON.stringify(compare[0]) !== JSON.stringify(compare[1]))
        fail(
          `Conflicting ${key} record "${record.id}". Existing records were kept. Use a full backup and Replace notebook to deliberately accept the imported version.`,
        );
      if (!old) result[key].push(record);
      else if (key === "maps" && !old.image && record.image)
        old.image = record.image;
    }
  }
  return validateNotebook(result);
}
export function summarize(session) {
  const counts = {
    pass: 0,
    fail: 0,
    inconclusive: 0,
    total: session.trials.length,
    meanDuration: null,
  };
  for (const t of session.trials) counts[t.outcome]++;
  const durations = session.trials
    .filter((t) => t.duration !== null)
    .map((t) => t.duration);
  counts.meanDuration = durations.length
    ? durations.reduce((a, b) => a + b, 0) / durations.length
    : null;
  counts.measured = durations.length;
  return counts;
}
export function compareSessions(before, after) {
  const differences = [
    "protocolTitle",
    "location",
    "build",
    "platform",
    "configuration",
    "conditions",
    "trigger",
    "expected",
  ].filter((key) => before[key] !== after[key]);
  if (before.sceneId !== after.sceneId) differences.unshift("scene");
  const a = summarize(before),
    b = summarize(after);
  return {
    before: a,
    after: b,
    differences,
    durationDelta:
      a.meanDuration === null || b.meanDuration === null
        ? null
        : b.meanDuration - a.meanDuration,
  };
}
export function deletePin(n, pinId) {
  const removed = n.pins.find((p) => p.id === pinId);
  n.pins = n.pins.filter((p) => p.id !== pinId);
  n.scenes.forEach((s) => {
    if (s.pinId === pinId) {
      s.pinId = null;
      s.spoiler ||= removed.spoiler;
    }
  });
  n.routes.forEach((r) => {
    if (r.steps.some((s) => s.pinId === pinId))
      r.spoiler ||= Boolean(removed?.spoiler);
    r.steps = r.steps.filter((s) => s.pinId !== pinId);
  });
  return n;
}
export function syntheticNotebook() {
  const n = blankNotebook(),
    timestamp = now();
  const pin = (title, x, y, category) => ({
    id: uid(),
    mapId: n.activeMapId,
    title,
    x,
    y,
    category,
    notes: "Synthetic example. This is not a real game location.",
    spoiler: false,
    discovered: false,
    discoveryLog: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  n.pins.push(
    pin("North observation point", 330, 260, "Test site"),
    pin("South return point", 640, 740, "Vantage point"),
  );
  const scene = {
    id: uid(),
    title: "Synthetic · pedestrian crossing",
    pinId: n.pins[0].id,
    build: "Example build A",
    platform: "Other / unspecified",
    configuration: "Unmodified reference (synthetic)",
    conditions: "Daylight; dry; stationary observer; same camera position.",
    trigger:
      "Observe one crossing cycle from the marked point, then reset the scene.",
    expected: "Crossing completes without interruption.",
    notes:
      "Invented data for learning the workflow. All results are manual examples.",
    spoiler: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  n.scenes.push(scene);
  for (const role of ["baseline", "candidate"])
    n.sessions.push({
      id: uid(),
      sceneId: scene.id,
      label:
        role === "baseline"
          ? "Reference · synthetic"
          : "Changed setup · synthetic",
      role,
      protocolTitle: scene.title,
      location: n.pins[0].title,
      build: scene.build,
      platform: scene.platform,
      configuration:
        role === "baseline"
          ? scene.configuration
          : "Example configuration B (synthetic)",
      conditions: scene.conditions,
      trigger: scene.trigger,
      expected: scene.expected,
      notes: "Synthetic observations only.",
      spoiler: false,
      createdAt: timestamp,
      trials: [0, 1, 2].map((i) => ({
        id: uid(),
        outcome: role === "candidate" && i === 1 ? "fail" : "pass",
        observations:
          role === "candidate" && i === 1
            ? "Invented interruption on trial 2."
            : "Invented cycle completed.",
        duration: role === "baseline" ? 12 + i : 15 + i,
        createdAt: timestamp,
      })),
    });
  n.routes.push({
    id: uid(),
    title: "Synthetic · observation circuit",
    mapId: n.activeMapId,
    notes: "Manual straight segments, not roads or directions.",
    spoiler: false,
    steps: n.pins.map((p) => ({
      id: uid(),
      pinId: p.id,
      note: "Reset before observing.",
    })),
    createdAt: timestamp,
  });
  return validateNotebook(n);
}
