import test from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "../scripts/server.mjs";

test("real entry point serves the app and denies private/source control paths", async () => {
  const server = createAppServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const response = await fetch(base);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Leonida Field Journal/);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    for (const route of [
      "/.development/VISION.md",
      "/%2edevelopment/VISION.md",
      "/.git/config",
      "/package.json",
      "/scripts/serve.mjs",
      "/src/../.development/VISION.md",
      "/src%2f..%2f.development/VISION.md",
      "/node_modules/playwright/index.js",
    ])
      assert.equal((await fetch(base + route)).status, 404, route);
    assert.equal(
      (await fetch(base + "/src/model.js")).headers.get("content-type"),
      "text/javascript; charset=utf-8",
    );
    assert.equal((await fetch(base, { method: "POST" })).status, 405);
    const head = await fetch(base, { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
  } finally {
    await new Promise((r) => server.close(r));
  }
});
