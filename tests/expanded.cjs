const assert = require("node:assert/strict"),
  fs = require("node:fs/promises"),
  path = require("node:path"),
  os = require("node:os");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
(async () => {
  const root = path.resolve(__dirname, ".."),
    out = path.resolve(
      root,
      process.env.LFJ_EVIDENCE_DIR || "test-results/expanded",
    );
  await fs.mkdir(out, { recursive: true });
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "lfj-v2-")),
    base = "http://127.0.0.1:4177";
  const server = spawn(
    process.execPath,
    ["scripts/serve.mjs", "--port", "4177"],
    { cwd: root, stdio: "ignore" },
  );
  let context, page;
  const errors = [],
    external = [];
  const report = {
    startedAt: new Date().toISOString(),
    scenarios: [],
    performance: {},
    limits: [
      "Synthetic/manual records only; no game or foreign-mod runtime/file access.",
      "Faults and future-schema records are deliberately injected.",
      "No physical phone, screen reader or actual hardware/quota-failure validation.",
    ],
  };
  const step = async (name, fn) => {
    await fn();
    report.scenarios.push({ name, passed: true });
    console.log("PASS " + name);
  };
  const launch = async () => {
    context = await chromium.launchPersistentContext(profile, {
      headless: true,
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ["--no-sandbox"],
      viewport: { width: 1440, height: 1000 },
      acceptDownloads: true,
    });
    report.browser = context.browser().version();
    page = context.pages()[0];
    page.setDefaultTimeout(12000);
    context.on("page", (p) => {
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("request", (r) => {
        if (!r.url().startsWith(base) && !r.url().startsWith("data:"))
          external.push(r.url());
      });
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (!r.url().startsWith(base) && !r.url().startsWith("data:"))
        external.push(r.url());
    });
    await page.goto(base);
    await page
      .getByRole("heading", { name: "Field journal", exact: true })
      .waitFor();
  };
  const nav = async (view) =>
    page.locator(`[data-action="nav"][data-view="${view}"]`).click();
  const f = (name) => page.locator(`#editor [name="${name}"]`);
  const closed = async () =>
    page.locator("#editor").waitFor({ state: "hidden" });
  const raw = async (key) =>
    page.evaluate(async (key) => {
      const db = await new Promise((r) => {
        const q = indexedDB.open("leonida-field-journal-v1");
        q.onsuccess = () => r(q.result);
      });
      const result = await new Promise((r) => {
        const q = db.transaction("snapshots").objectStore("snapshots").get(key);
        q.onsuccess = () => r(q.result);
      });
      db.close();
      return result;
    }, key);
  const data = async () => (await raw("current")).notebook;
  const seed = async (current, backup) =>
    page.evaluate(
      async ({ current, backup }) => {
        const db = await new Promise((r) => {
          const q = indexedDB.open("leonida-field-journal-v1");
          q.onsuccess = () => r(q.result);
        });
        const tx = db.transaction("snapshots", "readwrite"),
          s = tx.objectStore("snapshots");
        s.put(current, "current");
        if (backup) s.put(backup, "backup");
        await new Promise((r, j) => {
          tx.oncomplete = r;
          tx.onabort = j;
        });
        db.close();
      },
      { current, backup },
    );
  const download = async (selector) => {
    const [d] = await Promise.all([
      page.waitForEvent("download"),
      page.locator(selector + ":visible").click(),
    ]);
    return fs.readFile(await d.path(), "utf8");
  };
  const importJson = async (packet, replace = true) => {
    await page.locator("#import-file").setInputFiles({
      name: "notebook.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(packet)),
    });
    await page
      .getByRole("heading", { name: "Review import", exact: true })
      .waitFor();
    if (replace) {
      await page.locator("#confirm-replace").check();
      await page.locator('[data-action="replace-import"]:visible').click();
    } else await page.locator('[data-action="merge-import"]:visible').click();
    await closed();
  };
  const overlay = (namespace) => ({
    format: "leonida-overlay",
    schemaVersion: 1,
    coordinateSystem: "normalized-1000",
    namespace,
    source: {
      name: "Synthetic neutral source",
      url: "https://example.invalid/source",
      license: "Invented test fixture, MIT",
      revision: "v1-fixture",
    },
    layers: [
      {
        id: "sites",
        name: "External QA references",
        color: "#4b648c",
        priority: 10,
        spoiler: false,
        pins: [
          {
            id: "one",
            title: "Foreign event point",
            category: "Foreign reference",
            x: 130,
            y: 280,
            notes: "Invented external reference; no real mod data.",
            spoiler: false,
          },
        ],
      },
    ],
  });
  const overlayFile = async (p) => {
    if (!(await page.locator(".layer-panel[open]").count()))
      await page.locator(".layer-panel>summary").click();
    await page.locator('[data-action="study-import-overlay"]').click();
    await page.locator("#overlay-file").setInputFiles({
      name: "overlay.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(p)),
    });
  };
  const addOverlay = async (p) => {
    await overlayFile(p);
    await page
      .getByRole("heading", { name: "Review neutral overlay", exact: true })
      .waitFor();
    await f("frame").check();
    await page
      .getByRole("button", { name: "Add read-only overlay", exact: true })
      .click();
    await closed();
  };
  let studyScene, baseline, candidate, ownedLayer, completeBackup;
  try {
    let ready = false;
    for (let i = 0; i < 60; i++) {
      try {
        if ((await fetch(base)).ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    assert(ready);
    await launch();
    const old = JSON.parse(
      await fs.readFile(
        path.join(root, "tests/fixtures/v1-notebook.json"),
        "utf8",
      ),
    );
    await step(
      "A genuine v1 fixture opens in place; first save retains raw legacy data",
      async () => {
        await seed(
          { revision: 4, notebook: old.notebook },
          { revision: 3, notebook: old.notebook },
        );
        await page.reload();
        await page
          .getByText("Version-one notebook loaded safely.", { exact: false })
          .waitFor();
        assert.equal((await raw("current")).notebook.schemaVersion, 1);
        const exported = JSON.parse(
          await download('[data-action="export-view"]'),
        );
        assert.equal(exported.schemaVersion, 2);
        await page.locator("#spoilers").check();
        await page.waitForFunction(() =>
          document.querySelector("#save-status").textContent.includes("Saved"),
        );
        assert.equal((await data()).schemaVersion, 2);
        assert.deepEqual((await raw("pre-v2")).notebook, old.notebook);
        await page.locator("#spoilers").uncheck();
      },
    );
    await step(
      "Reusable templates create independent scenes with checklists, goals and tags",
      async () => {
        await nav("templates");
        await page.locator('[data-action="study-new-template"]').click();
        await f("title").fill("Signal response protocol");
        await f("build").fill("study-build-A");
        await f("platform").fill("PC");
        await f("configuration").fill("Reference configuration");
        await f("conditions").fill("Dry, fixed observer, same reset");
        await f("trigger").fill(
          "Reset, trigger one signal cycle, observe, log.",
        );
        await f("expected").fill("Cycle completes consistently");
        await f("targetRepeats").fill("5");
        await f("tags").fill("signal, repeat");
        await f("checklist").fill(
          "Reset scene\nConfirm observer position\nConfirm conditions",
        );
        await page
          .getByRole("button", { name: "Save template", exact: true })
          .click();
        await closed();
        await page.locator('[data-action="study-use-template"]').click();
        assert.equal(await f("targetRepeats").inputValue(), "5");
        await f("title").fill("Signal repeat study");
        await page
          .getByRole("button", { name: "Save scene", exact: true })
          .click();
        await closed();
        studyScene = (await data()).scenes.find(
          (s) => s.title === "Signal repeat study",
        );
        assert.equal(studyScene.checklist.length, 3);
        assert.equal((await data()).templates.length, 1);
        await nav("journal");
        await page
          .locator(`[data-action="select-scene"][data-id="${studyScene.id}"]`)
          .click();
      },
    );
    await step(
      "Baseline/candidate attempts retain compliance snapshots and event metadata",
      async () => {
        await page.locator('[data-action="new-session"]').click();
        await f("label").fill("Signal baseline");
        await page
          .getByRole("button", { name: "Start run", exact: true })
          .click();
        await closed();
        baseline = (await data()).sessions.find(
          (s) => s.label === "Signal baseline",
        );
        for (const [outcome, duration, complete] of [
          ["pass", "0", true],
          ["fail", "2.2", false],
        ]) {
          await page
            .locator(`[data-action="new-trial"][data-id="${baseline.id}"]`)
            .click();
          await f("outcome").selectOption(outcome);
          await f("duration").fill(duration);
          await f("event").fill("Signal event · 🌿");
          await f("severity").selectOption(
            outcome === "fail" ? "major" : "observation",
          );
          await f("tags").fill("signal");
          await f("observations").fill(
            outcome === "fail"
              ? "=SUM(1,2) · manual failure"
              : "Manual zero-duration observation",
          );
          for (const check of studyScene.checklist.slice(0, complete ? 3 : 2))
            await f("check_" + check.id).check();
          await page
            .getByRole("button", { name: "Save trial", exact: true })
            .click();
          await closed();
        }
        await page.locator('[data-action="new-session"]').click();
        await f("label").fill("Signal candidate");
        await f("role").selectOption("candidate");
        await f("build").fill("study-build-B");
        await f("configuration").fill("Changed single option");
        await page
          .getByRole("button", { name: "Start run", exact: true })
          .click();
        await closed();
        candidate = (await data()).sessions.find(
          (s) => s.label === "Signal candidate",
        );
        for (const outcome of ["pass", "inconclusive"]) {
          await page
            .locator(`[data-action="new-trial"][data-id="${candidate.id}"]`)
            .click();
          await f("outcome").selectOption(outcome);
          await f("observations").fill("Candidate " + outcome + " observation");
          await f("event").fill("Candidate signal");
          for (const check of studyScene.checklist)
            await f("check_" + check.id).check();
          if (outcome === "pass") await f("duration").fill("1.2");
          else {
            await page.locator('[data-action="study-stopwatch"]').click();
            await page.waitForTimeout(70);
            await page.locator('[data-action="study-stopwatch"]').click();
            assert(Number(await f("duration").inputValue()) > 0);
          }
          await page
            .getByRole("button", { name: "Save trial", exact: true })
            .click();
          await closed();
        }
        const n = await data(),
          b = n.sessions.find((s) => s.id === baseline.id);
        assert.equal(b.checklist.length, 3);
        assert.equal(
          b.trials[0].checks.every((c) => c.checked),
          true,
        );
        assert.equal(
          b.trials[1].checks.every((c) => c.checked),
          false,
        );
        assert.equal(b.build, "study-build-A");
        assert.equal(
          n.sessions.find((s) => s.id === candidate.id).targetRepeats,
          5,
        );
      },
    );
    await step(
      "Observation search, follow-up notes, exact JSON scope and safe CSV function",
      async () => {
        await nav("observations");
        await page.locator("#severity-filter").selectOption("major");
        await page.waitForFunction(
          () => document.querySelectorAll(".observation").length === 1,
        );
        await page.locator('[data-action="study-note"]').click();
        await f("text").fill("Follow-up café: repeated after reset.");
        await page
          .getByRole("button", { name: "Save follow-up", exact: true })
          .click();
        await closed();
        await page.locator("#observation-query").fill("Follow-up café");
        await page.waitForFunction(
          () => document.querySelectorAll(".observation").length === 1,
        );
        const packet = JSON.parse(
          await download('[data-action="export-view"]'),
        );
        assert.equal(packet.notebook.sessions.length, 1);
        assert.equal(packet.notebook.sessions[0].trials.length, 1);
        const csv = await download('[data-action="study-csv"]');
        assert.match(csv, /\'=SUM\(1,2\)/);
        assert.match(csv, /Follow-up café/);
        await page.locator('[data-action="study-clear-observations"]').click();
      },
    );
    await step(
      "Comparison analysis and accessible progress charts reflect actual samples",
      async () => {
        await nav("compare");
        await page.locator("#compare-before").selectOption(baseline.id);
        await page.locator("#compare-after").selectOption(candidate.id);
        await page
          .getByRole("heading", { name: "Repeat analysis", exact: true })
          .waitFor();
        assert.equal(
          await page.locator('.duration-chart svg[role="img"]').count(),
          1,
        );
        assert.match(await page.locator(".study-analysis").innerText(), /50%/);
        await page.screenshot({
          path: path.join(out, "study-comparison-desktop.png"),
          fullPage: true,
        });
        await nav("overview");
        await page
          .getByRole("heading", { name: "Outcome ledger", exact: true })
          .waitFor();
        assert.equal(
          (await page.locator(".run-progress progress").count()) > 0,
          true,
        );
      },
    );
    await step(
      "Custom owned layers and categories create usable editable pins",
      async () => {
        await nav("places");
        if (!(await page.locator(".layer-panel[open]").count()))
          await page.locator(".layer-panel>summary").click();
        await page.locator('[data-action="study-new-layer"]').click();
        await f("name").fill("Night observations");
        await f("priority").fill("80");
        await page
          .getByRole("button", { name: "Save layer", exact: true })
          .click();
        await closed();
        ownedLayer = (await data()).layers.find(
          (l) => l.name === "Night observations",
        );
        await page.locator('[data-action="new-pin"]').click();
        await f("title").fill("Owned signal point");
        await f("category").fill("Ambient signal");
        await f("layerId").selectOption(ownedLayer.id);
        await f("tags").fill("signal, night");
        await page
          .getByRole("button", { name: "Save place", exact: true })
          .click();
        await closed();
        const pin = (await data()).pins.find(
          (p) => p.title === "Owned signal point",
        );
        assert.equal(pin.layerId, ownedLayer.id);
        assert.equal(pin.category, "Ambient signal");
      },
    );
    await step(
      "Notebook fog reveal preserves discoveries, observations, spoilers and explored cells",
      async () => {
        assert.equal(await page.locator("#fog-mode").inputValue(), "preserve");
        assert.equal(await page.locator('[data-fog="preserve"]').count(), 1);
        const before = await data();
        await page.locator("#fog-mode").selectOption("reveal");
        await page.waitForFunction(() => !document.querySelector(".fog-shade"));
        let after = await data();
        for (const key of ["pins", "scenes", "sessions", "settings"])
          assert.deepEqual(after[key], before[key]);
        await page.locator('[data-action="study-fog-mark"]').click();
        await page.locator('#fog-coordinate [name="x"]').fill("100");
        await page.locator('#fog-coordinate [name="y"]').fill("200");
        await page
          .getByRole("button", { name: "Note this explored area", exact: true })
          .click();
        await page.waitForFunction(() =>
          document
            .querySelector(".fog-controls")
            .textContent.includes("1 / 400"),
        );
        await page.locator("#fog-mode").selectOption("preserve");
        await page.waitForFunction(
          () =>
            document.querySelectorAll('#notebook-fog rect[fill="black"]')
              .length === 1,
        );
        after = await data();
        assert.deepEqual(after.pins, before.pins);
        await page.locator('[data-action="study-fog-mark"]').click();
      },
    );
    await step(
      "Fog visibility and explored areas persist independently per profile",
      async () => {
        const before = await data();
        await nav("data");
        await page.locator('[data-action="study-new-profile"]').click();
        await f("name").fill("QA visibility");
        await page
          .getByRole("button", { name: "Create profile", exact: true })
          .click();
        await closed();
        await nav("places");
        assert.equal(await page.locator("#fog-mode").inputValue(), "preserve");
        assert.equal(
          await page.locator('#notebook-fog rect[fill="black"]').count(),
          0,
        );
        await page.locator("#fog-mode").selectOption("reveal");
        await page.waitForFunction(() => !document.querySelector(".fog-shade"));
        await page
          .locator("#visibility-profile")
          .selectOption("default-profile");
        await page.waitForFunction(
          () =>
            document.querySelectorAll('#notebook-fog rect[fill="black"]')
              .length === 1,
        );
        assert.deepEqual((await data()).pins, before.pins);
      },
    );
    await step(
      "Namespaced neutral overlays add read-only references without overwriting owned data",
      async () => {
        const owned = structuredClone((await data()).pins);
        if (!(await page.locator(".layer-panel[open]").count()))
          await page.locator(".layer-panel>summary").click();
        await addOverlay(overlay("community-a"));
        if (!(await page.locator(".layer-panel[open]").count()))
          await page.locator(".layer-panel>summary").click();
        await addOverlay(overlay("community-b"));
        let n = await data();
        assert.deepEqual(
          n.pins.filter((p) => owned.some((x) => x.id === p.id)),
          owned,
        );
        assert(
          n.layers
            .filter((l) => l.namespace !== "local")
            .every((l) => l.readOnly),
        );
        const count = n.pins.length;
        if (!(await page.locator(".layer-panel[open]").count()))
          await page.locator(".layer-panel>summary").click();
        await addOverlay(overlay("community-a"));
        assert.equal((await data()).pins.length, count);
      },
    );
    await step(
      "Overlay conflicts are rejected atomically and external pins remain read-only",
      async () => {
        const before = await data(),
          p = overlay("community-a");
        p.layers[0].pins[0].x = 999;
        if (!(await page.locator(".layer-panel[open]").count()))
          await page.locator(".layer-panel>summary").click();
        await overlayFile(p);
        await page.waitForFunction(() =>
          document
            .querySelector("#toast")
            .textContent.includes("Conflicting pins"),
        );
        assert.deepEqual(await data(), before);
        const id = "community-a__sites__one";
        await page
          .locator(`.pin-card [data-action="edit-pin"][data-id="${id}"]`)
          .first()
          .click();
        await page
          .getByRole("heading", {
            name: "Read-only overlay place",
            exact: true,
          })
          .waitFor();
        assert.equal(
          await page.locator("#editor input,#editor textarea").count(),
          0,
        );
        await page.locator('[data-action="study-copy-pin"]').click();
        await closed();
        const after = await data();
        assert.equal(after.pins.length, before.pins.length + 1);
        assert.deepEqual(
          after.pins.find((p) => p.id === id),
          before.pins.find((p) => p.id === id),
        );
      },
    );
    await step(
      "External provenance export and local priority settings preserve source records",
      async () => {
        if (!(await page.locator(".layer-panel[open]").count()))
          await page.locator(".layer-panel>summary").click();
        await page
          .locator('[data-action="study-layer"][data-id="community-a__sites"]')
          .click();
        await f("priority").fill("120");
        await page
          .getByRole("button", { name: "Save layer", exact: true })
          .click();
        await closed();
        if (!(await page.locator(".layer-panel[open]").count()))
          await page.locator(".layer-panel>summary").click();
        await page
          .locator('[data-action="study-layer"][data-id="community-a__sites"]')
          .click();
        const neutral = JSON.parse(
          await download('[data-action="study-export-overlay"]'),
        );
        assert.deepEqual(neutral.source, overlay("community-a").source);
        assert.equal(neutral.layers[0].pins[0].x, 130);
        await page
          .getByRole("button", { name: "Close dialog", exact: true })
          .click();
      },
    );
    await step(
      "Full background reveal does not reveal spoiler-classified overlays",
      async () => {
        const p = overlay("spoiler-fixture");
        p.layers[0].name = "SPOILER-LAYER";
        p.layers[0].spoiler = true;
        p.layers[0].pins[0].title = "SPOILER-FOREIGN";
        if (!(await page.locator(".layer-panel[open]").count()))
          await page.locator(".layer-panel>summary").click();
        await addOverlay(p);
        await page.locator("#fog-mode").selectOption("reveal");
        await page.waitForFunction(() => !document.querySelector(".fog-shade"));
        assert.doesNotMatch(
          await page.locator("main").innerHTML(),
          /SPOILER-FOREIGN|SPOILER-LAYER/,
        );
        assert.doesNotMatch(
          await download('[data-action="export-view"]'),
          /SPOILER-FOREIGN|SPOILER-LAYER/,
        );
        await page.locator("#spoilers").check();
        await page
          .locator(
            '.pin-card [data-action="edit-pin"][data-id="spoiler-fixture__sites__one"]',
          )
          .click();
        await page.locator('[data-action="study-copy-pin"]').click();
        await closed();
        const copy = (await data()).pins.find(
          (p) => p.layerId === "field-notes" && p.title === "SPOILER-FOREIGN",
        );
        assert.equal(copy.spoiler, true);
        assert.equal(
          copy.extensions.sourceReference.source.revision,
          "v1-fixture",
        );
        await page.locator("#spoilers").uncheck();
        await page.waitForFunction(
          () =>
            !document
              .querySelector("main")
              .innerHTML.includes("SPOILER-FOREIGN"),
        );
      },
    );
    await step(
      "Route visits are independent of discoveries and fog history",
      async () => {
        const before = await data();
        await nav("routes");
        await page.locator("[data-route-visit]").first().check();
        await page.waitForFunction(
          () => document.querySelector("[data-route-visit]")?.checked,
        );
        const after = await data();
        assert(after.routes[0].steps[0].visitedAt);
        assert.deepEqual(after.pins, before.pins);
        assert.deepEqual(after.profiles, before.profiles);
        const original = after.routes[0].steps[0].note;
        await page.evaluate(() => {
          const original = IDBDatabase.prototype.transaction;
          IDBDatabase.prototype.transaction = function (...args) {
            const tx = original.apply(this, args);
            if (args[1] === "readwrite") queueMicrotask(() => tx.abort());
            return tx;
          };
          window.restoreTransaction = () =>
            (IDBDatabase.prototype.transaction = original);
        });
        await page
          .locator("[data-step-note]")
          .first()
          .fill("Unsaved note retained on failure");
        await page.locator("[data-step-note]").first().press("Tab");
        await page.waitForFunction(() =>
          document
            .querySelector("#toast")
            .textContent.includes("Could not save"),
        );
        assert.equal(
          await page.locator("[data-step-note]").first().inputValue(),
          "Unsaved note retained on failure",
        );
        assert.equal((await data()).routes[0].steps[0].note, original);
        await page.evaluate(() => window.restoreTransaction());
        await page
          .locator("[data-step-note]")
          .first()
          .fill("Retried note saved");
        await page.locator("[data-step-note]").first().press("Tab");
        await page.waitForFunction(() =>
          document.querySelector("#save-status").textContent.includes("Saved"),
        );
        assert.equal(
          (await data()).routes[0].steps[0].note,
          "Retried note saved",
        );
      },
    );
    await step(
      "Manual tracks support keyboard coordinates, map points, reverse and undo",
      async () => {
        await page
          .locator('[data-action="study-route-mode"][data-mode="tracks"]')
          .click();
        await page.locator('[data-action="study-new-track"]').click();
        await f("title").fill("Night observation path");
        await f("layerId").selectOption(ownedLayer.id);
        await page
          .getByRole("button", { name: "Save track", exact: true })
          .click();
        await closed();
        for (const [x, y] of [
          [0, 0],
          [3, 4],
        ]) {
          await page.locator('#track-coordinate [name="x"]').fill(String(x));
          await page.locator('#track-coordinate [name="y"]').fill(String(y));
          await page
            .getByRole("button", { name: "Append point", exact: true })
            .click();
          await page.waitForTimeout(50);
        }
        assert.equal((await data()).tracks[0].points.length, 2);
        const box = await page.locator("#map-stage").boundingBox();
        await page
          .locator("#map-stage")
          .click({ position: { x: box.width * 0.6, y: box.height * 0.4 } });
        await page.waitForFunction(() =>
          document.querySelector(".metrics").textContent.includes("3"),
        );
        assert.equal((await data()).tracks[0].points.length, 3);
        await page.locator('[data-action="study-track-undo"]').click();
        await page.locator('[data-action="study-track-reverse"]').click();
        await page.waitForFunction(() =>
          document.querySelector(".metrics").textContent.includes("2"),
        );
        const t = (await data()).tracks[0];
        assert.equal(t.points.length, 2);
        assert.equal(t.points[0].x, 3);
        const packet = JSON.parse(
          await download('[data-action="export-view"]'),
        );
        assert.equal(packet.notebook.tracks.length, 1);
      },
    );
    await step(
      "Expanded notebook persists across actual browser restart and all views reload offline",
      async () => {
        await nav("data");
        completeBackup = JSON.parse(
          await download('[data-action="export-full"]'),
        );
        const before = await data();
        await context.close();
        await launch();
        assert.deepEqual(await data(), before);
        await page.waitForFunction(
          () =>
            document.querySelector("#offline-status").textContent ===
            "Offline app shell ready",
        );
        await page.evaluate(async () => {
          await navigator.serviceWorker.ready;
          if (!navigator.serviceWorker.controller)
            await new Promise((r) =>
              navigator.serviceWorker.addEventListener("controllerchange", r, {
                once: true,
              }),
            );
        });
        await context.setOffline(true);
        for (const [view, title] of [
          ["overview", "Study overview"],
          ["observations", "Observations"],
          ["templates", "Protocol templates"],
          ["places", "Places & discovery"],
          ["routes", "Route planner"],
          ["compare", "Compare runs"],
          ["data", "Data & setup"],
          ["journal", "Field journal"],
        ]) {
          await nav(view);
          await page.reload();
          await page
            .getByRole("heading", { name: title, exact: true })
            .waitFor();
        }
        assert.deepEqual(await data(), before);
        await context.setOffline(false);
      },
    );
    await step(
      "Mobile viewport retains accessible forms, charts, layers and overflow containment",
      async () => {
        await page.setViewportSize({ width: 390, height: 844 });
        for (const view of [
          "observations",
          "templates",
          "overview",
          "places",
          "routes",
          "compare",
          "data",
        ]) {
          await nav(view);
          assert(
            (await page.evaluate(() => document.documentElement.scrollWidth)) <=
              390,
            view + " overflow",
          );
        }
        await nav("places");
        await page.screenshot({
          path: path.join(out, "layers-fog-mobile.png"),
          fullPage: true,
        });
        await nav("observations");
        await page.screenshot({
          path: path.join(out, "observations-mobile.png"),
          fullPage: true,
        });
        await page.setViewportSize({ width: 1440, height: 1000 });
      },
    );
    await step(
      "Bounded rendering and search handle 2500 pins and 1000 observations",
      async () => {
        const model = await import("../src/model.js"),
          large = model.syntheticNotebook(),
          pin = large.pins[0];
        for (let i = 0; i < 2498; i++)
          large.pins.push({
            ...structuredClone(pin),
            id: "large-pin-" + i,
            title: "Large field " + i,
          });
        for (let i = 0; i < 100; i++) {
          const scene = {
            ...structuredClone(large.scenes[0]),
            id: "large-scene-" + i,
            title: "Study " + i,
          };
          large.scenes.push(scene);
          const run = {
            ...structuredClone(large.sessions[0]),
            id: "large-run-" + i,
            sceneId: scene.id,
            trials: Array.from({ length: 10 }, (_, j) => ({
              ...structuredClone(large.sessions[0].trials[0]),
              id: "trial-" + i + "-" + j,
              observations:
                i === 99 && j === 9
                  ? "unique-last-observation"
                  : "Large observation " + i + " " + j,
            })),
          };
          large.sessions.push(run);
        }
        const start = Date.now();
        await importJson(
          model.exportPacket(model.validateNotebook(large), { full: true }),
        );
        await nav("places");
        await page.waitForFunction(
          () => document.querySelectorAll(".pin-card").length === 50,
        );
        report.performance.importAndPlacesMs = Date.now() - start;
        assert.equal(await page.locator(".map-pin").count(), 400);
        const search = Date.now();
        await page.locator("#pin-query").fill("Large field 2497");
        await page.waitForFunction(
          () => document.querySelectorAll(".pin-card").length === 1,
        );
        report.performance.pinSearchMs = Date.now() - search;
        await nav("observations");
        assert.equal(await page.locator(".observation").count(), 50);
        await page
          .locator("#observation-query")
          .fill("unique-last-observation");
        await page.waitForFunction(
          () => document.querySelectorAll(".observation").length === 1,
        );
        report.performance.totalPins = (await data()).pins.length;
        assert(report.performance.importAndPlacesMs < 15000);
        await importJson(completeBackup);
        await page.locator('[data-action="study-clear-observations"]').click();
      },
    );
    await step(
      "Recovery history restores a legacy snapshot and a full v2 backup restores the study",
      async () => {
        await nav("data");
        await page.locator('[data-action="study-history"]').click();
        await page
          .locator('[data-action="study-restore-history"][data-key="pre-v2"]')
          .waitFor();
        page.once("dialog", (d) => d.accept());
        await page
          .locator('[data-action="study-restore-history"][data-key="pre-v2"]')
          .click();
        await closed();
        assert.equal((await data()).scenes.length, old.notebook.scenes.length);
        assert.equal((await raw("pre-v2")).notebook.schemaVersion, 1);
        await importJson(completeBackup);
        assert.deepEqual(await data(), completeBackup.notebook);
        const bundle = JSON.parse(
          await download('[data-action="study-recovery-download"]'),
        );
        assert.equal(bundle.legacy.notebook.schemaVersion, 1);
        assert(bundle.history.length <= 5);
      },
    );
    await step(
      "Unknown future schema is preserved and cannot be overwritten by a temporary session",
      async () => {
        const saved = await raw("current"),
          future = {
            ...saved,
            revision: saved.revision + 1,
            notebook: { ...saved.notebook, schemaVersion: 99 },
          };
        await seed(future);
        await page.reload();
        await page
          .getByText("A newer notebook schema is stored here.", {
            exact: false,
          })
          .waitFor();
        await nav("journal");
        await page.locator('[data-action="new-scene"]').first().click();
        for (const [key, v] of Object.entries({
          title: "Temporary future-safe note",
          build: "Manual",
          platform: "PC",
          trigger: "Manual reset",
        }))
          await f(key).fill(v);
        await page
          .getByRole("button", { name: "Save scene", exact: true })
          .click();
        await closed();
        assert.deepEqual(await raw("current"), future);
        await nav("data");
        const bundle = JSON.parse(
          await download('[data-action="study-recovery-download"]'),
        );
        assert.equal(bundle.current.notebook.schemaVersion, 99);
      },
    );
    await step(
      "No external requests, unexpected script errors or native capabilities occurred",
      async () => {
        assert.deepEqual(external, []);
        assert.deepEqual(errors, []);
        const caps = await page.evaluate(async () => {
          const m = await import("./src/capabilities.js");
          return m.runtimeCapabilities;
        });
        assert.equal(caps.nativeIntegration, false);
        assert.equal(caps.fogOverride.available, false);
      },
    );
    report.passed = true;
  } catch (error) {
    report.passed = false;
    report.failure = error.stack;
    await page
      ?.screenshot({ path: path.join(out, "failure.png"), fullPage: true })
      .catch(() => {});
    throw error;
  } finally {
    report.completedAt = new Date().toISOString();
    await fs.writeFile(
      path.join(out, "expanded-results.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
    if (context) await context.close().catch(() => {});
    server.kill("SIGTERM");
    await fs.rm(profile, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
