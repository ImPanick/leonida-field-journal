-- Original MIT adapter for the public ViceHook 0.16.0 Lua API (API 2).
-- Every game operation requires fresh host authorization, not user confirmation.
local core = require("journal_core")
local context = require("runtime_context")
local guards = require("runtime_guard")
local M = {}
local EVENTS=core.EVENTS
local function utc() return os.date("!%Y-%m-%dT%H:%M:%SZ") end
function M.start(vh)
  local a={state=nil,confirmed=false,dirty=false,recovery=false,status="Starting",markers={},eventIds={},subscribed={},eventMonitor={},running=nil,activeSession=nil,trackId=nil,closed=false,lastSample=-1000,position=nil,checks={},hud=true,map=true}
  local page, runsPage, checksPage, routePage, layersPage, profilesPage, protocolPage, resultsPage, probePage, monitorPage, statusPage, lastDisk, corruptDisk, legacyRaw, runtime, startGameplayEvents
  local function has(name) return type(vh[name])=="function" end
  local function ownedId(value) return type(value)=="number" and value>=0 and value<=9007199254740991 and value%1==0 end
  local function tell(message)
    a.status=message
    if statusPage then statusPage:clear();statusPage:info(message) end
    if runtime and runtime.check() and has("notify") then pcall(vh.notify,message) end
  end
  local function disconnectEvents()
    for _,listener in ipairs(a.eventIds) do if has("off") then pcall(vh.off,listener) end end
    a.eventIds={};a.subscribed={}
  end
  runtime=guards.new(function() return context.read(vh) end,function(reason)
    a.confirmed=false;a.position=nil;a.running=nil;a.trackId=nil
    disconnectEvents();a.status="Game operations paused: "..reason
    -- Native marker cleanup is deferred while authorization is absent. The
    -- documented SDK ownership cleanup applies on mod reload/off.
  end)
  local function guard(fn)
    return function(...) local ok,result=pcall(fn,...); if not ok then tell("Field Journal: "..tostring(result):sub(1,180));if statusPage then statusPage:open() end end; return ok,result end
  end
  local function release()
    if not runtime.check() then return false end
    if a.markerSession and a.markerSession~=runtime.sessionId then
      a.markers={};a.markerTarget=nil;a.markerSession=nil;return false
    end
    local pending={}
    for _,marker in ipairs(a.markers) do
      if runtime.check() and has("marker_remove") then pcall(vh.marker_remove,marker) else pending[#pending+1]=marker end
    end
    a.markers=pending;a.markerTarget=nil
    if #pending==0 then a.markerSession=nil end
    return #pending==0
  end
  function a.save()
    if a.recovery then tell("Recovery pending: export and review before accepting the recovered journal"); return false end
    local ok,why=pcall(function()
      local valid=core.validate(a.state); local raw=vh.json.encode(valid)
      if legacyRaw then
        local previous=vh.read_file("journal-pre-v2.json")
        if previous then
          local original=vh.json.decode(previous)
          assert(type(original)=="table" and original.schemaVersion==1 and original.installationId==valid.installationId,"Existing legacy recovery file belongs to different data; preserve and review it first")
        else vh.write_file("journal-pre-v2.json",legacyRaw) end
        legacyRaw=nil
      end
      if lastDisk then vh.write_file("journal-backup.json",lastDisk) end
      vh.write_file("journal.json",raw); lastDisk=raw; a.dirty=false
    end)
    if not ok then a.dirty=true; tell("Save failed; changes remain in memory. Retry Save or Export before reload."); return false end
    return true
  end
  local function change(fn,save)
    a.state=core.change(a.state,fn); a.dirty=true
    if save~=false then a.save() end
  end
  local function parse(raw)
    assert(type(raw)=="string" and #raw<=4000000,"Missing or oversized file")
    local value,why=vh.json.decode(raw); assert(value,why or "Invalid JSON"); return value
  end
  local function load()
    local ok,raw=pcall(vh.read_file,"journal.json"); assert(ok,"Journal read failed; files left untouched")
    if raw then
      local decoded
      local valid,state=pcall(function() decoded=parse(raw); return core.validate(decoded) end)
      if valid then a.state=state; lastDisk=raw; if decoded.schemaVersion==1 then legacyRaw=raw end; return end
      corruptDisk=raw
      local backupOK,backup=pcall(vh.read_file,"journal-backup.json")
      local recovered,recoveryState=pcall(function() assert(backupOK); return core.validate(parse(backup)) end)
      if recovered then a.state=recoveryState; lastDisk=backup; a.recovery=true; tell("Invalid primary journal: backup loaded read-only; original preserved"); return end
      a.recovery=true; tell("Invalid journal and backup: temporary empty view; original files preserved")
    end
    a.state=core.blank("g"..os.time().."-"..math.random(100000,999999))
  end
  function a.requireOffline()
    assert(a.confirmed and not a.closed,"Game operations require verified host offline-story authorization")
    runtime.require()
  end
  function a.authorizeRuntime()
    assert(not a.closed,"Journal is unloaded")
    local ok,why=runtime.arm();assert(ok,why)
    a.confirmed=true;release()
    if startGameplayEvents then startGameplayEvents() end
    a.requireOffline();tell("Host offline-story authorization validated for this session")
  end
  function a.playerPosition()
    a.requireOffline(); assert(has("native"),"Player native binding unavailable")
    local ok,ped=pcall(vh.native,"PLAYER::PLAYER_PED_ID"); assert(ok and type(ped)=="number" and ped~=0,"Player unavailable")
    a.requireOffline()
    local read,pos=pcall(vh.native,"ENTITY::GET_ENTITY_COORDS",ped,true); assert(read,"Player coordinates unavailable")
    a.requireOffline()
    return core.position(pos)
  end
  local function clock(kind)
    if kind=="game" then a.requireOffline() end
    local fn=kind=="game" and vh.game_time or vh.ticks
    assert(type(fn)=="function","Selected clock unavailable")
    local value=fn(); assert(type(value)=="number" and value==value and value>=0 and value<1e15,"Clock unavailable")
    if kind=="game" then a.requireOffline() end
    return value
  end
  function a.capture(label,addToRoute)
    local pos=a.playerPosition()
    change(function(n) local p=core.addPin(n,label or "Field pin",pos,n.protocol.spoiler); if addToRoute then core.addStop(n,p.id) end; core.explore(n,pos) end)
    tell(addToRoute and "Position captured and appended to route" or "Position captured")
  end
  function a.newRun(kind,clockKind)
    assert(not a.closed and not a.running,"Finish or cancel the current attempt first")
    assert(a.state.context.build~="Set exact game build" and a.state.context.platform~="Set platform","Set exact build and platform in Study setup before recording runs")
    assert(a.state.protocol.trigger~="Describe a repeatable trigger","Set a repeatable trigger in Study setup first")
    clockKind=clockKind or "game"; clock(clockKind)
    change(function(n) local s=core.beginSession(n,kind,clockKind,utc()); a.activeSession=s.id end)
    a.checks={}; for i in ipairs(a.state.protocol.checklist) do a.checks[i]=false end
    tell("Started "..kind.." run; check setup before each attempt")
  end
  local function session()
    for _,s in ipairs(a.state.sessions) do if s.id==a.activeSession then return s end end
    error("Start a baseline or candidate run first",0)
  end
  function a.beginAttempt()
    assert(not a.closed and not a.running,"An attempt is already running")
    local s=session(); assert(#s.trials<core.LIMITS.trials,"Trial limit reached")
    local checks={}; for i in ipairs(s.protocol.checklist) do checks[i]=a.checks[i] or false end
    a.running={start=clock(s.clock),clock=s.clock,events={},eventsDropped=0,checks=checks,note="",position=nil}
    local ok,pos=pcall(a.playerPosition); if ok then a.running.position=pos end
    tell("Attempt started ("..s.clock.." clock)")
  end
  function a.armProbe()
    a.requireOffline()
    local s=session(); local probe=core.probe(s.protocol.probe)
    assert(probe.enabled,"Enable an event probe in Study setup, then start a new frozen run")
    assert(a.subscribed[probe.event],"Selected SDK event subscription unavailable")
    if probe.requireChecklist then for i in ipairs(s.protocol.checklist) do assert(a.checks[i],"Complete the frozen setup checklist before arming each probe") end end
    a.beginAttempt(); a.running.probe=probe
    tell("Armed SDK event probe: "..probe.mode.." "..probe.event.." within "..probe.windowMs/1000 .." s")
  end
  function a.finishAttempt(outcome,note,terminal)
    assert(not a.closed and a.running,"No running attempt")
    if a.running.clock=="game" or a.running.probe then a.requireOffline() end
    local r=a.running; local elapsed=(terminal and terminal.at or clock(r.clock))-r.start
    assert(elapsed>=0 and elapsed<=86400000,"Clock reset or attempt exceeds 24 hours; cancel and retry")
    change(function(n)
      local s; for _,x in ipairs(n.sessions) do if x.id==a.activeSession then s=x end end; assert(s,"Run missing")
      local automation=r.probe and {probe=core.copy(r.probe),reason=terminal and terminal.reason or "manual-override",matched=terminal and terminal.matched or false} or nil
      local detail=note or r.note
      if r.probe then detail=(detail~="" and detail.."\n" or "").."SDK event probe: "..r.probe.mode.." "..r.probe.event.."; "..(automation.reason)..". Event delivery is not proof of underlying game state." end
      s.trials[#s.trials+1]={id=core.nextId(n),outcome=outcome,elapsedMs=elapsed,note=detail,checks=core.copy(r.checks),events=core.copy(r.events),eventsDropped=r.eventsDropped,automation=automation,position=r.position,at=utc()}
    end)
    a.running=nil
    if r.probe and r.probe.requireChecklist then for i in ipairs(a.checks) do a.checks[i]=false end end
    tell("Attempt recorded: "..outcome.." ("..string.format("%.2f",elapsed/1000).." s)")
  end
  function a.toggleTrack()
    a.requireOffline()
    if a.trackId then a.trackId=nil; a.save(); tell("Track stopped"); return end
    local pos=a.playerPosition(); local stamp=clock("real")
    change(function(n)
      assert(#n.tracks<core.LIMITS.tracks,"Track limit reached; export before starting another journal")
      local t={id=core.nextId(n),label="Recorded track",startedAt=utc(),points={{position=pos,elapsedMs=0}}}
      n.tracks[#n.tracks+1]=t; a.trackId=t.id
    end)
    a.trackStarted=stamp; tell("Track recording; samples at most twice a second, after 2 world units of movement")
  end
  function a.export()
    local valid=core.validate(a.state); vh.write_file("export-session.json",vh.json.encode(valid)); tell("Exported own journal to export-session.json (includes hidden notes)")
  end
  function a.importStudy()
    assert(not a.running,"Finish the attempt before importing a study")
    local packet=parse(vh.read_file("study.json")); change(function(n) core.importStudy(n,packet) end)
    a.activeSession=nil; a.checks={}; tell("Study imported; previous runs kept")
  end
  function a.importOverlay()
    local packet=parse(vh.read_file("overlay.json")); change(function(n) core.importOverlay(n,packet) end)
    release(); tell("External overlay imported read-only and hidden by default")
  end
  function a.acceptRecovery()
    assert(a.recovery,"No recovery pending")
    -- Preserve corrupt input under a separate fixed filename before enabling writes.
    if corruptDisk then vh.write_file("journal-rejected.json",corruptDisk) end
    a.recovery=false; a.dirty=true
    if not a.save() then a.recovery=true; error("Recovery save failed; original and backup preserved",0) end
    tell("Recovered journal accepted; rejected primary retained separately")
  end
  function a.setFog(mode)
    change(function(n) core.profile(n).fogMode=mode end); tell("Journal overlay visibility changed; exploration and discoveries kept")
  end
  function a.addProfile(name)
    change(function(n) local p={id=core.nextId(n),name=name,fogMode="preserve",cells={}}; n.profiles[#n.profiles+1]=p; n.activeProfileId=p.id end)
  end
  function a.setLayer(ns,visible,priority)
    change(function(n) local l=assert(core.layer(n,ns),"Missing layer"); if visible~=nil then l.visible=visible end; if priority~=nil then l.priority=priority end end); release()
  end
  local function ask(title,start,fn)
    assert(has("ask_text"),"Text entry requires ViceMenu")
    vh.ask_text(title,start,guard(function(value) assert(type(value)=="string" and #value<=120,"Invalid text entry"); fn(value) end))
  end
  local function action(p,label,fn) p:action(label,guard(fn)) end
  local function refreshChecks()
    checksPage:clear(); local s; for _,x in ipairs(a.state.sessions) do if x.id==a.activeSession then s=x end end
    local labels=s and s.protocol.checklist or a.state.protocol.checklist
    for i,label in ipairs(labels) do checksPage:toggle(label,a.running and a.running.checks[i] or a.checks[i] or false,guard(function(on) a.checks[i]=on; if a.running then a.running.checks[i]=on end end)) end
    checksPage:info("Checks are frozen into each attempt; unchecked items remain visible in analysis")
  end
  local function refreshRoutes()
    routePage:clear()
    action(routePage,"Capture stop here",function() ask("Route stop","Stop",function(v) a.capture(v,true) end) end)
    action(routePage,"Visit target and advance",function() change(core.visit); release(); tell("Manual route visit recorded; discovery unchanged") end)
    action(routePage,"Previous stop",function() change(function(n) n.route.cursor=math.max(1,n.route.cursor-1) end); release() end)
    for _,p in ipairs(a.state.pins) do if core.visible(a.state,p) then
      action(routePage,"Route + "..p.label,function() change(function(n) core.addStop(n,p.id) end) end)
      if p.namespace=="local" then action(routePage,(p.discovered and "Unmark discovery: " or "Mark discovery: ")..p.label,function() change(function(n) core.findPin(n,p.id).discovered=not p.discovered end); refreshRoutes() end) end
    end end
  end
  local function refreshLayers()
    layersPage:clear()
    for _,l in ipairs(a.state.layers) do
      layersPage:toggle(l.name..(l.readOnly and " [external]" or ""),l.visible,guard(function(on) a.setLayer(l.id,on) end))
      layersPage:choice(l.name.." priority",{"Low (-10)","Normal (0)","High (10)"},l.priority<0 and 1 or l.priority>0 and 3 or 2,guard(function(i) a.setLayer(l.id,nil,({-10,0,10})[i]) end))
    end
    action(layersPage,"Import overlay.json",function() a.importOverlay(); refreshLayers() end)
  end
  local function refreshProfiles()
    profilesPage:clear(); local names,index={},1
    for i,p in ipairs(a.state.profiles) do names[i]=p.name; if p.id==a.state.activeProfileId then index=i end end
    profilesPage:choice("Visibility profile",names,index,guard(function(i) change(function(n) n.activeProfileId=n.profiles[i].id end); refreshProfiles() end))
    profilesPage:choice("Journal background",{"Preserve exploration fog","Reveal entire journal grid"},core.profile(a.state).fogMode=="reveal" and 2 or 1,guard(function(i) a.setFog(i==2 and "reveal" or "preserve") end))
    action(profilesPage,"New visibility profile",function() ask("Profile name","Exploration",function(v) a.addProfile(v); refreshProfiles() end) end)
    profilesPage:toggle("Show spoiler-classified notes",a.state.spoilers,guard(function(on) change(function(n) n.spoilers=on end); release() end))
  end
  local function refreshProtocol()
    protocolPage:clear()
    for _,field in ipairs({"build","platform","configuration"}) do action(protocolPage,"Set "..field,function() ask(field,a.state.context[field],function(v) change(function(n) n.context[field]=v end) end) end) end
    for _,field in ipairs({"title","conditions","trigger","expected"}) do action(protocolPage,"Set "..field,function() ask(field,a.state.protocol[field],function(v) change(function(n) n.protocol[field]=v end) end) end) end
    action(protocolPage,"Add checklist step",function() ask("Checklist step","",function(v) change(function(n) n.protocol.checklist[#n.protocol.checklist+1]=v end) end) end)
    protocolPage:choice("Repeat target",{"1","3","5","10","20"},({[1]=1,[3]=2,[5]=3,[10]=4,[20]=5})[a.state.protocol.repeatTarget] or 2,guard(function(i) change(function(n) n.protocol.repeatTarget=({1,3,5,10,20})[i] end) end))
    protocolPage:toggle("Protocol contains spoilers",a.state.protocol.spoiler,guard(function(on) change(function(n) n.protocol.spoiler=on end) end))
    action(protocolPage,"Import study.json",a.importStudy)
    action(protocolPage,"Configure event probe",function() a.refreshProbe(); probePage:open() end)
  end
  function a.refreshProbe()
    probePage:clear(); local p=core.probe(a.state.protocol.probe)
    probePage:info("Configured window: "..p.windowMs.." ms; wanted minimum: "..(p.minWantedLevel<0 and "any" or p.minWantedLevel))
    probePage:toggle("Enable event probe for future runs",p.enabled,guard(function(on) change(function(n) n.protocol.probe.enabled=on end) end))
    local index=1; for i,event in ipairs(EVENTS) do if event==p.event then index=i end end
    probePage:choice("Delivered SDK event",EVENTS,index,guard(function(i) change(function(n) n.protocol.probe.event=EVENTS[i] end) end))
    probePage:choice("Expectation",{"Expect event within window","Avoid event throughout window"},p.mode=="avoid" and 2 or 1,guard(function(i) change(function(n) n.protocol.probe.mode=i==2 and "avoid" or "expect" end) end))
    local windows={5000,15000,30000,60000,120000,300000}; index=3; for i,ms in ipairs(windows) do if ms==p.windowMs then index=i end end
    probePage:choice("Window",{"5 s","15 s","30 s","60 s","120 s","300 s"},index,guard(function(i) change(function(n) n.protocol.probe.windowMs=windows[i] end) end))
    probePage:toggle("Require checklist every probe",p.requireChecklist,guard(function(on) change(function(n) n.protocol.probe.requireChecklist=on end) end))
    probePage:choice("Wanted event minimum",{"Any valid level","0","1","2","3","4","5"},math.min(7,p.minWantedLevel+2),guard(function(i) change(function(n) n.protocol.probe.minWantedLevel=i-2 end) end))
    probePage:info("These settings freeze into NEW runs. Verify event delivery on your build; timeout is absence in this SDK stream, not proof about game state.")
  end
  function a.refreshMonitor()
    monitorPage:clear()
    for _,event in ipairs(EVENTS) do
      local entry=a.eventMonitor[event]
      monitorPage:info(event..": "..(entry and tostring(entry.count).." delivered; last "..entry.detail or "no delivery observed")..(a.subscribed[event] and "" or " [subscription unavailable]"))
    end
    monitorPage:info("Temporary counters require verified host offline-story authorization. A delivery does not authenticate its provider; other mods can emit SDK events.")
    action(monitorPage,"Refresh delivery monitor",a.refreshMonitor)
  end
  local function menu()
    page=vh.page("Field Journal"); runsPage=vh.page("Repeatable QA"); checksPage=vh.page("Attempt checklist"); routePage=vh.page("Journal route"); layersPage=vh.page("Overlay layers"); profilesPage=vh.page("Visibility profiles"); protocolPage=vh.page("Study protocol"); resultsPage=vh.page("Latest run comparison"); probePage=vh.page("Event probe settings"); monitorPage=vh.page("SDK delivery monitor");statusPage=vh.page("Journal status")
    page:info("Portable journal is available. Game operations require host proof; reviewed SDK versions expose no offline-story authorization capability.")
    action(page,"Check host offline authorization",a.authorizeRuntime)
    action(page,"Journal status",function() tell(a.status);statusPage:open() end)
    action(page,"Pause all game reads and markers",function() release(); runtime.revoke("Paused by user"); a.save(); tell("Paused; unfinished attempt discarded") end)
    action(page,"Capture pin here",function() ask("Pin label","Field pin",function(v) a.capture(v,false) end) end)
    action(page,"Start / stop track",a.toggleTrack)
    page:toggle("Show journal HUD",a.hud,function(on) a.hud=on end)
    page:toggle("Show journal grid",a.map,function(on) a.map=on end)
    action(page,"QA runs",function() refreshChecks(); runsPage:open() end)
    action(page,"SDK event delivery monitor",function() a.refreshMonitor(); monitorPage:open() end)
    action(page,"Route and discoveries",function() refreshRoutes(); routePage:open() end)
    action(page,"Retry owned route marker",function() a.markerUnavailable=false; release(); tell("Owned route marker will retry on the next sample") end)
    action(page,"Layers",function() refreshLayers(); layersPage:open() end)
    action(page,"Profiles and visibility",function() refreshProfiles(); profilesPage:open() end)
    action(page,"Study setup",function() refreshProtocol(); protocolPage:open() end)
    action(page,"Save / retry",function() if a.save() then tell("Journal saved") end end)
    action(page,"Export portable journal",a.export)
    action(page,"Accept reviewed recovery",a.acceptRecovery)
    action(runsPage,"New baseline (game clock)",function() a.newRun("baseline","game"); refreshChecks() end)
    action(runsPage,"New candidate (game clock)",function() a.newRun("candidate","game"); refreshChecks() end)
    action(runsPage,"New baseline (real clock)",function() a.newRun("baseline","real"); refreshChecks() end)
    action(runsPage,"New candidate (real clock)",function() a.newRun("candidate","real"); refreshChecks() end)
    action(runsPage,"Setup checklist",function() refreshChecks(); checksPage:open() end)
    action(runsPage,"Start attempt",a.beginAttempt)
    action(runsPage,"Arm frozen event probe",a.armProbe)
    action(runsPage,"Attempt note",function() assert(a.running,"Start attempt first"); ask("Observation",a.running.note,function(v) if a.running then a.running.note=v end end) end)
    for _,outcome in ipairs({"pass","fail","inconclusive"}) do action(runsPage,"Record "..outcome,function() a.finishAttempt(outcome) end) end
    action(runsPage,"Cancel attempt",function() a.running=nil; tell("Attempt cancelled; no result added") end)
    action(runsPage,"Compare latest baseline / candidate",function()
      local baseline,candidate
      for _,s in ipairs(a.state.sessions) do if s.kind=="baseline" then baseline=s else candidate=s end end
      local report=core.compare(baseline,candidate); resultsPage:clear()
      resultsPage:info(string.format("Baseline: %d trials, %d pass, %d fail, %d unclear",report.baseline.count,report.baseline.pass,report.baseline.fail,report.baseline.inconclusive))
      resultsPage:info(string.format("Candidate: %d trials, %d pass, %d fail, %d unclear",report.candidate.count,report.candidate.pass,report.candidate.fail,report.candidate.inconclusive))
      resultsPage:info(report.sameProtocol and "Frozen procedures match" or "Procedures differ; inspect full export before drawing conclusions")
      resultsPage:info("Build: "..baseline.context.build.." -> "..candidate.context.build)
      resultsPage:info(baseline.clock==candidate.clock and ("Clock: "..baseline.clock) or "CLOCKS DIFFER: timing delta is not comparable")
      if report.medianDeltaMs and baseline.clock==candidate.clock then resultsPage:info(string.format("Median time delta: %+.3f s",report.medianDeltaMs/1000)) end
      if report.passRateDelta then resultsPage:info(string.format("Conclusive pass-rate delta: %+.1f percentage points",report.passRateDelta*100)) end
      resultsPage:info("Descriptive samples only; inconclusive trials excluded from pass rate")
      resultsPage:open()
    end)
    runsPage:info("Game time pauses with the game; real time includes pauses. Export compares frozen runs in the browser.")
  end
  local function syncMarker()
    if a.markerUnavailable or not (has("marker_add") and has("marker_remove")) then return end
    local p=core.target(a.state); if p and not core.visible(a.state,p) then p=nil end
    local targetId=p and p.id or nil
    if targetId==a.markerTarget then return end
    release(); if not p then return end
    a.requireOffline();local markerSession=runtime.sessionId
    local ok,marker=pcall(vh.marker_add,core.copy(p.position),"waypoint")
    if ok and ownedId(marker) then a.markers={marker};a.markerSession=markerSession;a.markerTarget=p.id
    else a.markerUnavailable=true; tell("Route marker binding unavailable; journal direction remains usable. Use Retry owned route marker after resolving bindings.") end
    runtime.check()
  end
  local function sample(tick)
    local ok,pos=pcall(a.playerPosition); if not ok then a.position=nil; release(); return end
    a.position=pos; local explored=false
    local profile=core.profile(a.state); local key=core.cell(pos); local known=false
    for _,cell in ipairs(profile.cells) do if cell==key then known=true; break end end
    if not known and #profile.cells<core.LIMITS.cells then explored=true end
    local track
    for _,t in ipairs(a.state.tracks) do if t.id==a.trackId then track=t end end
    local append=track and #track.points<core.LIMITS.points and core.distance(pos,track.points[#track.points].position)>=2
    if explored or append then
      change(function(n)
        core.explore(n,pos)
        if append then for _,t in ipairs(n.tracks) do if t.id==a.trackId then
          local elapsed=tick-a.trackStarted; assert(elapsed>=0 and elapsed<=86400000,"Track clock reset or 24 hour limit reached")
          t.points[#t.points+1]={position=core.copy(pos),elapsedMs=elapsed}
        end end end
      end,false)
    end
    if track and #track.points>=core.LIMITS.points then a.trackId=nil; tell("Track point limit reached; recording stopped") end
    syncMarker()
    if a.dirty and not a.recovery and tick-(a.lastSave or 0)>=5000 then a.lastSave=tick; a.save() end
  end
  local function draw()
    a.requireOffline()
    if not a.hud or type(vh.draw)~="table" or type(vh.draw.text)~="function" then return end
    local raw=vh.draw;local d={};local pos=a.position
    for _,name in ipairs({"text","rect","line"}) do
      if type(raw[name])=="function" then d[name]=function(...) a.requireOffline();return raw[name](...) end end
    end
    d.text("FIELD JOURNAL"..(a.dirty and " * unsaved" or ""),0.03,0.75,0.32,0xEEDAB8FF)
    if a.running then d.text((a.running.probe and "SDK probe: "..a.running.probe.mode.." "..a.running.probe.event or "Attempt running").." - "..a.running.clock.." clock",0.03,0.78,0.28,0xFFFFFFFF) end
    local target=core.target(a.state)
    if pos and target and core.visible(a.state,target) then
      d.text(string.format("%s | %.1f world units | dx %.1f dy %.1f",target.label,core.distance(pos,target.position),target.position.x-pos.x,target.position.y-pos.y),0.03,0.82,0.28,0xFFFFFFFF)
    end
    if a.activeSession then local s=session(); local st=core.stats(s); d.text(string.format("%s: %d/%d attempts | %d pass, %d fail, %d unclear",s.kind,st.count,s.protocol.repeatTarget,st.pass,st.fail,st.inconclusive),0.03,0.86,0.28,0xFFFFFFFF) end
    if not (a.map and pos and type(d.rect)=="function" and type(d.line)=="function") then return end
    local x,y,w,h=0.76,0.68,0.20,0.25; d.rect(x,y,w,h,0x183B36DD)
    -- Original relative grid only. No game map texture or exploration flags are accessed.
    local prof=core.profile(a.state); local cells={}; for _,c in ipairs(prof.cells) do cells[c]=true end
    local baseX,baseY=math.floor(pos.x/100)-5,math.floor(pos.y/100)-5
    for gy=0,9 do for gx=0,9 do
      local px,py=x+gx*w/10,y+(9-gy)*h/10
      local seen=prof.fogMode=="reveal" or cells[(baseX+gx)..":"..(baseY+gy)]
      if seen then d.rect(px+0.001,py+0.001,w/10-0.002,h/10-0.002,0x34564FFF) end
    end end
    local visible={}; for _,p in ipairs(a.state.pins) do if core.visible(a.state,p) then visible[#visible+1]=p end end
    table.sort(visible,function(p,q) local lp,lq=core.layer(a.state,p.namespace).priority,core.layer(a.state,q.namespace).priority; return lp==lq and p.id<q.id or lp<lq end)
    for _,p in ipairs(visible) do local fx,fy=(p.position.x-baseX*100)/1000,(p.position.y-baseY*100)/1000
      if fx>=0 and fx<1 and fy>=0 and fy<1 then d.rect(x+fx*w-0.002,y+(1-fy)*h-0.002,0.004,0.004,p.discovered and 0xE6C36CFF or 0xDAB6A2FF) end
    end
    local fx,fy=(pos.x-baseX*100)/1000,(pos.y-baseY*100)/1000
    d.rect(x+fx*w-0.003,y+(1-fy)*h-0.003,0.006,0.006,0xFFFFFFFF)
    d.text("Journal grid / "..prof.fogMode,x,y-0.025,0.23,0xFFFFFFFF)
  end
  function a.shutdown()
    if a.closed then return end
    a.closed=true; a.confirmed=false; a.running=nil; a.trackId=nil; release()
    disconnectEvents();runtime.revoke("Journal unloaded")
    if a.dirty and not a.recovery then a.save() end
  end
  local ok,why=pcall(function()
    assert(vh.api==2 and has("version") and vh.version()=="0.16.0","This adapter targets ViceHook 0.16.0 / API 2; no game access on other versions")
    assert(type(vh.json)=="table" and type(vh.json.encode)=="function" and type(vh.json.decode)=="function" and has("read_file") and has("write_file"),"Scoped JSON storage unavailable")
    load(); if has("page") then menu() else tell("ViceMenu pages unavailable; no controls registered and no game access enabled") end
    startGameplayEvents=function()
      disconnectEvents()
      if has("on") then for _,name in ipairs(EVENTS) do
      a.requireOffline()
      local success,listener=pcall(vh.on,name,function(event,value)
        if not a.confirmed or a.closed or event~=name then return end
        if not runtime.check() then return end
        local validLevel=type(value)=="table" and type(value.level)=="number" and value.level%1==0 and value.level>=0 and value.level<=10
        local detail=name=="wanted_changed" and (validLevel and "level="..tostring(value.level) or "invalid level payload") or "event delivered"
        local monitor=a.eventMonitor[name] or {count=0}; monitor.count=math.min(1000000000,monitor.count+1); monitor.detail=detail; a.eventMonitor[name]=monitor
        if not a.running or a.running.pending then return end
        local valid,elapsed=pcall(function() return clock(a.running.clock)-a.running.start end)
        if not runtime.check() then return end
        if valid and elapsed>=0 and elapsed<=86400000 then
          local r=a.running
          if r.probe and elapsed>r.probe.windowMs then return end
          if #r.events<core.LIMITS.events then r.events[#r.events+1]={name=name,elapsedMs=elapsed,detail=detail}
          else r.eventsDropped=math.min(1000000000,r.eventsDropped+1) end
          local matches=r.probe and name==r.probe.event and type(value)=="table" and (name~="wanted_changed" or validLevel and (r.probe.minWantedLevel<0 or value.level>=r.probe.minWantedLevel))
          if matches then r.pending={at=r.start+elapsed,reason="matched",matched=true,outcome=r.probe.mode=="expect" and "pass" or "fail"} end
        end
      end)
      if success and ownedId(listener) then a.eventIds[#a.eventIds+1]=listener; a.subscribed[name]=true end
      if not runtime.check() then disconnectEvents();return end
    end end
    end
    if has("on_frame") then vh.on_frame(function()
      if a.closed or not a.confirmed then return end
      if not runtime.check() then return end
      local probed,probeError=pcall(function()
        local r=a.running
        if r and r.probe then
          local current=clock(r.clock); assert(current>=r.start,"Probe clock reset; cancel the attempt")
          if not r.pending and current>=r.start+r.probe.windowMs then r.pending={at=r.start+r.probe.windowMs,reason="deadline",matched=false,outcome=r.probe.mode=="expect" and "fail" or "pass"} end
          if r.pending then a.finishAttempt(r.pending.outcome,nil,r.pending) end
        end
      end)
      if not probed then a.confirmed=false; release(); tell("Probe paused: "..tostring(probeError):sub(1,120)) end
      local sampled,err=pcall(function() local tick=clock("real"); if tick-a.lastSample>=500 or tick<a.lastSample then a.lastSample=tick; sample(tick) end end)
      if not sampled then a.confirmed=false; a.position=nil; release(); tell("Sampling paused: "..tostring(err):sub(1,120)) end
      if not a.confirmed or not runtime.check() then return end
      local drawn=pcall(draw); if not drawn and runtime.check() then a.hud=false; tell("Journal HUD unavailable; menu and data remain available") end
    end) end
    if has("on_unload") then vh.on_unload(a.shutdown) end
    if not a.recovery then tell("Portable journal loaded; game operations blocked until host authorization is available") end
  end)
  if not ok then a.confirmed=false; a.blocked=tostring(why); release(); tell("Field Journal disabled: "..a.blocked:sub(1,180)) end
  return a
end
return M
