// @vitest-environment happy-dom
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { follow, patchFollowed } from "../model/followStore";
import { subscribeOpenFollowed } from "../model/openFollowed";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn(async () => undefined) }));

const values = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => void values.set(key, value),
  removeItem: (key: string) => void values.delete(key),
});
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const { FollowingSection } = await import("./FollowingSection");
const { FollowedBuildPanel } = await import("./FollowedBuildPanel");

const chat = { id: "s1", cwd: "C:/acme" };
const PR = { kind: "pr", repo: "me/inner", number: 29 } as const;
const answers: Record<string, unknown> = {};
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  values.clear();
  for (const key of Object.keys(answers)) delete answers[key];
  vi.mocked(openUrl).mockClear();
  vi.mocked(invoke).mockReset();
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command in answers) return answers[command];
    throw new Error(`Unexpected command: ${command}`);
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const show = (element: ReactElement): Promise<void> => act(async () => root.render(element));
const button = (name: string): HTMLButtonElement =>
  [...container.querySelectorAll("button")].find(
    (one) => one.getAttribute("aria-label") === name || one.textContent?.includes(name),
  )!;

it("opens a followed draft beside the chat; only the link icon leaves Hari", async () => {
  const item = follow(PR, { cwd: chat.cwd, sessionId: chat.id, title: "Notch" });
  patchFollowed(item.id, (one) => ({ ...one, draft: true, state: "passed", detail: "All checks passed" }));
  const opened = vi.fn();
  const stop = subscribeOpenFollowed(opened);
  const onLeave = vi.fn();
  await show(createElement(FollowingSection, { chat, scope: "session", onLeave }));

  expect(container.textContent).toContain("Draft · All checks passed");
  await act(async () => button("#29 Notch").click());
  expect(opened).toHaveBeenCalledWith({
    item: expect.objectContaining({ id: item.id }),
    sessionId: "s1",
  });
  expect(onLeave).toHaveBeenCalledTimes(1);
  expect(openUrl).not.toHaveBeenCalled();

  await act(async () => button("Open #29 on GitHub").click());
  expect(openUrl).toHaveBeenCalledTimes(1);
  expect(opened).toHaveBeenCalledTimes(1);
  stop();
});

it("follows a typed number from whichever repository of the project lists it", async () => {
  answers.follow_candidates = {
    repo: "me/acme",
    items: [
      { target: PR, title: "Notch", url: "https://github.com/me/inner/pull/29", draft: true },
      { target: { ...PR, repo: "me/acme", number: 3 }, title: "Notes", url: "x" },
    ],
  };
  answers.follow_status = {
    title: "Notch", url: "", state: "open", draft: true,
    passed: 0, failed: 0, running: 0, failedNames: [],
  };
  await show(createElement(FollowingSection, { chat, scope: "session", onLeave: vi.fn() }));
  await act(async () => button("Follow").click());
  await act(async () => {});
  expect(container.textContent).toContain("inner · Draft");

  const input = container.querySelector("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "#29");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  expect(invoke).toHaveBeenCalledWith("follow_status", { target: PR });
});

it("shows a followed build's jobs in the panel", async () => {
  const target = { kind: "build", repo: "me/app", tag: "v1.0.0" } as const;
  const item = follow(target, { cwd: chat.cwd, sessionId: chat.id, title: "Release" });
  answers.follow_build_jobs = {
    headOid: "abc",
    checks: [
      { name: "windows", workflow: "Release", state: "fail", url: null, startedAt: null, completedAt: null },
    ],
  };
  const onClose = vi.fn();
  await show(createElement(FollowedBuildPanel, { item, cwd: chat.cwd, visible: true, onClose }));
  await act(async () => {});

  expect(invoke).toHaveBeenCalledWith("follow_build_jobs", { target });
  expect(container.querySelector("aside")?.getAttribute("aria-label")).toBe("Followed build v1.0.0");
  expect(container.querySelector('[aria-label="Build jobs"]')?.textContent).toContain("windows");
  await act(async () => button("Close build panel").click());
  expect(onClose).toHaveBeenCalledTimes(1);

  answers.follow_build_jobs = { headOid: "", checks: [] };
  await act(async () => button("Refresh checks").click());
  await act(async () => {});
  expect(container.textContent).toContain("GitHub shows no jobs for this build yet.");
});
