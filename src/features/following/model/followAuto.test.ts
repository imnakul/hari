// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from "vitest";
import type { WebhookEvent } from "../../webhooks/model/webhooks";
import type { FollowCandidate, FollowCandidates } from "./followCheck";

const values = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => void values.set(key, value),
  removeItem: (key: string) => void values.delete(key),
});
const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
const { autoEvery, autoProjects, eventIsNew, followNew, setAutoProject } = await import("./followAuto");
const { follow, followedItems, MAX_FOLLOWED, unfollow } = await import("./followStore");
const { followedFor } = await import("./followItem");
const { LIVE_EVERY_MS, PR_EVERY_MS } = await import("./followSchedule");

const CWD = "C:/app";
const pr = (number: number): FollowCandidate => ({
  target: { kind: "pr", repo: "Me/App", number },
  title: `PR ${number}`,
  url: "",
});
const run = (runId: number, over: Partial<FollowCandidate> = {}): FollowCandidate => ({
  target: { kind: "build", repo: "Me/App", runId },
  title: `Build ${runId}`,
  url: "",
  branch: "main",
  ...over,
});
let listed: FollowCandidates;
const list = (newestPr: number, newestRun: number | null, ...items: FollowCandidate[]): void => {
  listed = { repo: "Me/App", items, latest: [{ repo: "Me/App", pr: newestPr, run: newestRun }] };
};
const titles = (): string[] => followedItems().map((item) => item.title).sort();

beforeEach(async () => {
  values.clear();
  invoke.mockReset();
  invoke.mockImplementation(async (command: string) => {
    if (command.includes("candidates")) return listed;
    throw "offline";
  });
  list(5, 100, pr(5), run(100));
  setAutoProject(CWD, true);
  await vi.waitFor(() => expect(autoProjects()[0]?.seen["me/app"]?.pr).toBe(5));
});

it("leaves what was already there, and follows each new one once", async () => {
  expect(followedItems()).toEqual([]);
  list(6, 101, pr(6), pr(5), run(101), run(100));
  await followNew(CWD, true);
  expect(titles()).toEqual(["Build 101", "PR 6"]);
  // Removed by the user: it does not come back.
  for (const item of followedItems()) unfollow(item.id);
  await followNew(CWD, true);
  expect(followedItems()).toEqual([]);
});

it("skips builds that a pull request or a followed tag already covers", async () => {
  follow({ kind: "build", repo: "me/app", tag: "v2" }, { cwd: CWD });
  follow({ kind: "pr", repo: "Me/App", number: 5 }, { cwd: CWD });
  list(6, 104, pr(6), run(101, { pr: 6 }), run(102, { pr: 5 }), run(103, { branch: "v2" }), run(104));
  await followNew(CWD, true);
  expect(followedItems().map((item) => item.target)).toHaveLength(4);
  expect(titles().filter((title) => title.startsWith("Build 10"))).toEqual(["Build 104"]);
});

it("follows a build that already ended only when it was looking all along", async () => {
  list(5, 101, run(101, { ended: true }));
  await followNew(CWD, false);
  expect(followedItems()).toEqual([]);
  list(5, 102, run(102, { ended: true }));
  await followNew(CWD, true);
  expect(titles()).toEqual(["Build 102"]);
});

it("takes builds as seen the first time they can be listed", async () => {
  values.clear();
  list(5, null);
  setAutoProject(CWD, true);
  await vi.waitFor(() => expect(autoProjects()[0]?.seen["me/app"]).toEqual({ since: 5, pr: 5 }));
  list(5, 100, run(100));
  await followNew(CWD, true);
  expect(followedItems()).toEqual([]);
  expect(autoProjects()[0]?.seen["me/app"]?.run).toBe(100);
});

it("never pushes out open items when the list is full", async () => {
  for (let number = 1000; number < 1000 + MAX_FOLLOWED; number++)
    follow({ kind: "pr", repo: "Other/App", number }, { cwd: CWD });
  const before = titles();
  list(6, 100, pr(6));
  await followNew(CWD, true);
  expect(titles()).toEqual(before);
});

it("does nothing once turned off, and says why a look failed", async () => {
  invoke.mockRejectedValue("gh is not signed in");
  await followNew(CWD, true);
  expect(autoProjects()[0]?.problem).toBe("gh is not signed in");
  setAutoProject(CWD, false);
  invoke.mockResolvedValue({ ...listed, items: [pr(9)] });
  await followNew(CWD, true);
  expect(followedItems()).toEqual([]);
  expect(autoProjects()).toEqual([]);
});

it("shows its items in every chat of the project until a chat claims one", () => {
  const target = { kind: "pr", repo: "Me/App", number: 6 } as const;
  follow(target, { cwd: CWD });
  const shown = (id: string, cwd = CWD): number =>
    followedFor(followedItems(), { id, cwd }, "session").length;
  expect([shown("s1"), shown("s2"), shown("s1", "C:/other")]).toEqual([1, 1, 0]);
  follow(target, { cwd: CWD, sessionId: "s1" });
  expect([shown("s1"), shown("s2")]).toEqual([1, 0]);
});

it("replaces the builds of a tag when the tag itself is followed", () => {
  follow({ kind: "build", repo: "Me/App", runId: 7 }, { cwd: CWD, title: "one", branch: "v3" });
  follow({ kind: "build", repo: "Me/App", runId: 8 }, { cwd: CWD, title: "two", branch: "main" });
  follow({ kind: "build", repo: "Me/App", tag: "v3" }, { cwd: CWD, title: "tag" });
  expect(titles()).toEqual(["tag", "two"]);
});

it("looks at once when GitHub reports something new, and rarely otherwise", () => {
  const project = autoProjects()[0]!;
  const event = (over: Partial<WebhookEvent>): WebhookEvent =>
    ({ repo: "Me/App", event: "pull_request", numbers: [], gitRef: null, runId: null, ...over }) as WebhookEvent;
  expect(eventIsNew(event({ numbers: [6] }), project)).toBe(true);
  expect(eventIsNew(event({ numbers: [5] }), project)).toBe(false);
  expect(eventIsNew(event({ event: "workflow_run", runId: 101 }), project)).toBe(true);
  expect(eventIsNew(event({ event: "workflow_run", runId: 100 }), project)).toBe(false);
  expect(eventIsNew(event({ repo: "Me/Other", numbers: [6] }), project)).toBe(false);
  expect(autoEvery(project, new Set())).toBe(PR_EVERY_MS);
  expect(autoEvery(project, new Set(["me/app"]))).toBe(LIVE_EVERY_MS);
});
