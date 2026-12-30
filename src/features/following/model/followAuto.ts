import { useSyncExternalStore } from "react";
import { loadPinnedProjects, loadRecents, sameProjectPath } from "../../projects/model/recents";
import type { WebhookEvent } from "../../webhooks/model/webhooks";
import { checkFollowed, followCandidates, type FollowCandidate, type FollowCandidates } from "./followCheck";
import { isFinished, type FollowedItem } from "./followItem";
import { LIVE_EVERY_MS, PR_EVERY_MS } from "./followSchedule";
import { follow, followedItems, MAX_FOLLOWED } from "./followStore";

/**
 * Fork (L-589): projects whose new pull requests and builds are followed by
 * themselves. GitHub's numbers only go up, so the highest one seen per
 * repository tells what is new, and a removed item never comes back.
 */
export type AutoProject = {
  cwd: string;
  /** By repository, in lower case. */
  seen: Record<string, Seen>;
  /** Why the last look failed; cleared by the next good one. */
  problem?: string;
};

type Seen = {
  /** The newest pull request when Auto first looked. */
  since: number;
  pr: number;
  /** Absent until the builds could be listed. */
  run?: number;
};

const STORAGE_KEY = "hari.followAuto.v1";
const CHANGED_EVENT = "hari:follow-auto-changed";

function isAutoProject(value: unknown): value is AutoProject {
  if (typeof value !== "object" || value === null) return false;
  const seen: unknown = Reflect.get(value, "seen");
  return (
    typeof Reflect.get(value, "cwd") === "string" &&
    typeof seen === "object" &&
    seen !== null &&
    Object.values(seen).every(
      (mark: unknown) =>
        typeof mark === "object" && mark !== null && typeof Reflect.get(mark, "pr") === "number",
    )
  );
}

let cached: { raw: string | null; projects: AutoProject[] } | null = null;

/** The same array until something changes. */
export function autoProjects(): AutoProject[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return cached?.projects ?? [];
  }
  if (cached && cached.raw === raw) return cached.projects;
  let projects: AutoProject[] = [];
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    if (Array.isArray(parsed)) projects = parsed.filter(isAutoProject);
  } catch {
    // Damaged JSON: start empty; the next write replaces it.
  }
  cached = { raw, projects };
  return projects;
}

function write(projects: AutoProject[]): void {
  const raw = JSON.stringify(projects);
  try {
    localStorage.setItem(STORAGE_KEY, raw);
  } catch {
    // Storage full or unavailable: this window keeps its copy.
  }
  cached = { raw, projects };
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

function autoProject(cwd: string): AutoProject | undefined {
  return autoProjects().find((project) => sameProjectPath(project.cwd, cwd));
}

export function useAutoProject(cwd: string): AutoProject | undefined {
  const read = (): AutoProject | undefined => autoProject(cwd);
  return useSyncExternalStore(subscribe, read, read);
}

function patch(cwd: string, change: Partial<AutoProject>): void {
  write(
    autoProjects().map((project) =>
      sameProjectPath(project.cwd, cwd) ? { ...project, ...change } : project,
    ),
  );
}

/** Turning it on looks at once, to learn what is already there. */
export function setAutoProject(cwd: string, on: boolean): void {
  const others = autoProjects().filter((project) => !sameProjectPath(project.cwd, cwd));
  write(on ? [...others, { cwd, seen: {} }] : others);
  if (on) void followNew(cwd, false);
}

/** Which of the listed ones to follow, and what counts as seen from now on. */
export function newFrom(
  found: FollowCandidates,
  seen: AutoProject["seen"],
  followed: readonly FollowedItem[],
  /** Builds that already ended: only when Hari was looking all along. */
  withEnded: boolean,
): { fresh: FollowCandidate[]; seen: AutoProject["seen"] } {
  const next = { ...seen };
  for (const { repo, pr, run } of found.latest) {
    const key = repo.toLowerCase();
    const before = seen[key];
    next[key] = {
      since: before?.since ?? pr,
      pr: Math.max(before?.pr ?? 0, pr),
      ...(run == null && before?.run === undefined
        ? {}
        : { run: Math.max(before?.run ?? 0, run ?? 0) }),
    };
  }
  const fresh = found.items.filter((item) => {
    const { target } = item;
    const repo = target.repo.toLowerCase();
    const mark = seen[repo];
    if (!mark) return false;
    if (target.kind === "pr") return target.number > mark.pr;
    if (!("runId" in target) || mark.run === undefined || target.runId <= mark.run) return false;
    if (item.ended && !withEnded) return false;
    // A followed pull request already tells about its checks, and one the
    // user stopped following must not come back as its builds.
    const of = item.pr;
    if (of != null && of > mark.since) return false;
    return !followed.some(
      (known) =>
        known.target.repo.toLowerCase() === repo &&
        (known.target.kind === "pr"
          ? known.target.number === of
          : "tag" in known.target && known.target.tag === item.branch),
    );
  });
  return { fresh, seen: next };
}

/** Looks a project's repositories up and follows what is new in them. */
export async function followNew(cwd: string, withEnded: boolean): Promise<void> {
  let found: FollowCandidates;
  try {
    found = await followCandidates(cwd);
  } catch (error) {
    patch(cwd, { problem: error instanceof Error ? error.message : String(error) });
    return;
  }
  // Read again: Auto may have been turned off, or another window was faster.
  const project = autoProject(cwd);
  if (!project) return;
  const { fresh, seen } = newFrom(found, project.seen, followedItems(), withEnded);
  patch(cwd, { seen, problem: undefined });
  const added: FollowedItem[] = [];
  for (const { target, title, url, branch } of fresh) {
    // Never push out something still open that the user chose.
    if (followedItems().filter((item) => !isFinished(item)).length >= MAX_FOLLOWED) break;
    added.push(follow(target, { cwd: project.cwd, title, url, branch }));
  }
  for (const item of added) await checkFollowed(item.id, item.target);
}

/** GitHub's message is about a pull request or build this project has not seen. */
export function eventIsNew(event: WebhookEvent, project: AutoProject): boolean {
  const mark = project.seen[event.repo.toLowerCase()];
  if (!mark) return false;
  if (event.event === "pull_request") return event.numbers.some((number) => number > mark.pr);
  return event.event === "workflow_run" && (event.runId ?? 0) > (mark.run ?? Infinity);
}

export function autoEvery(project: AutoProject, live: ReadonlySet<string>): number {
  const repos = Object.keys(project.seen);
  return repos.length > 0 && repos.every((repo) => live.has(repo)) ? LIVE_EVERY_MS : PR_EVERY_MS;
}

/** Projects to look at; one removed from Hari is left alone. */
export function watchedProjects(): AutoProject[] {
  const projects = autoProjects();
  if (projects.length === 0) return projects;
  const known = [...loadRecents().map((project) => project.path), ...loadPinnedProjects()];
  return projects.filter((project) => known.some((path) => sameProjectPath(path, project.cwd)));
}
