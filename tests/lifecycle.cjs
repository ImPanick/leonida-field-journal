/* Clean source install/replacement/removal checks, with optional historical release upgrade. */
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');

(async () => {
  const root = path.resolve(__dirname, '..');
  const version = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8')).version;
  const archive = path.resolve(process.env.LFJ_ARCHIVE_PATH || path.join(root, `artifacts/Leonida_Field_Journal_v${version}_Public_Source.zip`));
  const output = path.resolve(root, process.env.LFJ_EVIDENCE_DIR || 'test-results/lifecycle');
  await fs.mkdir(output, { recursive: true });
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'lfj-install-'));
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'lfj-install-profile-'));
  const project = path.join(scratch, 'leonida-field-journal');
  const base = `http://127.0.0.1:${Number(process.env.LFJ_LIFECYCLE_PORT || 4176)}`;
  const report = { startedAt: new Date().toISOString(), scenarios: [], limitations: ['Synthetic standalone data and isolated Chromium only.', 'No game, runner, third-party mod, physical device or hardware failure tested.'] };
  let server, context, page;
  const extract = file => execFileSync('unzip', ['-q', file, '-d', scratch]);
  const step = async (name, fn) => { await fn(); report.scenarios.push({ name, passed: true }); console.log(`PASS ${name}`); };
  const waitFor = async (predicate, message) => {
    const deadline = Date.now() + 15000;
    while (!(await predicate())) {
      assert(Date.now() < deadline, message);
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  };
  const start = async () => {
    server = spawn(process.execPath, ['scripts/serve.mjs', '--port', new URL(base).port], { cwd: project, stdio: 'ignore' });
    let ready = false;
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base)).ok) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 100)); }
    assert(ready, 'Extracted local server started');
  };
  const stop = async () => { if (server) { const exited = new Promise(r => server.once('exit', r)); server.kill('SIGTERM'); await exited; server = null; } };
  const launch = async (offline = false) => {
    context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
    report.browser = context.browser().version();
    await context.setOffline(offline); page = context.pages()[0]; page.setDefaultTimeout(15000);
    await page.goto(base); await page.getByRole('heading', { name: 'Field journal', exact: true }).waitFor();
  };
  const close = async () => { if (context) { await context.close(); context = null; } await stop(); };
  const raw = async key => page.evaluate(async key => {
    const db = await new Promise(r => { const q = indexedDB.open('leonida-field-journal-v1'); q.onsuccess = () => r(q.result); });
    const record = await new Promise(r => { const q = db.transaction('snapshots').objectStore('snapshots').get(key); q.onsuccess = () => r(q.result); });
    db.close(); return record;
  }, key);
  const create = async title => {
    await page.locator('[data-action="new-scene"]').first().click();
    for (const [key, value] of Object.entries({ title, build: 'Standalone lifecycle fixture', platform: 'PC', trigger: 'Manual reset procedure' })) await page.locator(`#editor [name="${key}"]`).fill(value);
    await page.getByRole('button', { name: 'Save scene', exact: true }).click(); await page.locator('#editor').waitFor({ state: 'hidden' });
  };
  try {
    let before;
    await step('Source archive extracts without private files, Git data or installed packages and passes Node tests', async () => {
      extract(archive);
      for (const item of ['.development', '.git', 'node_modules']) await assert.rejects(fs.access(path.join(project, item)));
      const unit = execFileSync('npm', ['test'], { cwd: project, encoding: 'utf8', env: { ...process.env, NPM_CONFIG_UPDATE_NOTIFIER: 'false' } });
      await fs.writeFile(path.join(output, 'extracted-node-tests.txt'), unit);
    });
    await step('Extracted standalone app starts without installing packages and creates a scene through the UI', async () => {
      await start(); await launch(); await create('Clean install fixture'); before = (await raw('current')).notebook;
      assert.equal(before.schemaVersion, 2); await page.waitForFunction(() => document.querySelector('#offline-status').textContent === 'Offline app shell ready');
    });
    await step('Same-release source replacement preserves the complete browser notebook', async () => {
      await close(); await fs.rm(project, { recursive: true, force: true }); extract(archive); await start(); await launch(); assert.deepEqual((await raw('current')).notebook, before);
    });
    await step('Source removal leaves the cached offline shell and notebook available', async () => {
      await close(); await fs.rm(project, { recursive: true, force: true }); await launch(true); assert.deepEqual((await raw('current')).notebook, before); await assert.rejects(fs.access(project));
    });
    await step('Explicit site-data removal deletes the isolated notebook', async () => {
      const cdp = await context.newCDPSession(page); await cdp.send('Storage.clearDataForOrigin', { origin: base, storageTypes: 'all' });
      assert.equal(await page.evaluate(async () => (await indexedDB.databases()).some(d => d.name === 'leonida-field-journal-v1')), false); await close();
    });
    if (process.env.LFJ_LEGACY_REF) {
      let old;
      await step('An explicitly selected historical v0.1 source installs through its real entry point', async () => {
        const ref = process.env.LFJ_LEGACY_REF;
        if (!/^[a-f0-9]{40}$/.test(ref)) throw new Error('LFJ_LEGACY_REF must be a full immutable commit SHA.');
        const legacyArchive = path.join(scratch, 'legacy-source.zip');
        execFileSync('git', ['archive', '--format=zip', '--prefix=leonida-field-journal/', '-o', legacyArchive, ref], { cwd: root });
        extract(legacyArchive); await start(); await launch(); await create('Historical upgrade fixture'); old = (await raw('current')).notebook; assert.equal(old.schemaVersion, 1);
        await page.waitForFunction(() => document.querySelector('#offline-status').textContent === 'Offline app shell ready'); await close();
      });
      await step('Historical install upgrades its offline shell without rewriting stored v1 data on open', async () => {
        await fs.rm(project, { recursive: true, force: true }); extract(archive); await start(); await launch();
        // Keep the browser alive while its last old app client closes. Killing
        // the process with a waiting worker can interrupt activation and reopen
        // the old shell on Chromium versions used by CI.
        const observer = await context.newPage();
        const cdp = await context.newCDPSession(observer), versions = new Map();
        cdp.on('ServiceWorker.workerVersionUpdated', ({ versions: updates }) => {
          for (const update of updates) if (update.scriptURL === `${base}/sw.js`) versions.set(update.versionId, update);
        });
        await cdp.send('ServiceWorker.enable');
        await page.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); });
        let readiness;
        await waitFor(async () => {
          readiness = await page.evaluate(async currentVersion => {
            const reg = await navigator.serviceWorker.getRegistration();
            const waiting = reg?.waiting?.state === 'installed';
            // Verify the controlling worker's response, not a document that
            // could have arrived from the network before control was claimed.
            const servedNewShell = Boolean(navigator.serviceWorker.controller) && (await (await fetch('./index.html')).text()).includes(`v${currentVersion}`);
            return {waiting, servedNewShell};
          }, version);
          return readiness.waiting || readiness.servedNewShell;
        }, 'Updated shell must be installed or delivered by the controlling worker');
        const waiting = readiness.waiting;
        let target;
        if (waiting) {
          await waitFor(() => [...versions.values()].some(v => v.status === 'installed'), 'Installed upgrade worker must be observable');
          target = [...versions.values()].find(v => v.status === 'installed').versionId;
        }
        await page.close();
        if (target) await waitFor(() => versions.get(target)?.status === 'activated', 'Upgrade must activate after all old app clients close');
        report.historicalWorkerActivation = { waitedForInstalledWorker: waiting, verifiedControlledResponse: readiness.servedNewShell, activated: target ? versions.get(target).status === 'activated' : true, registrationPreserved: true, cacheOrDataCleared: false };
        await cdp.detach();
        page = await context.newPage(); page.setDefaultTimeout(15000); await page.goto(base);
        await page.getByText('Version-one notebook loaded safely.', { exact: false }).waitFor();
        assert.deepEqual((await raw('current')).notebook, old);
        await observer.close();
        await context.close(); context = null; await launch(); await page.getByText('Version-one notebook loaded safely.', { exact: false }).waitFor(); assert.deepEqual((await raw('current')).notebook, old);
      });
      await step('First upgraded save atomically preserves the original legacy copy and scene identity', async () => {
        await page.locator('[data-action="nav"][data-view="places"]').click(); await page.locator('#fog-mode').selectOption('reveal'); await page.waitForFunction(() => !document.querySelector('.fog-shade'));
        const current = (await raw('current')).notebook; assert.equal(current.schemaVersion, 2); assert.equal(current.scenes[0].id, old.scenes[0].id); assert.deepEqual((await raw('pre-v2')).notebook, old);
      });
    } else report.limitations.push('Historical source upgrade was skipped because LFJ_LEGACY_REF was not supplied; fixture migration is covered by the expanded suite.');
    report.passed = true;
  } catch (error) { report.passed = false; report.failure = error.stack; await page?.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }).catch(() => {}); throw error; }
  finally { report.completedAt = new Date().toISOString(); await fs.writeFile(path.join(output, 'lifecycle-results.json'), JSON.stringify(report, null, 2) + '\n'); await close(); await fs.rm(scratch, { recursive: true, force: true }); await fs.rm(profile, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });
