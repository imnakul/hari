import { useSyncExternalStore } from "react";
import { storedChoice } from "../../../shared/lib/storedChoice";
import {
  followId,
  followName,
  followUrl,
  isFinished,
  isRepo,
  type FollowedItem,
  type FollowTarget,
} from "./followItem";

/** Whether pull requests opened and tags pushed by a chat are followed by themselves. */
export const autoFollow = storedChoice(
  "hari.autoFollow",
  "hari:auto-follow-changed",
  ["on", "off"] as const,
  "on",
);

/** Fork (L-608): whether followed pull requests wake their chat unless switched off one by one. */
export const fixFollowed = storedChoice(
  "hari.fixFollowed",
  "hari:fix-followed-changed",
  ["on", "off"] as const,
  "off",
);

const STORAGE_KEY = "hari.following.v1";
const CHANGED_EVENT = "hari:following-changed";
/** More than this is not something one person watches, and each costs a request. */
export const MAX_FOLLOWED = 20;
/** A finished item stays this long, so its result can still be read. */
export const KEEP_FINISHED_MS = 24 * 60 * 60_000;

const STATES: readonly unknown[] = ["waiting", "running", "passed", "failed", "merged", "closed"];

function field(value: object, name: string): unknown {
  return Reflect.get(value, name);
}

function isTarget(value: unknown): value is FollowTarget {
  if (typeof value !== "object" || value === null) return false;
  const repo = field(value, "repo");
  if (typeof repo !== "string" || !isRepo(repo)) return false;
  if (field(value, "kind") === "pr") return typeof field(value, "number") === "number";
  return (
    field(value, "kind") === "build" &&
    (typeof field(value, "tag") === "string" || typeof field(value, "runId") === "number")
  );
}

function isFollowed(value: unknown): value is FollowedItem {
  if (typeof value !== "object" || value === null) return false;
  const alert = field(value, "alert");
  const fix = field(value, "fix");
  return (
    (fix === undefined ||
      (typeof fix === "object" &&
        fix !== null &&
        typeof field(fix, "tries") === "number" &&
        typeof field(fix, "rounds") === "number")) &&
    typeof field(value, "id") === "string" &&
    isTarget(field(value, "target")) &&
    ["title", "url", "cwd", "detail"].every((name) => typeof field(value, name) === "string") &&
    STATES.includes(field(value, "state")) &&
    typeof field(value, "addedAt") === "number" &&
    (alert === undefined ||
      (typeof alert === "object" && alert !== null && typeof field(alert, "text") === "string"))
  );
}

let cached: { raw: string | null; items: FollowedItem[] } | null = null;

/** Newest first; the same array until the list changes. */
export function followedItems(): FollowedItem[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return cached?.items ?? [];
  }
  if (cached && cached.raw === raw) return cached.items;
  let items: FollowedItem[] = [];
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    if (Array.isArray(parsed)) items = parsed.filter(isFollowed);
  } catch {
    // Damaged JSON: start empty; the next write replaces it.
  }
  cached = { raw, items };
  return items;
}

function write(items: FollowedItem[]): void {
  const raw = JSON.stringify(items);
  try {
    localStorage.setItem(STORAGE_KEY, raw);
  } catch {
    // Storage full or unavailable: this window keeps its copy.
  }
  cached = { raw, items };
  window.dispatchEvent(new Event(CHANGED_EVENT));
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent): void => {
    if (event.key === STORAGE_KEY || event.key === null) onChange();
  };
  window.addEventListener(CHANGED_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function useFollowedItems(): FollowedItem[] {
  return useSyncExternalStore(subscribe, followedItems, followedItems);
}

/** Drops the oldest finished items first, then the oldest of all. */
function capped(items: FollowedItem[]): FollowedItem[] {
  const over = items.length - MAX_FOLLOWED;
  if (over <= 0) return items;
  const leaving = new Set(
    [...items]
      .sort((a, b) => Number(isFinished(b)) - Number(isFinished(a)) || a.addedAt - b.addedAt)
      .slice(0, over)
      .map((item) => item.id),
  );
  return items.filter((item) => !leaving.has(item.id));
}

/** Follows a target; one already followed stays as it is. */
export function follow(
  target: FollowTarget,
  from: { cwd: string; sessionId?: string; title?: string; url?: string; branch?: string },
  now = Date.now(),
): FollowedItem {
  const id = followId(target);
  const known = followedItems().find((item) => item.id === id);
  if (known && !isFinished(known)) {
    // Auto was faster than the chat that opened it.
    if (known.sessionId || !from.sessionId) return known;
    return patchFollowed(id, (item) => ({ ...item, sessionId: from.sessionId })) ?? known;
  }
  const item: FollowedItem = {
    id,
    target,
    title: from.title || followName(target),
    url: from.url || followUrl(target),
    cwd: from.cwd,
    ...(from.sessionId ? { sessionId: from.sessionId } : {}),
    ...(from.branch ? { branch: from.branch } : {}),
    state: "waiting",
    detail: "",
    addedAt: now,
  };
  // A tag stands for all its builds, also one Auto found first.
  const sameTag = (other: FollowedItem): boolean =>
    "tag" in target &&
    other.branch === target.tag &&
    other.target.repo.toLowerCase() === target.repo.toLowerCase();
  write(capped([item, ...followedItems().filter((other) => other.id !== id && !sameTag(other))]));
  return item;
}

export function unfollow(id: string): void {
  const items = followedItems();
  if (items.some((item) => item.id === id)) write(items.filter((item) => item.id !== id));
}

/** Changes one item if it is still followed; it may have been removed meanwhile. */
export function patchFollowed(
  id: string,
  change: (item: FollowedItem) => FollowedItem,
): FollowedItem | null {
  const items = followedItems();
  const current = items.find((item) => item.id === id);
  if (!current) return null;
  const next = change(current);
  write(items.map((item) => (item.id === id ? next : item)));
  return next;
}

export function dismissFollowAlert(id: string): void {
  patchFollowed(id, (item) => {
    const next = { ...item };
    delete next.alert;
    return next;
  });
}

/** Removes results that have been readable for a day and need no answer. */
export function pruneFollowed(now = Date.now()): void {
  const items = followedItems();
  const kept = items.filter(
    (item) =>
      item.alert !== undefined ||
      !isFinished(item) ||
      now - (item.checkedAt ?? item.addedAt) < KEEP_FINISHED_MS,
  );
  if (kept.length !== items.length) write(kept);
}
