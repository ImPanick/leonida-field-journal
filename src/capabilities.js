/** Browser and adapter evidence are deliberately separate. */
export const runtimeCapabilities = Object.freeze({
  version: 1,
  nativeIntegration: false,
  gameplayAdapter: Object.freeze({
    implemented: true,
    target: "ViceHook 0.16.0 / Lua API 2",
    entryPoint: "game/vicehook/scripts/leonida-field-journal/main.lua",
    runtimeValidated: false,
    hostAuthorizationAvailable: false,
    gameOperationsBlocked: true,
    documentedFeatures: Object.freeze(["player-position reads", "owned route marker", "bounded tracks", "timed QA runs", "frozen event probes", "SDK delivery monitor", "own journal grid"]),
    evidence: "Documented API fixtures; no native game runtime validation",
  }),
  fogOverride: Object.freeze({
    available: false,
    optInRequired: true,
    reversibleRequired: true,
    changesSaves: false,
    changesDiscovery: false,
    changesMapAssets: false,
    changesForeignMods: false,
    prerequisites: Object.freeze([
      "Legitimate documented interface",
      "Exact supported build evidence",
      "Scoped ownership and restoration proof",
      "Offline/safe-context verification",
      "Independent coexistence tests",
    ]),
  }),
});
export function requestNativeFogOverride() {
  throw new Error(
    "Native fog override is unavailable. Only notebook background visibility is supported; no game or other mod is accessed.",
  );
}
