/**
 * Where style picks live (L-612): per chat in memory until the message is sent,
 * and per project on this computer. A project's style reaches the agent once per
 * native session, the way Visual answers does (L-478).
 */
import { useCallback, useSyncExternalStore } from "react";
import { projectKey } from "../../../shared/lib/paths";
import { cleanPicks, styleBrief, type StylePick } from "./stylePicks";

export type StyleDraft = { picks: readonly StylePick[]; versions: boolean };

const NO_PICKS: readonly StylePick[] = [];
const EMPTY_DRAFT: StyleDraft = { picks: NO_PICKS, versions: false };

const drafts = new Map<string, StyleDraft>();
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function styleDraft(sessionId: string): StyleDraft {
  return drafts.get(sessionId) ?? EMPTY_DRAFT;
}

export function setStyleDraft(sessionId: string, draft: StyleDraft): void {
  if (draft.picks.length === 0 && !draft.versions) drafts.delete(sessionId);
  else drafts.set(sessionId, draft);
  notify();
}

export function clearStyleDraft(sessionId: string): void {
  if (drafts.delete(sessionId)) notify();
}

const PROJECTS_KEY = "hari.projectStyles";

let cachedRaw: string | null = null;
let cachedStyles: Record<string, readonly StylePick[]> = {};

function readProjects(): Record<string, readonly StylePick[]> {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(PROJECTS_KEY);
  } catch {
    return cachedStyles;
  }
  if (raw === cachedRaw) return cachedStyles;
  const next: Record<string, readonly StylePick[]> = {};
  try {
    const parsed: unknown = JSON.parse(raw ?? "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      for (const [key, value] of Object.entries(parsed)) {
        const picks = cleanPicks(value);
        if (picks.length > 0) next[key] = picks;
      }
    }
  } catch {
    // A damaged record reads as no styles.
  }
  cachedRaw = raw;
  cachedStyles = next;
  return next;
}

export function projectStyle(cwd: string | undefined): readonly StylePick[] {
  return cwd ? (readProjects()[projectKey(cwd)] ?? NO_PICKS) : NO_PICKS;
}

/** Saves the project's style; no picks removes it. */
export function saveProjectStyle(cwd: string, picks: readonly StylePick[]): void {
  const next = { ...readProjects() };
  if (picks.length > 0) next[projectKey(cwd)] = picks;
  else delete next[projectKey(cwd)];
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(next));
  } catch {
    // Storage is full or off: the style stays as it was.
  }
  notify();
}

function subscribe(listener: () => void): () => void {
  // Other windows write the same record; `storage` reports their saves.
  const onStorage = (event: StorageEvent): void => {
    if (event.key === PROJECTS_KEY || event.key === null) listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useStyleDraft(sessionId: string): StyleDraft {
  const read = useCallback(() => styleDraft(sessionId), [sessionId]);
  return useSyncExternalStore(subscribe, read, read);
}

export function useProjectStyle(cwd: string | undefined): readonly StylePick[] {
  const read = useCallback(() => projectStyle(cwd), [cwd]);
  return useSyncExternalStore(subscribe, read, read);
}

const RECEIPTS_KEY = "hari.styleContext";

/** What a chat's native session was already told about the project's style. */
export type StyleReceipt = {
  /** The provider session it was given to; absent before the first reply. */
  provider?: string;
  /** A short mark of the brief it was given; "" after a style was cleared. */
  mark: string;
};

/** FNV-1a: enough to notice that a brief changed. */
function markOf(brief: string): string {
  if (!brief) return "";
  let hash = 0x811c9dc5;
  for (let i = 0; i < brief.length; i += 1) {
    hash = Math.imul(hash ^ brief.charCodeAt(i), 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

const tagged = (line: string, brief = ""): string =>
  `<hari_style>\n${line}${brief ? `\n${brief}` : ""}\n</hari_style>`;

/** What this turn must carry about the project's style, or null. */
export function styleContextDue(
  brief: string,
  receipt: StyleReceipt | undefined,
  providerSessionId: string | undefined,
): string | null {
  const told =
    !!receipt &&
    !!providerSessionId &&
    (receipt.provider === undefined || receipt.provider === providerSessionId);
  if (told && receipt.mark === markOf(brief)) return null;
  if (!brief) {
    return told ? tagged("The user removed the project style. Stop following the earlier one.") : null;
  }
  return tagged(
    told
      ? "The user changed the project style. This replaces the earlier one."
      : "The user's style for this project. Follow it whenever you make or change something visual here, and ignore it for other work. A style in the user's own message wins.",
    brief,
  );
}

function readReceipts(): Record<string, StyleReceipt> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECEIPTS_KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const result: Record<string, StyleReceipt> = {};
    for (const [id, value] of Object.entries(parsed)) {
      const entry: { provider?: unknown; mark?: unknown } =
        value && typeof value === "object" ? value : {};
      if (typeof entry.mark !== "string") continue;
      result[id] = {
        mark: entry.mark,
        ...(typeof entry.provider === "string" && entry.provider ? { provider: entry.provider } : {}),
      };
    }
    return result;
  } catch {
    return {};
  }
}

function writeReceipts(receipts: Record<string, StyleReceipt>): void {
  try {
    localStorage.setItem(RECEIPTS_KEY, JSON.stringify(receipts));
  } catch {
    // Without the receipt the next turn sends the style again, which is safe.
  }
}

/** The project style this turn must carry, with the brief to record once it is accepted. */
export function projectStyleTurn(
  sessionId: string,
  cwd: string | undefined,
  providerSessionId: string | undefined,
): { context: string; brief: string } | null {
  const brief = styleBrief(projectStyle(cwd));
  const context = styleContextDue(brief, readReceipts()[sessionId], providerSessionId);
  return context ? { context, brief } : null;
}

/** Records that a turn the provider accepted carried the style. */
export function recordStyleContext(
  sessionId: string,
  providerSessionId: string | undefined,
  brief: string,
): void {
  writeReceipts({
    ...readReceipts(),
    [sessionId]: {
      mark: markOf(brief),
      ...(providerSessionId ? { provider: providerSessionId } : {}),
    },
  });
}

/** Makes the next turn carry the style again: the context was compacted. */
export function forgetStyleContext(sessionId: string): void {
  const receipts = readReceipts();
  if (!(sessionId in receipts)) return;
  delete receipts[sessionId];
  writeReceipts(receipts);
}
