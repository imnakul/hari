// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Block } from "../../sessions/model/session";
import { usageLimitBlocks } from "../../sessions/model/usageLimit";
import {
  afterWake,
  buildFixRequest,
  decideFix,
  fixLine,
  isFixOn,
  MAX_ROUNDS,
  MAX_TRIES,
  withFix,
  withFixAgain,
  type FollowFix,
  type FollowWake,
  type WakeResult,
} from "./followFix";
import type { FollowStatus, Remark } from "./followItem";
import { dueItems, LIVE_EVERY_MS } from "./followSchedule";
import { fixFollowed, follow, followedItems, patchFollowed } from "./followStore";

const values = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => void values.set(key, value),
  removeItem: (key: string) => void values.delete(key),
});

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
const { checkFollowed, fixIfNeeded } = await import("./followCheck");

const PR = { kind: "pr", repo: "Me/App", number: 7 } as const;
const MINUTE = 60_000;
const status = (over: Partial<FollowStatus> = {}): FollowStatus => ({
  title: "Add search",
  url: "",
  state: "open",
  passed: 1,
  failed: 0,
  running: 0,
  review: null,
  failedNames: [],
  conflict: false,
  headOid: "c1",
  branch: "search",
  remarks: [],
  ...over,
});
const broken = (headOid: string): FollowStatus => status({ headOid, failed: 1, failedNames: ["test"] });
const said = (minute: number, over: Partial<Remark> = {}): Remark => ({
  author: "ann",
  at: new Date(minute * MINUTE).toISOString().replace(".000", ""),
  body: "Rename this",
  url: "u",
  mine: false,
  ...over,
});
const wakeOf = (reasons: Partial<FollowWake["reasons"]>): FollowWake => ({
  sessionId: "s1",
  repo: "Me/App",
  number: 7,
  headOid: "c1",
  branch: "search",
  reasons: { checks: [], conflict: false, remarks: [], ...reasons },
});

/** One look at GitHub, with the chat answering `result`. */
function look(fix: FollowFix | undefined, now: FollowStatus, at = 0, result: WakeResult = "sent") {
  const decided = decideFix(fix, now, at);
  const { reasons } = decided;
  return {
    reasons,
    fix: reasons ? afterWake(decided.fix, { headOid: now.headOid ?? "", reasons }, result) : decided.fix,
  };
}

beforeEach(() => {
  values.clear();
  invoke.mockReset();
});

describe("when a chat is woken", () => {
  it("wakes once per commit, after the last check ended, with everything at once", () => {
    const waiting = look(undefined, { ...broken("c1"), running: 1 });
    expect(waiting.reasons).toBeNull();
    const first = look(waiting.fix, { ...broken("c1"), conflict: true });
    expect(first.reasons).toEqual({ checks: ["test"], conflict: true, remarks: [] });
    expect(first.fix.tries).toBe(1);
    expect(look(first.fix, { ...broken("c1"), conflict: true }).reasons).toBeNull();
    expect(look(first.fix, broken("c2")).reasons?.checks).toEqual(["test"]);
  });

  it("asks again at the next look when the chat was busy", () => {
    const busy = look(undefined, broken("c1"), 0, "busy");
    expect(busy.fix.tries).toBe(0);
    expect(look(busy.fix, broken("c1")).reasons).not.toBeNull();
  });

  it("waits for a usage limit only until it resets", () => {
    expect(usageLimitBlocks(undefined, 5)).toBe(false);
    expect(usageLimitBlocks({}, 5)).toBe(true);
    expect(usageLimitBlocks({ resetsAt: 9 }, 5)).toBe(true);
    expect(usageLimitBlocks({ resetsAt: 5 }, 5)).toBe(false);
    expect(usageLimitBlocks({ resetsAt: 5, resumeAtReset: true }, 5)).toBe(true);
  });

  it("skips comments from before it was switched on", () => {
    const start = look(undefined, status({ remarks: [said(1)] }));
    expect(start.reasons).toBeNull();
    const next = look(start.fix, status({ remarks: [said(1), said(2)] }));
    expect(next.reasons?.remarks).toEqual([said(2)]);
    expect(look(next.fix, status({ remarks: [said(1), said(2)] })).reasons).toBeNull();
  });

  it("does not take an unknown merge state for a conflict, and ignores ended ones", () => {
    expect(look(undefined, status({ conflict: undefined })).reasons).toBeNull();
    expect(look(undefined, { ...broken("c1"), state: "merged" }).reasons).toBeNull();
  });
});

describe("when it stops", () => {
  const spent = (): FollowFix => {
    let fix: FollowFix | undefined;
    for (let commit = 1; commit <= MAX_TRIES; commit++) fix = look(fix, broken(`c${commit}`)).fix;
    return fix!;
  };

  it("gives up after the limit, and starts over only when asked", () => {
    const over = look(spent(), broken("c9"));
    expect(over.reasons).toBeNull();
    expect(fixLine(over.fix)).toBe("Stopped after 3 tries");
    const item = { ...follow(PR, { cwd: "C:/app", sessionId: "s1", title: "x" }), fix: over.fix };
    expect(look(withFixAgain(item).fix, broken("c9")).reasons).not.toBeNull();
  });

  it("counts again from zero once a commit stayed good, not at its first passed check", () => {
    const good = status({ headOid: "c4" });
    const early = look(spent(), good, 0);
    expect(early.fix.tries).toBe(MAX_TRIES);
    const failedLater = look(early.fix, broken("c4"), 2 * MINUTE);
    expect(failedLater.fix.stopped).toBe("tries");
    const again = look(failedLater.fix, good, 3 * MINUTE);
    const settled = look(again.fix, good, 9 * MINUTE);
    expect(settled.fix).toMatchObject({ tries: 0 });
    expect(settled.fix.stopped).toBeUndefined();
  });

  it("answers a limited number of rounds of comments", () => {
    let fix = look(undefined, status()).fix;
    for (let round = 1; round <= MAX_ROUNDS; round++) fix = look(fix, status({ remarks: [said(round)] })).fix;
    const over = look(fix, status({ remarks: [said(99)] }));
    expect(over.reasons).toBeNull();
    expect(over.fix.stopped).toBe("rounds");
    expect(look(over.fix, broken("c2")).reasons?.checks).toEqual(["test"]);
  });
});

describe("the message", () => {
  const turn = (startedAt: number, durationMs?: number): Block =>
    ({ id: "u", role: "user", text: "", startedAt, durationMs }) as unknown as Block;

  it("leaves out what the chat wrote itself, but not what the user wrote later", () => {
    const blocks = [turn(10 * MINUTE, 5 * MINUTE)];
    const own = said(12, { mine: true });
    expect(buildFixRequest(wakeOf({ remarks: [own] }), blocks)).toBeNull();
    expect(buildFixRequest(wakeOf({ remarks: [said(12)] }), blocks)).not.toBeNull();
    const request = buildFixRequest(wakeOf({ remarks: [own, said(30, { mine: true })] }), blocks);
    expect(request?.text).toBe("Pull request #7: 1 new comment. Fix and push.");
  });

  it("allows pushing to the branch only, and keeps GitHub's words apart as data", () => {
    const request = buildFixRequest(wakeOf({ checks: ["test"], conflict: true, remarks: [said(1)] }), [])!;
    const [rules, evidence] = request.prompt.split("\n\nCI evidence:\n");
    expect(rules).toContain("no force push");
    expect(rules).not.toContain("Rename this");
    expect(JSON.parse(evidence)).toMatchObject({ failedChecks: ["test"], comments: [{ body: "Rename this" }] });
    expect(request.target).toMatchObject({ repo: "Me/App", number: 7, headOid: "c1" });
  });
});

describe("a followed pull request", () => {
  const add = (sessionId?: string) => follow(PR, { cwd: "C:/app", sessionId, title: "Add search" });

  it("wakes its chat only when switched on, and only if it has one", async () => {
    const item = add("s1");
    const wake = vi.fn(async (): Promise<WakeResult> => "sent");
    invoke.mockResolvedValue(broken("c1"));
    await fixIfNeeded(item.id, (await checkFollowed(item.id, PR))!, wake);
    expect(invoke).toHaveBeenLastCalledWith("follow_status", { target: PR });
    expect(wake).not.toHaveBeenCalled();

    patchFollowed(item.id, (one) => withFix(one, true));
    await fixIfNeeded(item.id, (await checkFollowed(item.id, PR))!, wake);
    expect(invoke).toHaveBeenLastCalledWith("follow_status", { target: PR, remarks: true });
    expect(wake).toHaveBeenCalledTimes(1);
    expect(followedItems()[0].fix).toMatchObject({ on: true, tries: 1, checksHead: "c1" });

    fixFollowed.save("on");
    const { sessionId: _, ...noChat } = followedItems()[0];
    expect(isFixOn({ ...noChat, fix: undefined }, true)).toBe(false);
  });

  it("tells the user when the chat can't be used", async () => {
    const item = add("s1");
    patchFollowed(item.id, (one) => withFix(one, true));
    await fixIfNeeded(item.id, broken("c1"), async () => "gone");
    expect(followedItems()[0]).toMatchObject({ fix: { stopped: "chat" }, alert: { tone: "bad" } });
  });

  it("keeps a switch the user flipped while the chat was being asked", async () => {
    const item = add("s1");
    patchFollowed(item.id, (one) => withFix(one, true));
    await fixIfNeeded(item.id, broken("c1"), async () => {
      patchFollowed(item.id, (one) => withFix(one, false));
      return "sent";
    });
    expect(followedItems()[0].fix).toEqual({ on: false, tries: 0, rounds: 0 });
  });

  it("is looked at every 2 minutes even while GitHub reports its checks", () => {
    const item = { ...withFix(add("s1"), true), checkedAt: 0 };
    const live = new Set(["me/app"]);
    expect(dueItems([item], 3 * MINUTE, live)).toHaveLength(1);
    expect(dueItems([withFix(item, false)], LIVE_EVERY_MS - MINUTE, live)).toHaveLength(0);
  });
});
