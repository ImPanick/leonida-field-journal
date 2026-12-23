export const FORMAT = "leonida-field-journal";
export const SCHEMA_VERSION = 2;
export const LAYER_COLORS = [
  "#a34b2d",
  "#183b36",
  "#4b648c",
  "#795a89",
  "#8b641d",
  "#3b7476",
];
export const DEFAULT_LAYER = {
  id: "field-notes",
  name: "Field notes",
  color: "#a34b2d",
  visible: true,
  spoiler: false,
  namespace: "local",
  readOnly: false,
  priority: 0,
  source: null,
};
export const DEFAULT_PROFILE = {
  id: "default-profile",
  name: "Personal exploration",
  fogMode: "preserve",
  fog: [],
};
export const FOG_GRID = 20;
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
const date = (value) => {
  if (
    typeof value !== "string" ||
    !/^\d{4}-(?:0[1-9]|1[0-2])-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(
      value,
    )
  )
    fail("Invalid date; an explicit ISO timezone is required.");
  const year = Number(value.slice(0, 4)),
    month = Number(value.slice(5, 7)),
    day = Number(value.slice(8, 10));
  const calendar = new Date(0);
  calendar.setUTCFullYear(year, month, 0);
  if (day < 1 || day > calendar.getUTCDate()) fail("Invalid calendar date.");
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) fail("Invalid date.");
  const normalized = new Date(parsed);
  if (normalized.getUTCFullYear() < 0 || normalized.getUTCFullYear() > 9999)
    fail("Date is outside the supported calendar range.");
  return normalized.toISOString();
};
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
const tags = (value = []) => {
  const result = list(value, 12, "Tags", (t) =>
    text(t, "Tag", 40, true).trim(),
  );
  if (new Set(result.map((t) => t.toLocaleLowerCase())).size !== result.length)
    fail("Tags must be unique.");
  return result;
};
const goal = (value = 3) =>
  Number.isInteger(value)
    ? num(value, 1, 1000, "repeat target")
    : fail("Repeat target must be an integer.");
const checklist = (value = [], checked = false) =>
  unique(
    list(value, 40, "Checklist", (item) => {
      const c = object(item, "Checklist item");
      return {
        id: id(c.id),
        label: text(c.label, "Checklist label", 300, true),
        ...(checked ? { checked: bool(c.checked ?? false) } : {}),
      };
    }),
    "checklist",
  );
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
  layers: [structuredClone(DEFAULT_LAYER)],
  templates: [],
  tracks: [],
  profiles: [structuredClone(DEFAULT_PROFILE)],
  activeProfileId: DEFAULT_PROFILE.id,
});

/** Pure migration; the original object is never mutated. Unknown versions fail closed. */
export function migrateNotebook(input) {
  const original = object(input, "Notebook");
  if (
    original.format !== FORMAT ||
    ![1, SCHEMA_VERSION].includes(original.schemaVersion)
  )
    fail(
      "Unsupported notebook format or schema version. Your current notebook was not changed.",
    );
  if (original.schemaVersion === SCHEMA_VERSION) return original;
  const n = structuredClone(original);
  if (n.schemaVersion === 1) {
    n.schemaVersion = 2;
    n.layers = [structuredClone(DEFAULT_LAYER)];
    n.templates = [];
    n.tracks = [];
    n.profiles = [structuredClone(DEFAULT_PROFILE)];
    n.activeProfileId = DEFAULT_PROFILE.id;
    if (Array.isArray(n.pins))
      n.pins.forEach((p) => {
        if (p && typeof p === "object") p.layerId = DEFAULT_LAYER.id;
      });
  }
  return n;
}

/** Reject unknown versions and invalid references; copy only recognized fields. */
export function validateNotebook(input) {
  const n = migrateNotebook(input);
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
  const layers = unique(
    list(n.layers, 64, "Layers", (item) => {
      const l = object(item, "Layer");
      const namespace = l.namespace ?? "local";
      if (!/^[a-z][a-z0-9_-]{0,23}$/.test(namespace))
        fail("Invalid layer namespace.");
      if (namespace !== "local" && !l.id.startsWith(namespace + "__"))
        fail("External layer ID must be namespaced.");
      const source = l.source == null ? null : validateSource(l.source);
      if (namespace !== "local" && !source)
        fail("External layers require provenance.");
      return {
        id: id(l.id),
        name: text(l.name, "Layer name", 80, true),
        color: choice(l.color, LAYER_COLORS, "layer color"),
        visible: bool(l.visible),
        spoiler: bool(l.spoiler),
        namespace,
        readOnly: namespace !== "local",
        priority: Number.isInteger(l.priority ?? 0)
          ? num(l.priority ?? 0, -1000, 1000, "layer priority")
          : fail("Layer priority must be an integer."),
        source,
        ...(l.extensions === undefined
          ? {}
          : { extensions: validateExtensions(l.extensions) }),
      };
    }),
    "layers",
  );
  if (!layers.some((l) => l.id === DEFAULT_LAYER.id))
    fail("The default Field notes layer is required.");
  const layerIds = new Set(layers.map((l) => l.id));
  const layersById = new Map(layers.map((l) => [l.id, l]));
  const profiles = unique(
    list(n.profiles ?? [DEFAULT_PROFILE], 20, "Profiles", (item) => {
      const p = object(item, "Profile");
      const fog = list(p.fog, 32, "Fog maps", (item) => {
        const f = object(item, "Fog map");
        if (!mapIds.has(f.mapId)) fail("Fog references a missing map.");
        const cells = list(f.cells, 400, "Explored areas", (c) =>
          Number.isInteger(c)
            ? num(c, 0, 399, "fog cell")
            : fail("Invalid fog cell."),
        );
        if (new Set(cells).size !== cells.length) fail("Duplicate fog cells.");
        return { mapId: id(f.mapId), cells: [...cells].sort((a, b) => a - b) };
      });
      if (new Set(fog.map((f) => f.mapId)).size !== fog.length)
        fail("Duplicate fog map records.");
      return {
        id: id(p.id),
        name: text(p.name, "Profile name", 80, true),
        fogMode: choice(p.fogMode, ["preserve", "reveal"], "fog visibility"),
        fog,
      };
    }),
    "profiles",
  );
  const activeProfileId = n.activeProfileId ?? DEFAULT_PROFILE.id;
  if (!profiles.some((p) => p.id === activeProfileId))
    fail("Active visibility profile is missing.");
  const pins = unique(
    list(n.pins, 5000, "Pins", (item) => {
      const p = object(item, "Pin");
      if (!mapIds.has(p.mapId)) fail("A pin references a missing map.");
      const layerId = p.layerId ?? DEFAULT_LAYER.id;
      if (!layerIds.has(layerId)) fail("A pin references a missing layer.");
      if (
        layersById.get(layerId).readOnly &&
        !p.id.startsWith(layersById.get(layerId).namespace + "__")
      )
        fail("External pin ID must be namespaced.");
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
        category: text(p.category, "Category", 80, true),
        layerId,
        tags: tags(p.tags),
        ...(p.extensions === undefined
          ? {}
          : { extensions: validateExtensions(p.extensions) }),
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
        ...(s.extensions === undefined ? {} : {extensions: validateExtensions(s.extensions)}),
        checklist: checklist(s.checklist),
        targetRepeats: goal(s.targetRepeats),
        tags: tags(s.tags),
        notes: text(s.notes, "Scene notes"),
        spoiler: bool(s.spoiler),
        createdAt: date(s.createdAt),
        updatedAt: date(s.updatedAt),
      };
    }),
    "scenes",
  );
  const sceneIds = new Set(scenes.map((s) => s.id));
  const pinsById = new Map(pins.map((p) => [p.id, p]));
  const sessions = unique(
    list(n.sessions, 4000, "Sessions", (item) => {
      const s = object(item, "Session");
      if (!sceneIds.has(s.sceneId))
        fail("A session references a missing scene.");
      const checks = checklist(s.checklist, true);
      return {
        id: id(s.id),
        sceneId: id(s.sceneId),
        label: text(s.label, "Run label", 120, true),
        role: choice(s.role, ["baseline", "candidate"], "run role"),
        ...context(s),
        ...(s.extensions === undefined ? {} : {extensions: validateExtensions(s.extensions)}),
        checklist: checks,
        targetRepeats: goal(s.targetRepeats),
        tags: tags(s.tags),
        protocolTitle: text(s.protocolTitle, "Protocol title", 120, true),
        location: text(s.location, "Location", 500),
        notes: text(s.notes, "Run notes"),
        spoiler: bool(s.spoiler),
        createdAt: date(s.createdAt),
        trials: unique(
          list(s.trials, 1000, "Trials", (input) => {
            const t = object(input, "Trial");
            const trialChecks = checklist(t.checks ?? checks, true);
            if (
              trialChecks.length !== checks.length ||
              trialChecks.some(
                (c, i) => c.id !== checks[i].id || c.label !== checks[i].label,
              )
            )
              fail("Trial checklist must match its frozen run protocol.");
            return {
              id: id(t.id),
              ...(t.extensions === undefined ? {} : {extensions: validateExtensions(t.extensions)}),
              outcome: choice(
                t.outcome,
                ["pass", "fail", "inconclusive"],
                "trial outcome",
              ),
              observations: text(t.observations, "Observations", 6000, true),
              event: text(t.event ?? "", "Event", 120),
              severity: choice(
                t.severity ?? "observation",
                ["observation", "minor", "major", "critical"],
                "severity",
              ),
              tags: tags(t.tags),
              checks: trialChecks,
              annotations: unique(
                list(t.annotations ?? [], 100, "Follow-up notes", (item) => {
                  const a = object(item, "Follow-up note");
                  return {
                    id: id(a.id),
                    text: text(a.text, "Follow-up note", 3000, true),
                    createdAt: date(a.createdAt),
                  };
                }),
                "follow-up notes",
              ),
              duration:
                t.duration === null
                  ? null
                  : num(t.duration, 0, 86400, "duration"),
              createdAt: date(t.createdAt),
            };
          }),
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
          if (pinsById.get(s.pinId)?.mapId !== r.mapId)
            fail(
              "A route waypoint is missing or belongs to another map revision.",
            );
          return {
            id: id(s.id),
            pinId: id(s.pinId),
            note: text(s.note, "Waypoint note", 1000),
            visitedAt: s.visitedAt == null ? null : date(s.visitedAt),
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
  const templates = unique(
    list(n.templates ?? [], 200, "Templates", (item) => {
      const t = object(item, "Template");
      return {
        id: id(t.id),
        title: text(t.title, "Template title", 120, true),
        ...context(t),
        ...(t.extensions === undefined ? {} : {extensions: validateExtensions(t.extensions)}),
        checklist: checklist(t.checklist),
        targetRepeats: goal(t.targetRepeats),
        tags: tags(t.tags),
        notes: text(t.notes, "Template notes"),
        spoiler: bool(t.spoiler),
        createdAt: date(t.createdAt),
        updatedAt: date(t.updatedAt),
      };
    }),
    "templates",
  );
  const tracks = unique(
    list(n.tracks ?? [], 200, "Tracks", (item) => {
      const t = object(item, "Track");
      if (!mapIds.has(t.mapId) || !layerIds.has(t.layerId))
        fail("A track references a missing map or layer.");
      return {
        id: id(t.id),
        title: text(t.title, "Track title", 120, true),
        mapId: id(t.mapId),
        layerId: id(t.layerId),
        notes: text(t.notes, "Track notes"),
        spoiler: bool(t.spoiler),
        createdAt: date(t.createdAt),
        points: unique(
          list(t.points, 2000, "Track points", (item) => {
            const p = object(item, "Track point");
            return {
              id: id(p.id),
              x: num(p.x, 0, 1000, "track x"),
              y: num(p.y, 0, 1000, "track y"),
              recordedAt: date(p.recordedAt),
            };
          }),
          "track points",
        ),
      };
    }),
    "tracks",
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
    layers,
    templates,
    tracks,
    profiles,
    activeProfileId,
  };
  if (new TextEncoder().encode(JSON.stringify(result)).byteLength > 11_500_000)
    fail(
      "Notebook exceeds the 11.5 MB portable size budget. Export a backup and use a separate notebook.",
    );
  return result;
}

export const pinVisible = (p, spoilers, n) =>
  Boolean(p) &&
  (spoilers ||
    (!p.spoiler && !n?.layers.find((l) => l.id === p.layerId)?.spoiler));
function indexes(n) {
  const index = {
    pins: new Map(n.pins.map((p) => [p.id, p])),
    layers: new Map(n.layers.map((l) => [l.id, l])),
    runs: new Map(),
  };
  for (const s of n.sessions) {
    const list = index.runs.get(s.sceneId) || [];
    list.push(s);
    index.runs.set(s.sceneId, list);
  }
  return index;
}
export function sceneVisible(scene, n, spoilers, index) {
  return (
    (spoilers || !scene.spoiler) &&
    (!scene.pinId ||
      pinVisible(
        index
          ? index.pins.get(scene.pinId)
          : n.pins.find((p) => p.id === scene.pinId),
        spoilers,
        n,
      ))
  );
}
const matches = (query, ...values) =>
  !query ||
  values
    .join(" ")
    .toLocaleLowerCase()
    .includes(query.toLocaleLowerCase().trim());
export function trackVisible(track, n) {
  const layer = n.layers.find((l) => l.id === track.layerId);
  return (
    Boolean(layer?.visible) &&
    (n.settings.spoilers || (!track.spoiler && !layer.spoiler))
  );
}
export function filteredObservations(n, f = {}) {
  const safe = new Map(
    n.scenes
      .filter((s) => sceneVisible(s, n, n.settings.spoilers))
      .map((s) => [s.id, s]),
  );
  const rows = [];
  for (const session of n.sessions) {
    const scene = safe.get(session.sceneId);
    if (
      !scene ||
      (!n.settings.spoilers && session.spoiler) ||
      (f.build && session.build !== f.build) ||
      (f.platform && session.platform !== f.platform) ||
      (f.sceneId && scene.id !== f.sceneId)
    )
      continue;
    for (const trial of session.trials) {
      if (
        (f.outcome && trial.outcome !== f.outcome) ||
        (f.severity && trial.severity !== f.severity) ||
        (f.from && trial.createdAt.slice(0, 10) < f.from) ||
        (f.to && trial.createdAt.slice(0, 10) > f.to) ||
        (f.tag &&
          ![...trial.tags, ...session.tags].some(
            (t) => t.toLocaleLowerCase() === f.tag.toLocaleLowerCase(),
          ))
      )
        continue;
      if (
        matches(
          f.observationQuery,
          scene.title,
          session.label,
          session.protocolTitle,
          session.notes,
          session.build,
          session.platform,
          trial.observations,
          trial.event,
          ...trial.tags,
          ...session.tags,
          ...trial.annotations.map((a) => a.text),
        )
      )
        rows.push({ scene, session, trial });
    }
  }
  return rows.sort(
    (a, b) =>
      b.trial.createdAt.localeCompare(a.trial.createdAt) ||
      a.trial.id.localeCompare(b.trial.id),
  );
}
export function validateExtensions(input) {
  object(input, "Extension metadata");
  const walk = (v, depth) => {
    if (depth > 6) fail("Extension metadata is nested too deeply.");
    if (v === null || typeof v === "boolean") return v;
    if (typeof v === "number")
      return num(v, -Number.MAX_VALUE, Number.MAX_VALUE, "extension number");
    if (typeof v === "string") return text(v, "Extension text", 8000);
    if (Array.isArray(v))
      return list(v, 100, "Extension array", (x) => walk(x, depth + 1));
    object(v, "Extension value");
    const entries = Object.entries(v);
    if (entries.length > 100) fail("Too many extension fields.");
    const result = {};
    for (const [key, value] of entries) {
      if (["__proto__", "constructor", "prototype"].includes(key))
        fail("Unsafe extension key.");
      text(key, "Extension key", 100, true);
      result[key] = walk(value, depth + 1);
    }
    return result;
  };
  const result = walk(input, 0);
  if (new TextEncoder().encode(JSON.stringify(result)).byteLength > 64000)
    fail("Extension metadata exceeds 64 KB.");
  return result;
}
export function validateSource(input) {
  const s = object(input, "Provenance");
  const url = text(s.url ?? "", "Source URL", 2000);
  if (url) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      fail("Invalid provenance URL.");
    }
    if (
      !["https:", "http:"].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password
    )
      fail("Source URL must be HTTP(S), without credentials.");
  }
  return {
    name: text(s.name, "Source name", 120, true),
    url,
    license: text(s.license, "Source license", 300, true),
    revision: text(s.revision, "Source revision", 120, true),
  };
}
export function isReadOnlyPin(pin, n) {
  return Boolean(pin && n.layers.find((l) => l.id === pin.layerId)?.readOnly);
}
export function activeProfile(n) {
  return n.profiles.find((p) => p.id === n.activeProfileId);
}
export function fogCells(n, mapId = n.activeMapId) {
  return activeProfile(n).fog.find((f) => f.mapId === mapId)?.cells ?? [];
}
export function noteExploredArea(n, mapId, x, y) {
  num(x, 0, 1000, "fog x");
  num(y, 0, 1000, "fog y");
  if (!n.maps.some((m) => m.id === mapId)) fail("Fog map is missing.");
  const profile = activeProfile(n),
    cell =
      Math.min(19, Math.floor(y / 50)) * 20 + Math.min(19, Math.floor(x / 50));
  let fog = profile.fog.find((f) => f.mapId === mapId);
  if (!fog) {
    fog = { mapId, cells: [] };
    profile.fog.push(fog);
  }
  if (!fog.cells.includes(cell)) fog.cells.push(cell);
  return n;
}
/** Neutral, user-supplied interchange; never reads another mod's files or runtime. */
export function importOverlay(n, input, mapId) {
  const p = object(input, "Overlay");
  if (
    p.format !== "leonida-overlay" ||
    p.schemaVersion !== 1 ||
    p.coordinateSystem !== "normalized-1000"
  )
    fail("Unsupported neutral overlay format or coordinate frame.");
  const namespace = text(p.namespace, "Namespace", 24, true);
  if (namespace === "local" || !/^[a-z][a-z0-9_-]{0,23}$/.test(namespace))
    fail(
      "Choose a non-local namespace using lowercase letters, numbers, hyphens or underscores.",
    );
  const source = validateSource(p.source);
  if (!n.maps.some((m) => m.id === mapId))
    fail("Target map revision is missing.");
  const incoming = blankNotebook();
  incoming.maps = structuredClone(n.maps);
  incoming.activeMapId = mapId;
  const parts = list(p.layers, 32, "Overlay layers", (item) => {
    const l = object(item, "Overlay layer"),
      part = id(l.id);
    if (part.length > 20)
      fail("Overlay layer IDs must be at most 20 characters.");
    const layerId = namespace + "__" + part,
      old = n.layers.find((l) => l.id === layerId);
    choice(l.color, LAYER_COLORS, "layer color");
    const layer = {
      id: layerId,
      name: text(l.name, "Layer name", 80, true),
      namespace,
      readOnly: true,
      source,
      color: old?.color ?? l.color,
      visible: old?.visible ?? true,
      spoiler: bool(l.spoiler),
      priority: old?.priority ?? l.priority ?? 0,
      ...(l.extensions === undefined
        ? {}
        : { extensions: validateExtensions(l.extensions) }),
    };
    incoming.layers.push(layer);
    const keys = new Set();
    for (const item of list(l.pins, 5000, "Overlay pins", (p) =>
      object(p, "Overlay pin"),
    )) {
      const key = id(item.id);
      if (key.length > 20 || keys.has(key))
        fail("Overlay pin keys must be unique and at most 20 characters.");
      keys.add(key);
      const pinId = layerId + "__" + key,
        prior = n.pins.find((p) => p.id === pinId),
        timestamp = prior?.createdAt ?? now();
      incoming.pins.push({
        id: pinId,
        mapId,
        layerId,
        title: text(item.title, "Pin title", 120, true),
        category: text(item.category, "Category", 80, true),
        x: num(item.x, 0, 1000, "x coordinate"),
        y: num(item.y, 0, 1000, "y coordinate"),
        notes: text(item.notes ?? "", "Pin notes"),
        tags: tags(item.tags),
        spoiler: bool(item.spoiler),
        discovered: false,
        discoveryLog: [],
        createdAt: timestamp,
        updatedAt: timestamp,
        ...(item.extensions === undefined
          ? {}
          : { extensions: validateExtensions(item.extensions) }),
      });
    }
    return layerId;
  });
  if (new Set(parts).size !== parts.length)
    fail("Duplicate overlay layer IDs.");
  // A full notebook merge refuses all conflicting IDs before any storage write.
  incoming.layers = incoming.layers.filter(
    (l) => l.id !== DEFAULT_LAYER.id || !n.layers.some((x) => x.id === l.id),
  );
  incoming.layers.unshift(
    structuredClone(n.layers.find((l) => l.id === DEFAULT_LAYER.id)),
  );
  incoming.profiles = structuredClone(n.profiles);
  incoming.activeProfileId = n.activeProfileId;
  return mergeNotebooks(n, validateNotebook(incoming));
}
export function exportOverlay(n, layerId) {
  const layer = n.layers.find((l) => l.id === layerId);
  if (!layer) fail("Layer is missing.");
  if (layer.namespace === "local")
    fail(
      "Neutral overlay export requires an external namespace. Use notebook JSON for owned layers.",
    );
  const prefix = layer.id + "__";
  return {
    format: "leonida-overlay",
    schemaVersion: 1,
    coordinateSystem: "normalized-1000",
    namespace: layer.namespace,
    source: structuredClone(layer.source),
    layers: [
      {
        id: layer.id.slice(layer.namespace.length + 2),
        name: layer.name,
        color: layer.color,
        priority: layer.priority,
        spoiler: layer.spoiler,
        ...(layer.extensions === undefined
          ? {}
          : { extensions: structuredClone(layer.extensions) }),
        pins: n.pins
          .filter((p) => p.layerId === layer.id)
          .map((p) => ({
            id: p.id.slice(prefix.length),
            title: p.title,
            category: p.category,
            x: p.x,
            y: p.y,
            notes: p.notes,
            tags: p.tags,
            spoiler: p.spoiler,
            ...(p.extensions === undefined
              ? {}
              : { extensions: structuredClone(p.extensions) }),
          })),
      },
    ],
  };
}
export function matchingSessions(n, scene, f, index) {
  return (
    index
      ? index.runs.get(scene.id) || []
      : n.sessions.filter((s) => s.sceneId === scene.id)
  ).filter(
    (s) =>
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
        ...(s.tags ?? []),
        ...s.trials.flatMap((t) => [
          t.observations,
          t.event,
          ...t.tags,
          ...t.annotations.map((a) => a.text),
        ]),
      ),
  );
}
export function filteredScenes(n, f = {}) {
  const index = indexes(n);
  return n.scenes.filter(
    (s) =>
      sceneVisible(s, n, n.settings.spoilers, index) &&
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
        matchingSessions(n, s, f, index).length),
  );
}
export function filteredPins(n, f = {}) {
  const layerMap = new Map(n.layers.map((l) => [l.id, l]));
  return n.pins
    .filter(
      (p) =>
        pinVisible(p, n.settings.spoilers, n) &&
        layerMap.get(p.layerId)?.visible &&
        p.mapId === n.activeMapId &&
        (!f.layerId || p.layerId === f.layerId) &&
        (!f.category || p.category === f.category) &&
        (!f.discovery || p.discovered === (f.discovery === "found")) &&
        matches(f.pinQuery, p.title, p.notes, p.category, ...p.tags),
    )
    .sort(
      (a, b) =>
        (layerMap.get(b.layerId)?.priority ?? 0) -
        (layerMap.get(a.layerId)?.priority ?? 0),
    );
}
export function visibleRoute(route, n) {
  const pins = new Map(n.pins.map((p) => [p.id, p]));
  // A hidden waypoint also hides its route title, notes and geometry.
  return (
    n.settings.spoilers ||
    (!route.spoiler &&
      route.steps.every((s) => pinVisible(pins.get(s.pinId), false, n)))
  );
}
export function exportPacket(
  n,
  {
    view = "journal",
    filters = {},
    routeId = "",
    sessionIds = [],
    trackId = "",
    full = false,
    images = false,
  } = {},
) {
  let result = structuredClone(n);
  if (!full) {
    result.templates = [];
    result.tracks = [];
    if (view === "templates") {
      result.templates = n.templates.filter(
        (t) =>
          (n.settings.spoilers || !t.spoiler) &&
          matches(filters.templateQuery, t.title, t.notes, ...t.tags),
      );
      result.pins = [];
      result.scenes = [];
      result.sessions = [];
      result.routes = [];
    } else if (view === "tracks") {
      result.tracks = n.tracks.filter(
        (t) => (!trackId || t.id === trackId) && trackVisible(t, n),
      );
      result.pins = [];
      result.scenes = [];
      result.sessions = [];
      result.routes = [];
    } else if (view === "observations") {
      const rows = filteredObservations(n, filters),
        ids = new Set(rows.map((r) => r.session.id + "/" + r.trial.id)),
        runs = new Set(rows.map((r) => r.session.id));
      result.sessions = n.sessions
        .filter((s) => runs.has(s.id))
        .map((s) => ({
          ...s,
          trials: s.trials.filter((t) => ids.has(s.id + "/" + t.id)),
        }));
      result.scenes = n.scenes.filter((s) =>
        result.sessions.some((r) => r.sceneId === s.id),
      );
      result.pins = n.pins.filter((p) =>
        result.scenes.some((s) => s.pinId === p.id),
      );
      result.routes = [];
    } else if (view === "places") {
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
      result.pins
        .map((p) => p.mapId)
        .concat(
          result.routes.map((r) => r.mapId),
          result.tracks.map((t) => t.mapId),
        ),
    );
    maps.add(n.activeMapId);
    result.maps = n.maps.filter((m) => maps.has(m.id));
    const layerIds = new Set([
      DEFAULT_LAYER.id,
      ...result.pins.map((p) => p.layerId),
      ...result.tracks.map((t) => t.layerId),
    ]);
    result.layers = n.layers.filter((l) => layerIds.has(l.id));
    if (
      !result.pins.some((p) => p.layerId === DEFAULT_LAYER.id) &&
      !result.tracks.some((t) => t.layerId === DEFAULT_LAYER.id)
    )
      result.layers = result.layers.map((l) =>
        l.id === DEFAULT_LAYER.id ? structuredClone(DEFAULT_LAYER) : l,
      );
    result.profiles = [structuredClone(DEFAULT_PROFILE)];
    result.activeProfileId = DEFAULT_PROFILE.id;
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
    ![1, SCHEMA_VERSION].includes(p.schemaVersion) ||
    !p.notebook ||
    p.notebook.schemaVersion !== p.schemaVersion
  )
    fail("This is not a supported Field Journal export.");
  return validateNotebook(p.notebook);
}
export function mergeNotebooks(existing, incoming) {
  const result = structuredClone(existing);
  for (const key of [
    "maps",
    "layers",
    "templates",
    "pins",
    "scenes",
    "sessions",
    "routes",
    "tracks",
  ]) {
    for (const record of incoming[key]) {
      const old = result[key].find((r) => r.id === record.id);
      // A packet without a local image can merge back into its original notebook.
      const compare =
        key === "layers" && old
          ? [
              { ...old, visible: true, priority: 0 },
              { ...record, visible: true, priority: 0 },
            ]
          : key === "maps" && old && (!old.image || !record.image)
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
  for (const profile of incoming.profiles) {
    const old = result.profiles.find((p) => p.id === profile.id);
    if (!old) {
      result.profiles.push(structuredClone(profile));
      continue;
    }
    if (old.name !== profile.name)
      fail(
        `Conflicting visibility profile "${profile.id}". Existing data was kept.`,
      );
    for (const f of profile.fog) {
      const prior = old.fog.find((x) => x.mapId === f.mapId);
      if (prior) prior.cells = [...new Set([...prior.cells, ...f.cells])];
      else old.fog.push(structuredClone(f));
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
  if (
    JSON.stringify(before.checklist.map((c) => c.label)) !==
    JSON.stringify(after.checklist.map((c) => c.label))
  )
    differences.push("checklist");
  if (before.targetRepeats !== after.targetRepeats)
    differences.push("targetRepeats");
  const probeKey = run => {
    const p=run.extensions?.fieldStudy?.probe;
    return p?.enabled === true ? JSON.stringify([p.mode,p.event,p.windowMs,p.requireChecklist,p.minWantedLevel]) : null;
  };
  if (probeKey(before)!==probeKey(after)) differences.push("eventProbe");
  const beforeClock=before.extensions?.fieldStudy?.clock??"manual", afterClock=after.extensions?.fieldStudy?.clock??"manual";
  const timingComparable=beforeClock===afterClock;
  if (!timingComparable) differences.push("measurementClock");
  if (before.sceneId !== after.sceneId) differences.unshift("scene");
  const a = summarize(before),
    b = summarize(after);
  return {
    before: a,
    after: b,
    differences,
    timingComparable,
    durationDelta:
      !timingComparable || a.meanDuration === null || b.meanDuration === null
        ? null
        : b.meanDuration - a.meanDuration,
  };
}
export function deletePin(n, pinId) {
  const removed = n.pins.find((p) => p.id === pinId);
  const wasSpoiler = Boolean(removed && !pinVisible(removed, false, n));
  n.pins = n.pins.filter((p) => p.id !== pinId);
  n.scenes.forEach((s) => {
    if (s.pinId === pinId) {
      s.pinId = null;
      s.spoiler ||= wasSpoiler;
    }
  });
  n.routes.forEach((r) => {
    if (r.steps.some((s) => s.pinId === pinId)) r.spoiler ||= wasSpoiler;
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
