-- Original MIT state machine. A reviewed provider must supply fresh host proof;
-- the production provider currently supplies none. Tests replace that module
-- with an explicitly synthetic provider, not an invented ViceHook API.
local M = {}
local function valid(report)
  if type(report)~="table" or report.authorization~="authorized" or report.mode~="offline_story" or report.online~=false or report.transitioning~=false then return false end
  return type(report.sessionId)=="string" and #report.sessionId>0 and #report.sessionId<=120
end
function M.new(reader, onRevoke)
  local g={armed=false,sessionId=nil,reason="Host authorization has not been established"}
  local function inspect()
    local ok,report,why=pcall(reader)
    if not ok then return nil,"Host authorization capability failed" end
    if not valid(report) then return nil,type(why)=="string" and why or "Host context is online, unknown, transitioning or unauthorized" end
    return report
  end
  function g.revoke(reason)
    local wasArmed=g.armed
    g.armed=false;g.sessionId=nil;g.reason=reason or "Host authorization revoked"
    if wasArmed and onRevoke then onRevoke(g.reason) end
  end
  function g.arm()
    local report,why=inspect()
    if not report then g.revoke(why);return false,g.reason end
    g.armed=true;g.sessionId=report.sessionId;g.reason="Fresh host authorization for offline story mode"
    return true
  end
  function g.check()
    if not g.armed then return false,g.reason end
    local report,why=inspect()
    if not report then g.revoke(why);return false,g.reason end
    if report.sessionId~=g.sessionId then g.revoke("Host session changed; explicit revalidation required");return false,g.reason end
    return true
  end
  function g.require()
    local ok,why=g.check();assert(ok,why)
  end
  return g
end
return M
