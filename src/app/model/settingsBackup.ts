import { pathKey } from "../../shared/lib/paths";

/**
 * Fork (L-591): settings live in localStorage, which can be lost while the
 * chats in the database survive. A copy is kept in a file and put back when the
 * storage turns up empty. Runs before every other module: import nothing here
 * that reads settings.
 */
export type SettingsBackup = {
  version: 1;
  savedAt: string;
  entries: Record<string, string>;
};

/** Present once this storage has been checked against the file. */
export const RESTORED_KEY = "hari.settingsBackup.v1";

const OURS = /^hari[.:]/;
/** Private or short-lived: not worth restoring, or not for a backup. */
const LEFT_OUT = new RegExp(
  [
    "^hari\\.settingsBackup",
    "^hari\\.mcp",
    "^hari\\.composerDrafts",
    "^hari\\.learn\\.drafts",
    "^hari\\.promptHistory$",
    "^hari\\.browser\\.(tabs|recents|lastUrl)$",
    "^hari\\.inboxSeen",
    "^hari\\.notificationCenter",
    "^hari\\.sessionLastSeen$",
    "^hari\\.installedUpdate$",
    "^hari\\.zen(Restore|Widen|Bounds)",
    "^hari\\.migration\\.",
    "Lock$",
    "Lease$",
    "token|secret|password|credential|api_?key",
  ].join("|"),
  "i",
);
const SECRET_VALUE = new RegExp(
  [
    '"[^"]*(token|secret|password|api_?key|authorization)"\\s*:\\s*"[^"]',
    "\\bbearer\\s+\\S{12}",
    "figd_[\\w-]{20}",
    "\\bsk-[\\w-]{20}",
    "gh[pousr]_[A-Za-z0-9]{30}",
    "github_pat_\\w{30}",
    "AKIA[0-9A-Z]{16}",
    "xox[abpr]-[A-Za-z0-9-]{10}",
    "AIza[\\w-]{30}",
    "PRIVATE KEY-----",
  ].join("|"),
  "i",
);

export function belongsInBackup(key: string, value: string): boolean {
  return OURS.test(key) && !LEFT_OUT.test(key) && !SECRET_VALUE.test(value);
}

export function collectSettings(store: Storage): Record<string, string> {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i);
    if (key) keys.push(key);
  }
  const entries: Record<string, string> = {};
  for (const key of keys.sort()) {
    const value = store.getItem(key);
    if (value !== null && belongsInBackup(key, value)) entries[key] = value;
  }
  return entries;
}

/** Lists of projects: entries are paths, or objects with a `path`. */
const PROJECT_LISTS = new Set([
  "hari.recentProjects",
  "hari.projectRailOrder",
  "hari.projectRailPinned",
  "hari.archivedProjects",
]);
/** Records with one entry per project. */
const PROJECT_RECORDS = new Set([
  "hari.projectGroupAssignments",
  "hari.projectStyles",
  "hari.sessionFolders",
  "hari:tab-group:colors",
  "hari:tab-group:custom-colors",
  "hari:tab-group:labels",
  "hari:tab-group:logos",
  "hari:tab-group:logo-sources",
  "hari:tab-group:mascots",
]);

function parse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function listPath(item: unknown): string | null {
  const path = isRecord(item) ? item.path : item;
  return typeof path === "string" && path ? pathKey(path) : null;
}

function mergeLists(current: unknown[], saved: unknown[]): unknown[] {
  const seen = new Set<string>();
  return [...current, ...saved].filter((item) => {
    const key = listPath(item);
    if (key === null || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The value to store for `key`, or null when what is there now stays. */
export function mergeSetting(
  key: string,
  current: string | null,
  saved: string,
): string | null {
  if (current === null) return saved;
  const now = parse(current);
  const before = parse(saved);
  if (PROJECT_LISTS.has(key) && Array.isArray(now) && Array.isArray(before)) {
    return JSON.stringify(mergeLists(now, before));
  }
  if (PROJECT_RECORDS.has(key) && isRecord(now) && isRecord(before)) {
    const present = new Set(Object.keys(now).map(pathKey));
    const missing = Object.entries(before).filter(
      ([path]) => !present.has(pathKey(path)),
    );
    return JSON.stringify({ ...now, ...Object.fromEntries(missing) });
  }
  return null;
}

function backupEntries(value: unknown): Record<string, string> {
  if (!isRecord(value) || !isRecord(value.entries)) return {};
  const entries: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value.entries)) {
    if (typeof entry === "string" && belongsInBackup(key, entry)) {
      entries[key] = entry;
    }
  }
  return entries;
}

export function needsRestore(store: Storage): boolean {
  return store.getItem(RESTORED_KEY) === null;
}

/** Throws when the storage is full; the marker is then not set. */
export function restoreSettings(store: Storage, backup: unknown): number {
  let restored = 0;
  for (const [key, saved] of Object.entries(backupEntries(backup))) {
    const current = store.getItem(key);
    const next = mergeSetting(key, current, saved);
    if (next === null || next === current) continue;
    store.setItem(key, next);
    restored += 1;
  }
  store.setItem(RESTORED_KEY, "1");
  return restored;
}

/**
 * After a backup was restored (L-598): the settings become the backup's, so
 * ones made since are removed. All or nothing: throws with the old ones kept.
 */
export function replaceSettings(store: Storage, backup: unknown): number {
  const entries = backupEntries(backup);
  const count = Object.keys(entries).length;
  if (count === 0) throw new Error("The backup has no settings");
  const before = collectSettings(store);
  const swap = (from: Record<string, string>, to: Record<string, string>) => {
    for (const key of Object.keys(from)) store.removeItem(key);
    for (const [key, value] of Object.entries(to)) store.setItem(key, value);
  };
  try {
    swap(before, entries);
    store.setItem(RESTORED_KEY, "1");
  } catch (error) {
    swap(entries, before);
    throw error;
  }
  return count;
}

const FIRST_SAVE_MS = 15_000;
const SAVE_EVERY_MS = 60_000;

/** Call only after the restore finished. Returns a function that stops it. */
export function keepSettingsBackedUp(
  store: Storage,
  save: (backup: SettingsBackup) => Promise<void>,
): () => void {
  let last = "";
  let saving = false;
  const run = async (): Promise<void> => {
    // A storage wiped while running has no marker: keep the good copy.
    if (saving || needsRestore(store)) return;
    const entries = collectSettings(store);
    const text = JSON.stringify(entries);
    if (text === last) return;
    saving = true;
    try {
      await save({ version: 1, savedAt: new Date().toISOString(), entries });
      last = text;
    } catch (error) {
      console.warn("Couldn't save the settings copy", error);
    } finally {
      saving = false;
    }
  };
  const onHidden = (): void => {
    if (document.visibilityState === "hidden") void run();
  };
  const first = window.setTimeout(() => void run(), FIRST_SAVE_MS);
  const timer = window.setInterval(() => void run(), SAVE_EVERY_MS);
  document.addEventListener("visibilitychange", onHidden);
  return () => {
    window.clearTimeout(first);
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onHidden);
  };
}
