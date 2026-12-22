import { blankNotebook, validateNotebook, SCHEMA_VERSION } from "./model.js";
// Keep the original database identity so existing installations upgrade in place.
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
const temporary = (warning, rawRecovery = async () => null) => ({
  notebook: blankNotebook(),
  durable: false,
  warning,
  save: async (n) => validateNotebook(n),
  backup: async () => null,
  history: async () => [],
  restore: async () => {
    throw new Error("Stored recovery is unavailable in a temporary session.");
  },
  rawRecovery,
});
export async function openNotebookStore() {
  let db;
  try {
    const q = indexedDB.open(DB_NAME, 1);
    q.onupgradeneeded = () => q.result.createObjectStore("snapshots");
    db = await request(q);
  } catch {
    return temporary(
      "Browser storage is unavailable. This session is temporary; export a backup before closing.",
    );
  }
  db.onversionchange = () => db.close();
  const read = async (key) =>
    request(
      db.transaction("snapshots", "readonly").objectStore("snapshots").get(key),
    );
  const rawRecovery = async () => ({
    format: "leonida-storage-recovery",
    createdAt: new Date().toISOString(),
    current: await read("current"),
    backup: await read("backup"),
    history: await read("history"),
    legacy: await read("pre-v2"),
  });
  let current;
  try {
    current = await read("current");
  } catch {
    return temporary(
      "Stored snapshots could not be read. They were preserved; this session is temporary.",
    );
  }
  if (current?.notebook?.schemaVersion > SCHEMA_VERSION)
    return temporary(
      "A newer notebook schema is stored here. It was preserved and cannot be overwritten by this app. Use its matching release or download a stored recovery bundle.",
      rawRecovery,
    );
  let revision = current?.revision ?? 0,
    notebook,
    warning = "";
  const revisionValid = Number.isSafeInteger(revision) && revision >= 0;
  try {
    if (!revisionValid) throw new Error("Invalid revision");
    notebook = current ? validateNotebook(current.notebook) : blankNotebook();
    if (current?.notebook.schemaVersion === 1)
      warning =
        "Version-one notebook loaded safely. On the next save, an unmodified legacy snapshot will be retained before upgrading to version two.";
  } catch {
    try {
      notebook = validateNotebook((await read("backup"))?.notebook);
      if (!revisionValid)
        return temporary(
          "Stored revision metadata is invalid. Original data was preserved. Download a recovery bundle; this session is temporary.",
          rawRecovery,
        );
      warning =
        "The current snapshot is invalid. Recovered the previous valid snapshot. Export it now.";
    } catch {
      return temporary(
        "Stored snapshots could not be read. They were preserved. Import a known backup; this session is temporary.",
        rawRecovery,
      );
    }
  }
  async function history() {
    const entries = (await read("history")) || [],
      legacy = await read("pre-v2");
    return [
      ...entries.map((entry, i) => ({
        key: `history-${i}`,
        revision: entry.revision,
        savedAt: entry.savedAt ?? "",
        schemaVersion: entry.notebook?.schemaVersion,
      })),
      ...(legacy
        ? [
            {
              key: "pre-v2",
              revision: legacy.revision,
              savedAt: legacy.savedAt ?? "",
              schemaVersion: 1,
            },
          ]
        : []),
    ];
  }
  return {
    notebook,
    durable: true,
    warning,
    rawRecovery,
    history,
    async backup() {
      const b = await read("backup");
      return b ? validateNotebook(b.notebook) : null;
    },
    async restore(key) {
      const record =
        key === "pre-v2"
          ? await read("pre-v2")
          : ((await read("history")) || [])[
              Number(key.replace("history-", ""))
            ];
      if (!record) throw new Error("Recovery snapshot is missing.");
      return validateNotebook(record.notebook);
    },
    async save(input) {
      const next = validateNotebook(input),
        tx = db.transaction("snapshots", "readwrite"),
        done = completion(tx),
        table = tx.objectStore("snapshots"),
        q = table.get("current");
      let conflict = false,
        writeError;
      q.onsuccess = () => {
        const prior = q.result;
        if (
          (prior?.revision ?? 0) !== revision ||
          prior?.notebook?.schemaVersion > SCHEMA_VERSION
        ) {
          conflict = true;
          tx.abort();
          return;
        }
        const h = table.get("history");
        h.onsuccess = () => {
          try {
            let valid = false;
            try {
              if (prior) {
                validateNotebook(prior.notebook);
                valid = true;
              }
            } catch {}
            if (valid) {
              table.put(prior, "backup");
              table.put(
                [prior, ...(Array.isArray(h.result) ? h.result : [])].slice(
                  0,
                  5,
                ),
                "history",
              );
              if (prior.notebook.schemaVersion === 1) {
                const legacy = table.get("pre-v2");
                legacy.onsuccess = () => {
                  if (!legacy.result) table.put(prior, "pre-v2");
                };
              }
            }
            table.put(
              {
                revision: revision + 1,
                savedAt: new Date().toISOString(),
                notebook: next,
              },
              "current",
            );
          } catch (error) {
            writeError = error;
            tx.abort();
          }
        };
      };
      try {
        await done;
      } catch (error) {
        throw new Error(
          conflict
            ? "Another tab saved a newer notebook. Copy any unsaved form text, then reload this tab before editing."
            : `Could not save. Your previous notebook is unchanged. ${(writeError || error).name === "QuotaExceededError" ? "Browser storage is full. Export a backup and use a separate notebook." : (writeError || error).message}`,
        );
      }
      revision++;
      return next;
    },
  };
}
