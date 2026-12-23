import { blankNotebook, validateNotebook, LAYER_COLORS } from "./model.js";

// Stable non-security identifiers. Any collision or changed record is refused by
// notebook validation/merge; an import never updates an existing record in place.
function key(value) {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  let a = 2166136261, b = 0x9e3779b9;
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 16777619);
    b = Math.imul(b ^ s.charCodeAt(i), 2246822519);
  }
  return (a >>> 0).toString(16) + "-" + (b >>> 0).toString(16);
}
const fail = (why) => { throw new Error(why); };
const text = (s, max, required = false) => typeof s === "string" && new TextEncoder().encode(s).byteLength <= max && (!required || s.trim()) && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s) ? s : fail("Game text exceeds its UTF-8 byte limit or contains unsupported controls.");
const id = (s) => /^[a-zA-Z0-9_-]{1,80}$/.test(text(s,80,true)) ? s : fail("Invalid game record ID.");
const number = (x, lo, hi) => typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi ? x : fail("Invalid game measurement.");
const bool = (b) => typeof b === "boolean" ? b : fail("Invalid game flag.");
const list = (a, max) => Array.isArray(a) && a.length <= max ? a : fail("Invalid or oversized game collection.");
const one = (x, choices) => choices.includes(x) ? x : fail("Invalid game journal option.");
const position = (p) => ({x:number(p?.x,-1e7,1e7),y:number(p?.y,-1e7,1e7),z:number(p?.z,-1e7,1e7)});
const at = (s) => {
  text(s,40,true);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s) || !Number.isFinite(Date.parse(s)) || new Date(s).toISOString().replace(".000", "") !== s) fail("Invalid game timestamp.");
  return s;
};
const context = (s) => ({build:text(s?.build,80,true),platform:text(s?.platform,80,true),configuration:text(s?.configuration,1000)});
function protocol(s) {
  const target = number(s?.repeatTarget,1,1000);
  if (!Number.isInteger(target)) fail("Invalid repeat target.");
  return {id:id(s.id),title:text(s.title,120,true),conditions:text(s.conditions,6000),trigger:text(s.trigger,6000,true),expected:text(s.expected,6000),repeatTarget:target,checklist:list(s.checklist,40).map(x=>text(x,300,true)),spoiler:bool(s.spoiler),probe:validateEventProbe(s.probe)};
}
const checks = (p, values) => p.checklist.map((label,i)=>({id:`check-${i}`,label,checked:values ? bool(values[i]) : false}));
export const PROBE_EVENTS = ["player_spawned","player_died","entered_vehicle","left_vehicle","wanted_changed","mission_started","mission_ended"];
export function validateEventProbe(p) {
  if (p == null) return {enabled:false,event:"entered_vehicle",mode:"expect",windowMs:30000,requireChecklist:true,minWantedLevel:-1};
  const windowMs=number(p.windowMs,1000,600000), minWantedLevel=number(p.minWantedLevel,-1,10);
  if(!Number.isInteger(windowMs)||!Number.isInteger(minWantedLevel))fail("Probe thresholds must be integers.");
  return {enabled:bool(p.enabled),event:one(p.event,PROBE_EVENTS),mode:one(p.mode,["expect","avoid"]),windowMs,requireChecklist:bool(p.requireChecklist),minWantedLevel};
}

/** Explicit one-way projection into a NEW abstract map revision, never an existing map. */
export function importGameJournal(input) {
  if (input?.format !== "leonida-field-journal-game" || ![1,2].includes(input.schemaVersion)) fail("Unsupported game journal format/version.");
  if (new TextEncoder().encode(JSON.stringify(input)).byteLength > 4_000_000) fail("Game journal exceeds 4 MB.");
  const install = id(input.installationId), prefix = "game__" + key(install) + "-" + key(input) + "-";
  const pins = list(input.pins,256), runs = list(input.sessions,64), tracks = list(input.tracks,8);
  const n=blankNotebook(), layers=list(input.layers,24), layerMap=new Map();
  if (new Set(layers.map(l=>id(l.id))).size!==layers.length) fail("Duplicate game layer namespace.");
  for (const l of layers) {
    const ns=id(l.id); if (ns!=="local" && !/^[a-z][a-z0-9_-]{0,23}$/.test(ns)) fail("Invalid world namespace.");
    if (bool(l.readOnly)!==(ns!=="local")) fail("Foreign world layers must be read-only.");
    const source=ns==="local" ? {name:"ViceHook field capture",url:"",license:"User-owned records; verify before sharing",revision:install} : {name:text(l.source?.name,120,true),url:text(l.source?.url,500),license:text(l.source?.license,120,true),revision:text(l.source?.revision,120,true)};
    const layerId=prefix+"layer-"+key(ns);
    const priority=number(l.priority,-1000,1000); if (!Number.isInteger(priority)) fail("Invalid layer priority.");
    n.layers.push({id:layerId,namespace:"game",name:text(l.name,80,true),source,readOnly:true,visible:bool(l.visible),spoiler:bool(l.spoiler),priority,color:LAYER_COLORS[layerMap.size%LAYER_COLORS.length]});
    layerMap.set(ns,layerId);
  }
  if (!layerMap.has("local")) fail("Missing local world layer.");
  const positions=pins.map(p=>position(p.position));
  for (const track of tracks) for (const p of list(track.points,2000)) positions.push(position(p.position));
  const bounds={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};
  for (const p of positions) {bounds.minX=Math.min(bounds.minX,p.x);bounds.maxX=Math.max(bounds.maxX,p.x);bounds.minY=Math.min(bounds.minY,p.y);bounds.maxY=Math.max(bounds.maxY,p.y);}
  if (!positions.length) Object.assign(bounds,{minX:0,minY:0,maxX:1000,maxY:1000});
  if (bounds.maxX-bounds.minX<100) {bounds.minX-=50;bounds.maxX+=50;}
  if (bounds.maxY-bounds.minY<100) {bounds.minY-=50;bounds.maxY+=50;}
  const mapId=prefix+"map-"+key(bounds), xy=(p)=>({x:(p.x-bounds.minX)/(bounds.maxX-bounds.minX)*1000,y:1000-(p.y-bounds.minY)/(bounds.maxY-bounds.minY)*1000});
  n.maps.push({id:mapId,name:"Captured world grid",revision:"Explicit world projection " + key(bounds),kind:"schematic",image:"",width:1000,height:1000}); n.activeMapId=mapId;
  const timestamp=runs.length ? at(runs[0].startedAt) : tracks.length ? at(tracks[0].startedAt) : "1970-01-01T00:00:00Z";
  const pinMap=new Map();
  for (const p of pins) {
    const sourceId=id(p.id), ns=id(p.namespace); if (pinMap.has(sourceId)||!layerMap.has(ns)) fail("Duplicate pin or missing layer.");
    if (ns!=="local"&&!sourceId.startsWith(ns+"__")) fail("External world pin is not namespaced.");
    const pid=prefix+"pin-"+key(sourceId), world=position(p.position); pinMap.set(sourceId,pid);
    n.pins.push({id:pid,mapId,title:text(p.label,120,true),category:"Test site",layerId:layerMap.get(ns),tags:[],...xy(world),notes:"Captured world coordinates. Projection bounds: "+JSON.stringify(bounds),spoiler:bool(p.spoiler),discovered:bool(p.discovered),discoveryLog:[],createdAt:timestamp,updatedAt:timestamp,extensions:{worldPosition:world,worldSource:{installationId:install,pinId:sourceId,namespace:ns}}});
  }
  const sceneMap=new Map();
  for (const s of runs) {
    const p=protocol(s.protocol), c=context(s.context), date=at(s.startedAt), protocolKey=key(p);
    let sceneId=sceneMap.get(protocolKey);
    if (!sceneId) {
      sceneId=prefix+"scene-"+protocolKey;sceneMap.set(protocolKey,sceneId);
      n.scenes.push({id:sceneId,title:p.title,pinId:null,...c,conditions:p.conditions,trigger:p.trigger,expected:p.expected,checklist:checks(p).map(({checked,...rest})=>rest),targetRepeats:p.repeatTarget,tags:["game-capture"],notes:"Imported through the ViceHook 0.16 adapter. Actual host/runtime provenance is user supplied.",spoiler:p.spoiler,createdAt:date,updatedAt:date,extensions:{fieldStudy:{probe:p.probe}}});
    }
    const clock=one(s.clock,["game","real"]);
    n.sessions.push({id:prefix+"run-"+key(id(s.id)),sceneId,label:p.title+" · "+one(s.kind,["baseline","candidate"]),role:s.kind,...c,conditions:p.conditions,trigger:p.trigger,expected:p.expected,checklist:checks(p),targetRepeats:p.repeatTarget,tags:["game-capture",clock+"-clock"],protocolTitle:p.title,location:"World position captured per attempt where available",notes:"Clock: "+clock+" milliseconds. Game-clock time excludes game pauses; real-clock time includes pauses. No runtime authentication is implied by an import.",spoiler:p.spoiler,createdAt:date,extensions:{fieldStudy:{probe:p.probe,clock}},trials:list(s.trials,1000).map(t=>{
      const values=list(t.checks,40);if(values.length!==p.checklist.length)fail("Game checklist mismatch.");
      let previousEvent=0;
      const elapsedMs=number(t.elapsedMs,0,86400000);
      const events=list(t.events,32).map(e=>{const ms=number(e.elapsedMs,previousEvent,elapsedMs);previousEvent=ms;return {name:text(e.name,80,true),elapsedMs:ms,detail:text(e.detail,120)};});
      const pos=t.position==null?null:position(t.position), note=text(t.note,6000);
      const eventsDropped=number(t.eventsDropped??0,0,1000000000);if(!Number.isInteger(eventsDropped))fail("Invalid dropped-event count.");
      let automation=null;
      if(t.automation!=null){
        const a=t.automation, probe=validateEventProbe(a.probe), reason=one(a.reason,["matched","deadline","manual-override"]), matched=bool(a.matched);
        if(!p.probe.enabled||JSON.stringify(probe)!==JSON.stringify(p.probe)||matched!==(reason==="matched"))fail("Automated evidence disagrees with frozen probe.");
        if(reason!=="manual-override"&&(t.elapsedMs>probe.windowMs||reason==="deadline"&&t.elapsedMs!==probe.windowMs||t.outcome!==(reason==="matched"?(probe.mode==="expect"?"pass":"fail"):(probe.mode==="expect"?"fail":"pass"))))fail("Invalid automated outcome or deadline.");
        automation={probe,reason,matched};
      }
      const observations=[note||"Recorded "+t.outcome+" attempt.",pos?"Start position: "+JSON.stringify(pos):"Start position unavailable.",...events.map(e=>`${e.name} @ ${e.elapsedMs} ms ${e.detail}`),...(automation?[`SDK probe ${automation.probe.mode}: ${automation.probe.event}; ${automation.reason}; window ${automation.probe.windowMs} ms`]:[]),...(eventsDropped?[`Event trace truncated: ${eventsDropped} additional deliveries counted, not retained.`]:[])].join("\n");
      if(observations.length>6000)fail("Combined game observation exceeds notebook limit; original file kept.");
      return {id:prefix+"trial-"+key(id(t.id)),outcome:one(t.outcome,["pass","fail","inconclusive"]),observations,event:automation?.probe.event||events[0]?.name||"",extensions:{fieldStudy:{eventsDropped,...(automation?{automation}:{})}},severity:"observation",tags:[],checks:checks(p,values),annotations:[],duration:number(t.elapsedMs,0,86400000)/1000,createdAt:at(t.at)};
    })});
  }
  const route=input.route; if(!route)fail("Missing game route.");
  const visited=new Set(list(route.visited,256).map(id)), stopIds=list(route.pinIds,256).map(id);
  const cursor=number(route.cursor,1,Math.max(1,stopIds.length));if(!Number.isInteger(cursor)||visited.size!==route.visited.length)fail("Invalid route progress.");
  for(const v of visited)if(!stopIds.includes(v))fail("Unknown visited route stop.");
  if (stopIds.length) n.routes.push({id:prefix+"route",title:"Captured journal route",mapId,notes:"Ordered world stops; route visits remain separate from discoveries.",spoiler:stopIds.some(x=>n.pins.find(p=>p.id===pinMap.get(x))?.spoiler),steps:stopIds.map((x,i)=>({id:prefix+"step-"+i,pinId:pinMap.get(x)||fail("Missing world route pin."),note:visited.has(x)?"Visited in game journal (exact visit time not recorded)":"",visitedAt:null})),createdAt:timestamp});
  for(const t of tracks) {
    const start=at(t.startedAt);
    n.tracks.push({id:prefix+"track-"+key(id(t.id)),title:text(t.label,120,true),mapId,layerId:layerMap.get("local"),notes:"Projected from recorded world positions; original z and sampling timestamps remain in the game export. Bounds: "+JSON.stringify(bounds),spoiler:true,createdAt:start,points:list(t.points,2000).map((p,i)=>({id:prefix+"point-"+key(t.id)+"-"+i,...xy(position(p.position)),recordedAt:new Date(Date.parse(start)+number(p.elapsedMs,0,86400000)).toISOString()}))});
  }
  // Notebook fog is intentionally independent; this import never reveals its grid
  // or changes an existing profile, map, discovery flag, or foreign layer.
  return validateNotebook(n);
}

export function exportGameStudy(scene) {
  if (!scene) fail("Choose a visible scene first.");
  return {format:"leonida-game-study",schemaVersion:2,context:context(scene),protocol:protocol({id:scene.id,title:scene.title,conditions:scene.conditions,trigger:scene.trigger,expected:scene.expected,repeatTarget:scene.targetRepeats,checklist:scene.checklist.map(c=>c.label),spoiler:scene.spoiler,probe:scene.extensions?.fieldStudy?.probe})};
}

export function exportWorldOverlay(pins, namespace) {
  if (!/^[a-z][a-z0-9_-]{0,23}$/.test(namespace)||namespace==="local") fail("Use a new lowercase namespace (1–24 characters), other than local.");
  const captured=pins.filter(p=>p.extensions?.worldPosition);
  if (!captured.length) fail("No visible pins with captured world coordinates. Schematic coordinates cannot be sent to the game.");
  if (captured.length>256) fail("World overlay exceeds 256 pins.");
  return {format:"leonida-world-overlay",schemaVersion:1,namespace,name:"Notebook world pins",source:{name:"Field Journal export",url:"",license:"User-provided; verify before sharing",revision:key(captured.map(p=>[p.id,p.title,p.extensions.worldPosition]))},spoiler:captured.some(p=>p.spoiler),pins:captured.map(p=>({id:"pin-"+key(p.id),label:p.title,position:position(p.extensions.worldPosition),spoiler:p.spoiler}))};
}
