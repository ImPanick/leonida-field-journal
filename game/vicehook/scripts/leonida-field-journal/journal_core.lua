-- Original MIT code. Pure journal operations; no game or filesystem access.
local M = {}
M.FORMAT = "leonida-field-journal-game"
M.EVENTS = {"player_spawned","player_died","entered_vehicle","left_vehicle","wanted_changed","mission_started","mission_ended"}
M.LIMITS = {pins=256, layers=24, sessions=64, trials=1000, tracks=8, points=2000, events=32, cells=4096}
local function need(ok, why) if not ok then error(why, 0) end end
function M.copy(t)
  if type(t) ~= "table" then return t end
  local out = {}; for k,v in pairs(t) do out[k] = M.copy(v) end; return out
end
local function num(v, lo, hi)
  need(type(v)=="number" and v==v and v>=lo and v<=hi, "Invalid finite number")
  return v
end
local function integer(v,lo,hi) num(v,lo,hi); need(v%1==0,"Expected integer"); return v end
local function text(v, max, required)
  need(type(v)=="string" and #v<=max and not v:find("[%z\1-\8\11\12\14-\31]"), "Invalid text")
  need(not required or v:find("%S"), "Required text is empty"); return v
end
local function id(v) text(v,80,true); need(v:match("^[%w_-]+$"),"Invalid ID"); return v end
local function bool(v) need(type(v)=="boolean","Invalid boolean"); return v end
local function choice(v, options) for _,x in ipairs(options) do if x==v then return v end end; error("Invalid option",0) end
local function array(v, max, fn)
  need(type(v)=="table", "Expected array"); local n=#v
  need(n<=max,"Collection limit reached")
  local count=0; for k in pairs(v) do need(type(k)=="number" and k%1==0 and k>=1 and k<=n,"Sparse or keyed array"); count=count+1 end
  need(count==n,"Sparse array"); for i=1,n do fn(v[i],i) end; return v
end
local function unique(v) local seen={}; for _,x in ipairs(v) do need(not seen[x.id],"Duplicate ID"); seen[x.id]=true end; return seen end
function M.position(p)
  need(type(p)=="table","Position is unavailable")
  return {x=num(p.x,-10000000,10000000),y=num(p.y,-10000000,10000000),z=num(p.z,-10000000,10000000)}
end
local function context(c)
  need(type(c)=="table","Missing context")
  return {build=text(c.build,80,true),platform=text(c.platform,80,true),configuration=text(c.configuration,1000,false)}
end
function M.probe(p)
  if p==nil then return {enabled=false,event="entered_vehicle",mode="expect",windowMs=30000,requireChecklist=true,minWantedLevel=-1} end
  need(type(p)=="table","Invalid event probe")
  return {enabled=bool(p.enabled),event=choice(p.event,M.EVENTS),mode=choice(p.mode,{"expect","avoid"}),windowMs=integer(p.windowMs,1000,600000),requireChecklist=bool(p.requireChecklist),minWantedLevel=integer(p.minWantedLevel,-1,10)}
end
function M.protocol(p)
  need(type(p)=="table","Missing protocol")
  local out={id=id(p.id), title=text(p.title,120,true),conditions=text(p.conditions,6000,false),trigger=text(p.trigger,6000,true),expected=text(p.expected,6000,false),repeatTarget=integer(p.repeatTarget,1,1000),checklist={},spoiler=bool(p.spoiler),probe=M.probe(p.probe)}
  array(p.checklist,40,function(x) out.checklist[#out.checklist+1]=text(x,300,true) end)
  return out
end
local function source(s)
  need(type(s)=="table","External layer needs provenance")
  return {name=text(s.name,120,true),url=text(s.url,500,false),license=text(s.license,120,true),revision=text(s.revision,120,true)}
end
function M.blank(installationId)
  return {format=M.FORMAT,schemaVersion=2,installationId=id(installationId),seq=0,
    context={build="Set exact game build",platform="Set platform",configuration=""},
    protocol={id="manual-protocol",title="Field study",conditions="",trigger="Describe a repeatable trigger",expected="",repeatTarget=3,checklist={"Reset scene", "Confirm conditions"},spoiler=false,probe=M.probe()},
    pins={},layers={{id="local",name="My field notes",visible=true,priority=0,readOnly=false,spoiler=false}},
    route={pinIds={},cursor=1,visited={}},tracks={},sessions={},spoilers=false,
    profiles={{id="default",name="Personal exploration",fogMode="preserve",cells={}}},activeProfileId="default"}
end
function M.validate(input)
  need(type(input)=="table" and input.format==M.FORMAT and (input.schemaVersion==1 or input.schemaVersion==2),"Unsupported game journal schema; original kept")
  local n=M.copy(input); n.schemaVersion=2; id(n.installationId); integer(n.seq,0,1000000000); n.context=context(n.context); n.protocol=M.protocol(n.protocol); bool(n.spoilers)
  if input.schemaVersion==1 then n.protocol.probe=M.probe() end
  local budget,totalTrials=0,0
  local function measure(v)
    if type(v)=="string" then budget=budget+#v+4 elseif type(v)=="table" then for k,x in pairs(v) do budget=budget+24; measure(k); measure(x) end end
    need(budget<=2500000,"Journal budget reached; export and use a separate journal")
  end
  measure(n)
  array(n.layers,M.LIMITS.layers,function(l)
    id(l.id); text(l.name,120,true); bool(l.visible); integer(l.priority,-1000,1000); bool(l.spoiler); bool(l.readOnly)
    need(l.readOnly==(l.id~="local"),"Foreign layers must be read-only")
    if l.readOnly then need(l.id:match("^[a-z][a-z0-9_-]*$") and #l.id<=24,"Invalid namespace"); l.source=source(l.source) end
  end)
  local layerIds=unique(n.layers); need(layerIds["local"],"Local layer missing")
  array(n.pins,M.LIMITS.pins,function(p)
    id(p.id); id(p.namespace); need(layerIds[p.namespace],"Missing layer"); need(p.namespace=="local" or p.id:sub(1,#p.namespace+2)==p.namespace.."__","Foreign ID must be namespaced")
    text(p.label,120,true); p.position=M.position(p.position); bool(p.spoiler); bool(p.discovered)
  end)
  local pinIds=unique(n.pins)
  need(type(n.route)=="table","Missing route"); array(n.route.pinIds,256,function(x) need(pinIds[id(x)],"Missing route pin") end)
  local routeIds={}; for _,x in ipairs(n.route.pinIds) do need(not routeIds[x],"Duplicate route stop"); routeIds[x]=true end
  integer(n.route.cursor,1,math.max(1,#n.route.pinIds)); array(n.route.visited,256,function(x) need(routeIds[id(x)],"Visited stop missing") end)
  local visits={}; for _,x in ipairs(n.route.visited) do need(not visits[x],"Duplicate visit"); visits[x]=true end
  array(n.profiles,20,function(p)
    id(p.id); text(p.name,80,true); choice(p.fogMode,{"preserve","reveal"}); local cells={}
    array(p.cells,M.LIMITS.cells,function(c) text(c,30,true); need(c:match("^%-?%d+:%-?%d+$") and not cells[c],"Invalid or duplicate cell"); cells[c]=true end)
  end)
  need(unique(n.profiles)[id(n.activeProfileId)],"Missing profile")
  array(n.tracks,M.LIMITS.tracks,function(t)
    id(t.id); text(t.label,120,true); text(t.startedAt,40,true)
    local previous=0
    array(t.points,M.LIMITS.points,function(p) M.position(p.position); num(p.elapsedMs,previous,86400000); previous=p.elapsedMs end)
  end); unique(n.tracks)
  array(n.sessions,M.LIMITS.sessions,function(s)
    id(s.id); choice(s.kind,{"baseline","candidate"}); s.protocol=M.protocol(s.protocol); s.context=context(s.context); text(s.startedAt,40,true); choice(s.clock,{"game","real"})
    if input.schemaVersion==1 then s.protocol.probe=M.probe() end
    array(s.trials,M.LIMITS.trials,function(t)
      totalTrials=totalTrials+1; need(totalTrials<=4000,"Total trial budget reached")
      id(t.id); choice(t.outcome,{"pass","fail","inconclusive"}); num(t.elapsedMs,0,86400000); text(t.note,6000,false); text(t.at,40,true)
      t.eventsDropped=integer(t.eventsDropped or 0,0,1000000000)
      if t.automation~=nil then
        local a=t.automation; need(type(a)=="table" and s.protocol.probe.enabled,"Unexpected automated trial")
        choice(a.reason,{"matched","deadline","manual-override"}); bool(a.matched); a.probe=M.probe(a.probe)
        need(a.probe.enabled and a.probe.event==s.protocol.probe.event and a.probe.mode==s.protocol.probe.mode and a.probe.windowMs==s.protocol.probe.windowMs and a.probe.minWantedLevel==s.protocol.probe.minWantedLevel and a.probe.requireChecklist==s.protocol.probe.requireChecklist,"Automated result differs from frozen probe")
        need(a.matched==(a.reason=="matched"),"Invalid probe match evidence")
        if a.reason~="manual-override" then
          need(t.elapsedMs<=a.probe.windowMs and (a.reason~="deadline" or t.elapsedMs==a.probe.windowMs),"Invalid probe deadline")
          local expected=a.reason=="matched" and (a.probe.mode=="expect" and "pass" or "fail") or (a.probe.mode=="expect" and "fail" or "pass")
          need(t.outcome==expected,"Probe outcome disagrees with frozen expectation")
        end
      end
      if t.position~=nil then t.position=M.position(t.position) end
      array(t.checks,40,bool); need(#t.checks==#s.protocol.checklist,"Checklist mismatch")
      local previous=0
      array(t.events,M.LIMITS.events,function(e) text(e.name,80,true); num(e.elapsedMs,previous,t.elapsedMs); previous=e.elapsedMs; text(e.detail,120,false) end)
    end); unique(s.trials)
  end); unique(n.sessions)
  return n
end
function M.nextId(n)
  n.seq=n.seq+1; return n.installationId.."-"..n.seq
end
function M.change(n, fn) local next=M.copy(n); fn(next); return M.validate(next) end
function M.layer(n, ns) for _,l in ipairs(n.layers) do if l.id==ns then return l end end end
function M.visible(n,p)
  local l=M.layer(n,p.namespace)
  return l and l.visible and (n.spoilers or not (l.spoiler or p.spoiler))
end
function M.profile(n) for _,p in ipairs(n.profiles) do if p.id==n.activeProfileId then return p end end end
function M.cell(p) return math.floor(p.x/100)..":"..math.floor(p.y/100) end
function M.explore(n,pos)
  local p=M.profile(n); local cell=M.cell(pos)
  for _,c in ipairs(p.cells) do if c==cell then return false end end
  if #p.cells>=M.LIMITS.cells then return false end
  p.cells[#p.cells+1]=cell; return true
end
function M.addPin(n,label,pos,spoiler)
  need(#n.pins<M.LIMITS.pins,"Pin limit reached; export before starting another journal")
  local p={id=M.nextId(n),label=text(label,120,true),position=M.position(pos),namespace="local",spoiler=spoiler or false,discovered=false}
  n.pins[#n.pins+1]=p; return p
end
function M.findPin(n,id) for _,p in ipairs(n.pins) do if p.id==id then return p end end end
function M.target(n) return M.findPin(n,n.route.pinIds[n.route.cursor]) end
function M.addStop(n,pinId)
  need(M.findPin(n,pinId),"Missing pin"); for _,x in ipairs(n.route.pinIds) do need(x~=pinId,"Pin is already in route") end
  n.route.pinIds[#n.route.pinIds+1]=pinId
end
function M.visit(n)
  local p=M.target(n); need(p and M.visible(n,p),"No visible route target")
  local found=false; for _,x in ipairs(n.route.visited) do if x==p.id then found=true end end
  if not found then n.route.visited[#n.route.visited+1]=p.id end
  -- Visiting is a route progress action, not a discovery assertion.
  n.route.cursor=math.min(#n.route.pinIds,n.route.cursor+1)
end
function M.importStudy(n,packet)
  need(type(packet)=="table" and packet.format=="leonida-game-study" and (packet.schemaVersion==1 or packet.schemaVersion==2),"Unsupported study file")
  local p=M.protocol(packet.protocol); local c=context(packet.context)
  if packet.schemaVersion==1 then p.probe=M.probe() end
  n.protocol=p; n.context=c -- Existing runs retain their frozen copies.
end
function M.importOverlay(n,packet)
  need(type(packet)=="table" and packet.format=="leonida-world-overlay" and packet.schemaVersion==1,"Unsupported world overlay")
  local ns=id(packet.namespace); need(ns~="local" and ns:match("^[a-z][a-z0-9_-]*$") and #ns<=24,"Invalid external namespace")
  local src=source(packet.source); text(packet.name,120,true); bool(packet.spoiler)
  local l=M.layer(n,ns)
  -- Re-imports are idempotent only when the entire source and each existing record agree.
  local function same(a,b) if type(a)~=type(b) then return false end; if type(a)~="table" then return a==b end; for k,v in pairs(a) do if not same(v,b[k]) then return false end end; for k in pairs(b) do if a[k]==nil then return false end end; return true end
  if l then need(same(l.source,src) and l.name==packet.name and l.spoiler==packet.spoiler,"Namespace provenance conflict")
  else l={id=ns,name=packet.name,source=src,visible=false,priority=0,readOnly=true,spoiler=packet.spoiler}; n.layers[#n.layers+1]=l end
  local seen={}
  array(packet.pins,M.LIMITS.pins,function(p)
    local rawId=id(p.id); need(not seen[rawId],"Duplicate external pin"); seen[rawId]=true
    local incoming={id=ns.."__"..rawId,namespace=ns,label=text(p.label,120,true),position=M.position(p.position),spoiler=bool(p.spoiler),discovered=false}
    local old=M.findPin(n,incoming.id)
    if old then need(same(old,incoming),"External record conflict; nothing replaced") else n.pins[#n.pins+1]=incoming end
  end)
end
function M.beginSession(n,kind,clock,at)
  need(#n.sessions<M.LIMITS.sessions,"Run limit reached")
  local s={id=M.nextId(n),kind=choice(kind,{"baseline","candidate"}),clock=choice(clock,{"game","real"}),startedAt=at,protocol=M.copy(n.protocol),context=M.copy(n.context),trials={}}
  n.sessions[#n.sessions+1]=s; return s
end
function M.distance(a,b) local x,y,z=a.x-b.x,a.y-b.y,a.z-b.z; return math.sqrt(x*x+y*y+z*z) end
function M.stats(s)
  local pass,fail,durations=0,0,{}; for _,t in ipairs(s.trials) do if t.outcome=="pass" then pass=pass+1 elseif t.outcome=="fail" then fail=fail+1 end; durations[#durations+1]=t.elapsedMs end
  table.sort(durations); local c=#durations; local median=c>0 and (durations[math.floor((c+1)/2)]+durations[math.ceil((c+1)/2)])/2 or nil
  return {count=c,pass=pass,fail=fail,inconclusive=c-pass-fail,medianMs=median,passRate=pass+fail>0 and pass/(pass+fail) or nil}
end
function M.compare(baseline,candidate)
  need(baseline and candidate,"Record a baseline and candidate run first")
  local b,c=M.stats(baseline),M.stats(candidate)
  local function equal(a,d)
    if type(a)~=type(d) then return false end; if type(a)~="table" then return a==d end
    for k,v in pairs(a) do if not equal(v,d[k]) then return false end end
    for k in pairs(d) do if a[k]==nil then return false end end; return true
  end
  return {baseline=b,candidate=c,sameProtocol=equal(baseline.protocol,candidate.protocol),
    medianDeltaMs=b.medianMs and c.medianMs and c.medianMs-b.medianMs or nil,
    passRateDelta=b.passRate and c.passRate and c.passRate-b.passRate or nil}
end
return M
