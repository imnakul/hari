// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Block } from "../../sessions/model/session";
import { eventConcerns } from "../hooks/useFollowing";
import { shipsFromInput } from "../../../integrations/harness/core/preview";
import { detectFollows, parseFollowInput } from "./detectFollow";
import {
  applyStatus,
  followId,
  MISSING_BUILD_MS,
  neverStarted,
  type FollowedItem,
  type FollowStatus,
} from "./followItem";
import { dueItems, holdLease, LIVE_EVERY_MS, releaseLease } from "./followSchedule";
import {
  dismissFollowAlert,
  follow,
  followedItems,
  KEEP_FINISHED_MS,
  MAX_FOLLOWED,
  patchFollowed,
  pruneFollowed,
  unfollow,
} from "./followStore";

const values = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => void values.set(key, value),
  removeItem: (key: string) => void values.delete(key),
});

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
const { checkFollowed } = await import("./followCheck");
const { centerNotificationsSnapshot } = await import("../../notifications/model/notificationCenter");

const PR = { kind: "pr", repo: "Me/App", number: 7 } as const;
const BUILD = { kind: "build", repo: "Me/App", tag: "v1.0.0" } as const;
const MINUTE = 60_000;

const item = (over: Partial<FollowedItem> = {}): FollowedItem => ({
  id: followId(PR),
  target: PR,
  title: "Add search",
  url: "https://github.com/Me/App/pull/7",
  cwd: "C:/app",
  state: "running",
  detail: "",
  addedAt: 0,
  ...over,
});
const status = (over: Partial<FollowStatus> = {}): FollowStatus => ({
  title: "Add search",
  url: "",
  state: "open",
  passed: 0,
  failed: 0,
  running: 0,
  review: null,
  failedNames: [],
  ...over,
});
const ran = (title: string, detail: string, state = "completed"): Block =>
  ({ id: title, role: "tool", text: "", tool: { kind: "execute", title, detail, status: state } }) as unknown as Block;

beforeEach(() => {
  values.clear();
  invoke.mockReset();
});

describe("what a chat's commands start", () => {
  const pushed = "To https://github.com/Me/App.git\n * [new tag]         v1.0.0 -> v1.0.0\n";

  it("finds an opened pull request and a pushed tag of the last turn", () => {
    const blocks = [
      ran("gh pr create --fill", "https://github.com/Me/App/pull/1"),
      { id: "u", role: "user", text: "go" } as Block,
      ran("gh pr create --fill", "Creating\nhttps://github.com/Me/App/pull/7\n"),
      ran("git push origin HEAD v1.0.0", pushed),
    ];
    expect(detectFollows(blocks)).toEqual([PR, BUILD]);
  });

  it("finds what a later line of a longer command opened or pushed", () => {
    const longer = (command: string, detail: string): Block => {
      const block = ran("cd /c/app", detail);
      return { ...block, tool: { ...block.tool, ...shipsFromInput({ command }) } };
    };
    const body = "Fixes https://github.com/Me/App/pull/3\nhttps://github.com/Me/App/pull/7\n";
    expect(
      detectFollows([
        longer("cd /c/app\ngh pr create --draft --body \"$(cat <<'EOF'\nNotes\nEOF\n)\"", body),
        longer("cd /c/app\ngit tag v1.0.0 && git push origin v1.0.0", pushed),
        longer("cd /c/app\ngh pr view 9 --json url", "https://github.com/Me/App/pull/9"),
      ]),
    ).toEqual([PR, BUILD]);
    expect(shipsFromInput({ command: "echo 'run gh pr create later'" })).toEqual({});
    expect(shipsFromInput({ command: "URL=$(gh pr create -f)" })).toEqual({ ships: "pr" });
    expect(shipsFromInput({ path: "a.ts" })).toEqual({});
  });

  it("ignores failed commands, plain pushes and text that only mentions them", () => {
    expect(
      detectFollows([
        ran("git push origin v1.0.0", pushed, "failed"),
        ran("git push", "To github.com:Me/App.git\n   a1..b2  main -> main"),
        ran("cat notes.md", "https://github.com/Me/App/pull/9"),
      ]),
    ).toEqual([]);
  });

  it("reads links, numbers and tags the user types", () => {
    expect(parseFollowInput("https://github.com/Me/App/pull/7/files", null)).toEqual(PR);
    expect(parseFollowInput("https://github.com/Me/App/actions/runs/55/job/1", null)).toEqual({
      kind: "build",
      repo: "Me/App",
      runId: 55,
    });
    expect(parseFollowInput(" #7 ", "Me/App")).toEqual(PR);
    expect(parseFollowInput("v1.0.0", "Me/App")).toEqual(BUILD);
    expect(parseFollowInput("7", null)).toBeNull();
    expect(parseFollowInput("https://example.com/v1.0", "Me/App")).toBeNull();
    expect(parseFollowInput("my branch", "Me/App")).toBeNull();
  });
});

describe("what GitHub's answer means", () => {
  it("tells once when checks end, and names what failed", () => {
    const failed = applyStatus(item(), status({ passed: 2, failed: 1, failedNames: ["lint"] }), 5);
    expect(failed).toMatchObject({
      state: "failed",
      detail: "Failed: lint",
      alert: { text: "Checks failed", tone: "bad", at: 5 },
    });
    delete failed.alert;
    expect(applyStatus(failed, status({ passed: 2, failed: 1 }), 6).alert).toBeUndefined();
    expect(applyStatus(item(), status({ passed: 3 }), 5).alert?.text).toBe("All 3 checks passed");
  });

  it("tells about merges and reviews, and stays quiet on the first look", () => {
    expect(applyStatus(item(), status({ state: "merged" }), 5).alert?.text).toBe("Merged");
    expect(applyStatus(item(), status({ running: 1, review: "changes" }), 5).alert?.tone).toBe("bad");
    expect(applyStatus(item(), status({ passed: 3 }), 5, true).alert).toBeUndefined();
  });

  it("clears an earlier problem", () => {
    expect(applyStatus(item({ problem: "offline" }), status(), 5).problem).toBeUndefined();
  });

  it("gives up on a tag that starts no build", () => {
    const build = item({ target: BUILD, state: "waiting" });
    expect(neverStarted(build, MISSING_BUILD_MS)).toBe(false);
    expect(neverStarted(build, MISSING_BUILD_MS + 1)).toBe(true);
    expect(neverStarted(item({ state: "waiting" }), MISSING_BUILD_MS + 1)).toBe(false);
  });
});

describe("the followed list", () => {
  it("keeps one entry per item, and a removed one stays removed", () => {
    const first = follow(PR, { cwd: "C:/app" });
    follow({ ...PR, repo: "me/app" }, { cwd: "C:/app" });
    expect(followedItems()).toHaveLength(1);
    unfollow(first.id);
    expect(patchFollowed(first.id, (now) => now)).toBeNull();
    expect(followedItems()).toEqual([]);
  });

  it("drops finished items before open ones when full", () => {
    follow({ ...PR, number: 1 }, { cwd: "C:/app" }, 1);
    const done = follow({ ...PR, number: 2 }, { cwd: "C:/app" }, 2);
    patchFollowed(done.id, (now) => ({ ...now, state: "merged" }));
    for (let number = 3; number <= MAX_FOLLOWED + 1; number += 1)
      follow({ ...PR, number }, { cwd: "C:/app" }, number);
    expect(followedItems()).toHaveLength(MAX_FOLLOWED);
    expect(followedItems().some((entry) => entry.id === done.id)).toBe(false);
  });

  it("removes old results, but not one whose alert is still open", () => {
    const { id } = follow(PR, { cwd: "C:/app" }, 0);
    patchFollowed(id, (now) => applyStatus(now, status({ state: "merged" }), 0));
    pruneFollowed(KEEP_FINISHED_MS + 1);
    expect(followedItems()).toHaveLength(1);
    dismissFollowAlert(id);
    pruneFollowed(KEEP_FINISHED_MS + 1);
    expect(followedItems()).toEqual([]);
  });

  it("starts empty from damaged storage", () => {
    values.set("hari.following.v1", '[{"id":"x"},');
    expect(followedItems()).toEqual([]);
    values.set("hari.following.v1", '[{"id":"x"}, 4]');
    expect(followedItems()).toEqual([]);
  });
});

describe("when to look", () => {
  const none = new Set<string>();

  it("looks at pull requests every 2 minutes and builds every 5", () => {
    const pr = item({ checkedAt: 0 });
    const build = item({ target: BUILD, checkedAt: 0 });
    expect(dueItems([pr, build], 2 * MINUTE, none)).toEqual([pr]);
    expect(dueItems([pr, build], 5 * MINUTE, none)).toEqual([pr, build]);
  });

  it("looks rarely while GitHub tells us, and never at finished items", () => {
    const pr = item({ checkedAt: 0 });
    const live = new Set(["me/app"]);
    expect(dueItems([pr], 5 * MINUTE, live)).toEqual([]);
    expect(dueItems([pr], LIVE_EVERY_MS, live)).toEqual([pr]);
    expect(dueItems([item({ state: "merged" })], 99 * MINUTE, none, true)).toEqual([]);
  });

  it("catches up on everything open after a start", () => {
    const pr = item({ checkedAt: 0 });
    expect(dueItems([pr], 1, none, true)).toEqual([pr]);
  });

  it("lets one window look at a time", () => {
    expect(holdLease("a", 0)).toBe(true);
    expect(holdLease("b", 1)).toBe(false);
    expect(holdLease("a", 1)).toBe(true);
    releaseLease("a");
    expect(holdLease("b", 2)).toBe(true);
    // A window that crashed gives its turn up by time.
    expect(holdLease("c", 10 * MINUTE)).toBe(true);
  });
});

describe("a message from GitHub", () => {
  const event = { repo: "me/app", event: "pull_request", numbers: [7] };

  it("concerns only the item it names", () => {
    expect(eventConcerns(event, item())).toBe(true);
    expect(eventConcerns({ ...event, numbers: [8] }, item())).toBe(false);
    expect(eventConcerns({ ...event, repo: "me/other" }, item())).toBe(false);
    expect(eventConcerns(event, item({ state: "merged" }))).toBe(false);
    const build = item({ target: BUILD });
    expect(eventConcerns({ ...event, numbers: [], gitRef: "v1.0.0" }, build)).toBe(true);
    expect(eventConcerns({ ...event, numbers: [], gitRef: "main" }, build)).toBe(false);
  });
});

describe("looking one item up", () => {
  it("keeps the last state when GitHub cannot be reached", async () => {
    const { id } = follow(PR, { cwd: "C:/app" });
    invoke.mockRejectedValue("offline");
    await checkFollowed(id, PR);
    expect(followedItems()[0]).toMatchObject({ state: "waiting", problem: "offline" });
  });

  it("does not bring back an item removed while GitHub answered", async () => {
    const { id } = follow(PR, { cwd: "C:/app" });
    let answer: (value: FollowStatus) => void = () => undefined;
    invoke.mockReturnValue(new Promise<FollowStatus>((resolve) => (answer = resolve)));
    const looking = checkFollowed(id, PR);
    unfollow(id);
    answer(status({ state: "merged" }));
    await looking;
    expect(followedItems()).toEqual([]);
  });

  it("puts news in the Notification center with the chat it came from", async () => {
    const { id } = follow(PR, { cwd: "C:/app", sessionId: "s1" });
    invoke.mockResolvedValue(status({ failed: 1, failedNames: ["build"] }));
    await checkFollowed(id, PR);
    expect(centerNotificationsSnapshot()[0]).toMatchObject({ kind: "followFailed", sessionId: "s1" });
  });
});
