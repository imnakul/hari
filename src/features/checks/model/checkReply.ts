import { useSyncExternalStore } from "react";

/**
 * Fork (L-588): text waiting for a chat's composer: notes, and items that do
 * not work, each on lines of their own. "Doesn't work" on an item
 * of another chat opens that chat first; its composer takes the text when it
 * shows. Kept in memory only: an unread one is not worth keeping.
 */
const waiting = new Map<string, string>();
const listeners = new Set<() => void>();

function changed(): void {
  for (const listener of listeners) listener();
}

export function requestCheckReply(sessionId: string, text: string): void {
  const before = waiting.get(sessionId);
  waiting.set(sessionId, before ? `${before}\n\n${text}` : text);
  changed();
}

/** Hands the text over once. */
export function takeCheckReply(sessionId: string): string | null {
  const text = waiting.get(sessionId) ?? null;
  if (text !== null) {
    waiting.delete(sessionId);
    changed();
  }
  return text;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCheckReplyWaiting(sessionId: string): boolean {
  const read = (): boolean => waiting.has(sessionId);
  return useSyncExternalStore(subscribe, read, () => false);
}
