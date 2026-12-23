import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { importGameJournal, exportGameStudy, exportWorldOverlay } from "../src/game-bridge.js";
import { blankNotebook, mergeNotebooks, validateNotebook, compareSessions, exportPacket, parsePacket } from "../src/model.js";

const dir=mkdtempSync(path.join(tmpdir(),"lfj-game-")), filename=path.join(dir,"capture.json"), probeFile=path.join(dir,"probe.json");
let capture, probeCapture;
try {
  execFileSync("python3",["scripts/test-game.py"],{env:{...process.env,LFJ_GAME_OUTPUT:filename,LFJ_PROBE_OUTPUT:probeFile},stdio:"pipe"});
  capture=JSON.parse(readFileSync(filename,"utf8"));
  probeCapture=JSON.parse(readFileSync(probeFile,"utf8"));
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
  assert.equal(exported.format,"leonida-game-study");assert.equal(exported.schemaVersion,2);
  assert.deepEqual(exported.protocol.checklist,capture.sessions[0].protocol.checklist);
  assert.equal(exported.protocol.trigger,capture.sessions[0].protocol.trigger);
  assert.throws(()=>exportGameStudy());
});
test("invalid game imports fail before any notebook mutation",()=>{
  const cases=[x=>x.schemaVersion=99,x=>x.pins[0].position.x=Infinity,x=>x.sessions[0].clock="guessed",x=>x.sessions[0].trials[0].elapsedMs=-1,x=>x.sessions[0].trials[0].checks=[],x=>x.sessions[0].startedAt="2026-02-31T00:00:00Z",x=>x.route.pinIds=["missing"],x=>x.layers[0].readOnly=true,x=>x.pins.push(x.pins[0]),x=>x.sessions[0].trials[0].events[0].elapsedMs=Infinity];
  for (const mutate of cases) {const input=structuredClone(capture); mutate(input);assert.throws(()=>importGameJournal(input));}
  assert.deepEqual(validateNotebook(n),n);
});
test("external provenance, layer priority and spoiler classification survive projection",()=>{
  const l=n.layers.find(l=>l.name==="Owned community fixture");
  assert.ok(l.readOnly);assert.equal(l.priority,10);assert.equal(l.visible,true);
  assert.equal(l.source.name,"Synthetic source");assert.equal(n.pins.find(p=>p.title==="External").spoiler,true);
});
test("actual armed probe exports preserve automatic decisions and truncated event evidence",()=>{
  const n=importGameJournal(probeCapture);
  assert.equal(n.sessions.length,3);assert.equal(n.scenes.length,2);
  assert.equal(n.sessions[0].trials[0].duration,1.234);
  assert.equal(n.sessions[0].trials[1].duration,5);
  assert.equal(n.sessions[0].trials[1].extensions.fieldStudy.automation.reason,"deadline");
  assert.equal(n.sessions[1].trials[1].extensions.fieldStudy.automation.reason,"manual-override");
  assert.equal(n.sessions[2].trials[1].extensions.fieldStudy.eventsDropped,9);
  assert.match(n.sessions[2].trials[1].observations,/trace truncated: 9/);
  assert.ok(!compareSessions(n.sessions[0],n.sessions[1]).differences.includes("eventProbe"));
  assert.ok(compareSessions(n.sessions[0],n.sessions[2]).differences.includes("eventProbe"));
  assert.ok(compareSessions(n.sessions[0],n.sessions[2]).differences.includes("measurementClock"));
  assert.equal(compareSessions(n.sessions[0],n.sessions[2]).durationDelta,null);
});
test("probe settings and decisions survive full notebook JSON and procedure export",()=>{
  const n=importGameJournal(probeCapture), roundtrip=parsePacket(JSON.stringify(exportPacket(n,{full:true})));
  assert.deepEqual(roundtrip.sessions,n.sessions);assert.deepEqual(roundtrip.scenes,n.scenes);
  const study=exportGameStudy(roundtrip.scenes[0]);
  assert.equal(study.schemaVersion,2);assert.equal(study.protocol.probe.event,"wanted_changed");assert.equal(study.protocol.probe.minWantedLevel,2);assert.equal(study.protocol.probe.windowMs,5000);
});
test("malformed probe evidence and unsupported matching commands fail closed",()=>{
  for(const mutate of [x=>x.sessions[0].protocol.probe.event="foreign_command",x=>x.sessions[0].protocol.probe.windowMs=0,x=>x.sessions[0].trials[0].automation.probe.mode="avoid",x=>x.sessions[0].trials[0].outcome="fail",x=>x.sessions[0].trials[1].elapsedMs=4000,x=>x.sessions[0].trials[0].eventsDropped=-1]){
    const input=structuredClone(probeCapture);mutate(input);assert.throws(()=>importGameJournal(input));
  }
});
