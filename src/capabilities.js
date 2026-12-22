/** Future adapter contract only. This standalone release never accesses a game. */
export const runtimeCapabilities = Object.freeze({
  version: 1,
  nativeIntegration: false,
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
