# Permanent development and distribution guardrails

These requirements preserve the journal's gameplay experimentation, additive
layers and modular architecture. They apply to contributions, public branch tips,
source/Lua packages, future approved project plugins and CI evidence.

- Author original code and artwork; retain ImPanick's MIT copyright and all
  applicable third-party rights. Do not relicense someone else's code as ours.
- Do not add game binaries/assets, proprietary or leaked files, runtime loaders,
  DRM bypasses, anti-cheat circumvention or online/multiplayer features. Do not
  inspect a game/runner, reverse engineer it or guess native IDs to unblock a feature.
- Keep ViceHook independently installed. Review the exact documented SDK version,
  API contract, provenance and license before adopting an interface. Preserve
  [NOTICE](../NOTICE.md), the [inventory](LICENSE_INVENTORY.md) and applicable
  license texts in every applicable distribution, including compiled output.
- Review inbound code/data/art contributions for original provenance, immutable
  source revision, rights, attribution, scope and necessity. A public URL, CC claim
  or contributor assertion alone is insufficient for game-derived material.
- Require fresh host authorization for offline story mode before **each** game
  read/effect, game-clock read, game-event subscription or own overlay draw.
  User confirmation, version, session number, mission events and story-flow state
  are not proof. Revoke on online/unknown/transition, changed session or capability
  loss; cancel unfinished captured attempts and stop further game operations.
- Current reviewed 0.16/0.31 Lua contracts expose no such authorization. The
  production provider therefore fails closed. Preserve the original gameplay
  implementation behind this gate; keep preparation, own JSON/import/export,
  manual real-time journal and browser notebook functional. Do not add an override.
- Remove only owned listener IDs through documented registry cleanup. Do not call
  native marker cleanup after authorization is lost or reuse native handles across
  session epochs. Defer to documented SDK-owned reload/off cleanup when a safe
  native call cannot be established. Actual SDK teardown remains unverified.
- Keep package contents explicitly allowlisted in `scripts/package-policy.json`.
  Source files, mod files, evidence paths and required notices are closed lists.
  Reject traversal, links, private data, unexpected nested archives, forbidden
  runtimes/game file classes and executable payloads. Original future project
  plugins require an explicit owned-output/license review; do not reject them
  merely because an extension is also used by a third-party loader.
- Build deterministic source/Lua/evidence archives, audit nested archives, record
  hashes and run negative package/runtime fixtures in CI before upload. Upload
  only the audited staging directory, including its root notices. No dependency,
  interpreter, browser, loader or game is part of the evidence ZIP.
- Preserve truthful status: distinguish authored fixtures, standalone/browser
  checks and actual authorized game validation. Keep the concise README's four
  headings, original banner/placards and standardized legal footer. Do not claim
  a playable/native-compatible release without runtime evidence.

Before release, inventory all public branch tips and actual downloadable outputs,
compare policy/notice bytes, examine CI evidence and retain audit results privately.
Older downloadable artifacts missing notices remain identified as historical gaps;
do not delete/replace them or rewrite published history without approval. A legal
review finding no obvious direct redistribution of Rockstar intellectual property
does not establish immunity from legal claims or grant rights to game material.
