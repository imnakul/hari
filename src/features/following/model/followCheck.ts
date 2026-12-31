import { invoke } from "@tauri-apps/api/core";
import { recordCenterNotification } from "../../notifications/model/notificationCenter";
import { allowsProjectNotification } from "../../notifications/model/notificationPreferences";
import { knownNotificationProject } from "../../notifications/model/notificationProjects";
import { playCue } from "../../settings/model/sounds";
import type { GithubPrChecks } from "../../inbox/model/githubPrChecks";
import type { Session } from "../../sessions/model/session";
import { detectFollows } from "./detectFollow";
import {
  applyStatus,
  followName,
  neverStarted,
  type FollowedItem,
  type FollowStatus,
  type FollowTarget,
} from "./followItem";
import { afterWake, decideFix, gaveUp, isFixOn, type FollowWake, type WakeResult } from "./followFix";
import { autoFollow, fixFollowed, follow, followedItems, patchFollowed, unfollow } from "./followStore";

export function followStatus(target: FollowTarget, remarks = false): Promise<FollowStatus> {
  return invoke<FollowStatus>("follow_status", remarks ? { target, remarks } : { target });
}

const toFix = (id: string): FollowedItem | undefined =>
  followedItems().find((item) => item.id === id && isFixOn(item, fixFollowed.load() === "on"));

/** A build's jobs, in the shape of a pull request's checks. */
export function followBuildJobs(target: FollowTarget): Promise<GithubPrChecks> {
  return invoke<GithubPrChecks>("follow_build_jobs", { target });
}

/** What the Follow list offers for a project. */
export type FollowCandidate = {
  target: FollowTarget;
  title: string;
  url: string;
  draft?: boolean;
  /** Branch or tag. */
  branch?: string;
  /** The listed pull request a build belongs to. */
  pr?: number | null;
  /** A build that is over; only Auto looks at these. */
  ended?: boolean;
};

export type FollowCandidates = {
  repo: string;
  items: FollowCandidate[];
  /** The newest numbers of every repository; `run` is null when builds could not be listed. */
  latest: { repo: string; pr: number; run?: number | null }[];
};

export function followCandidates(cwd: string): Promise<FollowCandidates> {
  return invoke("follow_candidates", { cwd });
}

/** Tells the user, in the bell and with the project's sound, unless it is muted. */
function announce(item: FollowedItem): void {
  const alert = item.alert;
  if (!alert) return;
  recordCenterNotification({
    key: `follow:${item.id}`,
    kind: alert.tone === "bad" ? "followFailed" : "followUpdate",
    title: `${followName(item.target)} ${item.title}`.trim(),
    body: [alert.text, item.detail].filter((part, at, all) => part && all.indexOf(part) === at).join(" · "),
    cwd: item.cwd,
    ...(item.sessionId ? { sessionId: item.sessionId } : {}),
  });
  const project = knownNotificationProject(item.cwd);
  if (!project) return;
  playCue("linkedActivity", {
    projectId: project.id,
    category: "pullRequests",
    occurredAt: alert.at,
  });
}

function muted(item: FollowedItem, now: number): boolean {
  const project = knownNotificationProject(item.cwd);
  return Boolean(
    project &&
      !allowsProjectNotification(
        { projectId: project.id, category: "pullRequests", occurredAt: now },
        now,
      ),
  );
}

/**
 * Looks one item up and keeps the answer. `quiet` for the first look at an item
 * the user picked. An item removed while GitHub answered stays removed.
 */
export async function checkFollowed(
  id: string,
  target: FollowTarget,
  quiet = false,
): Promise<FollowStatus | null> {
  let status: FollowStatus;
  try {
    status = await followStatus(target, toFix(id) !== undefined);
  } catch (error) {
    const problem = error instanceof Error ? error.message : String(error);
    patchFollowed(id, (item) => ({ ...item, problem, checkedAt: Date.now() }));
    return null;
  }
  const now = Date.now();
  let news: FollowedItem | null = null;
  const next = patchFollowed(id, (item) => {
    const updated = applyStatus(item, status, now, quiet);
    if (!updated.alert || updated.alert.at !== now) return updated;
    news = updated;
    if (!muted(updated, now)) return updated;
    const silent = { ...updated };
    delete silent.alert;
    return silent;
  });
  if (next && neverStarted(next, now)) unfollow(id);
  if (news) announce(news);
  return status;
}

/** Fork (L-608): wakes the chat of a pull request that needs work, within its limits. */
export async function fixIfNeeded(
  id: string,
  status: FollowStatus,
  wake: (wake: FollowWake) => Promise<WakeResult>,
): Promise<void> {
  const item = toFix(id);
  // Switched on while GitHub answered: the next look reads the comments too.
  if (!item?.sessionId || item.target.kind !== "pr" || !status.remarks) return;
  const { repo, number } = item.target;
  const decided = decideFix(item.fix, status, Date.now());
  let { fix } = decided;
  if (decided.reasons) {
    const request: FollowWake = {
      sessionId: item.sessionId,
      repo,
      number,
      headOid: status.headOid ?? "",
      branch: status.branch ?? "",
      reasons: decided.reasons,
    };
    fix = afterWake(fix, request, await wake(request).catch((): WakeResult => "busy"));
  }
  const text = gaveUp(item, item.fix, fix);
  let told: FollowedItem | null = null;
  patchFollowed(id, (current) => {
    // The user pressed the button meanwhile; their choice stands.
    if (current.fix !== item.fix && JSON.stringify(current.fix) !== JSON.stringify(item.fix)) return current;
    if (!text) return { ...current, fix };
    const now = Date.now();
    told = { ...current, fix, alert: { text, tone: "bad", at: now } };
    return muted(current, now) ? { ...current, fix } : told;
  });
  if (told) announce(told);
}

/** Follows what the finished turn opened or pushed. */
export function followFromReply(session: Pick<Session, "id" | "cwd" | "blocks" | "inboxAsk">): number {
  if (autoFollow.load() === "off" || session.inboxAsk) return 0;
  const targets = detectFollows(session.blocks);
  for (const target of targets) follow(target, { cwd: session.cwd, sessionId: session.id });
  return targets.length;
}
