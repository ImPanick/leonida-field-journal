import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { importGameJournal, exportGameStudy, exportWorldOverlay } from "../src/game-bridge.js";
import { blankNotebook, mergeNotebooks, validateNotebook } from "../src/model.js";

const dir=mkdtempSync(path.join(tmpdir(),"lfj-game-")), filename=path.join(dir,"capture.json");
let capture;
try {
  execFileSync("python3",["scripts/test-game.py"],{env:{...process.env,LFJ_GAME_OUTPUT:filename},stdio:"pipe"});
  capture=JSON.parse(readFileSync(filename,"utf8"));
} finally {rmSync(dir,{recursive:true,force:true});}
const n=importGameJournal(capture);
test("real Lua entry-point export imports as a protected browser snapshot",()=>{
  assert.equal(n.sessions.length,2); assert.equal(n.scenes.length,1);
  assert.equal(n.sessions[0].trials[0].duration,1.25); assert.equal(n.sessions[1].trials[0].duration,1);
  assert.equal(n.sessions[0].trials[0].checks[0].checked,true);
  assert.match(n.sessions[0].trials[0].observations,/wanted_changed @ 0 ms level=2/);
  assert.equal(n.settings.spoilers,false);assert.equal(n.profiles[0].fogMode,"preserve");
  assert.ok(n.layers.filter(l=>l.namespace==="game").every(l=>l.readOnly));
  assert.ok(n.pins[0].extensions.worldPosition);assert.ok(n.tracks[0].spoiler);
});
test("capture merge is idempotent, additive and leaves existing profile untouched",()=>{
  const local=blankNotebook(); local.profiles[0].fogMode="reveal";
  const merged=mergeNotebooks(local,n); assert.equal(merged.profiles[0].fogMode,"reveal");
  assert.deepEqual(mergeNotebooks(merged,n),merged);
  const changed=structuredClone(capture);changed.sessions[0].trials[0].note="Later annotation";
  const next=mergeNotebooks(merged,importGameJournal(changed));
  assert.equal(next.sessions.length,4);assert.equal(merged.sessions.length,2);
  assert.equal(next.maps.length,3);assert.equal(local.pins.length,0);
});
test("only explicit captured world coordinates can leave the schematic",()=>{
  const overlay=exportWorldOverlay(n.pins,"fieldjournal");
  assert.deepEqual(overlay.pins[0].position,capture.pins[0].position);
  assert.throws(()=>exportWorldOverlay([{x:30,y:50}],"local"));
  assert.throws(()=>exportWorldOverlay([{x:30,y:50}],"userlayer"));
  assert.throws(()=>exportWorldOverlay(n.pins,"../foreign"));
});
test("browser protocol exports exact supported schema with frozen procedure",()=>{
  const exported=exportGameStudy(n.scenes[0]);
  assert.equal(exported.format,"leonida-game-study");assert.equal(exported.schemaVersion,1);
  assert.deepEqual(exported.protocol.checklist,capture.sessions[0].protocol.checklist);
  assert.equal(exported.protocol.trigger,capture.sessions[0].protocol.trigger);
  assert.throws(()=>exportGameStudy());
});
test("invalid game imports fail before any notebook mutation",()=>{
  const cases=[x=>x.schemaVersion=2,x=>x.pins[0].position.x=Infinity,x=>x.sessions[0].clock="guessed",x=>x.sessions[0].trials[0].elapsedMs=-1,x=>x.sessions[0].trials[0].checks=[],x=>x.sessions[0].startedAt="2026-02-31T00:00:00Z",x=>x.route.pinIds=["missing"],x=>x.layers[0].readOnly=true,x=>x.pins.push(x.pins[0]),x=>x.sessions[0].trials[0].events[0].elapsedMs=Infinity];
  for (const mutate of cases) {const input=structuredClone(capture); mutate(input);assert.throws(()=>importGameJournal(input));}
  assert.deepEqual(validateNotebook(n),n);
});
test("external provenance, layer priority and spoiler classification survive projection",()=>{
  const l=n.layers.find(l=>l.name==="Owned community fixture");
  assert.ok(l.readOnly);assert.equal(l.priority,10);assert.equal(l.visible,true);
  assert.equal(l.source.name,"Synthetic source");assert.equal(n.pins.find(p=>p.title==="External").spoiler,true);
});
