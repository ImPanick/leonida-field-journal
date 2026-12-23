const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {spawn,execFileSync}=require('node:child_process');
const {chromium}=require('playwright');

(async()=>{
  const root=path.resolve(__dirname,'..'), out=path.resolve(root,process.env.LFJ_EVIDENCE_DIR||'test-results/game-browser');
  await fs.mkdir(out,{recursive:true});
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'lfj-game-browser-')), capture=path.join(temp,'export-session.json'), probeCapture=path.join(temp,'probe-session.json'), profile=path.join(temp,'profile');
  execFileSync('python3',['scripts/test-game.py'],{cwd:root,env:{...process.env,LFJ_GAME_OUTPUT:capture,LFJ_PROBE_OUTPUT:probeCapture},stdio:'pipe'});
  const base='http://127.0.0.1:4181', server=spawn(process.execPath,['scripts/serve.mjs','--port','4181'],{cwd:root,stdio:'ignore'});
  const errors=[], external=[], report={scenarios:[],runtime:'Synthetic SDK fixture only; no game runtime',startedAt:new Date().toISOString()};
  let context,page;
  const step=async(name,fn)=>{await fn();report.scenarios.push({name,passed:true});console.log('PASS '+name);};
  const launch=async()=>{
    context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox'],viewport:{width:1440,height:1000},acceptDownloads:true});
    report.browser=context.browser().version();page=context.pages()[0];page.setDefaultTimeout(12000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url());});
    await page.goto(base);await page.locator('#save-status').filter({hasText:'Saved in this browser'}).waitFor();
  };
  const nav=async(view)=>page.locator(`[data-action="nav"][data-view="${view}"]`).click();
  const snapshot=async()=>page.evaluate(async()=>{
    const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('leonida-field-journal-v1');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
    const record=await new Promise((resolve,reject)=>{const q=db.transaction('snapshots').objectStore('snapshots').get('current');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});db.close();return record.notebook;
  });
  try{
    for(let i=0;i<60;i++){try{if((await fetch(base)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
    await launch();
    await step('Import actual Lua entry export through file chooser as additive snapshot',async()=>{
      await page.locator('#import-file').setInputFiles(capture);
      await page.getByRole('heading',{name:'Review import',exact:true}).waitFor();
      assert.equal(await page.locator('[data-action="replace-import"]').count(),0);
      await page.getByRole('button',{name:'Merge new records',exact:true}).click();
      await page.locator('#editor').waitFor({state:'hidden'});
      const n=await snapshot();assert.equal(n.sessions.length,2);assert.equal(n.scenes.length,1);assert.equal(n.profiles[0].fogMode,'preserve');
    });
    await step('Captured baseline and candidate compare through the real browser view',async()=>{
      await nav('compare');
      await page.locator('#compare-before').selectOption({index:1});
      await page.locator('#compare-after').selectOption({index:2});
      await page.getByText('1.25',{exact:true}).first().waitFor();
      await page.screenshot({path:path.join(out,'captured-comparison-desktop.png'),fullPage:true});
    });
    await step('Export frozen browser study with exact adapter filename',async()=>{
      await nav('data');await page.locator('#game-study-scene').selectOption({index:1});
      const event=page.waitForEvent('download');await page.locator('[data-action="export-game-study"]').click();const download=await event;
      assert.equal(download.suggestedFilename(),'study.json');const p=path.join(temp,'study.json');await download.saveAs(p);
      const protocol=JSON.parse(await fs.readFile(p,'utf8'));assert.equal(protocol.format,'leonida-game-study');assert.equal(protocol.context.build,'Fixture build');
    });
    await step('Export preserves real captured world positions rather than schematic values',async()=>{
      const event=page.waitForEvent('download');await page.locator('[data-action="export-world-overlay"]').click();const download=await event;assert.equal(download.suggestedFilename(),'overlay.json');
      const p=path.join(temp,'overlay.json');await download.saveAs(p);const overlay=JSON.parse(await fs.readFile(p,'utf8'));
      assert.equal(overlay.namespace,'fieldjournal');assert.equal(overlay.pins[0].position.x,100);assert.ok(!overlay.pins.some(p=>p.label==='External'));
    });
    await step('Mobile workflow remains reachable without horizontal document overflow',async()=>{
      await page.setViewportSize({width:375,height:812});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true);
      await page.locator('[data-action="export-game-study"]').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'game-bridge-mobile.png'),fullPage:true});
      await nav('places');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true);
    });
    await step('Offline shell includes the bridge module and persisted capture',async()=>{
      await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
      await page.waitForFunction(()=>navigator.serviceWorker.controller);
      await context.setOffline(true);await page.reload();await page.locator('#save-status').filter({hasText:'Saved in this browser'}).waitFor();
      assert.equal((await snapshot()).sessions.length,2);await nav('data');await page.locator('[data-action="export-game-study"]').waitFor();await context.setOffline(false);
    });
    await step('Browser restart retains capture and duplicate import is idempotent',async()=>{
      await context.close();await launch();await page.locator('#import-file').setInputFiles(capture);await page.getByRole('button',{name:'Merge new records',exact:true}).click();await page.locator('#editor').waitFor({state:'hidden'});assert.equal((await snapshot()).sessions.length,2);
    });
    await step('Future capture schema fails without mutating stored evidence',async()=>{
      const original=await snapshot(), bad=JSON.parse(await fs.readFile(capture,'utf8'));bad.schemaVersion=99;
      await page.locator('#import-file').setInputFiles({name:'future.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});
      await page.locator('#toast').filter({hasText:'Unsupported game journal format/version'}).waitFor();assert.deepEqual(await snapshot(),original);
    });
    await step('Real adapter event probes import, compare changed expectations and expose trace truncation',async()=>{
      await page.locator('#import-file').setInputFiles(probeCapture);await page.getByRole('button',{name:'Merge new records',exact:true}).click();await page.locator('#editor').waitFor({state:'hidden'});
      const n=await snapshot();assert.equal(n.sessions.length,5);
      const baseline=n.sessions.find(s=>s.extensions?.fieldStudy?.probe?.enabled&&s.role==='baseline'), avoid=n.sessions.find(s=>s.extensions?.fieldStudy?.probe?.mode==='avoid');
      assert.equal(avoid.trials[1].extensions.fieldStudy.eventsDropped,9);
      await nav('compare');await page.locator('#compare-before').selectOption(baseline.id);await page.locator('#compare-after').selectOption(avoid.id);
      await page.getByRole('row').filter({hasText:'SDK event probe'}).filter({hasText:'wanted changed'}).waitFor();
      await page.getByText('Measurement clocks differ.',{exact:false}).waitFor();
      await page.setViewportSize({width:375,height:812});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true);
      await page.screenshot({path:path.join(out,'event-probe-comparison-mobile.png'),fullPage:true});
    });
    await step('Imported probe survives scene edit, reusable template and browser study export',async()=>{
      const before=await snapshot(), scene=before.scenes.find(s=>s.extensions?.fieldStudy?.probe?.mode==='expect'&&s.extensions.fieldStudy.probe.enabled);
      await nav('journal');await page.locator(`[data-action="select-scene"][data-id="${scene.id}"]`).click();
      await page.locator('[data-action="edit-scene"]').click();await page.getByRole('button',{name:'Save scene',exact:true}).click();await page.locator('#editor').waitFor({state:'hidden'});
      await page.locator('[data-action="study-template-from-scene"]').click();await page.locator('#editor').getByRole('button',{name:'Save template',exact:true}).click();await page.locator('#editor').waitFor({state:'hidden'});
      const stored=await snapshot();assert.equal(stored.templates[0].extensions.fieldStudy.probe.windowMs,5000);
      await nav('data');await page.locator('#game-study-scene').selectOption(scene.id);
      const event=page.waitForEvent('download');await page.locator('[data-action="export-game-study"]').click();const download=await event;const p=path.join(temp,'probe-study.json');await download.saveAs(p);
      const study=JSON.parse(await fs.readFile(p,'utf8'));assert.equal(study.schemaVersion,2);assert.equal(study.protocol.probe.event,'wanted_changed');assert.equal(study.protocol.probe.minWantedLevel,2);
    });
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);report.pageErrors=errors;report.externalRequests=external;report.completedAt=new Date().toISOString();
  }catch(error){report.error=error.stack;throw error;}finally{
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(context)await context.close();server.kill();await fs.rm(temp,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
