/* Real entry-point tests. No game, native API, external atlas or production service is involved. */
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");

(async () => {
  const root = path.resolve(__dirname, ".."),
    port = Number(process.env.LFJ_TEST_PORT || 4174),
    base = `http://127.0.0.1:${port}`;
  const output = path.resolve(
    root,
    process.env.LFJ_EVIDENCE_DIR || "test-results",
  );
  await fs.mkdir(output, { recursive: true });
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "lfj-browser-"));
  const evidence = {
    entryPoint: "node scripts/serve.mjs",
    base,
    startedAt: new Date().toISOString(),
    browser: "",
    scenarios: [],
    limitations: [
      "Manual synthetic notebook only; no native GTA VI runtime.",
      "Transaction abort and corruption are deliberately injected.",
      "No physical disk-full, Safari, Firefox or screen-reader validation.",
    ],
  };
  const server = spawn(
    process.execPath,
    ["scripts/serve.mjs", "--port", String(port)],
    { cwd: root, stdio: ["ignore", "pipe", "pipe"] },
  );
  let context, page;
  const errors = [],
    external = [];
  const launch = async () => {
    context = await chromium.launchPersistentContext(profile, {
      headless: true,
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ["--no-sandbox"],
      viewport: { width: 1440, height: 1000 },
      acceptDownloads: true,
    });
    evidence.browser = context.browser()?.version() || "Chromium";
    context.on("page", (p) => {
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("request", (r) => {
        if (!r.url().startsWith(base) && !r.url().startsWith("data:"))
          external.push(r.url());
      });
    });
    page = context.pages()[0] || (await context.newPage());
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (!r.url().startsWith(base) && !r.url().startsWith("data:"))
        external.push(r.url());
    });
    page.setDefaultTimeout(10000);
    await page.goto(base);
    await page
      .getByRole("heading", { name: "Field journal", exact: true })
      .waitFor();
  };
  const step = async (name, fn) => {
    await fn();
    evidence.scenarios.push({ name, passed: true });
    console.log(`PASS ${name}`);
  };
  const nav = async (view) => {
    await page.locator(`[data-action="nav"][data-view="${view}"]`).click();
  };
  const closed = async () =>
    page.locator("#editor").waitFor({ state: "hidden" });
  const field = (name) => page.locator(`#editor [name="${name}"]`);
  const getData = async (p = page) =>
    p.evaluate(async () => {
      const db = await new Promise((r, j) => {
        const q = indexedDB.open("leonida-field-journal-v1", 1);
        q.onsuccess = () => r(q.result);
        q.onerror = () => j(q.error);
      });
      const value = await new Promise((r, j) => {
        const q = db
          .transaction("snapshots")
          .objectStore("snapshots")
          .get("current");
        q.onsuccess = () => r(q.result);
        q.onerror = () => j(q.error);
      });
      db.close();
      return value?.notebook;
    });
  const exportJson = async (selector = '[data-action="export-view"]') => {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator(`${selector}:visible`).click(),
    ]);
    return JSON.parse(await fs.readFile(await download.path(), "utf8"));
  };
  const importJson = async (packet, mode = "merge") => {
    await page.locator("#import-file").setInputFiles({
      name: "test-notebook.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        typeof packet === "string" ? packet : JSON.stringify(packet),
      ),
    });
    await page.getByRole("heading", { name: "Review import" }).waitFor();
    if (mode === "replace") {
      await page.locator("#confirm-replace").check();
      await page.locator('[data-action="replace-import"]').click();
    } else await page.locator('[data-action="merge-import"]').click();
    await closed();
  };
  const newPin = async (title, x = 125.5, y = 234.5, spoiler = false) => {
    await page.locator('[data-action="new-pin"]').click();
    await field("title").fill(title);
    await field("x").fill(String(x));
    await field("y").fill(String(y));
    await field("notes").fill("User-owned note · café 🌿 日本語");
    if (spoiler) await field("spoiler").check();
    await page.getByRole("button", { name: "Save place", exact: true }).click();
    await closed();
  };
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
    assert(ready, "Local server started");
    await launch();
    await step(
      "Keyboard scene creation through the shipped entry point",
      async () => {
        const button = page.locator('[data-action="new-scene"]').first();
        await button.focus();
        await page.keyboard.press("Enter");
        await field("title").fill("Crossing QA · café 🌿");
        await field("build").fill("test-build-1");
        await field("platform").fill("PC");
        await field("configuration").fill("Reference config");
        await field("conditions").fill("Day / dry / same observer");
        await field("trigger").fill(
          "Stand at the marker. Observe, then reset.",
        );
        await field("expected").fill("One uninterrupted cycle");
        await field("notes").fill(
          '<img src=x onerror="alert(1)"> is plain text · 日本語',
        );
        await page
          .getByRole("button", { name: "Save scene", exact: true })
          .click();
        await closed();
        assert.equal((await getData()).scenes.length, 1);
        assert.equal(await page.locator("main img").count(), 0);
      },
    );
    await step(
      "Baseline trials retain pass, fail, inconclusive, missing and zero duration",
      async () => {
        await page.locator('[data-action="new-session"]').click();
        await field("label").fill("Before · reference");
        await page
          .getByRole("button", { name: "Start run", exact: true })
          .click();
        await closed();
        for (const [outcome, duration] of [
          ["pass", "2.5"],
          ["fail", ""],
          ["inconclusive", "0"],
        ]) {
          await page.locator('[data-action="new-trial"]').click();
          await field("outcome").selectOption(outcome);
          await field("duration").fill(duration);
          await field("observations").fill(
            `Manual ${outcome} observation · 🌿`,
          );
          await page
            .getByRole("button", { name: "Save trial", exact: true })
            .click();
          await closed();
        }
        const n = await getData();
        assert.equal(n.sessions[0].trials.length, 3);
        assert.equal(n.sessions[0].trials[1].duration, null);
        assert.equal(n.sessions[0].trials[2].duration, 0);
      },
    );
    await step(
      "Edited protocols preserve old context; candidate comparison and selected export work",
      async () => {
        await page.locator('[data-action="edit-scene"]').click();
        await field("build").fill("test-build-2");
        await field("configuration").fill("Candidate config");
        await page
          .getByRole("button", { name: "Save scene", exact: true })
          .click();
        await closed();
        await page.locator('[data-action="new-session"]').click();
        await field("label").fill("After · candidate");
        assert.equal(await field("role").inputValue(), "candidate");
        await page
          .getByRole("button", { name: "Start run", exact: true })
          .click();
        await closed();
        await page.locator('[data-action="new-trial"]').last().click();
        await field("observations").fill("Manual candidate observation");
        await field("duration").fill("3.5");
        await page
          .getByRole("button", { name: "Save trial", exact: true })
          .click();
        await closed();
        const n = await getData();
        assert.equal(n.sessions[0].build, "test-build-1");
        assert.equal(n.sessions[1].build, "test-build-2");
        await nav("compare");
        await page
          .getByText("2 context differences to consider.", { exact: true })
          .waitFor();
        assert.equal(await page.locator("tr.changed").count(), 2);
        const p = await exportJson();
        assert.equal(p.notebook.sessions.length, 2);
        assert.equal(p.notebook.sessions[0].trials.length, 3);
        await page.screenshot({
          path: path.join(output, "comparison-desktop.png"),
          fullPage: true,
        });
      },
    );
    await step(
      "Build-filtered journal exports only matching frozen runs",
      async () => {
        await nav("journal");
        await page.locator("#build-filter").selectOption("test-build-1");
        const packet = await exportJson();
        assert.equal(packet.notebook.sessions.length, 1);
        assert.equal(packet.notebook.sessions[0].build, "test-build-1");
        await page.locator('[data-action="clear-filters"]').click();
        await page.screenshot({
          path: path.join(output, "journal-desktop.png"),
          fullPage: true,
        });
      },
    );
    await step(
      "Owned places, discovery history and spoiler hiding work through UI",
      async () => {
        await nav("places");
        await newPin("Café 🌿");
        await page.locator("[data-discover]").first().check();
        await page
          .getByText("Discovery log · 1 entries", { exact: true })
          .waitFor();
        await newPin("SPOILER-ONLY-place", 700, 800, true);
        assert.equal(
          await page
            .getByRole("heading", { name: "SPOILER-ONLY-place", exact: true })
            .count(),
          0,
        );
        const data = await getData();
        assert.equal(data.pins.length, 2);
        assert.equal(data.pins[0].discoveryLog.length, 1);
        const packet = await exportJson();
        assert.equal(packet.notebook.pins.length, 1);
        assert.doesNotMatch(JSON.stringify(packet), /SPOILER-ONLY/);
      },
    );
    let hundredPacket;
    await step(
      "100 synthetic pins import twice without duplication and round-trip by JSON",
      async () => {
        const model = await import("../src/model.js"),
          n = model.blankNotebook(),
          date = "2026-12-22T00:00:00.000Z";
        n.pins = Array.from({ length: 100 }, (_, i) => ({
          id: `fixture-pin-${i}`,
          mapId: n.activeMapId,
          title: `Synthetic place ${String(i).padStart(3, "0")}`,
          category: "Collectible",
          x: i * 10,
          y: 1000 - i * 10,
          notes: "Invented fixture · 日本語",
          spoiler: false,
          discovered: i % 2 === 0,
          discoveryLog: i % 2 === 0 ? [{ at: date, discovered: true }] : [],
          createdAt: date,
          updatedAt: date,
        }));
        hundredPacket = model.exportPacket(n, { full: true });
        await importJson(hundredPacket);
        await importJson(hundredPacket);
        assert.equal((await getData()).pins.length, 102);
        await nav("data");
        const backup = await exportJson('[data-action="export-full"]');
        assert.equal(backup.notebook.pins.length, 102);
        await importJson(backup, "replace");
        assert.deepEqual(await getData(), backup.notebook);
      },
    );
    await step(
      "Invalid JSON, future schema and dangling references preserve current data",
      async () => {
        const before = await getData();
        for (const input of [
          "{invalid",
          JSON.stringify({ ...hundredPacket, schemaVersion: 99 }),
          JSON.stringify({
            ...hundredPacket,
            notebook: { ...hundredPacket.notebook, activeMapId: "missing" },
          }),
        ]) {
          await page.locator("#import-file").setInputFiles({
            name: "invalid.json",
            mimeType: "application/json",
            buffer: Buffer.from(input),
          });
          await page.waitForFunction(() =>
            document.querySelector("#toast").classList.contains("error"),
          );
          assert.equal(await page.locator("#editor").isVisible(), false);
          assert.deepEqual(await getData(), before);
        }
      },
    );
    await step(
      "Local raster creates a new map revision and existing pins stay bound",
      async () => {
        const image = await page.evaluate(() => {
          const c = document.createElement("canvas");
          c.width = 400;
          c.height = 200;
          const g = c.getContext("2d");
          g.fillStyle = "#e8eddf";
          g.fillRect(0, 0, 400, 200);
          g.fillStyle = "#183b36";
          g.fillRect(100, 40, 200, 120);
          return c.toDataURL("image/png");
        });
        await page.locator("#map-file").setInputFiles({
          name: "synthetic-local-map.png",
          mimeType: "image/png",
          buffer: Buffer.from(image.split(",")[1], "base64"),
        });
        await page
          .getByRole("heading", { name: "Name this map revision" })
          .waitFor();
        await field("name").fill("Synthetic local map");
        await field("revision").fill("Test raster v1");
        await page
          .getByRole("button", { name: "Add map revision", exact: true })
          .click();
        await closed();
        let n = await getData();
        assert.equal(n.maps.length, 2);
        assert(n.pins.every((p) => p.mapId === "field-grid-v1"));
        await nav("places");
        assert.equal(await page.locator(".pin-card").count(), 0);
        await newPin("Raster-owned pin", 400, 250);
        n = await getData();
        assert.equal(n.pins.at(-1).mapId, n.activeMapId);
        assert.equal(n.maps.at(-1).width, 400);
        assert.equal(n.maps.at(-1).height, 200);
        const view = await exportJson();
        assert.equal(view.notebook.maps.at(-1).image, "");
        await importJson(view);
        assert(
          (await getData()).maps.at(-1).image.startsWith("data:image/png"),
        );
        await page.locator("#active-map").selectOption("field-grid-v1");
        await page.waitForFunction(
          () => document.querySelectorAll(".pin-card").length === 50,
        );
      },
    );
    await step(
      "Manual routes save ordered repeated waypoints and notes without a pointer",
      async () => {
        await nav("routes");
        await page.locator('[data-action="new-route"]').first().click();
        await field("title").fill("Observation circuit");
        await page
          .getByRole("button", { name: "Save route", exact: true })
          .click();
        await closed();
        const n = await getData(),
          cafe = n.pins.find((p) => p.title === "Café 🌿");
        for (const id of [cafe.id, "fixture-pin-1", cafe.id]) {
          await page.locator('#add-waypoint [name="pinId"]').selectOption(id);
          await page
            .getByRole("button", { name: "Add waypoint", exact: true })
            .click();
          await page.waitForTimeout(60);
        }
        assert.equal((await getData()).routes[0].steps.length, 3);
        const up = page.getByRole("button", {
          name: "Move waypoint 2 up",
          exact: true,
        });
        await up.focus();
        await page.keyboard.press("Enter");
        await page.waitForFunction(
          () =>
            document.querySelector(".waypoints li strong")?.textContent ===
            "Synthetic place 001",
        );
        await page
          .locator("[data-step-note]")
          .first()
          .fill("Repeat under the same conditions.");
        await page.locator("[data-step-note]").first().press("Tab");
        await page.waitForFunction(() =>
          document.querySelector("#save-status").textContent.includes("Saved"),
        );
        const route = (await getData()).routes[0];
        assert.equal(route.steps[0].pinId, "fixture-pin-1");
        assert.equal(route.steps[0].note, "Repeat under the same conditions.");
        const packet = await exportJson();
        assert.equal(packet.notebook.routes.length, 1);
        assert.equal(packet.notebook.pins.length, 2);
        assert.equal(packet.notebook.routes[0].steps.length, 3);
        await page.screenshot({
          path: path.join(output, "route-desktop.png"),
          fullPage: true,
        });
      },
    );
    await step(
      "Hidden spoiler places hide linked scenes, build options and whole routes",
      async () => {
        await page.locator("#spoilers").check();
        await nav("places");
        const card = page.locator(".pin-card").filter({
          has: page.getByRole("heading", {
            name: "SPOILER-ONLY-place",
            exact: true,
          }),
        });
        await card.locator('[data-action="scene-at-pin"]').click();
        await field("title").fill("SPOILER-ONLY-scene");
        await field("build").fill("SPOILER-ONLY-build");
        await field("platform").fill("PC");
        await field("trigger").fill("SPOILER-ONLY-trigger");
        await page
          .getByRole("button", { name: "Save scene", exact: true })
          .click();
        await closed();
        await page.locator('[data-action="new-session"]').click();
        await field("label").fill("SPOILER-ONLY-run");
        await page
          .getByRole("button", { name: "Start run", exact: true })
          .click();
        await closed();
        await nav("routes");
        await page.locator('[data-action="new-route"]').click();
        await field("title").fill("SPOILER-ONLY-route");
        await page
          .getByRole("button", { name: "Save route", exact: true })
          .click();
        await closed();
        const secret = (await getData()).pins.find((p) => p.spoiler);
        await page
          .locator('#add-waypoint [name="pinId"]')
          .selectOption(secret.id);
        await page
          .getByRole("button", { name: "Add waypoint", exact: true })
          .click();
        await page.waitForFunction(
          () => document.querySelectorAll(".waypoints li").length === 1,
        );
        await page.locator("#spoilers").uncheck();
        await page.waitForFunction(
          () =>
            !document.querySelector("main").innerText.includes("SPOILER-ONLY"),
        );
        assert.doesNotMatch(
          await page.locator("main").innerText(),
          /SPOILER-ONLY/,
        );
        assert.doesNotMatch(JSON.stringify(await exportJson()), /SPOILER-ONLY/);
        await nav("journal");
        assert.doesNotMatch(
          await page.locator("main").innerHTML(),
          /SPOILER-ONLY/,
        );
        assert.doesNotMatch(JSON.stringify(await exportJson()), /SPOILER-ONLY/);
        await nav("compare");
        assert.doesNotMatch(
          await page.locator("main").innerHTML(),
          /SPOILER-ONLY/,
        );
      },
    );
    await step(
      "Browser process restart retains 103 pins, discovery and frozen runs",
      async () => {
        const before = await getData();
        await context.close();
        await launch();
        assert.deepEqual(await getData(), before);
        assert.equal(before.pins.length, 103);
        assert.equal(before.pins[0].discovered, true);
      },
    );
    await step(
      "Rapid discovery changes are serialized without dropping either edit",
      async () => {
        await nav("places");
        await page.evaluate(() =>
          [...document.querySelectorAll("[data-discover]")]
            .slice(0, 2)
            .forEach((box) => box.click()),
        );
        await page.waitForFunction(() =>
          [...document.querySelectorAll("[data-discover]")]
            .slice(0, 2)
            .every((box) => !box.checked),
        );
        const n = await getData();
        assert.equal(n.pins[0].discovered, false);
        assert.equal(
          n.pins.find((p) => p.id === "fixture-pin-0").discovered,
          false,
        );
        await page.evaluate(() =>
          [...document.querySelectorAll("[data-discover]")]
            .slice(0, 2)
            .forEach((box) => box.click()),
        );
        await page.waitForFunction(() =>
          [...document.querySelectorAll("[data-discover]")]
            .slice(0, 2)
            .every((box) => box.checked),
        );
      },
    );
    await step(
      "Cached app reloads and accepts local edits with browser networking disabled",
      async () => {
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
        await page.reload();
        await page
          .getByRole("heading", { name: "Places & discovery", exact: true })
          .waitFor();
        assert.equal((await getData()).pins.length, 103);
        for (const [view, heading] of [
          ["journal", "Field journal"],
          ["routes", "Route planner"],
          ["compare", "Compare runs"],
          ["data", "Data & setup"],
        ]) {
          await nav(view);
          await page.reload();
          await page
            .getByRole("heading", { name: heading, exact: true })
            .waitFor();
        }
        await nav("places");
        await page.locator("[data-discover]").first().uncheck();
        await page.waitForFunction(
          () => document.querySelector("[data-discover]")?.checked === false,
        );
        assert.equal((await getData()).pins[0].discovered, false);
        await context.setOffline(false);
      },
    );
    await step(
      "A stale tab refuses to overwrite a newer notebook",
      async () => {
        const other = await context.newPage();
        await other.goto(base);
        await other
          .getByRole("heading", { name: "Field journal", exact: true })
          .waitFor();
        await page.locator("[data-discover]").first().check();
        await page.waitForFunction(
          () => document.querySelector("[data-discover]")?.checked === true,
        );
        await other.locator('[data-action="new-scene"]').first().click();
        await other.locator('[name="title"]').fill("Must not overwrite");
        await other.locator('[name="build"]').fill("Stale");
        await other.locator('[name="platform"]').fill("PC");
        await other.locator('[name="trigger"]').fill("Try saving");
        await other
          .getByRole("button", { name: "Save scene", exact: true })
          .click();
        await other
          .locator(".form-error")
          .getByText("Another tab saved a newer notebook.", { exact: false })
          .waitFor();
        assert(
          !(await getData()).scenes.some(
            (s) => s.title === "Must not overwrite",
          ),
        );
        await other.close();
      },
    );
    await step(
      "Injected failed storage transaction preserves the previous notebook",
      async () => {
        const before = await getData();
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
        await page.locator("[data-discover]").first().uncheck();
        await page.waitForFunction(() =>
          document
            .querySelector("#toast")
            .textContent.includes("Could not save"),
        );
        assert.deepEqual(await getData(), before);
        assert.equal(
          await page.locator("[data-discover]").first().isChecked(),
          true,
        );
        await page.evaluate(() => window.restoreTransaction());
      },
    );
    await step(
      "Invalid current snapshot recovers the preceding valid snapshot",
      async () => {
        const backup = await page.evaluate(async () => {
          const db = await new Promise((r) => {
            const q = indexedDB.open("leonida-field-journal-v1");
            q.onsuccess = () => r(q.result);
          });
          const tx = db.transaction("snapshots", "readwrite"),
            s = tx.objectStore("snapshots");
          const b = await new Promise((r) => {
            const q = s.get("backup");
            q.onsuccess = () => r(q.result);
          });
          s.put({ revision: 999, notebook: { corrupt: true } }, "current");
          await new Promise((r, j) => {
            tx.oncomplete = r;
            tx.onabort = j;
          });
          db.close();
          return b.notebook;
        });
        await page.reload();
        await page
          .getByRole("heading", { name: "Places & discovery", exact: true })
          .waitFor();
        await page
          .getByText("The current snapshot is invalid.", { exact: false })
          .waitFor();
        const exported = await exportJson();
        assert.deepEqual(
          exported.notebook.pins,
          backup.pins.filter(
            (p) => !p.spoiler && p.mapId === backup.activeMapId,
          ),
        );
        // A successful new save replaces the invalid current payload while preserving the good backup.
        const recoveredPinId=await page.locator("[data-discover]").first().getAttribute("data-discover");
        await page.locator("[data-discover]").first().check();
        const saveDeadline=Date.now()+12000;
        while (!(await getData())?.pins?.find(pin=>pin.id===recoveredPinId)?.discovered) {
          assert(Date.now()<saveDeadline,"Recovered discovery must reach the stored snapshot");
          await new Promise(resolve=>setTimeout(resolve,25));
        }
        await page.waitForFunction(()=>document.querySelector("#save-status")?.textContent.includes("Saved in this browser"));
        assert.equal((await getData()).pins.length, backup.pins.length);
      },
    );
    await step(
      "Narrow layout and keyboard dialog cancellation remain usable",
      async () => {
        await page.setViewportSize({ width: 390, height: 844 });
        await nav("journal");
        assert(
          (await page.evaluate(() => document.documentElement.scrollWidth)) <=
            390,
        );
        await page.locator('[data-action="new-scene"]').first().focus();
        await page.keyboard.press("Enter");
        await field("title").fill("Temporary draft");
        assert((await page.locator("#editor").boundingBox()).width <= 390);
        // A completed save can rerender the page while a modal is open. The
        // equivalent replacement button must regain focus even if its old node is gone.
        await page.evaluate(() => {
          const opener=document.querySelector('[data-action="new-scene"]');
          opener.replaceWith(opener.cloneNode(true));
        });
        await page.keyboard.press("Escape");
        await closed();
        await page.waitForFunction(() => document.activeElement?.dataset.action === "new-scene");
        // Reproduce a delayed navigation event after dialog focus restoration.
        // It used to redraw the same view and detach the focused button.
        await page.evaluate(() => window.dispatchEvent(new HashChangeEvent("hashchange")));
        assert.equal(
          await page.evaluate(() => document.activeElement?.dataset.action),
          "new-scene",
        );
        await page.screenshot({
          path: path.join(output, "journal-mobile.png"),
          fullPage: true,
        });
        await nav("routes");
        assert(
          (await page.evaluate(() => document.documentElement.scrollWidth)) <=
            390,
        );
      },
    );
    await step(
      "Unavailable storage warns and still permits portable session-only work",
      async () => {
        const temp = await context.newPage();
        await temp.addInitScript(() => {
          indexedDB.open = () => {
            throw new DOMException("Denied", "SecurityError");
          };
        });
        await temp.goto(base);
        await temp
          .getByText("Browser storage is unavailable.", { exact: false })
          .waitFor();
        assert.match(
          await temp.locator("#save-status").innerText(),
          /Temporary session/,
        );
        await temp.locator('[data-action="new-scene"]').first().click();
        await temp.locator('[name="title"]').fill("Temporary portable record");
        await temp.locator('[name="build"]').fill("Session only");
        await temp.locator('[name="platform"]').fill("PC");
        await temp.locator('[name="trigger"]').fill("Manual procedure");
        await temp
          .getByRole("button", { name: "Save scene", exact: true })
          .click();
        await temp.locator("#editor").waitFor({ state: "hidden" });
        const [download] = await Promise.all([
          temp.waitForEvent("download"),
          temp.locator('[data-action="export-view"]').click(),
        ]);
        const packet = JSON.parse(
          await fs.readFile(await download.path(), "utf8"),
        );
        assert.equal(
          packet.notebook.scenes[0].title,
          "Temporary portable record",
        );
        await temp.close();
      },
    );
    await step(
      "No external runtime requests or uncaught JavaScript errors occurred",
      async () => {
        assert.deepEqual(external, []);
        assert.deepEqual(errors, []);
      },
    );
    evidence.completedAt = new Date().toISOString();
    evidence.passed = true;
  } catch (error) {
    evidence.passed = false;
    evidence.failure = { message: error.message, stack: error.stack };
    if (page)
      await page
        .screenshot({ path: path.join(output, "failure.png"), fullPage: true })
        .catch(() => {});
    throw error;
  } finally {
    await fs.writeFile(
      path.join(output, "browser-results.json"),
      JSON.stringify(evidence, null, 2) + "\n",
    );
    if (context) await context.close().catch(() => {});
    server.kill("SIGTERM");
    await fs.rm(profile, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
