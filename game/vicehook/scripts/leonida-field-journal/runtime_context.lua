-- Original MIT code. This is the sole production authorization provider.
-- Reviewed public ViceHook 0.16.0/API 2 and 0.31.0 documentation exposes no
-- authorization for offline story mode. Version, session number, user consent,
-- event traffic and story-flow activity are not evidence of that authorization.
-- Do not add a config switch, guessed native, memory probe or user override.
local M = {}
function M.read(_)
  return nil, "No documented host authorization for offline story mode; game operations are blocked"
end
return M
