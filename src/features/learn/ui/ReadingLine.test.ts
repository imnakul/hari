// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const disk = vi.hoisted(() => ({ put: vi.fn(), remove: vi.fn() }));
const center = vi.hoisted(() => ({ list: [] as unknown[], listeners: new Set<() => void>() }));
vi.mock("../model/records", async (original) => ({
  ...(await original<typeof import("../model/records")>()),
  listLearnRecords: () => Promise.resolve([]),
  putLearnRecords: disk.put,
  deleteLearnRecord: disk.remove,
  learnFolder: () => Promise.resolve("C:/learn"),
}));
vi.mock("../model/learnSync", () => ({ startLearnSync: vi.fn() }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));
vi.mock("../../notifications/model/notificationCenter", () => ({
  OPEN_NOTIFICATION_SESSION_EVENT: "open-session",
  centerNotificationsSnapshot: () => center.list,
  subscribeCenterNotifications: (listener: () => void) => {
    center.listeners.add(listener);
    return () => center.listeners.delete(listener);
  },
}));

// happy-dom reports a cancelled animation as an error, which browsers do not.
Element.prototype.animate = undefined as unknown as typeof Element.prototype.animate;

import { INSIGHTS, type Insight } from "../model/insights";
import { getLearnState, resetLearnStore } from "../model/learnStore";
import { ReadingLine } from "./ReadingLine";

let root: Root;
let host: HTMLElement;
const onUse = vi.fn();
let props: Parameters<typeof ReadingLine>[0];

const render = (change: Partial<typeof props> = {}): Promise<void> => {
  props = { ...props, ...change };
  return act(async () => root.render(createElement(ReadingLine, props)));
};
const pass = (ms: number): Promise<void> => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const line = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-reading-line]");
const card = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-insight-card]");
const shown = (): Insight | undefined => INSIGHTS.find((insight) => line()?.textContent?.includes(insight.line));
const opener = (): HTMLButtonElement => host.querySelector<HTMLButtonElement>('button[aria-expanded="false"]')!;
function button(name: string, from: ParentNode | null = line()): HTMLButtonElement {
  const found = [...(from?.querySelectorAll("button") ?? [])].find(
    (entry) => entry.getAttribute("aria-label") === name || entry.textContent?.trim() === name,
  );
  if (!found) throw new Error(`No button "${name}"`);
  return found;
}
const click = (element: HTMLElement): Promise<void> => act(async () => element.click());
const notify = (change: object = {}): Promise<void> =>
  act(async () => {
    center.list = [
      { id: "n1", kind: "finished", at: Date.now(), title: "Invoice page", sessionId: "other", read: false, ...change },
      ...center.list,
    ];
    for (const listener of center.listeners) listener();
  });

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
  vi.clearAllMocks();
  disk.put.mockResolvedValue(undefined);
  disk.remove.mockResolvedValue(undefined);
  center.list = [];
  resetLearnStore();
  host = document.body.appendChild(document.createElement("div"));
  host.setAttribute("data-chat-column", "");
  root = createRoot(host);
  props = { busy: true, blocked: false, sessionId: "here", onUse };
  await render();
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("Reading line", () => {
  it("shows a thought soon, a new one every 11 seconds, and leaves with the agent", async () => {
    expect(shown()).toBeUndefined();
    await pass(500);
    const first = shown();
    expect(first).toBeDefined();
    expect(host.dataset.readingLine).toBe("on");
    await pass(10_900);
    expect(shown()).toBe(first);
    await pass(400);
    expect(shown()).toBeDefined();
    expect(shown()).not.toBe(first);
    await render({ busy: false });
    expect(line()?.inert).toBe(true);
    await pass(250);
    expect(line()).toBeNull();
    expect(host.dataset.readingLine).toBeUndefined();
  });

  it("stands aside while something else needs the place, then keeps its thought", async () => {
    await pass(500);
    const first = shown();
    await render({ blocked: true });
    expect(line()?.inert).toBe(true);
    await pass(60_000);
    await render({ blocked: false });
    expect(line()?.inert).toBe(false);
    expect(shown()).toBe(first);
  });

  it("Tick marks it known and moves on; Save keeps it on the line; Next moves on at once", async () => {
    await pass(500);
    await pass(400);
    const first = shown()!;
    await click(button("I know this: show it less"));
    expect(getLearnState().tables.setting.get(`insight:${first.id}`)?.text).toBe("known");
    expect(line()?.textContent).toContain("Shown less often");
    await pass(900);
    await pass(220);
    const second = shown()!;
    expect(second).not.toBe(first);
    await pass(400);
    await click(button("Save: show it more"));
    expect(getLearnState().tables.setting.get(`insight:${second.id}`)?.text).toBe("saved");
    expect(shown()).toBe(second);
    await click(button("Next"));
    await pass(220);
    expect(shown()).not.toBe(second);
    // A click right after the change was meant for the thought before it.
    await click(button("I know this: show it less"));
    expect(getLearnState().tables.setting.size).toBe(2);
  });

  it("opens in place, stays open past the turn, and Escape closes only the card", async () => {
    await pass(500);
    const first = shown()!;
    await click(opener());
    expect(card()?.textContent).toContain(first.why);
    expect(host.dataset.readingLine).toBe("open");
    await render({ busy: false, blocked: true });
    await pass(30_000);
    expect(shown()).toBe(first);
    await click(button("Next", card()));
    await pass(160);
    const second = shown()!;
    expect(second).not.toBe(first);
    expect(card()?.textContent).toContain(second.why);
    const stopped = vi.fn();
    window.addEventListener("keydown", stopped);
    await act(async () => {
      document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    window.removeEventListener("keydown", stopped);
    expect(stopped).not.toHaveBeenCalled();
    await pass(310);
    expect(card()).toBeNull();
    await pass(250);
    expect(line()).toBeNull();
  });

  it("gives focus back to the line, and puts the rule in the message", async () => {
    await pass(500);
    await click(opener());
    await click(card()!.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')!);
    await pass(310);
    expect(document.activeElement).toBe(opener());
    const first = shown()!;
    await click(opener());
    await click(button("Use in this message", card()));
    expect(onUse).toHaveBeenCalledWith(`${first.name}: ${first.line}`);
    await pass(310);
    expect(document.activeElement).not.toBe(opener());
  });

  it("tells when another chat finishes, once, and opens it", async () => {
    await pass(500);
    await notify({ id: "own", sessionId: "here" });
    await notify({ id: "seen", seenOnDesktop: true });
    await notify({ id: "ask", kind: "waiting" });
    await pass(1_000);
    expect(line()?.textContent).not.toContain("finished");
    await notify();
    await pass(500 + 220);
    expect(line()?.textContent).toContain("Invoice page finished");
    const opened = vi.fn();
    window.addEventListener("open-session", opened);
    await click(button("Open chat"));
    window.removeEventListener("open-session", opened);
    expect((opened.mock.calls[0][0] as CustomEvent).detail).toBe("other");
    await pass(220);
    expect(shown()).toBeDefined();
    await pass(12_000);
    expect(line()?.textContent).not.toContain("finished");
  });

  it("keeps a finished chat until the open card is closed", async () => {
    await pass(500);
    await click(opener());
    await notify();
    await pass(20_000);
    expect(line()?.textContent).not.toContain("Invoice page");
    await click(card()!.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')!);
    for (const ms of [310, 500, 220]) await pass(ms);
    expect(line()?.textContent).toContain("Invoice page finished");
  });
});
