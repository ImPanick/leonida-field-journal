# Installation and offline use

## Download choices

Use the public [source ZIP](https://github.com/ImPanick/leonida-field-journal/archive/refs/heads/main.zip) for installation. No public binary release is currently published. The source includes the original Lua files; no compilation is needed to copy them into the documented mod folder. The browser notebook runs from source with Node.js 20+.

GitHub Actions artifacts are check evidence and packaged source/Lua files, not published releases. Downloading them requires GitHub sign-in, and this workflow retains them for seven days. Do not rely on an expiring artifact URL as an installation link.

## Gameplay adapter

The production adapter now blocks gameplay operations pending documented host offline-story authorization; user confirmation is not proof. Manual real-time journal/preparation/file exchange and the browser notebook remain usable. For the experimental ViceHook 0.16.0 adapter, follow the folder layout, installed-framework prerequisites, controls and removal steps in [the adapter guide](game-adapter.md). The browser and adapter exchange user-selected files. Starting the browser does not install a mod; copying Lua files does not validate game bindings on a particular build.

## Start

1. Extract the source archive into its own folder.
2. Install Node.js 20 or newer if needed.
3. Open a terminal in the extracted `leonida-field-journal` folder and run `npm start`.
4. Open `http://127.0.0.1:4173`. Create a scene or add the explicitly synthetic example notebook.

The app needs no game folder, administrator access, account, API key or runtime package install. No files are written into any other project's folder. The server listens only on the loopback interface by default and serves a small explicit app-shell allowlist. Stop it with Ctrl+C.

To use a different local port:

```sh
npm start -- --port 4175
```

Browser storage is scoped to the exact origin. `localhost`, `127.0.0.1`, another port and another browser profile have separate notebooks. Export from the old origin and import at the new origin to move data.

## Offline

No internet connection is needed for normal use. The app contains its own styles, icons and original schematic. User-selected raster maps are stored locally. After the first visit, wait for **Offline app shell ready** in the footer. The cached app can then reload in that browser at the same address when browser networking or the local server is unavailable. Service workers require localhost or HTTPS; opening `index.html` directly with `file://` is unsupported.

The first visit still requires the local server. Browser cache eviction can remove the cached shell; restarting the local server restores it. Browser data eviction can also remove the notebook, so keep JSON backups outside the browser. A browser's optional install-to-device UI may vary; installation as a PWA is not required.

## Update

Download a full backup from **Data & setup** first. Stop the server, replace the source files with the new release, and restart at the same address. Visit the app online to let the browser fetch its update, then close every journal tab while keeping the browser open before reopening the app. Shell versions use a service-worker cache version; an installed worker activates after old app tabs close. Immediately quitting the browser can interrupt that activation and reopen an older shell; repeat the tab-close/reopen sequence if the footer still shows the old version. For development changes using the same shell version, unregister the service worker and remove only its Cache Storage in browser developer tools, then reload. Retain IndexedDB to keep the notebook.

This release migrates its own schema-one notebooks to schema two. The first successful new save preserves the original legacy snapshot. Unknown future schemas are preserved and cannot be overwritten by an older app session. Unrelated tools use the explicit neutral overlay format, not speculative format conversion.

## Remove

Stop the server and delete the extracted source folder. User data remains in the browser. To remove it deliberately, export a backup, then clear site storage for this exact local origin in your browser settings; this also removes snapshots and the offline shell. The in-app **Reset notebook** clears current records and images but retains the immediately previous local snapshot for recovery.

## Troubleshooting

- **Address already in use:** stop the other server or choose another port; remember that a different port opens a different notebook.
- **No records:** check browser profile, host and port before importing a backup.
- **Another tab saved a newer notebook:** copy unsaved form text elsewhere, then reload the stale tab. Its attempted save was refused to preserve the newer records.
- **Save failed:** the previous committed snapshot is unchanged. Download a backup, inspect available browser storage and retry after resolving the cause. Very large local images can exhaust storage.
- **Temporary session:** the browser denied IndexedDB. Work can be exported, but closing the page loses this session. Change browser permissions or import into a normal profile with local storage enabled.
- **Image absent:** the packet intentionally omitted local image bytes. Coordinates and revision remain. Merge a full backup containing that same revision to restore its image. Adding an image creates a new revision, not a replacement for existing pins.

Downgrading an upgraded browser origin to v0.1 is unsupported. Keep the version-two app for that origin; use the retained legacy recovery copy and a separate browser profile/origin if you need to inspect the older release. The historical upgrade check starts at v0.1; it does not establish arbitrary downgrade or future-version migration support.


New source and Lua ZIPs retain `LICENSE`, `NOTICE.md` and `LICENSES/CC-BY-4.0.txt`. The Lua package also places them inside its own mod folder; copy that folder from an empty staging directory without overwriting framework-root notices. For a direct source-folder install, copy the root legal files into the installed mod folder too. ViceHook remains a separately installed prerequisite. New CI artifact wrappers include these notices at root and inside their nested source/Lua packages. Earlier downloadable CI artifacts predate this notice policy; they are not rewritten or deleted automatically.
