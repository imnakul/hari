import { useSyncExternalStore } from "react";
import { requestAddToChat } from "../../sessions/model/quoteDraft";
import { formatDiffComment, type DiffCommentTarget } from "./diffComment";

/**
 * Fork (L-609): review notes on several lines and files of one project, kept
 * until they go to the chat together. They live as long as the window.
 */

export type DiffNote = DiffCommentTarget & { id: string; comment: string };

const NONE: readonly DiffNote[] = [];
const notes = new Map<string, readonly DiffNote[]>();
const listeners = new Set<() => void>();

const keyOf = (scope: string): string => scope.replace(/\\/g, "/").replace(/\/+$/, "");
const numberOf = ({ line }: DiffCommentTarget): number =>
  (line.kind === "del" ? line.oldNumber : line.newNumber) ?? 0;

function save(scope: string, next: readonly DiffNote[]): void {
  if (next.length > 0) notes.set(keyOf(scope), next);
  else notes.delete(keyOf(scope));
  for (const listener of listeners) listener();
}

export function diffNotes(scope: string): readonly DiffNote[] {
  return notes.get(keyOf(scope)) ?? NONE;
}

export function addDiffNote(scope: string, target: DiffCommentTarget, comment: string): void {
  const text = comment.trim();
  if (!text) return;
  const { path, line } = target;
  const next = [...diffNotes(scope), { id: crypto.randomUUID(), path, line, comment: text }];
  // In reading order, whatever order they were written in.
  save(scope, next.sort((a, b) => a.path.localeCompare(b.path) || numberOf(a) - numberOf(b)));
}

export function removeDiffNote(scope: string, id: string): void {
  save(scope, diffNotes(scope).filter((note) => note.id !== id));
}

/** Puts every note into the chat's message box as one text, and starts over. */
export function sendDiffNotes(scope: string): void {
  const text = diffNotes(scope)
    .map((note) => formatDiffComment(note, note.comment))
    .join("\n\n");
  if (!text) return;
  save(scope, NONE);
  requestAddToChat(text, "plain");
}

/** The same line may show in several views, and move when the file changes. */
export function hasDiffNote(all: readonly DiffNote[], { path, line }: DiffCommentTarget): boolean {
  return all.some(
    (note) =>
      note.path === path &&
      note.line.kind === line.kind &&
      note.line.text === line.text &&
      numberOf(note) === numberOf({ path, line }),
  );
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useDiffNotes(scope: string): readonly DiffNote[] {
  const read = (): readonly DiffNote[] => diffNotes(scope);
  return useSyncExternalStore(subscribe, read, read);
}
