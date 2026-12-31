import { isFixOn } from "./followFix";
import { isFinished, type FollowedItem } from "./followItem";
import { fixFollowed } from "./followStore";

const MINUTE = 60_000;
export const PR_EVERY_MS = 2 * MINUTE;
export const BUILD_EVERY_MS = 5 * MINUTE;
/** With GitHub telling us about changes, looking is only a safety net. */
export const LIVE_EVERY_MS = 12 * MINUTE;
/** Timers come this often; a much longer gap means the computer slept. */
export const TICK_MS = 30_000;
const SLEPT_MS = 4 * MINUTE;
/** GitHub needs a moment before a new build shows up. */
const FIRST_LOOK_MS = 20_000;

export function followEvery(item: FollowedItem, live: ReadonlySet<string>): number {
  // GitHub reports no comments and conflicts, and a busy chat is asked again.
  if (isFixOn(item, fixFollowed.load() === "on")) return PR_EVERY_MS;
  if (live.has(item.target.repo.toLowerCase())) return LIVE_EVERY_MS;
  return item.target.kind === "pr" ? PR_EVERY_MS : BUILD_EVERY_MS;
}

/** The items to look up now. `all` is for a start or a wake: everything unfinished. */
export function dueItems(
  items: readonly FollowedItem[],
  now: number,
  live: ReadonlySet<string>,
  all = false,
): FollowedItem[] {
  return items.filter((item) => {
    if (isFinished(item)) return false;
    if (all) return true;
    if (item.checkedAt === undefined) return now - item.addedAt >= FIRST_LOOK_MS;
    // A clock set back must not stop the checks.
    const since = now - item.checkedAt;
    return since < 0 || since >= followEvery(item, live);
  });
}

export function slept(lastTick: number, now: number): boolean {
  return now - lastTick > SLEPT_MS;
}

const LEASE_KEY = "hari.followLease";
const LEASE_MS = 150_000;

function readLease(): { owner: string; until: number } | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(LEASE_KEY) ?? "null");
    if (typeof value !== "object" || value === null) return null;
    const owner: unknown = Reflect.get(value, "owner");
    const until: unknown = Reflect.get(value, "until");
    return typeof owner === "string" && typeof until === "number" ? { owner, until } : null;
  } catch {
    return null;
  }
}

/** Only one Hari window looks things up; it renews its turn on every tick. */
export function holdLease(owner: string, now: number): boolean {
  const lease = readLease();
  const taken = lease && lease.owner !== owner && lease.until > now && lease.until <= now + LEASE_MS;
  if (taken) return false;
  try {
    localStorage.setItem(LEASE_KEY, JSON.stringify({ owner, until: now + LEASE_MS }));
  } catch {
    // Without storage there is nothing to share with another window either.
  }
  return true;
}

export function releaseLease(owner: string): void {
  try {
    if (readLease()?.owner === owner) localStorage.removeItem(LEASE_KEY);
  } catch {
    // It runs out by itself.
  }
}
