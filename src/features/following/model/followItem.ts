import { sameProjectPath } from "../../projects/model/recents";
import type { FollowFix } from "./followFix";

/**
 * Fork (L-589): a pull request or build the user follows. Hari reads its state
 * from GitHub with `gh`; no AI is involved.
 */

export type FollowKind = "pr" | "build";

export type FollowState =
  /** Nothing to report yet: no checks, or the build has not appeared. */
  | "waiting"
  | "running"
  | "passed"
  | "failed"
  | "merged"
  | "closed";

/** What names an item on GitHub. */
export type FollowTarget =
  | { kind: "pr"; repo: string; number: number }
  | { kind: "build"; repo: string; tag: string }
  | { kind: "build"; repo: string; runId: number };

export type FollowAlert = {
  text: string;
  tone: "good" | "bad" | "info";
  at: number;
};

export type FollowedItem = {
  id: string;
  target: FollowTarget;
  title: string;
  url: string;
  /** The project it was followed from, and the chat, when there was one. */
  cwd: string;
  sessionId?: string;
  /** The branch or tag of a build that Auto found. */
  branch?: string;
  state: FollowState;
  /** "3 of 5 checks passed" and the like. */
  detail: string;
  /** An open pull request not yet marked ready for review. */
  draft?: boolean;
  review?: "approved" | "changes";
  addedAt: number;
  checkedAt?: number;
  /** Why the last look at GitHub failed; cleared by the next good one. */
  problem?: string;
  /** Shown as a toast until it is closed. */
  alert?: FollowAlert;
  /** Fork (L-608): waking the chat when the pull request needs work. */
  fix?: FollowFix;
};

/** Something a person or a review app wrote on a pull request. */
export type Remark = {
  author: string;
  /** When others could first see it, as GitHub writes it. */
  at: string;
  body: string;
  url: string;
  path?: string;
  line?: number;
  /** Written with the user's own account: by them, or by a chat. */
  mine: boolean;
};

/** GitHub's answer, as `follow_status` returns it. */
export type FollowStatus = {
  title: string;
  url: string;
  state: "open" | "merged" | "closed" | "missing" | "running" | "completed";
  passed: number;
  failed: number;
  running: number;
  draft?: boolean;
  review?: "approved" | "changes" | null;
  failedNames: string[];
  /** Missing while GitHub is still working it out. */
  conflict?: boolean;
  headOid?: string;
  branch?: string;
  /** Oldest first; only when asked for. */
  remarks?: Remark[];
};

/** A build nobody can find this long after its tag was pushed has no workflow. */
export const MISSING_BUILD_MS = 15 * 60_000;

const REPO = /^[\w.-]+\/[\w.-]+$/;

export function isRepo(value: string): boolean {
  return REPO.test(value);
}

export function followId(target: FollowTarget): string {
  const repo = target.repo.toLowerCase();
  if (target.kind === "pr") return `pr:${repo}#${target.number}`;
  return "tag" in target ? `build:${repo}@${target.tag}` : `build:${repo}/${target.runId}`;
}

export function followName(target: FollowTarget): string {
  if (target.kind === "pr") return `#${target.number}`;
  return "tag" in target ? target.tag : `Build ${target.runId}`;
}

export function followUrl(target: FollowTarget): string {
  const base = `https://github.com/${target.repo}`;
  if (target.kind === "pr") return `${base}/pull/${target.number}`;
  return "tag" in target
    ? `${base}/actions?query=branch%3A${encodeURIComponent(target.tag)}`
    : `${base}/actions/runs/${target.runId}`;
}

/** Nothing more will happen, so it is no longer looked up. */
export function isFinished(item: Pick<FollowedItem, "target" | "state">): boolean {
  if (item.target.kind === "pr") return item.state === "merged" || item.state === "closed";
  return item.state === "passed" || item.state === "failed";
}

/** Something is running on GitHub: checks, a build, or a build about to appear. */
export function isInProgress(item: Pick<FollowedItem, "target" | "state">): boolean {
  return item.state === "running" || (item.target.kind === "build" && item.state === "waiting");
}

/** The items a chat shows: its own and those Auto found, or all of its project's. */
export function followedFor(
  items: readonly FollowedItem[],
  chat: { id: string; cwd: string },
  scope: "session" | "project",
): FollowedItem[] {
  return items.filter((item) =>
    scope === "session" && item.sessionId
      ? item.sessionId === chat.id
      : sameProjectPath(item.cwd, chat.cwd),
  );
}

function countDetail(status: FollowStatus): string {
  const total = status.passed + status.failed + status.running;
  if (total === 0) return "";
  const noun = total === 1 ? "check" : "checks";
  if (status.failed > 0) {
    const names = status.failedNames.slice(0, 2).join(", ");
    return names ? `Failed: ${names}` : `${status.failed} of ${total} ${noun} failed`;
  }
  if (status.running > 0) return `${status.passed} of ${total} ${noun} done`;
  return total === 1 ? "Check passed" : `All ${total} checks passed`;
}

function stateOf(status: FollowStatus): FollowState {
  if (status.state === "merged" || status.state === "closed") return status.state;
  if (status.state === "missing") return "waiting";
  // One failure is worth knowing at once on a pull request; a build is judged
  // when it ends, since a failed job can be one that is allowed to fail.
  if (status.state === "running") return "running";
  if (status.failed > 0) return "failed";
  if (status.running > 0) return "running";
  return status.passed > 0 || status.state === "completed" ? "passed" : "waiting";
}

function alertFor(
  before: FollowedItem,
  state: FollowState,
  detail: string,
  review: FollowedItem["review"],
): Omit<FollowAlert, "at"> | null {
  if (state !== before.state) {
    if (state === "merged") return { text: "Merged", tone: "good" };
    if (state === "closed") return { text: "Closed without merging", tone: "info" };
    const pr = before.target.kind === "pr";
    if (state === "failed")
      return { text: pr ? "Checks failed" : "Build failed", tone: "bad" };
    if (state === "passed")
      return { text: pr ? detail || "Checks passed" : "Build finished", tone: "good" };
  }
  if (review && review !== before.review)
    return review === "approved"
      ? { text: "Approved", tone: "good" }
      : { text: "Changes requested", tone: "bad" };
  return null;
}

/**
 * The item after GitHub answered, with an alert when something worth telling
 * changed. `quiet` is for the first look at an item the user just picked: they
 * can see how it stands.
 */
export function applyStatus(
  item: FollowedItem,
  status: FollowStatus,
  now: number,
  quiet = false,
): FollowedItem {
  const state = stateOf(status);
  const detail = countDetail(status);
  const review = status.review ?? undefined;
  const news = quiet ? null : alertFor(item, state, detail, review);
  const next: FollowedItem = {
    ...item,
    title: status.title || item.title,
    url: status.url || item.url,
    state,
    detail,
    draft: status.state === "open" && status.draft === true,
    review,
    checkedAt: now,
  };
  delete next.problem;
  if (news) next.alert = { ...news, at: now };
  return next;
}

/** A pushed tag that starts no build: stop quietly instead of asking for ever. */
export function neverStarted(item: FollowedItem, now: number): boolean {
  return (
    item.target.kind === "build" && item.state === "waiting" && now - item.addedAt > MISSING_BUILD_MS
  );
}
