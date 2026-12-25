import {
  CATEGORIES,
  PLATFORMS,
  uid,
  now,
  blankNotebook,
  validateNotebook,
  filteredScenes,
  filteredPins,
  matchingSessions,
  sceneVisible,
  pinVisible,
  visibleRoute,
  exportPacket,
  parsePacket,
  mergeNotebooks,
  summarize,
  compareSessions,
  deletePin,
  syntheticNotebook,
  DEFAULT_LAYER,
  isReadOnlyPin,
  trackVisible,
} from "./model.js";
import { openNotebookStore } from "./storage.js";
import { createStudyUI } from "./study-ui.js";
import { importGameJournal, exportGameStudy, exportWorldOverlay } from "./game-bridge.js";

const $ = (selector) => document.querySelector(selector);
const esc = (v = "") =>
  String(v).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const attr = esc;
const fmtDate = (d) =>
  new Date(d).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
const fixed = (n) => Number(n.toFixed(2)).toLocaleString();
const tag = (s, cls = "") => `<span class="pill ${cls}">${esc(s)}</span>`;
const options = (items, selected, empty = "") =>
  `${empty ? `<option value="">${esc(empty)}</option>` : ""}${items
    .map((item) => {
      const value = typeof item === "object" ? item.id : item;
      const label = typeof item === "object" ? item.title || item.name : item;
      return `<option value="${attr(value)}" ${value === selected ? "selected" : ""}>${esc(label)}</option>`;
    })
    .join("")}`;
let store,
  notebook,
  toastTimer,
  pendingImport = null;
let saveQueue = Promise.resolve();
let dialogBaseline = "";
let dialogReturnFocus = null;
let ui = {
  view: "journal",
  sceneId: "",
  routeId: "",
  before: "",
  after: "",
  filters: {
    query: "",
    build: "",
    platform: "",
    pinQuery: "",
    category: "",
    discovery: "",
  },
};

function toast(message, error = false) {
  const node = $("#toast");
  node.textContent = message;
  node.className = `toast ${error ? "error" : ""}`;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(
    () => {
      node.hidden = true;
    },
    error ? 10000 : 4500,
  );
}
function warning(message) {
  $("#warning").textContent = message;
  $("#warning").hidden = !message;
}
function commit(change, message = "Saved in this browser.") {
  // Serialize rapid actions so a click during a transaction is never dropped.
  const operation = saveQueue.then(async () => {
    $("#save-status").textContent = "Saving…";
    try {
      let next = structuredClone(notebook);
      next = change(next) || next;
      notebook = await store.save(next);
      if (store.warning?.startsWith("Version-one")) {
        warning(
          "Version-two notebook saved. The unmodified version-one snapshot is retained in recovery history.",
        );
        store.warning = "";
      }
      render();
      if (message)
        toast(
          store.durable
            ? message
            : `${message} Session only — export before closing.`,
        );
      return true;
    } catch (error) {
      render();
      toast(error.message, true);
      const target = $("#editor[open] .form-error");
      if (target) target.textContent = error.message;
      $("#save-status").textContent = "Save failed · previous notebook kept";
      return false;
    }
  });
  saveQueue = operation.catch(() => false);
  return operation;
}
function safeScenes() {
  return filteredScenes(notebook);
}
function safePins() {
  return notebook.pins.filter((p) =>
    pinVisible(p, notebook.settings.spoilers, notebook),
  );
}
function safeSessions() {
  const ids = new Set(safeScenes().map((s) => s.id));
  return notebook.sessions.filter(
    (s) => ids.has(s.sceneId) && (notebook.settings.spoilers || !s.spoiler),
  );
}
function pageHead(eyebrow, title, description, actions = "") {
  return `<div class="page-head"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${description}</p></div>${actions ? `<div class="page-actions">${actions}</div>` : ""}</div>`;
}
function empty(title, copy, action, glyph = "↗") {
  return `<div class="empty"><div class="big-glyph" aria-hidden="true">${glyph}</div><h2>${title}</h2><p>${copy}</p>${action}</div>`;
}
function render(focusMain = false) {
  const layerPanel = document.querySelector(".layer-panel");
  if (layerPanel) ui.layerPanelOpen = layerPanel.open;
  const active = document.activeElement,
    focusId = active?.id,
    focusAction = active?.dataset?.action,
    focusRecordId = active?.dataset?.id,
    focusView = active?.dataset?.view,
    start = active?.selectionStart,
    end = active?.selectionEnd;
  document.querySelectorAll('[data-action="nav"]').forEach((b) => {
    if (b.dataset.view === ui.view) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  $("#spoilers").checked = notebook.settings.spoilers;
  $("#save-status").textContent = store.durable
    ? "● Saved in this browser · IndexedDB"
    : "○ Temporary session · export before closing";
  $("#main").innerHTML = {
    journal: journalView,
    places: placesView,
    routes: routesView,
    compare: compareView,
    data: dataView,
    overview: study.overviewView,
    templates: study.templatesView,
    observations: study.observationsView,
  }[ui.view]();
  if (focusMain) $("#main").focus({ preventScroll: true });
  else if (focusId || focusAction) {
    const node = (focusId && document.getElementById(focusId)) ||
      (focusAction && [...document.querySelectorAll("[data-action]")].find(
        node => node.dataset.action === focusAction &&
          node.dataset.id === focusRecordId && node.dataset.view === focusView,
      ));
    if (node) {
      node.focus({ preventScroll: true });
      if (
        typeof start === "number" &&
        node.setSelectionRange &&
        !["number", "checkbox"].includes(node.type)
      ) {
        try {
          node.setSelectionRange(start, end);
        } catch {}
      }
    }
  }
}
function journalFilters(count) {
  const scenes = safeScenes(),
    sessions = safeSessions(),
    builds = [...new Set([...scenes, ...sessions].map((s) => s.build))].sort(),
    platforms = [
      ...new Set([...scenes, ...sessions].map((s) => s.platform)),
    ].sort();
  return `<div class="filterbar"><label>Search notebook<input id="journal-query" data-filter="query" value="${attr(ui.filters.query)}" placeholder="Scene, condition or observation…" type="search"></label><label>Build<select id="build-filter" data-filter="build">${options(builds, ui.filters.build, "All builds")}</select></label><label>Platform<select id="platform-filter" data-filter="platform">${options(platforms, ui.filters.platform, "All platforms")}</select></label><span class="count">${count} ${count === 1 ? "scene" : "scenes"}</span>${ui.filters.query || ui.filters.build || ui.filters.platform ? '<button class="quiet small" data-action="clear-filters">Clear filters</button>' : ""}</div>`;
}
function journalView() {
  const scenes = filteredScenes(notebook, ui.filters);
  const pageScenes = study.paginate(scenes, "scenePage");
  if (!pageScenes.some((s) => s.id === ui.sceneId))
    ui.sceneId = pageScenes[0]?.id || "";
  const selected = scenes.find((s) => s.id === ui.sceneId);
  return (
    pageHead(
      "OBSERVE / REPEAT / COMPARE",
      "Field journal",
      "Keep the scene the same. Change one thing. Write down what actually happened.",
      '<button class="primary" data-action="new-scene">＋ New scene</button>',
    ) +
    journalFilters(scenes.length) +
    (selected
      ? `<div class="journal-grid"><div class="scene-list" aria-label="Scenes">${study
          .paginate(scenes, "scenePage")
          .map((s, i) => {
            const runs = matchingSessions(notebook, s, ui.filters),
              count = runs.reduce((a, r) => a + r.trials.length, 0);
            return `<button class="scene-card ${s.id === selected.id ? "selected" : ""}" data-action="select-scene" data-id="${s.id}" aria-pressed="${s.id === selected.id}"><span class="scene-number">SCENE ${String(i + 1).padStart(2, "0")}</span><strong>${esc(s.title)}</strong><span class="tags">${tag(s.platform)}${tag(s.build)}</span><small>${runs.length} runs · ${count} trials${s.spoiler ? " · spoiler" : ""}</small></button>`;
          })
          .join(
            "",
          )}${study.pagination("scenePage", ui.scenePage, scenes.length)}</div><section class="card" aria-label="Selected scene">${sceneDetail(selected)}</section></div>`
      : empty(
          notebook.scenes.length
            ? "No scenes in this view"
            : "Start with a scene worth repeating",
          notebook.scenes.length
            ? "Adjust the filters or show spoilers to include more of your notebook."
            : "Define the build, conditions and trigger once. Then record a baseline and a changed setup with the same protocol.",
          '<button class="primary" data-action="new-scene">Create your first scene</button>',
        ) +
        (!notebook.scenes.length
          ? `<div class="welcome"><article class="card"><span class="step">01 / DEFINE</span><h3>Make it repeatable.</h3><p>Save the exact build, platform, conditions and trigger. Attach a place if it helps.</p></article><article class="card"><span class="step">02 / OBSERVE</span><h3>Count every attempt.</h3><p>Log passes, failures and inconclusive trials. Keep raw observations alongside counts.</p></article><article class="card"><span class="step">03 / LEARN</span><h3>Compare with context.</h3><p>See before and after together, including differences that could explain the result.</p></article></div><p class="tiny muted" style="margin-top:20px">Want to learn the workflow? <button class="link-button" data-action="load-example">Add a synthetic example notebook</button>. Examples are invented, with no game locations.</p>`
          : ""))
  );
}
function contextGrid(s, notes = true) {
  return `<dl class="context-grid"><div><dt>Conditions</dt><dd>${esc(s.conditions || "Not specified")}</dd></div><div><dt>Configuration / mod set</dt><dd>${esc(s.configuration || "Not specified")}</dd></div><div class="wide"><dt>Trigger / reset steps</dt><dd>${esc(s.trigger)}</dd></div>${s.expected ? `<div class="wide"><dt>Expected result</dt><dd>${esc(s.expected)}</dd></div>` : ""}${notes && s.notes ? `<div class="wide"><dt>Notes</dt><dd>${esc(s.notes)}</dd></div>` : ""}</dl>`;
}
function sceneDetail(scene) {
  const pin = notebook.pins.find((p) => p.id === scene.pinId),
    runs = matchingSessions(notebook, scene, ui.filters);
  return `<div class="detail-head"><div><div class="eyebrow">SCENE PROTOCOL</div><h2>${esc(scene.title)}</h2><div class="tags">${tag(scene.build)}${tag(scene.platform)}${pin ? tag(`◎ ${pin.title}`) : ""}${scene.spoiler ? tag("Spoiler") : ""}</div></div><div class="actions"><button class="quiet small" data-action="study-template-from-scene" data-id="${scene.id}">Save template</button><button class="quiet small" data-action="edit-scene" data-id="${scene.id}">Edit</button><button class="quiet small danger" data-action="delete-scene" data-id="${scene.id}">Delete</button></div></div>${contextGrid(scene)}<div class="section-label"><span>RUNS & REPEATS</span><button class="primary small" data-action="new-session" data-id="${scene.id}">＋ Start a run</button></div><p class="tiny muted">Each run freezes this protocol and its context. Later scene edits leave previous runs intact.</p>${runs.length ? runs.slice(0, 20).map(runCard).join("") + (runs.length > 20 ? '<p class="tiny muted">First 20 runs shown. Use filters or Observations for the complete evidence.</p>' : "") : '<div class="empty-note">No runs in this view. Start a baseline run, record trials, then start a candidate run with your changed setup.</div>'}`;
}
function runCard(run) {
  const c = summarize(run);
  return `<article class="run"><div class="run-head"><div>${tag(run.role, run.role)}<h3>${esc(run.label)}</h3></div><button class="outline small" data-action="new-trial" data-id="${run.id}">＋ Record trial</button></div><div class="run-meta">${esc(run.platform)} · ${esc(run.build)} · ${esc(fmtDate(run.createdAt))}</div><div class="metrics"><span class="metric"><strong>${c.total}</strong>trials</span><span class="metric"><strong>${c.pass}</strong>pass</span><span class="metric"><strong>${c.fail}</strong>fail</span><span class="metric"><strong>${c.inconclusive}</strong>inconclusive</span>${c.meanDuration !== null ? `<span class="metric"><strong>${fixed(c.meanDuration)}s</strong>mean · ${c.measured} measured</span>` : ""}</div>${study.runProgress(run)}<details><summary class="tiny">Frozen context & observations</summary><p class="tiny muted" style="margin-top:12px">${esc(run.protocolTitle)} · ${esc(run.location || "No location")}</p>${contextGrid(run)}${
    run.trials.length
      ? `<ol class="trial-list">${run.trials
          .slice(0, 200)
          .map(
            (t, i) =>
              `<li><div class="trial-top">${tag(t.outcome, t.outcome)}<span>#${i + 1} · ${esc(fmtDate(t.createdAt))}${t.duration !== null ? ` · ${fixed(t.duration)}s` : ""}</span><button class="quiet small danger" data-action="delete-trial" data-id="${t.id}" data-run="${run.id}" aria-label="Delete trial ${i + 1} from ${attr(run.label)}">×</button></div><p>${esc(t.observations)}</p>${study.trialDetails(t, run)}</li>`,
          )
          .join("")}</ol>`
      : '<p class="tiny muted">No trials yet.</p>'
  }</details></article>`;
}
function schematic() {
  // Original abstract field grid, not a representation of any game geography.
  return `<svg class="base-map" viewBox="0 0 1000 1000" aria-hidden="true"><defs><pattern id="grid" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#859c82" stroke-width="1"/></pattern><pattern id="smallgrid" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#9ba98e" opacity=".3"/></pattern></defs><rect width="1000" height="1000" fill="#e8ecdd"/><rect width="1000" height="1000" fill="url(#smallgrid)"/><path d="M-50 700C180 580 210 720 390 580S590 440 780 440s250-160 300-240" fill="none" stroke="#d1dfd5" stroke-width="110"/><path d="M-50 700C180 580 210 720 390 580S590 440 780 440s250-160 300-240" fill="none" stroke="#b5ccbe" stroke-width="2"/><path d="M80 180C280 120 370 180 400 320s110 120 170 35 190-170 320-120M120 850c100-90 240-100 350-20s300 50 380-30" fill="none" stroke="#a5b592" stroke-width="2" opacity=".5"/><path d="M40 165C270 60 460 125 480 280s140 100 170 0 140-100 300-30M70 900c130-80 270-85 360 0s360 35 470-75" fill="none" stroke="#a5b592" stroke-width="1" opacity=".4"/><rect width="1000" height="1000" fill="url(#grid)"/><g fill="#6b8065" font-family="monospace" font-size="15" opacity=".7"><text x="24" y="40">0,0</text><text x="886" y="40">1000,0</text><text x="24" y="969">0,1000</text><text x="855" y="969">1000,1000</text><text x="490" y="514">+</text><text x="475" y="60">N ↑</text></g></svg>`;
}
function mapView(pins, route = null, track = null) {
  const map = notebook.maps.find(
    (m) => m.id === (track?.mapId || route?.mapId || notebook.activeMapId),
  );
  const lines = route
    ? route.steps
        .map((s) => notebook.pins.find((p) => p.id === s.pinId))
        .map((p) => `${p.x},${p.y}`)
        .join(" ")
    : "";
  return `<div class="card map-card"><div class="map-toolbar"><span>${esc(map.name)}</span>${track ? tag("Manual track") : route ? tag("Manual route") : `<select id="active-map" aria-label="Map revision">${options(notebook.maps, notebook.activeMapId)}</select>`}</div>${study.fogControls(map.id)}<div class="map-scroll"><div class="map-stage" id="map-stage" data-map="${map.id}" ${track ? `data-track="${track.id}"` : ""} style="aspect-ratio:${map.width}/${map.height}" aria-label="${attr(map.name)}. Use Add place for keyboard coordinate entry.">${map.kind === "schematic" ? schematic() : map.image ? `<img class="map-image" src="${attr(map.image)}" alt="User-selected local map: ${attr(map.name)}">` : `${schematic()}<div class="map-missing">Local image not included in this packet.<br>Pin coordinates and map revision are preserved.<br>Restore from a backup containing the image.</div>`}${study.fogMarkup(map.id)}${track ? `<svg class="route-lines" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><polyline points="${track.points.map((p) => `${p.x},${p.y}`).join(" ")}" fill="none" stroke="${notebook.layers.find((l) => l.id === track.layerId).color}" stroke-width="4" vector-effect="non-scaling-stroke"/></svg>` : ""}${route ? `<svg class="route-lines" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><polyline points="${lines}" fill="none" stroke="#ad5b3b" stroke-width="4" stroke-dasharray="10 7" vector-effect="non-scaling-stroke"/></svg>` : ""}${pins
    .slice(0, 400)
    .map(
      (p, i) =>
        `<button class="map-pin ${p.discovered ? "discovered" : ""}" style="left:${p.x / 10}%;top:${p.y / 10}%;background:${notebook.layers.find((l) => l.id === p.layerId)?.color ?? "#a34b2d"};z-index:${1010 + (notebook.layers.find((l) => l.id === p.layerId)?.priority ?? 0)}" data-action="edit-pin" data-id="${p.id}" tabindex="-1" aria-label="${isReadOnlyPin(p, notebook) ? "View overlay place" : "Edit place"}: ${attr(p.title)}${p.discovered ? ", discovered" : ""}"><span>${route ? route.steps.findIndex((s) => s.pinId === p.id) + 1 : i + 1}</span></button>`,
    )
    .join(
      "",
    )}<span class="map-legend">${map.kind === "schematic" ? "SCHEMATIC / NOT GAME GEOGRAPHY" : "USER IMAGE / NORMALIZED COORDINATES"}</span></div></div><div class="map-caption"><span>${esc(map.revision)}</span><span>${route || track ? "Straight segments · no road routing" : pins.length > 400 ? "First 400 markers shown; filter to narrow" : "Click the grid or use Add place"}</span></div></div>`;
}
function placesView() {
  const pins = filteredPins(notebook, ui.filters),
    owned = pins.filter((p) => !isReadOnlyPin(p, notebook)),
    found = owned.filter((p) => p.discovered).length;
  return (
    pageHead(
      "REMEMBER / DISCOVER / RETURN",
      "Places & discovery",
      "Your own places, on an original field grid or a local map image. No bundled locations or spoilers.",
      '<button class="primary" data-action="new-pin">＋ Add place</button>',
    ) +
    study.layersPanel() +
    `<div class="filterbar"><label>Search places<input type="search" id="pin-query" data-filter="pinQuery" placeholder="Place or note…" value="${attr(ui.filters.pinQuery)}"></label><label>Category<select id="category-filter" data-filter="category">${options([...new Set(safePins().map((p) => p.category))].sort(), ui.filters.category, "All categories")}</select></label><label>Layer<select id="layer-filter" data-filter="layerId">${options(
      notebook.layers.filter((l) => notebook.settings.spoilers || !l.spoiler),
      ui.filters.layerId,
      "All visible layers",
    )}</select></label><label>Progress<select id="discovery-filter" data-filter="discovery"><option value="">All places</option><option value="found" ${ui.filters.discovery === "found" ? "selected" : ""}>Discovered</option><option value="unfound" ${ui.filters.discovery === "unfound" ? "selected" : ""}>To discover</option></select></label><span class="count">${found} / ${owned.length} owned places discovered · ${pins.length - owned.length} external references</span></div><div class="places-grid">${mapView(pins)}<section aria-label="Places in view"><div class="section-label" style="margin-top:0"><span>PLACES IN VIEW</span>${tag(`${pins.length} places`)}</div>${pins.length ? `<div class="pin-list">${study.paginate(pins, "pinPage").map(pinCard).join("")}${study.pagination("pinPage", ui.pinPage, pins.length)}</div>` : '<div class="empty-note">No places in this view. Add a place using coordinates or click the grid. Each map revision keeps its own pins.</div>'}<p class="tiny muted" style="margin-top:16px">Coordinates run from 0 to 1000 on each axis. They are notebook positions, not game coordinates or distances.</p></section></div>`
  );
}
function pinCard(p) {
  return `<article class="pin-card"><div class="pin-meta">${esc(p.category)} · ${fixed(p.x)}, ${fixed(p.y)}</div><h3>${esc(p.title)}</h3>${p.spoiler ? tag("Spoiler") : ""}${p.notes ? `<p class="notes">${esc(p.notes)}</p>` : ""}<label class="pin-progress"><input type="checkbox" data-discover="${p.id}" ${p.discovered ? "checked" : ""} ${isReadOnlyPin(p, notebook) ? "disabled" : ""}> ${isReadOnlyPin(p, notebook) ? "Read-only source" : "Discovered"}</label>${p.discoveryLog.length ? `<details class="tiny muted"><summary>Discovery log · ${p.discoveryLog.length} entries</summary><ol>${p.discoveryLog.map((e) => `<li>${e.discovered ? "Marked discovered" : "Reset progress"} · ${esc(fmtDate(e.at))}</li>`).join("")}</ol></details>` : ""}<div class="pin-actions"><button class="small quiet" data-action="edit-pin" data-id="${p.id}">${isReadOnlyPin(p, notebook) ? "View source" : "Edit place"}</button><button class="small quiet" data-action="scene-at-pin" data-id="${p.id}">New scene here</button></div></article>`;
}
function routesView() {
  if (ui.routeMode === "tracks") return study.tracksView();
  const routes = notebook.routes.filter((r) => visibleRoute(r, notebook));
  if (!routes.some((r) => r.id === ui.routeId))
    ui.routeId = routes[0]?.id || "";
  const route = routes.find((r) => r.id === ui.routeId);
  return (
    pageHead(
      "PLAN / WALK / REVISIT",
      "Route planner",
      "Arrange your own waypoints into a discovery walk or a repeatable test circuit.",
      '<button class="primary" data-action="new-route">＋ New route</button>',
    ) +
    study.routesTabs() +
    (route
      ? `<div class="route-grid"><div class="route-tabs" aria-label="Saved routes">${routes.map((r) => `<button aria-pressed="${r.id === route.id}" data-action="select-route" data-id="${r.id}"><strong>${esc(r.title)}</strong><small>${r.steps.length} waypoints · ${esc(notebook.maps.find((m) => m.id === r.mapId).name)}</small></button>`).join("")}</div><div><section class="card"><div class="detail-head"><div><div class="eyebrow">MANUAL TEST CIRCUIT</div><h2>${esc(route.title)}</h2></div><div><button class="small quiet" data-action="edit-route" data-id="${route.id}">Edit</button><button class="small quiet danger" data-action="delete-route" data-id="${route.id}">Delete</button></div></div>${route.notes ? `<p class="prewrap tiny">${esc(route.notes)}</p>` : ""}<p class="tiny muted">Waypoints use one map revision. Segments are straight lines; no travel times, road directions or native navigation are calculated.</p><ol class="waypoints">${route.steps
          .map((step, i) => {
            const p = notebook.pins.find((p) => p.id === step.pinId);
            return `<li><div><strong>${esc(p.title)}</strong><div class="tiny muted">${p.discovered ? "Discovered" : "To discover"} · ${fixed(p.x)}, ${fixed(p.y)}</div><label class="pin-progress"><input type="checkbox" data-route-visit="${step.id}" data-route="${route.id}" ${step.visitedAt ? "checked" : ""}> Visited on this route</label><label class="tiny">Waypoint note<textarea id="step-${step.id}" data-step-note="${step.id}" data-route="${route.id}" maxlength="1000" aria-label="Waypoint ${i + 1} note">${esc(ui.pendingStepNotes?.[step.id] ?? step.note)}</textarea></label>${ui.pendingStepNotes?.[step.id] !== undefined && ui.pendingStepNotes[step.id] !== step.note ? '<p class="tiny danger">Unsaved note retained here. Copy it before reloading, or retry after resolving the save error.</p>' : ""}</div><div class="waypoint-actions"><button class="small icon" data-action="move-step" data-route="${route.id}" data-index="${i}" data-direction="-1" ${i === 0 ? "disabled" : ""} aria-label="Move waypoint ${i + 1} up">↑</button><button class="small icon" data-action="move-step" data-route="${route.id}" data-index="${i}" data-direction="1" ${i === route.steps.length - 1 ? "disabled" : ""} aria-label="Move waypoint ${i + 1} down">↓</button><button class="small quiet danger" data-action="remove-step" data-route="${route.id}" data-id="${step.id}" aria-label="Remove waypoint ${i + 1}">×</button></div></li>`;
          })
          .join(
            "",
          )}</ol><form id="add-waypoint" class="inline-form" data-route="${route.id}"><label>Add a place on this map<select name="pinId" required>${options(
          safePins().filter((p) => p.mapId === route.mapId),
          "",
          "Choose a place",
        )}</select></label><button class="primary" ${safePins().some((p) => p.mapId === route.mapId) ? "" : "disabled"}>Add waypoint</button></form></section><div style="margin-top:20px">${mapView(
          [
            ...new Map(
              route.steps.map((s) => {
                const p = notebook.pins.find((p) => p.id === s.pinId);
                return [p.id, p];
              }),
            ).values(),
          ],
          route,
        )}</div></div></div>`
      : empty(
          "Give your next visit a route",
          "Save an ordered list of places. Reorder with buttons, leave a note at each stop, and return to the same circuit next time.",
          '<button class="primary" data-action="new-route">Create a route</button>',
          "↝",
        ))
  );
}
function compareView() {
  const sessions = safeSessions(),
    pick = (selected) =>
      options(
        sessions.map((s) => ({
          id: s.id,
          title: `${s.label} · ${s.role} · ${s.build} · ${s.platform}`,
        })),
        selected,
        "Choose a run",
      );
  if (!sessions.some((s) => s.id === ui.before))
    ui.before = sessions.find((s) => s.role === "baseline")?.id || "";
  if (!sessions.some((s) => s.id === ui.after))
    ui.after = sessions.find((s) => s.role === "candidate")?.id || "";
  const before = sessions.find((s) => s.id === ui.before),
    after = sessions.find((s) => s.id === ui.after);
  let html =
    pageHead(
      "BEFORE / AFTER / WITH CONTEXT",
      "Compare runs",
      "Raw repeats side by side. Differences in setup stay visible; observations remain manual evidence.",
    ) +
    `<div class="compare-pickers"><label>Before / reference<select id="compare-before">${pick(ui.before)}</select></label><label>After / changed setup<select id="compare-after">${pick(ui.after)}</select></label></div>`;
  if (!before || !after)
    return (
      html +
      empty(
        "Two runs tell a better story",
        "Start a baseline and a candidate run from a scene, record your trials, then choose them here.",
        '<button class="primary" data-action="nav" data-view="journal">Open field journal</button>',
        "⇄",
      )
    );
  const comparison = compareSessions(before, after);
  html +=
    before.id === after.id
      ? '<div class="notice">You selected the same run twice. Choose a different run to compare.</div>'
      : `<div class="notice ${comparison.differences.length ? "" : "good-notice"}"><strong>${comparison.differences.length ? `${comparison.differences.length} context ${comparison.differences.length === 1 ? "difference" : "differences"} to consider.` : "Recorded context matches."}</strong> ${comparison.differences.length ? "Highlighted fields changed between runs. A result cannot be attributed to one change from these records alone." : "Matching text does not verify that the in-game conditions matched."} No statistical significance or native verification is implied.</div>`;
  const comparisonCard = (run, stats, label) =>
    `<section class="card"><div class="eyebrow">${label}</div><h2>${esc(run.label)}</h2><div class="tags">${tag(run.role, run.role)}${tag(run.build)}${tag(run.platform)}</div><div class="metrics"><span class="metric"><strong>${stats.total}</strong>repeats</span><span class="metric"><strong>${stats.pass}</strong>pass</span><span class="metric"><strong>${stats.fail}</strong>fail</span><span class="metric"><strong>${stats.inconclusive}</strong>inconclusive</span></div><p class="tiny muted">${stats.meanDuration !== null ? `Mean duration ${fixed(stats.meanDuration)}s · ${stats.measured} measured trials` : "No duration measurements recorded."}</p>${run.notes ? `<p class="tiny prewrap">${esc(run.notes)}</p>` : ""}</section>`;
  html += `<div class="comparison">${comparisonCard(before, comparison.before, "BEFORE")}${comparisonCard(after, comparison.after, "AFTER")}</div>`;
  if (comparison.durationDelta !== null)
    html += `<p class="tiny muted" style="margin-top:16px">After minus before, mean recorded duration: <strong>${comparison.durationDelta > 0 ? "+" : ""}${fixed(comparison.durationDelta)}s</strong>. Measured trials only; sample sizes may differ.</p>`;
  if (!comparison.timingComparable) html += '<p class="notice">Measurement clocks differ. Timing deltas are withheld; review game time, real time and manually measured attempts separately.</p>';
  const labels = {
    protocolTitle: "Protocol",
    location: "Location",
    build: "Build",
    platform: "Platform",
    configuration: "Configuration",
    conditions: "Conditions",
    trigger: "Trigger",
    expected: "Expected result",
    checklist: "Preflight checklist",
    targetRepeats: "Repeat target",
    eventProbe: "SDK event probe",
    measurementClock: "Measurement clock",
  };
  const contextValue = (run, key) =>
    key === "eventProbe"
      ? (()=>{const p=run.extensions?.fieldStudy?.probe;return p?.enabled===true?`${p.mode==="avoid"?"Avoid":"Expect"} ${String(p.event).replaceAll("_"," ")}${p.event==="wanted_changed"&&p.minWantedLevel>=0?` at level ≥ ${p.minWantedLevel}`:""} within ${p.windowMs/1000}s · ${p.requireChecklist?"fresh checklist required":"checklist optional"}`:"Manual attempts; probe disabled";})()
      : key === "measurementClock"
        ? ({game:"Game time · excludes pauses",real:"Real time · includes pauses"}[run.extensions?.fieldStudy?.clock] ?? "Manual / unspecified")
      : key === "checklist"
      ? run.checklist.map((c) => c.label).join("\n") || "No checklist"
      : run[key] || "Not specified";
  html += `<section class="card" style="margin-top:22px"><h2>Context ledger</h2><div class="overflow-table"><table class="compare-table"><thead><tr><th scope="col">Field</th><th scope="col">Before</th><th scope="col">After</th></tr></thead><tbody>${Object.entries(
    labels,
  )
    .map(
      ([key, label]) =>
        `<tr class="${comparison.differences.includes(key) ? "changed" : ""}"><th scope="row">${label}${comparison.differences.includes(key) ? " · changed" : ""}</th><td>${esc(contextValue(before, key))}</td><td>${esc(contextValue(after, key))}</td></tr>`,
    )
    .join(
      "",
    )}</tbody></table></div></section><section class="card"><h2>Trial observations</h2><div class="comparison">${[before, after].map((run) => `<div><h3>${esc(run.label)}</h3>${run.trials.length ? `<ol class="trial-list">${run.trials.map((t) => `<li><div class="trial-top">${tag(t.outcome, t.outcome)}<span>${t.duration !== null ? `${fixed(t.duration)}s · ` : ""}${esc(fmtDate(t.createdAt))}</span></div><p>${esc(t.observations)}</p></li>`).join("")}</ol>` : '<p class="tiny muted">No trials recorded.</p>'}</div>`).join("")}</div></section>`;
  return html + study.comparisonExtras(before, after);
}
function dataView() {
  const maps = notebook.maps,
    map = maps.find((m) => m.id === notebook.activeMapId);
  return (
    pageHead(
      "LOCAL / PORTABLE / YOURS",
      "Data & setup",
      "Keep a separate backup. Browser storage belongs to this browser profile and this exact address.",
    ) +
    `<div class="data-grid"><section class="card wide"><div class="eyebrow">GAMEPLAY FIELD STUDIES</div><h2>Carry your procedure into the session</h2><p>The experimental adapter retains capture/probe logic behind host authorization. The reviewed SDK cannot prove offline-story safety, so game operations are blocked while manual preparation, real-time notes and file exchange remain available. Export a procedure here; import its export-session.json through Import JSON to compare captured runs on a new abstract world grid.</p><div class="form-grid"><label>Visible scene<select id="game-study-scene">${options(safeScenes(), ui.sceneId, "Choose a scene")}</select></label><div><button data-action="export-game-study">Export study.json</button></div><label>New world-overlay namespace<input id="world-namespace" value="fieldjournal" maxlength="24" pattern="[a-z][a-z0-9_-]{0,23}"></label><div><button data-action="export-world-overlay">Export captured world pins</button></div></div><p class="tiny">Only captured world coordinates can return to the game adapter. Schematic pins are never guessed or reprojected into game coordinates. <a href="https://github.com/ImPanick/leonida-field-journal/blob/main/docs/game-adapter.md" target="_blank" rel="noreferrer">Adapter controls and installation</a></p></section><section class="card"><div class="eyebrow">PORTABLE NOTEBOOK</div><h2>Back up & restore</h2><p>A full backup includes every scene, run, place, route and spoiler. A view export includes only the records visible in that view and required place references.</p><div class="stack"><label><input type="checkbox" id="include-images" checked> Include local map images in full backup</label><button class="primary" data-action="export-full">Download full backup</button><button data-action="import">Import JSON…</button><button class="quiet" data-action="restore-backup">Restore previous local snapshot</button></div><p class="small-print" style="margin-top:15px">Import is validated before saving. Merge accepts new IDs and skips identical records; conflicting versions are refused. Replace is explicit. View exports omit local images.</p></section><section class="card"><div class="eyebrow">BROWSER STORAGE</div><h2>${store.durable ? "Saved on this device" : "Temporary session"}</h2><div class="storage-status"><p>${store.durable ? "IndexedDB stores complete snapshots in a single transaction. Another tab cannot silently overwrite this tab’s changes." : "Storage is unavailable. Keep this page open and download a full backup before closing."}</p><p id="storage-estimate" class="tiny">Storage estimate available on request.</p><button class="small" data-action="storage-info">Check storage & request persistence</button></div><p>Use the same browser profile and localhost port to return to this notebook. Private browsing, clearing site data or storage eviction can remove it.</p><p class="small-print">The previous valid snapshot is retained locally. It is not an external backup and may be lost with this browser’s data.</p></section>${study.recoveryPanel()}<section class="card"><div class="eyebrow">MAP REVISIONS</div><h2>A grid of your own</h2><label>Active map revision<select id="data-active-map">${options(maps, notebook.activeMapId)}</select></label><p><strong>${esc(map.name)}</strong><br>${esc(map.revision)}<br>${map.kind === "schematic" ? "Original abstract schematic" : map.image ? "Local image stored in this browser" : "Image absent; restore a backup with its image"}</p><button data-action="choose-map">＋ Add local map image</button><p class="small-print" style="margin-top:16px">PNG, JPEG or WebP; 2 MB maximum. A new image creates a new revision. Existing pins stay on their original map; no automatic reprojection. Coordinates are normalized independently on each axis (0–1000).</p><p class="small-print">User images are never uploaded by the app. Include only images you have permission to use and share.</p></section><section class="card"><div class="eyebrow">LEARN THE WORKFLOW</div><h2>Start with an example</h2><p>Add an invented scene, two runs, two places and a route. Examples are clearly labeled synthetic and contain no actual game facts.</p><button data-action="load-example">Add synthetic examples</button><p style="margin-top:22px">The browser companion works independently. Build labels and results are user supplied; the optional adapter retains safety-gated position/timing implementation; manual real-time notes remain available.</p><p class="small-print">The browser never connects to a game process. Captures arrive only through files you choose to import. Spoilers stay hidden until you enable them.</p></section><section class="card wide"><div class="help-title"><div><div class="eyebrow">HELP & COMPATIBILITY</div><h2>Small habits, better evidence.</h2></div></div><ul><li>Use one scene for a reproducible procedure. Capture exact build and platform; record your mod configuration, weather/time and reset steps.</li><li>Start a baseline run before a candidate run. Each run freezes the scene context; edits to a scene do not rewrite old runs.</li><li>Record failures and inconclusive attempts as well as passes. Browser trials use entered seconds; imported adapter trials retain their recorded game/real clock.</li><li>Map positions/routes may be manual or explicit captured-world snapshots. A scene linked to a hidden spoiler place is hidden too; a route containing a hidden spoiler waypoint is hidden in full.</li><li>Exports contain private notes. A full backup deliberately contains hidden spoilers; a filtered view packet follows the view’s spoiler setting.</li><li>Keyboard: use Tab to reach actions, Enter/Space to activate them, and Escape to close a dialog. Coordinate fields and route reorder buttons work without a pointer.</li></ul><p class="small-print">Community data candidate: <a href="https://github.com/fbritoferreira/gta6" target="_blank" rel="noreferrer">Open GTA 6 Map</a> advertises CC BY 4.0. Exact-file provenance has not been verified; no data, images or code from that project are bundled or fetched. The default field grid is original abstract artwork.</p></section><section class="card wide"><h2>Reset this notebook</h2><p>Download a full backup first. This removes all current records and local images; the immediately previous local snapshot remains recoverable.</p><button class="danger" data-action="reset">Reset notebook…</button></section></div>`
  );
}

function openDialog(title, body, submit = null) {
  const dialog = $("#editor");
  if (!dialog.open) {
    const node=document.activeElement;
    dialogReturnFocus={node,id:node?.id,action:node?.dataset?.action,recordId:node?.dataset?.id,view:node?.dataset?.view};
  }
  $("#dialog-content").innerHTML =
    `<div class="dialog-head"><h2 id="dialog-title">${esc(title)}</h2><button class="quiet icon" data-action="close-dialog" aria-label="Close dialog">×</button></div><div class="dialog-body">${body}</div>`;
  const form = dialog.querySelector("form");
  dialogBaseline = form ? JSON.stringify([...new FormData(form)]) : "";
  if (form && submit)
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const button = form.querySelector("[type=submit]");
      if (button) button.disabled = true;
      try {
        await submit(new FormData(form), form);
      } catch (error) {
        const target = dialog.querySelector(".form-error");
        if (target) target.textContent = error.message;
        else toast(error.message, true);
      } finally {
        if (button) button.disabled = false;
      }
    });
  if (!dialog.open) dialog.showModal();
  const input = dialog.querySelector(
    "input:not([type=checkbox]),select,textarea",
  );
  if (input) input.focus();
}
$("#editor").addEventListener("close", () => {
  if ($("#editor").open) return;
  const previous=dialogReturnFocus; dialogReturnFocus=null;
  const target=previous?.node?.isConnected ? previous.node
    : previous?.id ? document.getElementById(previous.id)
    : previous?.action ? [...document.querySelectorAll("[data-action]")].find(node=>node.dataset.action===previous.action&&node.dataset.id===previous.recordId&&node.dataset.view===previous.view)
    : null;
  (target||$("#main")).focus({preventScroll:true});
});
function field(
  label,
  name,
  value = "",
  { type = "text", wide = false, required = false, max = 6000, help = "" } = {},
) {
  return `<label class="${wide ? "wide" : ""}">${label}${required ? " *" : ""}${type === "textarea" ? `<textarea name="${name}" maxlength="${max}" ${required ? "required" : ""}>${esc(value)}</textarea>` : `<input name="${name}" type="${type}" value="${attr(value)}" maxlength="${max}" ${required ? "required" : ""}>`}${help ? `<small>${help}</small>` : ""}</label>`;
}
const formActions = (label = "Save", extra = "") =>
  `<p class="form-error" role="alert"></p><div class="form-actions">${extra}<button type="button" data-action="close-dialog">Cancel</button><button class="primary" type="submit">${label}</button></div>`;
const value = (form, name) => String(form.get(name) || "").trim();
const contextFields = (s) =>
  `${field("Game / application build", "build", s.build, { required: true, max: 80, help: "Your exact version label. Manual, not runtime verified." })}<label>Platform *<input name="platform" list="platforms" value="${attr(s.platform)}" maxlength="80" required><datalist id="platforms">${PLATFORMS.map((p) => `<option value="${attr(p)}"></option>`).join("")}</datalist></label>${field("Configuration / mod set", "configuration", s.configuration, { type: "textarea", help: "Versions, options, load order or “unmodified reference”." })}${field("Conditions", "conditions", s.conditions, { type: "textarea", help: "Time, weather, density, position and reset assumptions." })}${field("Trigger / reset steps", "trigger", s.trigger, { type: "textarea", wide: true, required: true })}${field("Expected result", "expected", s.expected, { type: "textarea", wide: true })}`;
const contextValues = (f) =>
  Object.fromEntries(
    [
      "build",
      "platform",
      "configuration",
      "conditions",
      "trigger",
      "expected",
    ].map((key) => [key, value(f, key)]),
  );
function sceneDialog(sceneId = "", pinId = "", template = null) {
  const s = notebook.scenes.find((s) => s.id === sceneId) ||
    (template ? { ...template, pinId: pinId || null } : null) || {
      title: "",
      pinId: pinId || null,
      build: "",
      platform: "",
      configuration: "",
      conditions: "",
      trigger: "",
      expected: "",
      notes: "",
      spoiler: false,
    };
  openDialog(
    sceneId ? "Edit scene protocol" : "New scene protocol",
    `<p>Define the repeatable procedure. Existing run snapshots stay unchanged when you edit it.</p><form><div class="form-grid">${field("Scene title", "title", s.title, { required: true, max: 120, wide: true })}<label class="wide">Place (optional)<select name="pinId">${options(safePins(), s.pinId, "No linked place")}</select></label>${contextFields(s)}${study.protocolFields(s)}${field("Notes", "notes", s.notes, { type: "textarea", wide: true })}<label class="check wide"><input type="checkbox" name="spoiler" ${
      s.spoiler ||
      Boolean(
        s.pinId &&
        !pinVisible(
          notebook.pins.find((p) => p.id === s.pinId),
          false,
          notebook,
        ),
      )
        ? "checked"
        : ""
    }> Contains spoilers</label></div>${formActions("Save scene")}</form>`,
    async (f) => {
      const timestamp = now(),
        record = {
          id: sceneId || uid(),
          title: value(f, "title"),
          pinId: value(f, "pinId") || null,
          ...contextValues(f),
          ...(s.extensions ? {extensions:structuredClone(s.extensions)} : {}),
          ...study.protocolValues(f, s),
          notes: value(f, "notes"),
          spoiler: f.has("spoiler"),
          createdAt: s.createdAt || timestamp,
          updatedAt: timestamp,
        };
      ui.sceneId = record.id;
      if (
        await commit((n) => {
          if (sceneId)
            n.scenes = n.scenes.map((s) => (s.id === sceneId ? record : s));
          else n.scenes.push(record);
          return n;
        }, "Scene saved.")
      )
        $("#editor").close();
    },
  );
}
function sessionDialog(sceneId) {
  const scene = notebook.scenes.find((s) => s.id === sceneId),
    pin = notebook.pins.find((p) => p.id === scene.pinId),
    first = !notebook.sessions.some((s) => s.sceneId === sceneId);
  openDialog(
    "Start a run",
    `<p>Freeze a copy of this protocol. Record a separate trial for every repeat.</p><form><div class="form-grid">${field("Run label", "label", "", { required: true, max: 120 })}<label>Role<select name="role"><option value="baseline" ${first ? "selected" : ""}>Baseline / reference</option><option value="candidate" ${!first ? "selected" : ""}>Candidate / changed setup</option></select></label>${contextFields(scene)}${study.protocolFields(scene)}${field("Run notes", "notes", "", { type: "textarea", wide: true })}</div>${formActions("Start run")}</form>`,
    async (f) => {
      const session = {
        id: uid(),
        sceneId,
        label: value(f, "label"),
        role: value(f, "role"),
        ...contextValues(f),
        ...(scene.extensions ? {extensions:structuredClone(scene.extensions)} : {}),
        ...study.protocolValues(f, scene),
        protocolTitle: scene.title,
        location: pin
          ? `${pin.title} · ${notebook.maps.find((m) => m.id === pin.mapId).name} · ${fixed(pin.x)}, ${fixed(pin.y)}`
          : "",
        notes: value(f, "notes"),
        spoiler:
          scene.spoiler || Boolean(pin && !pinVisible(pin, false, notebook)),
        createdAt: now(),
        trials: [],
      };
      if (
        await commit((n) => {
          n.sessions.push(session);
          return n;
        }, "Run started. Its context is frozen.")
      )
        $("#editor").close();
    },
  );
}
function trialDialog(runId) {
  const run = notebook.sessions.find((s) => s.id === runId);
  study.resetTimer();
  openDialog(
    `Record trial ${run.trials.length + 1}`,
    `<p>${esc(run.label)} · ${esc(run.build)} · ${esc(run.platform)}</p><form><div class="form-grid"><label>Observed result<select name="outcome"><option value="pass">Pass</option><option value="fail">Fail</option><option value="inconclusive">Inconclusive</option></select></label><label>Observed duration (seconds)<input type="number" name="duration" min="0" max="86400" step="0.01" placeholder="Optional"><small>Manually measured. Blank means unmeasured.</small></label>${study.trialExtras(run)}${field("Observations", "observations", "", { type: "textarea", required: true, wide: true, help: "What happened, including interruptions and unexpected behavior." })}</div>${formActions("Save trial")}</form>`,
    async (f) => {
      const trial = {
        id: uid(),
        outcome: value(f, "outcome"),
        duration:
          value(f, "duration") === "" ? null : Number(value(f, "duration")),
        observations: value(f, "observations"),
        ...study.trialValues(f, run),
        createdAt: now(),
      };
      if (
        await commit((n) => {
          n.sessions.find((s) => s.id === runId).trials.push(trial);
          return n;
        }, "Trial recorded.")
      )
        $("#editor").close();
    },
  );
}
function pinDialog(pinId = "", x = 500, y = 500, mapId = notebook.activeMapId) {
  const p = notebook.pins.find((p) => p.id === pinId) || {
    title: "",
    category: "Test site",
    layerId: DEFAULT_LAYER.id,
    tags: [],
    x,
    y,
    mapId,
    notes: "",
    spoiler: false,
  };
  if (pinId && isReadOnlyPin(p, notebook)) {
    const layer = notebook.layers.find((l) => l.id === p.layerId);
    openDialog(
      "Read-only overlay place",
      `<h3>${esc(p.title)}</h3><p class="prewrap">${esc(p.notes)}</p><p class="tiny">${esc(layer.namespace)} · ${esc(layer.source.name)} · ${esc(layer.source.revision)}<br>License claim: ${esc(layer.source.license)}</p><p class="tiny muted">The external record stays unchanged. Make an owned copy to track your own discoveries and study notes.</p><button class="primary" data-action="study-copy-pin" data-id="${p.id}">Add owned study copy</button>`,
    );
    return;
  }
  openDialog(
    pinId ? "Edit place" : "Add a place",
    `<p>${esc(notebook.maps.find((m) => m.id === p.mapId).name)} · coordinates 0–1000 on each axis. Pins stay bound to this map revision.</p><form><div class="form-grid">${field("Place name", "title", p.title, { max: 120, required: true, wide: true })}<label>Category<input name="category" list="pin-categories" maxlength="80" value="${attr(p.category)}" required><datalist id="pin-categories">${CATEGORIES.map((x) => `<option value="${attr(x)}"></option>`).join("")}</datalist></label><label>Owned layer<select name="layerId">${options(
      notebook.layers.filter(
        (l) => !l.readOnly && (notebook.settings.spoilers || !l.spoiler),
      ),
      p.layerId,
    )}</select></label>${field("Tags (comma separated)", "tags", (p.tags ?? []).join(", "), { max: 500, wide: true })}<label>X coordinate<input type="number" name="x" value="${p.x}" min="0" max="1000" step="0.1" required></label><label>Y coordinate<input type="number" name="y" value="${p.y}" min="0" max="1000" step="0.1" required></label>${field("Notes", "notes", p.notes, { type: "textarea", wide: true })}<label class="check wide"><input type="checkbox" name="spoiler" ${p.spoiler ? "checked" : ""}> Contains spoilers</label></div>${formActions("Save place", pinId ? `<button type="button" class="danger quiet" data-action="delete-pin" data-id="${pinId}">Delete place…</button>` : "")}</form>`,
    async (f) => {
      const timestamp = now(),
        record = {
          ...p,
          id: pinId || uid(),
          title: value(f, "title"),
          category: value(f, "category"),
          layerId: value(f, "layerId"),
          tags: [
            ...new Set(
              value(f, "tags")
                .split(",")
                .map((x) => x.trim())
                .filter(Boolean),
            ),
          ],
          x: Number(f.get("x")),
          y: Number(f.get("y")),
          notes: value(f, "notes"),
          spoiler: f.has("spoiler"),
          discovered: p.discovered || false,
          discoveryLog: p.discoveryLog || [],
          createdAt: p.createdAt || timestamp,
          updatedAt: timestamp,
        };
      if (
        await commit((n) => {
          if (pinId) n.pins = n.pins.map((p) => (p.id === pinId ? record : p));
          else n.pins.push(record);
          return n;
        }, "Place saved.")
      )
        $("#editor").close();
    },
  );
}
function routeDialog(routeId = "") {
  const r = notebook.routes.find((r) => r.id === routeId) || {
    title: "",
    mapId: notebook.activeMapId,
    notes: "",
    spoiler: false,
    steps: [],
  };
  openDialog(
    routeId ? "Edit route" : "New route",
    `<p>Plan a manual circuit. Waypoints must belong to one map revision.</p><form><div class="form-grid">${field("Route title", "title", r.title, { max: 120, required: true, wide: true })}<label class="wide">Map revision<select name="mapId" ${routeId ? "disabled" : ""}>${options(notebook.maps, r.mapId)}</select></label>${field("Route notes", "notes", r.notes, { type: "textarea", wide: true })}<label class="check wide"><input type="checkbox" name="spoiler" ${r.spoiler ? "checked" : ""}> Contains spoilers</label></div>${formActions("Save route")}</form>`,
    async (f) => {
      const record = {
        ...r,
        id: routeId || uid(),
        title: value(f, "title"),
        mapId: routeId ? r.mapId : value(f, "mapId"),
        notes: value(f, "notes"),
        spoiler: f.has("spoiler"),
        createdAt: r.createdAt || now(),
      };
      ui.routeId = record.id;
      if (
        await commit((n) => {
          if (routeId)
            n.routes = n.routes.map((r) => (r.id === routeId ? record : r));
          else n.routes.push(record);
          return n;
        }, "Route saved.")
      )
        $("#editor").close();
    },
  );
}
function download(packet, name) {
  const blob = new Blob([JSON.stringify(packet) + "\n"], {
      type: "application/json",
    }),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = `leonida-journal-${name}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadNamed(packet, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(packet) + "\n"], {type: "application/json"}));
  const link = document.createElement("a"); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function importDialog(incoming, game = false) {
  pendingImport = incoming;
  openDialog(
    "Review import",
    `<p>This file passed format, size and reference validation. No current records have changed.</p>${game ? '<p class="notice">Game capture becomes a separate, read-only snapshot and new abstract world grid. Merge preserves your existing records and visibility profile. A changed capture creates a new snapshot. Select Captured world grid under Active map revision to view places. Imported measurements do not authenticate a game runtime.</p>' : ''}<div class="metrics">${[
      ["Scenes", incoming.scenes.length],
      ["Runs", incoming.sessions.length],
      ["Places", incoming.pins.length],
      ["Routes", incoming.routes.length],
      ["Templates", incoming.templates.length],
      ["Tracks", incoming.tracks.length],
      ["Layers", incoming.layers.length],
      ["Profiles", incoming.profiles.length],
    ]
      .map(
        ([label, count]) =>
          `<span class="metric"><strong>${count}</strong>${label}</span>`,
      )
      .join(
        "",
      )}</div><p>Merge adds new IDs and skips identical records. Conflicting versions are refused.</p>${game ? '' : '<p class="notice">Replace accepts this file as the entire notebook, including hidden spoilers. A filtered packet may omit records or images. Download a full backup before replacing.</p><p><label class="tiny"><input type="checkbox" id="confirm-replace"> I intend to replace the entire current notebook.</label></p>'}<button data-action="export-full">Download current full backup</button><p class="form-error" role="alert"></p><div class="form-actions"><button data-action="close-dialog">Cancel</button><button class="primary" data-action="merge-import">Merge new records</button>${game ? '' : '<button class="danger" data-action="replace-import" disabled>Replace notebook</button>'}</div>`,
  );
}

const study = createStudyUI({
  ui,
  esc,
  options,
  tag,
  fixed,
  fmtDate,
  pageHead,
  field,
  formActions,
  value,
  contextFields,
  contextValues,
  commit,
  openDialog,
  toast,
  render,
  mapView,
  sceneDialog,
  getNotebook: () => notebook,
  getStore: () => store,
});

document.addEventListener("click", async (e) => {
  const target = e.target.closest("[data-action]");
  if (!target || !notebook) return;
  const { action, id, view } = target.dataset;
  try {
    if (await study.action(action, target)) return;
    if (action === "nav") {
      ui.view = view;
      ui.fogMark = false;
      location.hash = view;
      render(true);
    } else if (action === "new-scene") sceneDialog();
    else if (action === "edit-scene") sceneDialog(id);
    else if (action === "scene-at-pin") {
      ui.view = "journal";
      render();
      sceneDialog("", id);
    } else if (action === "select-scene") {
      ui.sceneId = id;
      render();
    } else if (action === "new-session") sessionDialog(id);
    else if (action === "new-trial") trialDialog(id);
    else if (action === "close-dialog") $("#editor").close();
    else if (action === "clear-filters") {
      ui.filters.query = "";
      ui.filters.build = "";
      ui.filters.platform = "";
      render();
    } else if (action === "new-pin") pinDialog();
    else if (action === "edit-pin") pinDialog(id);
    else if (action === "new-route") routeDialog();
    else if (action === "edit-route") routeDialog(id);
    else if (action === "select-route") {
      ui.routeId = id;
      render();
    } else if (action === "delete-scene") {
      const s = notebook.scenes.find((s) => s.id === id),
        count = notebook.sessions.filter((r) => r.sceneId === id).length;
      if (
        confirm(
          `Delete “${s.title}” and its ${count} runs with all trials? Places and routes are kept.`,
        )
      )
        await commit((n) => {
          n.scenes = n.scenes.filter((s) => s.id !== id);
          n.sessions = n.sessions.filter((r) => r.sceneId !== id);
          return n;
        }, "Scene and runs deleted.");
    } else if (action === "delete-trial") {
      if (
        confirm(
          "Delete this trial? It will no longer contribute to repeat counts.",
        )
      )
        await commit((n) => {
          const r = n.sessions.find((s) => s.id === target.dataset.run);
          r.trials = r.trials.filter((t) => t.id !== id);
          return n;
        }, "Trial deleted.");
    } else if (action === "delete-pin") {
      if (
        isReadOnlyPin(
          notebook.pins.find((p) => p.id === id),
          notebook,
        )
      )
        throw new Error(
          "External overlay records are read-only. Add an owned study copy instead.",
        );
      if (
        confirm(
          "Delete this place? Linked scene protocols will be unlinked and its route waypoints removed. Previous run location snapshots are kept.",
        )
      )
        if (await commit((n) => deletePin(n, id), "Place deleted."))
          $("#editor").close();
    } else if (action === "delete-route") {
      if (confirm("Delete this route? Its places will be kept."))
        await commit((n) => {
          n.routes = n.routes.filter((r) => r.id !== id);
          return n;
        }, "Route deleted.");
    } else if (action === "move-step")
      await commit((n) => {
        const r = n.routes.find((r) => r.id === target.dataset.route),
          i = Number(target.dataset.index),
          j = i + Number(target.dataset.direction);
        if (j >= 0 && j < r.steps.length)
          [r.steps[i], r.steps[j]] = [r.steps[j], r.steps[i]];
        return n;
      }, "Waypoint reordered.");
    else if (action === "remove-step")
      await commit((n) => {
        const r = n.routes.find((r) => r.id === target.dataset.route);
        const removed = r.steps.find((s) => s.id === id);
        r.spoiler ||= Boolean(
          n.pins.find((p) => p.id === removed?.pinId)?.spoiler,
        );
        r.steps = r.steps.filter((s) => s.id !== id);
        return n;
      }, "Waypoint removed.");
    else if (action === "load-example") {
      if (
        notebook.scenes.some(
          (s) => s.title === "Synthetic · pedestrian crossing",
        )
      ) {
        toast("Synthetic examples are already in this notebook.");
        return;
      }
      await commit(
        (n) => mergeNotebooks(n, syntheticNotebook()),
        "Synthetic examples added. All example results are invented.",
      );
    } else if (action === "export-view") {
      await saveQueue;
      if (ui.view === "data") {
        download(
          exportPacket(notebook, {
            full: true,
            images: $("#include-images")?.checked ?? true,
          }),
          "full-backup",
        );
        toast("Full backup downloaded, including hidden spoilers.");
      } else {
        download(
          exportPacket(notebook, {
            view:
              ui.view === "routes" && ui.routeMode === "tracks"
                ? "tracks"
                : ui.view,
            trackId: ui.trackId,
            filters: ui.filters,
            routeId: ui.routeId,
            sessionIds: [ui.before, ui.after],
          }),
          "view",
        );
        toast("View exported. Local map images were omitted.");
      }
    } else if (action === "export-game-study") {
      const scene = safeScenes().find(s => s.id === $("#game-study-scene").value);
      downloadNamed(exportGameStudy(scene), "study.json");
      toast("Study exported. Copy study.json into this mod’s own folder, then import it from Study setup.");
    } else if (action === "export-world-overlay") {
      downloadNamed(exportWorldOverlay(safePins(), $("#world-namespace").value.trim()), "overlay.json");
      toast("Visible captured world pins exported; review provenance before sharing.");
    } else if (action === "export-full") {
      await saveQueue;
      download(
        exportPacket(notebook, {
          full: true,
          images: $("#include-images")?.checked ?? true,
        }),
        "full-backup",
      );
      toast("Full backup downloaded, including hidden spoilers.");
    } else if (action === "import") {
      $("#import-file").value = "";
      $("#import-file").click();
    } else if (action === "merge-import" || action === "replace-import") {
      if (!pendingImport) return;
      if (action === "replace-import" && !$("#confirm-replace").checked) return;
      const incoming = structuredClone(pendingImport);
      incoming.settings.spoilers = false;
      if (
        await commit(
          (n) =>
            action === "merge-import"
              ? {
                  ...mergeNotebooks(n, incoming),
                  settings: { spoilers: false },
                }
              : incoming,
          "Notebook imported. Spoilers are hidden.",
        )
      ) {
        pendingImport = null;
        $("#editor").close();
      }
    } else if (action === "restore-backup") {
      const previous = await store.backup();
      if (!previous) {
        toast("No previous valid snapshot is available.", true);
        return;
      }
      if (
        confirm(
          "Restore the immediately previous local snapshot? The current snapshot becomes the previous snapshot.",
        )
      )
        await commit(() => previous, "Previous snapshot restored.");
    } else if (action === "choose-map") {
      $("#map-file").value = "";
      $("#map-file").click();
    } else if (action === "storage-info") {
      const estimate = await navigator.storage?.estimate?.(),
        persisted = await navigator.storage?.persist?.();
      $("#storage-estimate").textContent =
        `${estimate ? `${fixed((estimate.usage || 0) / 1_000_000)} MB used of approximately ${fixed((estimate.quota || 0) / 1_000_000)} MB available. ` : ""}${persisted ? "Persistent storage granted." : "Persistent storage was not granted or is unavailable. Keep external backups."}`;
    } else if (action === "reset") {
      if (
        confirm(
          "Reset all current scenes, runs, trials, places, routes and local images? Download a full backup first.",
        )
      )
        await commit(
          () => blankNotebook(),
          "Notebook reset. Previous local snapshot retained.",
        );
    }
  } catch (error) {
    toast(error.message, true);
  }
});
document.addEventListener("input", (e) => {
  if (e.target.dataset.filter) {
    ui.filters[e.target.dataset.filter] = e.target.value;
    ui.observationPage = 0;
    ui.pinPage = 0;
    ui.scenePage = 0;
    render();
  }
});
document.addEventListener("change", async (e) => {
  const t = e.target;
  try {
    if (await study.change(t)) return;
    if (t.id === "spoilers") {
      const requested = t.checked;
      await commit(
        (n) => {
          n.settings.spoilers = requested;
          return n;
        },
        requested
          ? "Spoilers are visible. View exports may now include them."
          : "Spoilers hidden.",
      );
    } else if (t.dataset.filter) {
      ui.filters[t.dataset.filter] = t.value;
      ui.observationPage = 0;
      ui.pinPage = 0;
      ui.scenePage = 0;
      render();
    } else if (t.id === "active-map" || t.id === "data-active-map") {
      await commit((n) => {
        n.activeMapId = t.value;
        return n;
      }, "Map revision changed. Existing pin coordinates were preserved.");
    } else if (t.dataset.discover) {
      if (
        isReadOnlyPin(
          notebook.pins.find((p) => p.id === t.dataset.discover),
          notebook,
        )
      ) {
        render();
        throw new Error(
          "External overlay progress is read-only. Add an owned study copy.",
        );
      }
      const discovered = t.checked;
      await commit(
        (n) => {
          const p = n.pins.find((p) => p.id === t.dataset.discover);
          p.discovered = discovered;
          p.updatedAt = now();
          p.discoveryLog.push({ at: p.updatedAt, discovered });
          return n;
        },
        discovered
          ? "Discovery recorded."
          : "Progress reset; discovery history kept.",
      );
    } else if (t.id === "compare-before") {
      ui.before = t.value;
      render();
    } else if (t.id === "compare-after") {
      ui.after = t.value;
      render();
    } else if (t.dataset.stepNote) {
      const note = t.value,
        stepId = t.dataset.stepNote;
      ui.pendingStepNotes ??= {};
      ui.pendingStepNotes[stepId] = note;
      const saved = await commit((n) => {
        const r = n.routes.find((r) => r.id === t.dataset.route);
        r.steps.find((s) => s.id === stepId).note = note;
        return n;
      }, "Waypoint note saved.");
      if (saved) delete ui.pendingStepNotes[stepId];
    } else if (t.id === "confirm-replace")
      document.querySelector('[data-action="replace-import"]').disabled =
        !t.checked;
    else if (t.id === "import-file" && t.files[0]) {
      const file = t.files[0];
      if (file.size > 12_000_000)
        throw new Error("Import is too large (12 MB maximum).");
      const raw = await file.text(), parsed = JSON.parse(raw);
      if (parsed?.format === "leonida-field-journal-game") importDialog(importGameJournal(parsed), true);
      else importDialog(parsePacket(raw));
    } else if (t.id === "map-file" && t.files[0]) await importMap(t.files[0]);
  } catch (error) {
    toast(error.message, true);
  }
});
document.addEventListener("submit", async (e) => {
  if (["track-coordinate", "fog-coordinate"].includes(e.target.id)) {
    e.preventDefault();
    await study.submit(e.target);
    return;
  }
  if (e.target.id !== "add-waypoint") return;
  e.preventDefault();
  const f = new FormData(e.target),
    routeId = e.target.dataset.route,
    pinId = value(f, "pinId");
  if (!pinId) return;
  await commit((n) => {
    const route = n.routes.find((r) => r.id === routeId);
    route.steps.push({ id: uid(), pinId, note: "" });
    route.spoiler ||= n.pins.find((p) => p.id === pinId).spoiler;
    return n;
  }, "Waypoint added.");
});
document.addEventListener("click", async (e) => {
  const stage = e.target.closest("#map-stage");
  if (!stage || e.target.closest("button") || !notebook) return;
  const rect = stage.getBoundingClientRect();
  const x = Math.round(((e.clientX - rect.left) / rect.width) * 10000) / 10,
    y = Math.round(((e.clientY - rect.top) / rect.height) * 10000) / 10;
  if (await study.mapClick(stage, x, y)) return;
  pinDialog(
    "",
    Math.round(((e.clientX - rect.left) / rect.width) * 10000) / 10,
    Math.round(((e.clientY - rect.top) / rect.height) * 10000) / 10,
    stage.dataset.map,
  );
});
async function importMap(file) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 2_000_000
  )
    throw new Error("Choose a PNG, JPEG or WebP image no larger than 2 MB.");
  if (notebook.maps.length >= 32)
    throw new Error(
      "This notebook already has 32 map revisions. Export a backup and start a separate notebook.",
    );
  const url = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("Could not read image."));
    r.readAsDataURL(file);
  });
  const image = new Image();
  image.src = url;
  await image.decode();
  if (image.naturalWidth > 20000 || image.naturalHeight > 20000)
    throw new Error("Image dimensions must be at most 20,000 pixels per axis.");
  openDialog(
    "Name this map revision",
    `<p>This image stays local. Existing pins remain on their original map revision.</p><form><div class="form-grid">${field("Map name", "name", file.name.slice(0, 120), { max: 120, required: true, wide: true })}${field("Revision label", "revision", `Local image · ${new Date().toISOString().slice(0, 10)}`, { max: 120, required: true, wide: true })}</div>${formActions("Add map revision")}</form>`,
    async (f) => {
      const map = {
        id: uid(),
        name: value(f, "name"),
        revision: value(f, "revision"),
        kind: "image",
        image: url,
        width: image.naturalWidth,
        height: image.naturalHeight,
      };
      if (
        await commit((n) => {
          n.maps.push(map);
          n.activeMapId = map.id;
          return n;
        }, "New map revision added. Existing pins stayed on their maps.")
      )
        $("#editor").close();
    },
  );
}
window.addEventListener("beforeunload", (e) => {
  const form = document.querySelector("#editor[open] form");
  const dirty =
    form && JSON.stringify([...new FormData(form)]) !== dialogBaseline;
  const pending = Object.entries(ui.pendingStepNotes ?? {}).some(
    ([id, text]) => {
      const step = notebook?.routes
        .flatMap((r) => r.steps)
        .find((s) => s.id === id);
      return step && step.note !== text;
    },
  );
  if (dirty || pending) {
    e.preventDefault();
    e.returnValue = "";
  }
});
window.addEventListener("hashchange", () => {
  const view = location.hash.slice(1);
  // Navigation already renders synchronously. Its delayed hash event must not
  // replace a restored dialog opener or interrupt the next keyboard action.
  if (view === ui.view) return;
  if (
    [
      "journal",
      "places",
      "routes",
      "compare",
      "data",
      "overview",
      "templates",
      "observations",
    ].includes(view)
  ) {
    ui.view = view;
    if (notebook) render();
  }
});
async function boot() {
  try {
    store = await openNotebookStore();
    notebook = validateNotebook(store.notebook);
    warning(store.warning);
    const view = location.hash.slice(1);
    if (
      [
        "journal",
        "places",
        "routes",
        "compare",
        "data",
        "overview",
        "templates",
        "observations",
      ].includes(view)
    )
      ui.view = view;
    render();
    if ("serviceWorker" in navigator) {
      try {
        await navigator.serviceWorker.register("./sw.js");
        await navigator.serviceWorker.ready;
        $("#offline-status").textContent = "Offline app shell ready";
      } catch {
        $("#offline-status").textContent =
          "Offline shell unavailable · keep local server running";
      }
    } else
      $("#offline-status").textContent =
        "Offline shell unavailable · keep local server running";
  } catch (error) {
    $("#main").textContent =
      `Could not open the notebook: ${error.message}. Stored data was not changed.`;
    warning(
      "Open in a current browser at http://localhost. See installation documentation for recovery.",
    );
  }
}
boot();
