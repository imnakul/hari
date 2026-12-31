import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef } from "react";
import {
  liveRepos,
  WEBHOOK_TAURI_EVENT,
  webhooksStatus,
  type WebhookEvent,
} from "../../webhooks/model/webhooks";
import { autoEvery, eventIsNew, followNew, watchedProjects } from "../model/followAuto";
import { checkFollowed, fixIfNeeded } from "../model/followCheck";
import { isFinished, type FollowedItem } from "../model/followItem";
import { dueItems, holdLease, releaseLease, slept, TICK_MS } from "../model/followSchedule";
import { followedItems, pruneFollowed } from "../model/followStore";
import { answerWakes, wakeWhereOpen, type ChatWaker } from "../model/followWake";

/** A push sends several messages at once; one look answers them all. */
const SETTLE_MS = 2_000;

/** Whether a message from GitHub can be about this item. */
export function eventConcerns(event: WebhookEvent, item: FollowedItem): boolean {
  const { target } = item;
  if (target.repo.toLowerCase() !== event.repo.toLowerCase() || isFinished(item)) return false;
  if (target.kind === "pr")
    // Check events of a fork's pull request carry no number; look anyway.
    return event.numbers.length === 0
      ? event.event === "check_suite" || event.event === "workflow_run"
      : event.numbers.includes(target.number);
  if ("tag" in target) return event.gitRef === target.tag;
  return event.runId === target.runId;
}

/**
 * Fork (L-589): looks up followed pull requests and builds, in one Hari window
 * at a time, and what is new in projects set to Auto. Does nothing while nothing
 * is followed and no project is on Auto, and stops with the window. `waker`
 * reaches the chats of pull requests that need work (L-608).
 */
export function useFollowing(waker: ChatWaker): void {
  const latest = useRef(waker);
  latest.current = waker;
  useEffect(() => {
    const here: ChatWaker = {
      has: (sessionId) => latest.current.has(sessionId),
      wake: (wake) => latest.current.wake(wake),
    };
    const stopAnswering = answerWakes(here);
    const owner = crypto.randomUUID();
    let stopped = false;
    let busy = false;
    let lastTick = 0;
    let settle: number | undefined;
    const wanted = new Set<string>();
    /** When each Auto project was last looked at, and those GitHub reported on. */
    const looked = new Map<string, number>();
    const wantedProjects = new Set<string>();

    const run = async (all: boolean): Promise<void> => {
      if (stopped || busy) return;
      pruneFollowed();
      const projects = watchedProjects();
      if (projects.length === 0 && !followedItems().some((item) => !isFinished(item))) return;
      if (!holdLease(owner, Date.now())) return;
      busy = true;
      try {
        const live = liveRepos(await webhooksStatus().catch(() => null));
        const due = dueItems(followedItems(), Date.now(), live, all);
        const ids = new Set(due.map((item) => item.id));
        const asked = followedItems().filter((item) => wanted.has(item.id) && !ids.has(item.id));
        wanted.clear();
        // One after another: twenty requests at once would trip GitHub's limits.
        for (const item of [...due, ...asked]) {
          if (stopped) return;
          const status = await checkFollowed(item.id, item.target);
          if (stopped) return;
          if (status) await fixIfNeeded(item.id, status, (wake) => wakeWhereOpen(wake, here));
        }
        if (all) looked.clear();
        for (const project of projects) {
          if (stopped) return;
          const now = Date.now();
          const last = looked.get(project.cwd);
          const since = last === undefined ? Infinity : now - last;
          const reported = wantedProjects.delete(project.cwd);
          if (!reported && since >= 0 && since < autoEvery(project, live)) continue;
          looked.set(project.cwd, now);
          await followNew(project.cwd, last !== undefined);
        }
      } finally {
        busy = false;
        // A message that came in meanwhile may be newer than what was read.
        if (wanted.size > 0 || wantedProjects.size > 0) soon();
      }
    };

    const soon = (): void => {
      if (stopped || settle !== undefined) return;
      settle = window.setTimeout(() => {
        settle = undefined;
        void run(false);
      }, SETTLE_MS);
    };

    const tick = (): void => {
      const now = Date.now();
      // The first tick and one after sleep catch up: GitHub does not resend.
      const all = lastTick === 0 || slept(lastTick, now);
      lastTick = now;
      void run(all);
    };

    const first = window.setTimeout(tick, 5_000);
    const timer = window.setInterval(tick, TICK_MS);
    const onLeave = (): void => releaseLease(owner);
    window.addEventListener("pagehide", onLeave);
    let unlisten: (() => void) | undefined;
    void listen<WebhookEvent>(WEBHOOK_TAURI_EVENT, ({ payload }) => {
      const concerned = followedItems().filter((item) => eventConcerns(payload, item));
      for (const item of concerned) wanted.add(item.id);
      const fresh = watchedProjects().filter((project) => eventIsNew(payload, project));
      for (const project of fresh) wantedProjects.add(project.cwd);
      if (concerned.length > 0 || fresh.length > 0) soon();
    })
      .then((stop) => {
        if (stopped) stop();
        else unlisten = stop;
      })
      .catch(() => undefined);

    return () => {
      stopped = true;
      window.clearTimeout(first);
      window.clearTimeout(settle);
      window.clearInterval(timer);
      window.removeEventListener("pagehide", onLeave);
      unlisten?.();
      stopAnswering();
      releaseLease(owner);
    };
  }, []);
}
