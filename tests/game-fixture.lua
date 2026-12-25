-- Synthetic documented-SDK host. Executes the shipped main.lua, not a reimplementation.
local ROOT=(os.getenv("LFJ_MOD_DIR") or "game/vicehook/scripts/leonida-field-journal").."/"
math.randomseed(1729)
os.time=function() return 1767225600 end
os.date=function(_) return "2026-01-01T00:00:00Z" end
package.path=ROOT.."?.lua;"..package.path
local core=require("journal_core")
local productionContext=require("runtime_context")
local count=0
local function check(ok,why) assert(ok,why); count=count+1 end
local function fails(fn,why) local ok=pcall(fn); check(not ok,why) end
local function equals(a,b)
  if type(a)~=type(b) then return false end; if type(a)~="table" then return a==b end
  for k,v in pairs(a) do if not equals(v,b[k]) then return false end end
  for k in pairs(b) do if a[k]==nil then return false end end; return true
end
-- Codec fixture stores exact deep copies. Browser tests separately validate real portable JSON.
-- This intentionally does not claim to test ViceHook's JSON implementation.
local encoded,serial={},0
local function host(files)
  local h={files=files or {},actions={},pages={},frames={},listeners={},unloads={},removed={},markers={[999]="foreign sentinel"},calls={},tick=1000,game=2000,pos={x=100,y=200,z=3},writes=0,nextMarker=10,gameEffects={},authorization={authorization="authorized",mode="offline_story",online=false,transitioning=false,sessionId="synthetic-session-1"}}
  local function ownFile(name) assert(name:match("^[%w_.-]+$") and not name:find("..",1,true),"Unsafe file") end
  local v={api=2}
  function v.version() return "0.16.0" end
  function v.notify(s) h.message=s end
  function v.ticks() return h.tick end
  function v.game_time() h.gameEffects[#h.gameEffects+1]="game_time"; if h.afterGameTime then h.afterGameTime() end; if h.noGameClock then return nil end; return h.game end
  v.json={encode=function(value) serial=serial+1; local token="fixture-json-"..serial; encoded[token]=core.copy(value); return token end,
    decode=function(raw) return encoded[raw] and core.copy(encoded[raw]) or nil,"Invalid fixture JSON" end}
  function v.read_file(name) ownFile(name); return h.files[name] end
  function v.write_file(name,raw) ownFile(name); if h.failWrite then error("Synthetic write failure") end; h.writes=h.writes+1; h.files[name]=raw end
  function v.native(name,...)
    h.calls[#h.calls+1]=name;h.gameEffects[#h.gameEffects+1]="native:"..name;if h.afterNative then h.afterNative(name) end; assert(not h.noNative,"Unbound handler")
    if name=="PLAYER::PLAYER_PED_ID" then return 42 end
    if name=="ENTITY::GET_ENTITY_COORDS" then return core.copy(h.pos) end
    error("Undocumented native requested")
  end
  function v.page(title)
    local p={items={}}; h.pages[title]=p
    function p:action(label,fn) self.items[label]=fn; h.actions[label]=fn end
    function p:toggle(label,on,fn) self.items[label]=fn; h.actions[label]=fn end
    function p:choice(label,options,index,fn) self.items[label]=fn; h.actions[label]=fn end
    function p:info(_) end
    function p:clear() self.items={} end
    function p:open() h.open=title end
    return p
  end
  function v.ask_text(title,start,fn) fn(h.answer or start) end
  function v.marker_add(pos,style) h.gameEffects[#h.gameEffects+1]="marker_add"; assert(style=="waypoint"); h.markerAttempts=(h.markerAttempts or 0)+1; if h.noMarker then return nil end; h.nextMarker=h.nextMarker+1; h.markers[h.nextMarker]=core.copy(pos); return h.nextMarker end
  function v.marker_name(id,label) assert(id~=999 and h.markers[id]); h.markerLabel=label end
  function v.marker_remove(id) h.gameEffects[#h.gameEffects+1]="marker_remove"; assert(id~=999,"Removed foreign marker"); h.removed[#h.removed+1]=id; h.markers[id]=nil end
  function v.on(name,fn) h.gameEffects[#h.gameEffects+1]="subscribe:"..name; local id=#h.listeners+1; h.listeners[id]={name=name,fn=fn}; return id end
  function v.off(id) h.listeners[id]=false end
  function v.on_frame(fn) h.frames[#h.frames+1]=fn end
  function v.on_unload(fn) h.unloads[#h.unloads+1]=fn end
  v.draw={text=function(...) h.gameEffects[#h.gameEffects+1]="draw.text";if h.afterDraw then h.afterDraw() end end,rect=function(...) h.gameEffects[#h.gameEffects+1]="draw.rect" end,line=function(...) h.gameEffects[#h.gameEffects+1]="draw.line" end}
  function h.frame(dt) h.tick=h.tick+dt; h.game=h.game+dt; for _,fn in ipairs(h.frames) do fn() end end
  function h.event(name,data) for _,l in ipairs(h.listeners) do if l and l.name==name then l.fn(name,data) end end end
  function h.load(useProduction)
    -- Only the test loader interposes this project-owned provider module. No
    -- fabricated vh authorization API or user-config bypass is shipped.
    package.loaded.runtime_context=useProduction and productionContext or {read=function() if h.authorizationError then error("Synthetic capability loss") end;return core.copy(h.authorization) end}
    package.loaded.vicehook_adapter=nil
    _G.vh=v;local a=dofile(ROOT.."main.lua");h.adapter=a;return a
  end
  h.v=v; return h
end
local h=host(); local a=h.load()
check(a.blocked==nil and a.state.format==core.FORMAT,"Real entry loads fixture")
h.frame(1000); check(#h.calls==0,"No game reads before offline confirmation")
fails(function() a.capture("Forbidden") end,"Offline gate blocks capture")
h.actions["Check host offline authorization"](); h.answer="First stop"; h.actions["Route and discoveries"](); h.actions["Capture stop here"]()
check(#a.state.pins==1 and #a.state.route.pinIds==1,"Menu capture creates world pin and route")
h.frame(500); check(#a.markers==1 and h.markers[999],"Only owned route marker allocated")
check(h.calls[1]=="PLAYER::PLAYER_PED_ID" and h.calls[2]=="ENTITY::GET_ENTITY_COORDS","Only documented coordinate bindings")
h.actions["Visit target and advance"](); check(#a.state.route.visited==1 and not a.state.pins[1].discovered,"Visits separate from discovery")
h.actions["Route and discoveries"](); h.actions["Mark discovery: First stop"](); check(a.state.pins[1].discovered,"Explicit discovery action")
h.actions["Study setup"](); h.answer="Fixture build"; h.actions["Set build"](); h.answer="PC fixture"; h.actions["Set platform"](); h.answer="Reset then trigger event"; h.actions["Set trigger"]()
a.newRun("baseline","game"); h.actions["QA runs"](); h.actions["Setup checklist"](); h.actions["Reset scene"](true)
a.beginAttempt(); h.event("wanted_changed",{level=2,private="discard"}); h.game=h.game+1250; a.finishAttempt("pass","Observed as expected")
local first=a.state.sessions[1]
check(first.trials[1].elapsedMs==1250 and first.trials[1].checks[1],"Game-clock duration and checklist captured")
check(first.trials[1].events[1].detail=="level=2" and first.trials[1].events[1].private==nil,"Bounded selected event fields only")
local frozen=core.copy(first.protocol)
a.state.protocol.title="Edited later"; check(equals(first.protocol,frozen),"Run protocol frozen")
a.state.protocol.title=frozen.title
a.newRun("candidate","real"); a.beginAttempt(); h.tick=h.tick+1000; a.finishAttempt("fail","Regression")
check(a.state.sessions[2].trials[1].elapsedMs==1000,"Real-clock timing separate")
h.actions["Compare latest baseline / candidate"](); check(h.open=="Latest run comparison","Comparison page opens through actual menu")
local stats=core.stats(first); check(stats.count==1 and stats.passRate==1 and stats.medianMs==1250,"Run statistics")
a.toggleTrack(); h.pos.x=100.5; h.frame(500); check(#a.state.tracks[1].points==1,"Small motion not recorded")
h.pos.x=105; h.frame(500); check(#a.state.tracks[1].points==2,"Track samples movement")
h.pos.x=110; h.frame(100); check(#a.state.tracks[1].points==2,"Sampling throttle")
a.toggleTrack(); a.save()
local progress=core.copy({a.state.pins,a.state.route,a.state.profiles[1].cells,a.state.sessions})
a.setFog("reveal"); check(core.profile(a.state).fogMode=="reveal" and equals(progress,{a.state.pins,a.state.route,a.state.profiles[1].cells,a.state.sessions}),"Reveal leaves all evidence and progress equivalent")
a.addProfile("Second profile"); check(core.profile(a.state).fogMode=="preserve" and #core.profile(a.state).cells==0,"Profile independent fog")
local h2=host(core.copy(h.files)); local b=h2.load(); check(b.state.activeProfileId==a.state.activeProfileId and not b.confirmed,"Persistence and volatile offline gate")
check(b.state.profiles[1].fogMode=="reveal" and b.state.pins[1].discovered,"Reveal and discovery persisted independently")
local overlay={format="leonida-world-overlay",schemaVersion=1,namespace="survey",name="Owned community fixture",source={name="Synthetic source",url="",license="MIT",revision="1"},spoiler=false,pins={{id="one",label="External",position={x=300,y=200,z=3},spoiler=true}}}
h.files["overlay.json"]=h.v.json.encode(overlay); a.importOverlay(); check(core.layer(a.state,"survey").readOnly and not core.layer(a.state,"survey").visible,"Foreign namespace read-only and opt-in")
local own=core.copy(a.state.pins[1]); a.importOverlay(); check(#a.state.pins==2 and equals(own,a.state.pins[1]),"Idempotent additive import preserves owned record")
overlay.pins[1].label="Conflict"; h.files["overlay.json"]=h.v.json.encode(overlay)
local before=core.copy(a.state); fails(a.importOverlay,"Conflict refused"); check(equals(before,a.state),"Whole conflicting import atomic")
check(not core.visible(a.state,a.state.pins[2]),"Hidden spoiler cannot leak through layer")
a.setLayer("survey",true,10); check(not core.visible(a.state,a.state.pins[2]),"Layer priority never reveals spoilers")
local study={format="leonida-game-study",schemaVersion=1,protocol=core.copy(a.state.protocol),context=core.copy(a.state.context)}
study.protocol.title="Imported procedure"; h.files["study.json"]=h.v.json.encode(study); a.importStudy()
check(a.state.protocol.title==study.protocol.title and equals(a.state.sessions[1].protocol,frozen),"Study import does not rewrite old evidence")
h.failWrite=true; local disk=h.files["journal.json"]; a.capture("Unsaved")
check(a.dirty and #a.state.pins==3 and disk==h.files["journal.json"],"Write fault retains memory and old disk")
h.failWrite=false; check(a.save() and not a.dirty,"Save retry succeeds")
a.export(); check(h.v.json.decode(h.files["export-session.json"]).format==core.FORMAT,"Portable journal export")
local broken=core.copy(h.files); broken["journal.json"]="corrupt-primary"
local hr=host(broken); local ar=hr.load(); check(ar.recovery and broken["journal.json"]=="corrupt-primary","Corrupt primary preserved and backup used")
local writes=hr.writes; ar.save(); check(hr.writes==writes,"Recovery blocks automatic writes")
ar.acceptRecovery(); check(not ar.recovery and hr.files["journal-rejected.json"]=="corrupt-primary","Explicit recovery preserves rejected input")
local hf=host({["journal.json"]="corrupt",["journal-backup.json"]="also-corrupt"}); local af=hf.load()
check(af.recovery and #af.state.pins==0 and hf.files["journal.json"]=="corrupt","Double corruption never overwrites input")
local hu=host(); hu.v.version=function() return "0.17.0" end; local au=hu.load(); check(au.blocked and #hu.calls==0 and #hu.frames==0,"Unverified SDK versions fail closed")
local hm=host();local am=hm.load();am.authorizeRuntime();hm.noMarker=true;am.capture("Unavailable marker",true);hm.frame(500);hm.frame(500)
check(hm.markerAttempts==1 and #am.markers==0,"Unavailable marker attempts stop without notification storm")
hm.noMarker=false;hm.actions["Retry owned route marker"]();hm.frame(500);check(#am.markers==1 and hm.markers[999],"Explicit marker retry allocates only owned marker")
hm.actions["Pause all game reads and markers"]();local calls=#hm.calls;hm.frame(500);check(#hm.calls==calls and #am.markers==0,"Pause releases marker and stops reads")
local hg=host();local ag=hg.load();ag.authorizeRuntime();fails(function() ag.newRun("baseline","game") end,"Build/platform/procedure placeholders cannot become evidence")
local hread=host();hread.v.read_file=function() error("Synthetic read failure") end;local aread=hread.load();check(aread.blocked and hread.writes==0,"Read failure never creates a replacement journal")
local hmenu=host();hmenu.v.page=nil;local amenu=hmenu.load();hmenu.frame(500);check(not amenu.confirmed and #hmenu.calls==0 and next(hmenu.actions)==nil,"Menu-less host cannot enable game access")
local hn=host(); local an=hn.load(); an.authorizeRuntime(); hn.noNative=true
fails(function() an.capture("Missing native") end,"Unbound native fails closed"); check(#an.state.pins==0,"No fabricated zero coordinate")
hn.noNative=false; hn.pos.x=0/0; fails(function() an.capture("NaN") end,"Nonfinite position rejected")
hn.pos.x=100; an.state.context=core.copy(a.state.context); an.state.protocol=core.copy(a.state.protocol); an.newRun("baseline","game"); an.beginAttempt(); hn.game=1; fails(function() an.finishAttempt("pass") end,"Clock reversal rejected"); check(#an.state.sessions[1].trials==0,"No negative timing evidence")
an.running=nil; hn.noGameClock=true; fails(function() an.newRun("candidate","game") end,"Missing game clock not silently real time")
local sparse=core.copy(a.state); sparse.pins[5]=sparse.pins[1]; fails(function() core.validate(sparse) end,"Sparse data rejected")
local future=core.copy(a.state); future.schemaVersion=99; fails(function() core.validate(future) end,"Future schema rejected")
local invalid=core.copy(a.state); invalid.pins[1].position.x=math.huge; fails(function() core.validate(invalid) end,"Infinite coordinates rejected")
for i=1,100 do h.event("player_died",{}) end
a.shutdown(); check(h.markers[999] and #a.markers==0,"Unload preserves foreign marker sentinel")
check(next(a.eventIds)==nil and a.closed,"Owned event callbacks released")
local prior=#h.calls; h.frame(500); check(#h.calls==prior,"No reads after unload")
-- Production uses no synthetic provider: manual confirmation alone cannot
-- authorize a native call, marker, game clock, event subscription or drawing.
do
  local hp=host();local ap=hp.load(true)
  check(ap.state~=nil and ap.blocked==nil,"Unavailable runtime authorization retains portable entry-point UI")
  local ok=hp.actions["Check host offline authorization"]();check(not ok and not ap.confirmed,"Production provider refuses user-only authorization")
  check(hp.open=="Journal status","Blocked game controls explain their status through the portable menu")
  ap.confirmed=true -- Deliberately forge the old flag; the host-proof gate still wins.
  fails(function() ap.capture("Forbidden") end,"A forged confirmation flag cannot authorize production game reads")
  hp.frame(1000);check(#hp.gameEffects==0,"Production entry point performs no gameplay effects without a documented capability")
  ap.state.context=core.copy(a.state.context);ap.state.protocol=core.copy(a.state.protocol)
  hp.actions["QA runs"]();local started=hp.actions["New baseline (real clock)"]();check(started,"Production menu starts a portable real-clock run")
  hp.actions["Start attempt"]();hp.tick=hp.tick+1200;hp.actions["Record pass"]()
  ap.setFog("reveal");ap.addProfile("Offline preparation");ap.export()
  check(ap.state.sessions[1].trials[1].elapsedMs==1200 and ap.state.sessions[1].trials[1].position==nil,"Portable real-time notes work without fabricated game position")
  check(#hp.gameEffects==0 and hp.files["export-session.json"]~=nil,"Portable persistence/profiles/export do not unlock any gameplay effects")
  ap.shutdown();check(#hp.gameEffects==0,"Unloaded production entry remains free of native effects")
end
for _,loss in ipairs({"online","unknown","transition","capability-loss","session-change","missing-fields","unauthorized"}) do
  local ht=host();local at=ht.load();at.authorizeRuntime();at.capture("Owned stop",true);ht.frame(500)
  at.state.context=core.copy(a.state.context);at.state.protocol=core.copy(a.state.protocol);at.state.protocol.probe.enabled=true
  at.newRun("baseline","game");at.checks={true,true};at.armProbe();at.toggleTrack()
  local effects=#ht.gameEffects;local owned=at.markers[1]
  local queued=ht.listeners[at.eventIds[1]].fn
  if loss=="online" then ht.authorization.online=true;ht.authorization.mode="online"
  elseif loss=="unknown" then ht.authorization=nil
  elseif loss=="transition" then ht.authorization.transitioning=true
  elseif loss=="capability-loss" then ht.authorizationError=true
  elseif loss=="session-change" then ht.authorization.sessionId="synthetic-session-2"
  elseif loss=="unauthorized" then ht.authorization.authorization="denied"
  else ht.authorization={mode="offline_story",authorization="authorized"} end
  ht.frame(500);queued("player_spawned",{});ht.frame(500)
  check(#ht.gameEffects==effects,"No further gameplay effects after "..loss)
  check(not at.confirmed and not at.running and not at.trackId and at.position==nil,"Active captures/probes pause on "..loss)
  check(#at.eventIds==0 and next(at.subscribed)==nil,"Owned listener cleanup on "..loss)
  check(ht.markers[999] and ht.markers[owned],"Unsafe native marker cleanup is deferred on "..loss)
  if loss=="session-change" then
    -- A changed but fully valid host context can be explicitly revalidated;
    -- the transition itself must not auto-resume or remove old-session handles.
    at.authorizeRuntime()
    check(at.confirmed and not at.running and ht.markers[owned],"Explicit new-session proof never replays an attempt or removes stale handles")
    for i=effects+1,#ht.gameEffects do check(ht.gameEffects[i]:match('^subscribe:')~=nil,"Only fresh owned subscriptions after explicit new-session validation") end
    effects=#ht.gameEffects
  else
    fails(at.authorizeRuntime,"Unsafe or incomplete context cannot reauthorize "..loss)
  end
  at.shutdown();check(#ht.gameEffects==effects and ht.markers[999],"Shutdown does not issue unsafe native cleanup after "..loss)
end
do
  local ht=host();local at=ht.load();at.authorizeRuntime()
  local before=#ht.calls
  ht.afterNative=function() ht.authorization.online=true end
  fails(function() at.capture("Mid-call transition") end,"Transition between coordinate native calls fails closed")
  check(#ht.calls==before+1 and #at.state.pins==0,"No second native or invented pin after a mid-call authorization loss")
  local hc=host();local ac=hc.load();ac.authorizeRuntime();ac.state.context=core.copy(a.state.context);ac.state.protocol=core.copy(a.state.protocol)
  hc.afterGameTime=function() hc.authorization=nil end
  fails(function() ac.newRun("baseline","game") end,"Game-clock authorization is checked after the host call")
  check(#ac.state.sessions==0,"Unknown post-call context cannot create a captured run")
  local hd=host();local ad=hd.load();ad.authorizeRuntime();hd.afterDraw=function() hd.authorization.online=true end;hd.frame(500)
  local draws=0;for _,effect in ipairs(hd.gameEffects) do if effect:match('^draw%.') then draws=draws+1 end end
  check(draws==1 and not ad.confirmed,"Drawing stops between calls on a host-mode transition")
end
local probeCapture
do
  local hp=host(); local ap=hp.load(); hp.actions["Check host offline authorization"]()
  ap.state.context=core.copy(a.state.context); ap.state.protocol.title="Wanted response study"; ap.state.protocol.id="wanted-study"; ap.state.protocol.trigger="Repeat the controlled wanted-change trigger"
  hp.actions["Study setup"](); hp.actions["Configure event probe"]()
  hp.actions["Enable event probe for future runs"](true); hp.actions["Delivered SDK event"](5); hp.actions["Window"](1); hp.actions["Wanted event minimum"](4)
  check(ap.state.protocol.probe.enabled and ap.state.protocol.probe.windowMs==5000 and ap.state.protocol.probe.minWantedLevel==2,"Actual menu configures typed event probe")
  ap.newRun("baseline","game")
  fails(ap.armProbe,"Probe requires complete setup checklist")
  local function ready() hp.actions["QA runs"](); hp.actions["Setup checklist"](); hp.actions["Reset scene"](true); hp.actions["Confirm conditions"](true) end
  ready(); ap.armProbe(); local writes=hp.writes; hp.frame(1000); hp.event("wanted_changed",{level=1}); hp.event("wanted_changed",{level=0/0})
  check(ap.running and not ap.running.pending,"Threshold and invalid payload cannot satisfy probe")
  hp.game=hp.game+234; writes=hp.writes; hp.event("wanted_changed",{level=2,foreign="never retained"})
  check(hp.writes==writes and #ap.state.sessions[1].trials==0 and ap.running.pending,"Callback captures terminal evidence without a synchronous disk write")
  hp.frame(100); local trial=ap.state.sessions[1].trials[1]
  check(trial.elapsedMs==1234 and trial.outcome=="pass" and trial.automation.reason=="matched","First matching delivery determines exact game-clock duration")
  check(not ap.checks[1] and not ap.checks[2],"Armed repeat requires fresh checklist confirmation")
  fails(ap.armProbe,"Cannot silently repeat a probe with stale compliance")
  ready(); ap.armProbe(); hp.tick=hp.tick+20000; hp.frame(0)
  check(ap.running~=nil,"Paused game clock cannot expire from real time alone")
  hp.frame(5001); trial=ap.state.sessions[1].trials[2]
  check(trial.outcome=="fail" and trial.elapsedMs==5000 and not trial.automation.matched and trial.automation.reason=="deadline","Expect deadline records stream absence at exact configured boundary")
  ap.newRun("candidate","game");ready();ap.armProbe();hp.frame(1000);hp.event("wanted_changed",{level=3});hp.frame(1)
  check(ap.state.sessions[2].trials[1].outcome=="pass","Candidate repeats the frozen probe")
  ready();ap.armProbe();hp.frame(100);ap.finishAttempt("inconclusive","Interrupted by user")
  check(ap.state.sessions[2].trials[2].automation.reason=="manual-override" and ap.state.sessions[2].trials[2].outcome=="inconclusive","Manual override stays explicit rather than automatic evidence")
  hp.actions["Study setup"]();hp.actions["Configure event probe"]();hp.actions["Expectation"](2)
  check(ap.state.sessions[1].protocol.probe.mode=="expect" and ap.state.protocol.probe.mode=="avoid","Editing next probe never rewrites prior frozen expectations")
  ap.newRun("candidate","real");ready();ap.armProbe();hp.frame(5000)
  check(ap.state.sessions[3].trials[1].outcome=="pass" and ap.state.sessions[3].trials[1].elapsedMs==5000,"Avoid probe passes only after a complete observed window")
  ready();ap.armProbe();for i=1,40 do hp.event("left_vehicle",{}) end;hp.frame(1000);hp.event("wanted_changed",{level=9});hp.failWrite=true;local disk=hp.files["journal.json"];hp.frame(1)
  trial=ap.state.sessions[3].trials[2]
  check(trial.outcome=="fail" and trial.automation.matched and #trial.events==32 and trial.eventsDropped==9,"Overflow is counted and does not hide a terminal match")
  check(ap.dirty and disk==hp.files["journal.json"] and not ap.running,"Failed automated save retains a single dirty result and previous disk snapshot")
  hp.frame(50);check(#ap.state.sessions[3].trials==2,"Subsequent frames never duplicate a completed automated result")
  hp.failWrite=false;check(ap.save(),"Automated result save retries safely")
  hp.actions["SDK event delivery monitor"]();check(hp.open=="SDK delivery monitor" and ap.eventMonitor.wanted_changed.count==5,"Delivery monitor uses bounded per-event counters")
  local report=core.compare(ap.state.sessions[1],ap.state.sessions[3]);check(not report.sameProtocol,"Expectation changes are comparison context differences")
  ap.export();probeCapture=hp.v.json.decode(hp.files["export-session.json"])
  local imported={format="leonida-game-study",schemaVersion=2,protocol=core.copy(ap.state.sessions[1].protocol),context=core.copy(ap.state.context)}
  hp.files["study.json"]=hp.v.json.encode(imported);ap.importStudy()
  check(ap.state.protocol.probe.enabled and ap.state.protocol.probe.minWantedLevel==2 and ap.state.protocol.probe.mode=="expect","Version-two study import retains typed probe configuration")
  local broken=core.copy(probeCapture);broken.sessions[1].trials[1].automation.probe.windowMs=10000;fails(function() core.validate(broken) end,"Mismatched frozen automation metadata refused")
  broken=core.copy(probeCapture);broken.sessions[1].trials[1].outcome="fail";fails(function() core.validate(broken) end,"Automatic outcome inconsistency refused")
  broken=core.copy(probeCapture);broken.sessions[1].protocol.probe.event="foreign_command";fails(function() core.validate(broken) end,"Only documented event vocabulary accepted")
  ap.shutdown();check(hp.markers[999],"Probe cleanup preserves foreign marker sentinel")
  local partial=host();local on=partial.v.on;partial.v.on=function(name,fn) if name=="wanted_changed" then error("Unavailable subscription") end;return on(name,fn) end
  local pa=partial.load();pa.authorizeRuntime();pa.state.context=core.copy(ap.state.context);pa.state.protocol=core.copy(ap.state.protocol);pa.newRun("baseline","game");pa.checks={true,true};fails(pa.armProbe,"Selected missing subscription fails closed even when other listeners work")
  local legacy=core.copy(h.v.json.decode(h.files["journal.json"]));legacy.schemaVersion=1;legacy.protocol.probe=nil
  for _,s in ipairs(legacy.sessions) do s.protocol.probe=nil;for _,t in ipairs(s.trials) do t.eventsDropped=nil end end
  local raw=h.v.json.encode(legacy);local migrated=host({["journal.json"]=raw});local ma=migrated.load()
  check(ma.state.schemaVersion==2 and legacy.schemaVersion==1,"Schema-one migration is pure and opens in memory")
  check(ma.save() and migrated.files["journal-pre-v2.json"]==raw,"First schema-two save retains unmodified original game journal")
  ma.save();check(migrated.files["journal-pre-v2.json"]==raw,"Later saves never replace original migration recovery")
end
if os.getenv("LFJ_GAME_BENCH")=="1" then
  local hb=host();local ab=hb.load();ab.authorizeRuntime();ab.state.context=core.copy(a.state.context);ab.state.protocol=core.copy(a.state.protocol)
  for i=1,200 do core.addPin(ab.state,"Benchmark pin "..i,{x=i*10,y=i*3,z=0},false) end
  ab.newRun("baseline","game")
  local trial=core.copy(first.trials[1]);for i=1,250 do local t=core.copy(trial);t.id=core.nextId(ab.state);ab.state.sessions[1].trials[i]=t end
  ab.state=core.validate(ab.state);ab.toggleTrack()
  local started=os.clock();for i=1,120 do hb.pos.x=hb.pos.x+3;hb.frame(500) end
  print(string.format('Synthetic Lua workload: 200 pins, 250 trials, 120 moved samples in %.3f CPU seconds; no frame-rate/game-runtime claim.',os.clock()-started))
end
-- Original fixture-only encoder produces a real JSON interoperability artifact.
local function json(v)
  if type(v)=="string" then return '"'..v:gsub('[%z\1-\31\\"]',function(c) return string.format("\\u%04x",string.byte(c)) end)..'"' end
  if type(v)=="number" or type(v)=="boolean" then return tostring(v) end
  if type(v)=="table" then
    local out={}; local isArray=true; for k in pairs(v) do if type(k)~="number" then isArray=false end end
    if isArray then for _,x in ipairs(v) do out[#out+1]=json(x) end; return "["..table.concat(out,",").."]" end
    local keys={}; for k in pairs(v) do keys[#keys+1]=k end; table.sort(keys)
    for _,k in ipairs(keys) do out[#out+1]=json(k)..":"..json(v[k]) end
    return "{"..table.concat(out,",").."}"
  end
  error("Unsupported fixture JSON value")
end
local output=os.getenv("LFJ_GAME_OUTPUT")
if output then local f=assert(io.open(output,"w")); f:write(json(h.v.json.decode(h.files["export-session.json"])).."\n"); f:close() end
local probeOutput=os.getenv("LFJ_PROBE_OUTPUT")
if probeOutput then local f=assert(io.open(probeOutput,"w"));f:write(json(probeCapture).."\n");f:close() end
print("ViceHook 0.16 API fixture: "..count.." assertions passed through shipped main.lua; no native game runtime tested.")
