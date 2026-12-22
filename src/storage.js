import { blankNotebook, validateNotebook } from "./model.js";
const DB_NAME = "leonida-field-journal-v1";
const request = (r) =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
const completion = (tx) =>
  new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () =>
      reject(tx.error || new Error("Storage transaction was cancelled."));
    tx.onerror = () => {};
  });

export async function openNotebookStore() {
  let db;
  try {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("snapshots");
    db = await request(req);
  } catch {
    return {
      notebook: blankNotebook(),
      durable: false,
      warning:
        "Browser storage is unavailable. This session is temporary; export a backup before closing.",
      save: async (data) => validateNotebook(data),
      backup: async () => null,
    };
  }
  db.onversionchange = () => db.close();
  const read = async (key) =>
    request(
      db.transaction("snapshots", "readonly").objectStore("snapshots").get(key),
    );
  const current = await read("current");
  let revision = current?.revision || 0;
  let notebook,
    warning = "";
  try {
    notebook = current ? validateNotebook(current.notebook) : blankNotebook();
  } catch {
    const backup = await read("backup");
    try {
      notebook = validateNotebook(backup?.notebook);
      warning =
        "The current snapshot is invalid. Recovered the previous valid snapshot. Export it now.";
    } catch {
      db.close();
      return {
        notebook: blankNotebook(),
        durable: false,
        warning:
          "Stored snapshots could not be read. They were preserved. Import a known backup; this session is temporary.",
        save: async (data) => validateNotebook(data),
        backup: async () => null,
      };
    }
  }
  return {
    notebook,
    durable: true,
    warning,
    async backup() {
      const b = await read("backup");
      return b ? validateNotebook(b.notebook) : null;
    },
    async save(input) {
      const next = validateNotebook(input);
      const tx = db.transaction("snapshots", "readwrite");
      const done = completion(tx);
      const table = tx.objectStore("snapshots");
      const req = table.get("current");
      let conflict = false;
      req.onsuccess = () => {
        const prior = req.result;
        if ((prior?.revision || 0) !== revision) {
          conflict = true;
          tx.abort();
          return;
        }
        // Only a valid snapshot may become the last-known-good backup.
        try {
          if (prior)
            table.put(
              { ...prior, notebook: validateNotebook(prior.notebook) },
              "backup",
            );
        } catch {
          /* Preserve the existing good backup. */
        }
        table.put({ revision: revision + 1, notebook: next }, "current");
      };
      try {
        await done;
      } catch (error) {
        throw new Error(
          conflict
            ? "Another tab saved a newer notebook. Copy any unsaved form text, then reload this tab before editing."
            : `Could not save. Your previous notebook is unchanged. ${error.name === "QuotaExceededError" ? "Browser storage is full. Export a backup and move images or records to a separate notebook." : error.message}`,
        );
      }
      revision++;
      return next;
    },
  };
}
