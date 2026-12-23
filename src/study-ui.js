import {
  uid,
  now,
  blankNotebook,
  DEFAULT_LAYER,
  LAYER_COLORS,
  activeProfile,
  fogCells,
  noteExploredArea,
  filteredObservations,
  filteredScenes,
  matchingSessions,
  pinVisible,
  trackVisible,
  isReadOnlyPin,
  importOverlay,
  exportOverlay,
  exportPacket,
} from "./model.js";
import { trialStats, observationsCSV, gridTrackLength } from "./analysis.js";

export function createStudyUI(c) {
  const {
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
  } = c;
  const n = () => c.getNotebook(),
    $ = (s) => document.querySelector(s);
  Object.assign(ui, {
    observationPage: 0,
    pinPage: 0,
    scenePage: 0,
    trackId: "",
    routeMode: "routes",
    fogMark: false,
  });
  Object.assign(ui.filters, {
    observationQuery: "",
    outcome: "",
    severity: "",
    tag: "",
    from: "",
    to: "",
    sceneId: "",
    layerId: "",
    templateQuery: "",
  });
  const downloadText = (text, name, type = "text/plain") => {
    const url = URL.createObjectURL(new Blob([text], { type })),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const safePins = () =>
    n().pins.filter((p) => pinVisible(p, n().settings.spoilers, n()));
  const safeRuns = () => {
    const ids = new Set(filteredScenes(n()).map((s) => s.id));
    return n().sessions.filter(
      (s) => (n().settings.spoilers || !s.spoiler) && ids.has(s.sceneId),
    );
  };
  const parseTags = (s) => [
    ...new Map(
      s
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => [x.toLocaleLowerCase(), x]),
    ).values(),
  ];
  function protocolFields(s) {
    return `<label>Repeat target<input name="targetRepeats" type="number" min="1" max="1000" required value="${s.targetRepeats ?? 3}"></label>${field("Tags (comma separated)", "tags", (s.tags ?? []).join(", "), { max: 500 })}${field("Preflight / reset checklist (one step per line)", "checklist", (s.checklist ?? []).map((x) => x.label).join("\n"), { type: "textarea", wide: true, max: 12000, help: "Up to 40 steps. Every trial records which steps you confirmed." })}`;
  }
  function protocolValues(f, previous = {}) {
    const labels = [
      ...new Set(
        value(f, "checklist")
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    ];
    return {
      ...(previous.extensions ? {extensions: structuredClone(previous.extensions)} : {}),
      targetRepeats: Number(value(f, "targetRepeats") || 3),
      tags: parseTags(value(f, "tags")),
      checklist: labels.map((label) => ({
        id: previous.checklist?.find((x) => x.label === label)?.id ?? uid(),
        label,
      })),
    };
  }
  function trialExtras(run) {
    return `${field("Event / trigger label", "event", "", { max: 120 })}<label>Severity<select name="severity">${options(["observation", "minor", "major", "critical"], "observation")}</select></label>${field("Trial tags (comma separated)", "tags", "", { max: 500, wide: true })}${run.checklist.length ? `<fieldset class="wide checklist"><legend>Confirm this attempt’s preflight</legend>${run.checklist.map((x) => `<label class="check"><input type="checkbox" name="check_${x.id}"> ${esc(x.label)}</label>`).join("")}<small>Unchecked steps stay visible as incomplete evidence; recording is still allowed.</small></fieldset>` : ""}<div class="wide timer-row"><button type="button" data-action="study-stopwatch">Start browser stopwatch</button><span class="tiny muted">Optional elapsed-time aid; no game telemetry.</span></div>`;
  }
  function trialValues(f, run) {
    return {
      event: value(f, "event"),
      severity: value(f, "severity") || "observation",
      tags: parseTags(value(f, "tags")),
      checks: run.checklist.map((x) => ({
        ...x,
        checked: f.has("check_" + x.id),
      })),
      annotations: [],
    };
  }
  function runProgress(run) {
    const target = run.targetRepeats,
      complete = run.trials.length,
      flag = run.trials.filter((t) => t.checks.some((x) => !x.checked)).length;
    return `<div class="run-progress"><label>Repeat plan <strong>${complete} / ${target}</strong><progress max="${target}" value="${Math.min(complete, target)}">${complete} of ${target}</progress></label><span class="tiny muted">${run.checklist.length} frozen checklist steps${flag ? ` · ${flag} trials with incomplete preflight` : ""}</span></div>`;
  }
  function trialDetails(t, run) {
    return `<div class="tags">${t.event ? tag(t.event) : ""}${t.severity !== "observation" ? tag(t.severity, t.severity === "critical" ? "fail" : "") : ""}${t.tags.map((x) => tag(x)).join("")}${t.checks.some((x) => !x.checked) ? tag("Incomplete preflight", "fail") : ""}</div>${t.annotations.map((a) => `<blockquote class="follow-up"><small>${esc(fmtDate(a.createdAt))}</small><p>${esc(a.text)}</p></blockquote>`).join("")}<button class="link-button" data-action="study-note" data-run="${run.id}" data-id="${t.id}">Add follow-up note</button>`;
  }
  function metric(label, v) {
    return `<span class="metric"><strong>${v}</strong>${label}</span>`;
  }
  function durationChart(before, after) {
    const runs = [before, after],
      all = runs.flatMap((s) =>
        s.trials.map((t) => t.duration).filter((x) => x !== null),
      ),
      max = Math.max(1, ...all),
      limit = 200;
    return `<figure class="duration-chart"><figcaption>Measured duration by attempt <small>(seconds; first ${limit} attempts per run)</small></figcaption><svg viewBox="0 0 680 230" role="img" aria-label="Duration sequence. Before uses circles, after uses squares. Detailed values follow in the measurement table."><path d="M45 15V195H665" fill="none" stroke="#9ba991"/><text x="6" y="22">${fixed(max)}</text><text x="18" y="198">0</text><text x="48" y="222">Attempt 1</text>${runs
      .map((s, r) => {
        const points = s.trials
            .slice(0, limit)
            .map((t, i) =>
              t.duration === null
                ? null
                : {
                    x:
                      50 +
                      (i * 610) /
                        Math.max(
                          1,
                          Math.min(
                            limit,
                            Math.max(before.trials.length, after.trials.length),
                          ) - 1,
                        ),
                    y: 195 - (t.duration / max) * 170,
                  },
            )
            .filter(Boolean),
          color = r ? "#a34b2d" : "#183b36";
        return points
          .map((p) =>
            r
              ? `<rect x="${p.x - 3}" y="${p.y - 3}" width="6" height="6" fill="${color}"/>`
              : `<circle cx="${p.x}" cy="${p.y}" r="3.5" fill="${color}"/>`,
          )
          .join("");
      })
      .join(
        "",
      )}</svg><div class="chart-legend"><span>● Before</span><span>■ After</span></div></figure>`;
  }
  function comparisonExtras(before, after) {
    const a = trialStats(before.trials),
      b = trialStats(after.trials),
      rate = (s) =>
        s.passRate === null ? "Unmeasured" : fixed(s.passRate * 100) + "%",
      duration = (s) => (s === null ? "—" : fixed(s) + "s");
    return `<section class="card study-analysis"><div class="eyebrow">DESCRIPTIVE EVIDENCE</div><h2>Repeat analysis</h2><p class="tiny muted">Pass rate uses conclusive attempts only. Inconclusive attempts and incomplete preflight remain in the record. These summaries do not establish causation or significance.</p><div class="comparison">${[
      [before, a, "Before"],
      [after, b, "After"],
    ]
      .map(
        ([r, s, label]) =>
          `<div><h3>${label} · ${esc(r.label)}</h3><div class="metrics">${metric("conclusive pass rate", rate(s))}${metric("conclusive attempts", s.conclusive)}${metric("incomplete preflight", s.incompleteChecks)}</div><dl class="stat-list"><div><dt>Measured attempts</dt><dd>${s.durations.count}</dd></div><div><dt>Median</dt><dd>${duration(s.durations.median)}</dd></div><div><dt>Range</dt><dd>${duration(s.durations.min)} – ${duration(s.durations.max)}</dd></div><div><dt>90th percentile</dt><dd>${duration(s.durations.p90)}</dd></div><div><dt>Sample deviation</dt><dd>${duration(s.durations.sampleDeviation)}</dd></div></dl></div>`,
      )
      .join(
        "",
      )}</div>${a.passRate !== null && b.passRate !== null ? `<p class="notice">Observed pass-rate difference (after − before): <strong>${fixed((b.passRate - a.passRate) * 100)} percentage points</strong>. These are separate run records; independence, pairing and an uncertainty model have not been established.</p>` : ""}${durationChart(before, after)}<details><summary>Measurement table</summary><div class="overflow-table"><table class="compare-table"><thead><tr><th>Run</th><th>Attempt</th><th>Result</th><th>Seconds</th><th>Preflight</th></tr></thead><tbody>${[before, after].flatMap((r) => r.trials.slice(0, 200).map((t, i) => `<tr><td>${esc(r.label)}</td><td>${i + 1}</td><td>${esc(t.outcome)}</td><td>${t.duration === null ? "Unmeasured" : fixed(t.duration)}</td><td>${t.checks.every((c) => c.checked) ? "Complete" : "Incomplete"}</td></tr>`)).join("")}</tbody></table></div><p class="tiny muted">Table limited to 200 attempts per run; JSON and observation CSV retain all matching records.</p></details><button class="quiet" data-action="study-print">Print comparison</button></section>`;
  }
  function overviewView() {
    const scenes = filteredScenes(n(), ui.filters),
      runs = scenes.flatMap((s) => matchingSessions(n(), s, ui.filters)),
      trials = runs.flatMap((s) => s.trials),
      stats = trialStats(trials),
      pins = safePins().filter((p) => !isReadOnlyPin(p, n())),
      found = pins.filter((p) => p.discovered).length;
    const builds = new Map();
    for (const r of runs) {
      const list = builds.get(r.build) || [];
      list.push(...r.trials);
      builds.set(r.build, list);
    }
    return (
      pageHead(
        "PLAN / MEASURE / UNDERSTAND",
        "Study overview",
        "Your manual evidence and exploration progress. Fog visibility is independent of both.",
      ) +
      `<div class="summary-cards"><article class="card">${metric("visible scenes", scenes.length)}</article><article class="card">${metric("recorded attempts", stats.total)}</article><article class="card">${metric("conclusive pass rate", stats.passRate === null ? "—" : fixed(stats.passRate * 100) + "%")}</article><article class="card">${metric("owned places discovered", `${found} / ${pins.length}`)}</article></div><div class="data-grid"><section class="card"><h2>Outcome ledger</h2><div class="outcome-bars" role="img" aria-label="${stats.pass} pass, ${stats.fail} fail, ${stats.inconclusive} inconclusive">${["pass", "fail", "inconclusive"].map((key) => `<div><span>${key}</span><progress max="${Math.max(1, stats.total)}" value="${stats[key]}"></progress><strong>${stats[key]}</strong></div>`).join("")}</div><p class="tiny muted">${stats.incompleteChecks} attempts had incomplete preflight. No runtime result is automatically verified.</p><h3>By build</h3><div class="overflow-table"><table class="compare-table"><thead><tr><th>Build</th><th>Pass</th><th>Fail</th><th>Inconclusive</th></tr></thead><tbody>${
        [...builds]
          .map(([build, trials]) => {
            const s = trialStats(trials);
            return `<tr><th scope="row">${esc(build)}</th><td>${s.pass}</td><td>${s.fail}</td><td>${s.inconclusive}</td></tr>`;
          })
          .join("") || '<tr><td colspan="4">No recorded trials.</td></tr>'
      }</tbody></table></div></section><section class="card"><h2>Repeat plans</h2>${
        runs
          .slice(0, 50)
          .map((r) => `<h3>${esc(r.label)}</h3>${runProgress(r)}`)
          .join("") ||
        '<p class="muted">Create a scene and start a run to set a repeat target.</p>'
      }<p class="tiny muted">First 50 matching runs. Journal build/platform filters also scope this overview; place discovery totals include all visible owned places.</p><button data-action="nav" data-view="journal">Open field journal</button></section></div>`
    );
  }
  function observationsView() {
    const rows = filteredObservations(n(), ui.filters),
      page = Math.min(
        ui.observationPage,
        Math.max(0, Math.ceil(rows.length / 50) - 1),
      );
    ui.observationPage = page;
    const runs = safeRuns(),
      scenes = filteredScenes(n());
    return (
      pageHead(
        "FIND / REVIEW / ANNOTATE",
        "Observations",
        "Filter raw attempts and follow-up notes. Every row retains its run context.",
        '<button data-action="study-csv">Export filtered CSV</button>',
      ) +
      `<div class="filterbar"><label>Search observations<input id="observation-query" data-filter="observationQuery" type="search" value="${esc(ui.filters.observationQuery)}" placeholder="Event, observation, note or tag…"></label><label>Outcome<select data-filter="outcome" id="outcome-filter">${options(["pass", "fail", "inconclusive"], ui.filters.outcome, "All outcomes")}</select></label><label>Severity<select data-filter="severity" id="severity-filter">${options(["observation", "minor", "major", "critical"], ui.filters.severity, "All severities")}</select></label><label>Scene<select data-filter="sceneId" id="observation-scene">${options(scenes, ui.filters.sceneId, "All scenes")}</select></label><label>Build<select data-filter="build" id="observation-build">${options([...new Set(runs.map((s) => s.build))], ui.filters.build, "All builds")}</select></label><label>Platform<select data-filter="platform" id="observation-platform">${options([...new Set(runs.map((s) => s.platform))], ui.filters.platform, "All platforms")}</select></label><label>Tag<input data-filter="tag" id="observation-tag" value="${esc(ui.filters.tag)}" maxlength="40"></label><label>From date (UTC)<input data-filter="from" type="date" id="observation-from" value="${esc(ui.filters.from)}"></label><label>Through date (UTC)<input data-filter="to" type="date" id="observation-to" value="${esc(ui.filters.to)}"></label><button class="quiet" data-action="study-clear-observations">Clear</button></div><p role="status" class="tiny muted">${rows.length} matching observations · page ${page + 1} of ${Math.max(1, Math.ceil(rows.length / 50))}</p><div class="observation-list">${
        rows
          .slice(page * 50, page * 50 + 50)
          .map(
            ({ scene, session, trial: t }) =>
              `<article class="card observation"><div class="badge-row">${tag(t.outcome, t.outcome)}${tag(session.role, session.role)}<span class="tiny muted">${esc(fmtDate(t.createdAt))}${t.duration !== null ? " · " + fixed(t.duration) + "s" : ""}</span></div><h2>${esc(t.event || scene.title)}</h2><p class="tiny muted">${esc(session.label)} · ${esc(session.build)} · ${esc(session.platform)}</p><p class="prewrap">${esc(t.observations)}</p>${trialDetails(t, session)}<button class="quiet small" data-action="study-open-scene" data-id="${scene.id}">Open scene</button></article>`,
          )
          .join("") ||
        '<div class="empty-note">No observations match these filters.</div>'
      }</div>${pagination("observationPage", page, rows.length)}`
    );
  }
  function pagination(key, page, count) {
    return `<div class="pagination"><button data-action="study-page" data-key="${key}" data-direction="-1" ${page === 0 ? "disabled" : ""}>Previous page</button><span class="tiny">${count ? Math.min(page * 50 + 1, count) : 0}–${Math.min(page * 50 + 50, count)} of ${count}</span><button data-action="study-page" data-key="${key}" data-direction="1" ${(page + 1) * 50 >= count ? "disabled" : ""}>Next page</button></div>`;
  }
  function paginate(items, key) {
    ui[key] = Math.min(ui[key], Math.max(0, Math.ceil(items.length / 50) - 1));
    return items.slice(ui[key] * 50, ui[key] * 50 + 50);
  }
  function templatesView() {
    const templates = n().templates.filter(
      (t) =>
        (n().settings.spoilers || !t.spoiler) &&
        (!ui.filters.templateQuery ||
          [t.title, t.notes, ...t.tags]
            .join(" ")
            .toLocaleLowerCase()
            .includes(ui.filters.templateQuery.toLocaleLowerCase())),
    );
    return (
      pageHead(
        "SAVE / REUSE / REFINE",
        "Protocol templates",
        "Reusable procedures for event QA. Creating a scene copies a template; later edits never change past runs.",
        '<button class="primary" data-action="study-new-template">＋ New template</button>',
      ) +
      `<div class="filterbar"><label>Search templates<input id="template-query" type="search" data-filter="templateQuery" value="${esc(ui.filters.templateQuery)}"></label><span class="count">${templates.length} templates</span></div><div class="template-grid">${templates.map((t) => `<article class="card"><div class="eyebrow">${t.targetRepeats} REPEATS / ${t.checklist.length} CHECKS</div><h2>${esc(t.title)}</h2><div class="tags">${t.tags.map((x) => tag(x)).join("")}</div><p class="prewrap tiny">${esc(t.trigger)}</p><div class="pin-actions"><button class="primary small" data-action="study-use-template" data-id="${t.id}">Use template</button><button class="quiet small" data-action="study-edit-template" data-id="${t.id}">Edit</button><button class="quiet small danger" data-action="study-delete-template" data-id="${t.id}">Delete</button></div></article>`).join("") || '<div class="empty-note">Save a scene as a template, or create a reusable protocol here. Templates contain your own procedures, never game data.</div>'}</div>`
    );
  }
  function templateDialog(id = "", sceneId = "") {
    const existing = n().templates.find((t) => t.id === id),
      s = existing ||
        n().scenes.find((t) => t.id === sceneId) || {
          title: "",
          build: "Specify build",
          platform: "Other / unspecified",
          configuration: "",
          conditions: "",
          trigger: "",
          expected: "",
          notes: "",
          spoiler: false,
        };
    openDialog(
      id ? "Edit protocol template" : "New protocol template",
      `<p>Template fields are copied into new scenes. Use specific reset steps and a practical repeat target.</p><form><div class="form-grid">${field("Template title", "title", s.title, { max: 120, required: true, wide: true })}${contextFields(s)}${protocolFields(s)}${field("Notes", "notes", s.notes, { type: "textarea", wide: true })}<label class="check wide"><input type="checkbox" name="spoiler" ${
        s.spoiler ||
        (s.pinId &&
          !pinVisible(
            n().pins.find((p) => p.id === s.pinId),
            false,
            n(),
          ))
          ? "checked"
          : ""
      }> Contains spoilers</label></div>${formActions("Save template")}</form>`,
      async (f) => {
        const t = {
          id: id || uid(),
          title: value(f, "title"),
          ...contextValues(f),
          ...protocolValues(f, s),
          notes: value(f, "notes"),
          spoiler: f.has("spoiler"),
          createdAt: existing?.createdAt ?? now(),
          updatedAt: now(),
        };
        if (
          await commit((n) => {
            if (id) n.templates = n.templates.map((x) => (x.id === id ? t : x));
            else n.templates.push(t);
            return n;
          }, "Protocol template saved.")
        )
          $("#editor").close();
      },
    );
  }
  function layersPanel() {
    return `<details class="layer-panel" ${ui.layerPanelOpen ? "open" : ""}><summary>Overlay layers · ${n().layers.length} registered</summary><p class="tiny muted">Visibility and priority are notebook display settings. External sources stay namespaced and read-only. Higher priority renders on top; no other mod or file is changed.</p><div class="layer-list">${n()
      .layers.filter((l) => n().settings.spoilers || !l.spoiler)
      .sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name))
      .map(
        (l) =>
          `<div class="layer-row"><label><input type="checkbox" data-study-layer="${l.id}" ${l.visible ? "checked" : ""}><span class="layer-swatch" style="background:${l.color}"></span>${esc(l.name)} <small>${esc(l.namespace)} · priority ${l.priority}${l.readOnly ? " · read-only" : ""}</small></label><button class="quiet small" data-action="study-layer" data-id="${l.id}">Settings</button></div>`,
      )
      .join(
        "",
      )}</div><div class="pin-actions"><button class="small" data-action="study-new-layer">＋ Owned layer</button><button class="small" data-action="study-import-overlay">Import neutral overlay</button></div></details>`;
  }
  function layerDialog(id = "") {
    const l = n().layers.find((l) => l.id === id) || {
      name: "",
      color: LAYER_COLORS[0],
      priority: 0,
      namespace: "local",
      readOnly: false,
      spoiler: false,
      visible: true,
      source: null,
    };
    openDialog(
      id ? "Overlay layer settings" : "New owned layer",
      `<p>${l.readOnly ? "External source records stay read-only. You may change their local display priority, color and visibility." : "Owned layers organize your own pins and tracks."}</p>${l.source ? `<div class="notice tiny"><strong>${esc(l.source.name)}</strong><br>Namespace: ${esc(l.namespace)}<br>Revision: ${esc(l.source.revision)}<br>License claim: ${esc(l.source.license)}<br>${esc(l.source.url)}<p>Provenance is supplied by the importer; compatibility and rights are not verified by this app.</p></div>` : ""}<form><div class="form-grid">${l.readOnly ? `<p class="wide">${esc(l.name)}</p>` : field("Layer name", "name", l.name, { max: 80, required: true, wide: true })}<label>Color<select name="color">${LAYER_COLORS.map((x, i) => `<option value="${x}" ${x === l.color ? "selected" : ""}>${["Terracotta", "Forest", "Blue", "Plum", "Ochre", "Teal"][i]}</option>`).join("")}</select></label><label>Display priority<input type="number" name="priority" min="-1000" max="1000" step="1" value="${l.priority}" required></label><label class="check"><input name="visible" type="checkbox" ${l.visible ? "checked" : ""}> Visible on maps</label>${l.readOnly ? `<p class="tiny">Spoiler classification: ${l.spoiler ? "contains spoilers" : "not marked"}</p>` : `<label class="check"><input name="spoiler" type="checkbox" ${l.spoiler ? "checked" : ""}> Contains spoilers</label>`}</div>${formActions("Save layer", l.readOnly ? `<button class="quiet" type="button" data-action="study-export-overlay" data-id="${l.id}">Export neutral overlay</button>` : "")}</form>`,
      async (f) => {
        const record = {
          ...l,
          id: id || uid(),
          name: l.readOnly ? l.name : value(f, "name"),
          color: value(f, "color"),
          priority: Number(f.get("priority")),
          visible: f.has("visible"),
          spoiler: l.readOnly ? l.spoiler : f.has("spoiler"),
        };
        if (
          await commit((n) => {
            if (id) n.layers = n.layers.map((x) => (x.id === id ? record : x));
            else n.layers.push(record);
            return n;
          }, "Local overlay preferences saved. Source data was preserved.")
        )
          $("#editor").close();
      },
    );
  }
  function fogControls(mapId) {
    const p = activeProfile(n()),
      count = fogCells(n(), mapId).length;
    return `<div class="fog-controls"><label>Visibility profile<select id="visibility-profile">${options(n().profiles, p.id)}</select></label><label>Background visibility<select id="fog-mode"><option value="preserve" ${p.fogMode === "preserve" ? "selected" : ""}>Preserve exploration fog</option><option value="reveal" ${p.fogMode === "reveal" ? "selected" : ""}>Reveal entire background</option></select></label><button class="small" data-action="study-fog-mark" aria-pressed="${ui.fogMark}">${ui.fogMark ? "Finish noting areas" : "Note explored areas"}</button><span class="tiny muted">${count} / 400 areas noted · discoveries unchanged</span></div>${ui.fogMark ? `<form id="fog-coordinate" class="inline-form fog-coordinate" data-map="${mapId}"><label>Area X<input name="x" type="number" min="0" max="1000" step="0.1" value="500" required></label><label>Area Y<input name="y" type="number" min="0" max="1000" step="0.1" value="500" required></label><button>Note this explored area</button></form><p class="tiny muted map-hint">Click the grid or use coordinates. This adds notebook fog areas only; it never changes pins, discoveries, saves or game fog.</p>` : ""}`;
  }
  function fogMarkup(mapId) {
    const p = activeProfile(n());
    if (p.fogMode === "reveal")
      return '<span class="sr-only">Full background revealed in this notebook; exploration history is preserved.</span>';
    return `<svg class="fog-shade" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true" data-fog="preserve"><defs><mask id="notebook-fog"><rect width="1000" height="1000" fill="white"/>${fogCells(
      n(),
      mapId,
    )
      .map(
        (cell) =>
          `<rect x="${(cell % 20) * 50}" y="${Math.floor(cell / 20) * 50}" width="50" height="50" fill="black"/>`,
      )
      .join(
        "",
      )}</mask></defs><rect width="1000" height="1000" fill="#183b36" opacity=".82" mask="url(#notebook-fog)"/></svg>`;
  }
  function routesTabs() {
    return `<div class="view-tabs"><button data-action="study-route-mode" data-mode="routes" aria-pressed="${ui.routeMode === "routes"}">Saved routes</button><button data-action="study-route-mode" data-mode="tracks" aria-pressed="${ui.routeMode === "tracks"}">Manual tracks</button></div>`;
  }
  function tracksView() {
    const tracks = n().tracks.filter((t) => trackVisible(t, n()));
    if (!tracks.some((t) => t.id === ui.trackId))
      ui.trackId = tracks[0]?.id || "";
    const t = tracks.find((t) => t.id === ui.trackId);
    return (
      pageHead(
        "PLOT / RETRACE / OBSERVE",
        "Route planner",
        "Manual paths on your own map revision. No GPS, roads or game coordinates.",
        '<button class="primary" data-action="study-new-track">＋ New track</button>',
      ) +
      routesTabs() +
      (t
        ? `<div class="route-grid"><div class="route-tabs">${tracks.map((x) => `<button data-action="study-select-track" data-id="${x.id}" aria-pressed="${x.id === t.id}"><strong>${esc(x.title)}</strong><small>${x.points.length} points</small></button>`).join("")}</div><div><section class="card"><h2>${esc(t.title)}</h2><p class="prewrap tiny">${esc(t.notes)}</p><div class="metrics">${metric("points", t.points.length)}${metric("normalized grid units", fixed(gridTrackLength(t.points)))}</div><p class="tiny muted">Click the map to append a point, or use coordinates. Grid length is not a real-world distance.</p><form id="track-coordinate" class="inline-form" data-track="${t.id}"><label>X<input name="x" type="number" min="0" max="1000" step="0.1" value="500" required></label><label>Y<input name="y" type="number" min="0" max="1000" step="0.1" value="500" required></label><button class="primary">Append point</button></form><div class="pin-actions"><button data-action="study-track-undo" data-id="${t.id}" ${t.points.length ? "" : "disabled"}>Undo last point</button><button data-action="study-track-reverse" data-id="${t.id}" ${t.points.length > 1 ? "" : "disabled"}>Reverse track</button><button class="quiet danger" data-action="study-track-delete" data-id="${t.id}">Delete track</button></div></section><div style="margin-top:20px">${mapView([], null, t)}</div><details class="card"><summary>Recent point coordinates</summary><ol class="tiny">${t.points
            .slice(-50)
            .map(
              (p) =>
                `<li>${fixed(p.x)}, ${fixed(p.y)} · ${esc(fmtDate(p.recordedAt))}</li>`,
            )
            .join("")}</ol></details></div></div>`
        : '<div class="empty-note">Create a manually plotted track for a patrol, observation loop or scene reset path.</div>')
    );
  }
  function trackDialog() {
    openDialog(
      "New manual track",
      `<form><div class="form-grid">${field("Track title", "title", "", { required: true, max: 120, wide: true })}<label>Map revision<select name="mapId">${options(n().maps, n().activeMapId)}</select></label><label>Owned layer<select name="layerId">${options(
        n().layers.filter((l) => !l.readOnly),
        "field-notes",
      )}</select></label>${field("Notes", "notes", "", { type: "textarea", wide: true })}<label class="check wide"><input name="spoiler" type="checkbox"> Contains spoilers</label></div>${formActions("Save track")}</form>`,
      async (f) => {
        const t = {
          id: uid(),
          title: value(f, "title"),
          mapId: value(f, "mapId"),
          layerId: value(f, "layerId"),
          notes: value(f, "notes"),
          spoiler: f.has("spoiler"),
          createdAt: now(),
          points: [],
        };
        ui.trackId = t.id;
        if (
          await commit((n) => {
            n.tracks.push(t);
            return n;
          }, "Manual track created.")
        )
          $("#editor").close();
      },
    );
  }
  async function appendPoint(trackId, x, y) {
    await commit((n) => {
      n.tracks
        .find((t) => t.id === trackId)
        .points.push({ id: uid(), x, y, recordedAt: now() });
      return n;
    }, "Track point added.");
  }
  function recoveryPanel() {
    return `<section class="card wide"><div class="eyebrow">VERSIONED RECOVERY</div><h2>Snapshot history & migration</h2><p>Version-one notebooks upgrade without modifying their source file. The first version-two save preserves an unmodified legacy snapshot. Five previous snapshots are retained locally, in addition to that legacy copy.</p><div class="pin-actions"><button data-action="study-history">Browse recovery history</button><button data-action="study-recovery-download">Download stored recovery bundle</button><button data-action="study-new-profile">＋ Visibility profile</button></div><p class="tiny muted">Recovery bundles include hidden/private records. They are diagnostic backups, not normal import files. Unknown future schemas are preserved and never overwritten. Profiles change fog visibility only; discoveries and observations remain independent.</p></section>`;
  }
  let timerStarted = null;
  async function action(action, target) {
    const id = target.dataset.id;
    if (!action.startsWith("study-")) return false;
    if (action === "study-new-template") templateDialog();
    else if (action === "study-edit-template") templateDialog(id);
    else if (action === "study-template-from-scene") templateDialog("", id);
    else if (action === "study-use-template") {
      const t = n().templates.find((t) => t.id === id);
      sceneDialog("", "", t);
    } else if (action === "study-delete-template") {
      if (
        confirm(
          "Delete this template? Existing scenes and runs keep their copied protocol.",
        )
      )
        await commit((n) => {
          n.templates = n.templates.filter((t) => t.id !== id);
          return n;
        }, "Template deleted; existing scenes preserved.");
    } else if (action === "study-note") {
      const run = n().sessions.find((r) => r.id === target.dataset.run),
        trial = run.trials.find((t) => t.id === id);
      openDialog(
        "Add follow-up note",
        `<p>Original observation stays unchanged: ${esc(trial.observations)}</p><form><div class="form-grid">${field("Follow-up note", "text", "", { type: "textarea", required: true, max: 3000, wide: true })}</div>${formActions("Save follow-up")}</form>`,
        async (f) => {
          if (
            await commit((n) => {
              n.sessions
                .find((r) => r.id === run.id)
                .trials.find((t) => t.id === id)
                .annotations.push({
                  id: uid(),
                  text: value(f, "text"),
                  createdAt: now(),
                });
              return n;
            }, "Follow-up note appended.")
          )
            $("#editor").close();
        },
      );
    } else if (action === "study-open-scene") {
      ui.sceneId = id;
      ui.scenePage = Math.floor(
        Math.max(
          0,
          filteredScenes(n(), ui.filters).findIndex((s) => s.id === id),
        ) / 50,
      );
      ui.view = "journal";
      location.hash = "journal";
      render(true);
    } else if (action === "study-clear-observations") {
      for (const key of [
        "observationQuery",
        "outcome",
        "severity",
        "tag",
        "from",
        "to",
        "sceneId",
        "build",
        "platform",
      ])
        ui.filters[key] = "";
      ui.observationPage = 0;
      render();
    } else if (action === "study-page") {
      ui[target.dataset.key] = Math.max(
        0,
        ui[target.dataset.key] + Number(target.dataset.direction),
      );
      render();
    } else if (action === "study-csv")
      downloadText(
        observationsCSV(filteredObservations(n(), ui.filters)),
        "leonida-filtered-observations.csv",
        "text/csv;charset=utf-8",
      );
    else if (action === "study-print") window.print();
    else if (action === "study-stopwatch") {
      if (timerStarted === null) {
        timerStarted = performance.now();
        target.textContent = "Stop browser stopwatch";
      } else {
        const seconds = Math.min(
          86400,
          (performance.now() - timerStarted) / 1000,
        );
        $('#editor [name="duration"]').value = seconds.toFixed(2);
        timerStarted = null;
        target.textContent = "Start browser stopwatch";
      }
    } else if (action === "study-new-layer") layerDialog();
    else if (action === "study-layer") layerDialog(id);
    else if (action === "study-fog-mark") {
      ui.fogMark = !ui.fogMark;
      render();
    } else if (action === "study-new-profile")
      openDialog(
        "New visibility profile",
        `<p>A profile stores notebook fog areas and visibility. It never resets discoveries or observations.</p><form><div class="form-grid">${field("Profile name", "name", "", { max: 80, required: true, wide: true })}</div>${formActions("Create profile")}</form>`,
        async (f) => {
          const p = {
            id: uid(),
            name: value(f, "name"),
            fogMode: "preserve",
            fog: [],
          };
          if (
            await commit((n) => {
              n.profiles.push(p);
              n.activeProfileId = p.id;
              return n;
            }, "Visibility profile created. Progress was preserved.")
          )
            $("#editor").close();
        },
      );
    else if (action === "study-route-mode") {
      ui.routeMode = target.dataset.mode;
      ui.fogMark = false;
      render();
    } else if (action === "study-new-track") trackDialog();
    else if (action === "study-select-track") {
      ui.trackId = id;
      render();
    } else if (action === "study-track-undo")
      await commit((n) => {
        n.tracks.find((t) => t.id === id).points.pop();
        return n;
      }, "Last track point removed.");
    else if (action === "study-track-reverse")
      await commit((n) => {
        n.tracks.find((t) => t.id === id).points.reverse();
        return n;
      }, "Track order reversed.");
    else if (action === "study-track-delete") {
      if (
        confirm(
          "Delete this owned manual track? Places and discoveries are kept.",
        )
      )
        await commit((n) => {
          n.tracks = n.tracks.filter((t) => t.id !== id);
          return n;
        }, "Track deleted.");
    } else if (action === "study-history") {
      const entries = await c.getStore().history();
      openDialog(
        "Recovery history",
        `<p>Restoring is explicit and atomic. The current snapshot will become a previous snapshot. Download a full backup first.</p>${entries.map((e) => `<div class="recovery-row"><span>Revision ${e.revision} · schema ${e.schemaVersion}${e.key === "pre-v2" ? " · original legacy copy" : ""}<small>${esc(e.savedAt || "Timestamp not recorded")}</small></span><button data-action="study-restore-history" data-key="${e.key}">Restore</button></div>`).join("") || "<p>No previous snapshots are available yet.</p>"}`,
      );
    } else if (action === "study-restore-history") {
      const previous = await c.getStore().restore(target.dataset.key);
      if (confirm("Restore this snapshot as the current notebook?"))
        if (await commit(() => previous, "Recovery snapshot restored."))
          $("#editor").close();
    } else if (action === "study-recovery-download") {
      const raw = await c.getStore().rawRecovery();
      if (!raw) toast("Stored recovery is unavailable.", true);
      else
        downloadText(
          JSON.stringify(raw),
          "leonida-stored-recovery.json",
          "application/json",
        );
    } else if (action === "study-import-overlay") {
      if (!$("#overlay-file")) {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".json,application/json";
        input.id = "overlay-file";
        input.hidden = true;
        document.body.append(input);
      }
      $("#overlay-file").value = "";
      $("#overlay-file").click();
    } else if (action === "study-export-overlay")
      downloadText(
        JSON.stringify(exportOverlay(n(), id)),
        "leonida-neutral-overlay.json",
        "application/json",
      );
    else if (action === "study-copy-pin") {
      const pin = n().pins.find((p) => p.id === id),
        copy = {
          ...structuredClone(pin),
          id: uid(),
          layerId: DEFAULT_LAYER.id,
          title: pin.title,
          spoiler: !pinVisible(pin, false, n()),
          discovered: false,
          discoveryLog: [],
          notes: pin.notes,
          extensions: {
            sourceReference: {
              namespace: n().layers.find((l) => l.id === pin.layerId).namespace,
              recordId: pin.id,
              source: structuredClone(
                n().layers.find((l) => l.id === pin.layerId).source,
              ),
            },
            externalMetadata: pin.extensions ?? {},
          },
          createdAt: now(),
          updatedAt: now(),
        };
      if (
        await commit((n) => {
          n.pins.push(copy);
          return n;
        }, "Owned study copy added. External record was preserved.")
      )
        $("#editor").close();
    }
    return true;
  }
  async function change(t) {
    if (t.dataset.studyLayer) {
      await commit((n) => {
        n.layers.find((l) => l.id === t.dataset.studyLayer).visible = t.checked;
        return n;
      }, "Layer visibility saved.");
      return true;
    }
    if (t.id === "fog-mode") {
      const mode = t.value;
      await commit((n) => {
        activeProfile(n).fogMode = mode;
        return n;
      }, "Notebook background visibility saved. Progress and game state were unchanged.");
      return true;
    }
    if (t.id === "visibility-profile") {
      const id = t.value;
      await commit((n) => {
        n.activeProfileId = id;
        return n;
      }, "Visibility profile changed. Discoveries were preserved.");
      return true;
    }
    if (t.dataset.routeVisit) {
      const checked = t.checked;
      await commit((n) => {
        n.routes
          .find((r) => r.id === t.dataset.route)
          .steps.find((s) => s.id === t.dataset.routeVisit).visitedAt = checked
          ? now()
          : null;
        return n;
      }, "Route visit saved independently of discovery.");
      return true;
    }
    if (t.id === "overlay-file" && t.files[0]) {
      const file = t.files[0];
      if (file.size > 12_000_000)
        throw new Error("Overlay file exceeds 12 MB.");
      let data;
      try {
        data = JSON.parse(await file.text());
      } catch {
        throw new Error("Overlay is not valid JSON.");
      }
      const preview = importOverlay(n(), data, n().activeMapId),
        added = preview.pins.length - n().pins.length;
      openDialog(
        "Review neutral overlay",
        `<p><strong>${esc(data.source.name)}</strong> · namespace ${esc(data.namespace)}</p><p>${added} new pins. Existing namespaces and records will be preserved. Differing IDs refuse the entire import. This neutral format is not a verified importer for Loot Goblin or another mod.</p><form><div class="form-grid"><label class="wide">Target map revision<select name="mapId">${options(n().maps, n().activeMapId)}</select></label><label class="check wide"><input type="checkbox" name="frame" required> I confirm these normalized coordinates belong to this target map revision.</label></div>${formActions("Add read-only overlay")}</form>`,
        async (f) => {
          if (
            await commit(
              (n) => importOverlay(n, data, value(f, "mapId")),
              "Namespaced overlay added. No source file or other mod was changed.",
            )
          )
            $("#editor").close();
        },
      );
      return true;
    }
    return false;
  }
  async function submit(form) {
    if (!["track-coordinate", "fog-coordinate"].includes(form.id)) return false;
    const f = new FormData(form),
      x = Number(f.get("x")),
      y = Number(f.get("y"));
    if (form.id === "track-coordinate")
      await appendPoint(form.dataset.track, x, y);
    else
      await commit(
        (n) => noteExploredArea(n, form.dataset.map, x, y),
        "Explored notebook area noted; discoveries unchanged.",
      );
    return true;
  }
  async function mapClick(stage, x, y) {
    if (ui.fogMark) {
      await commit(
        (n) => noteExploredArea(n, stage.dataset.map, x, y),
        "Explored notebook area noted; discoveries unchanged.",
      );
      return true;
    }
    if (stage.dataset.track) {
      await appendPoint(stage.dataset.track, x, y);
      return true;
    }
    return false;
  }
  return {
    protocolFields,
    protocolValues,
    trialExtras,
    trialValues,
    runProgress,
    trialDetails,
    comparisonExtras,
    overviewView,
    observationsView,
    templatesView,
    layersPanel,
    fogControls,
    fogMarkup,
    routesTabs,
    tracksView,
    recoveryPanel,
    paginate,
    pagination,
    action,
    change,
    submit,
    mapClick,
    resetTimer: () => {
      timerStarted = null;
    },
  };
}
