// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const disk = vi.hoisted(() => ({ put: vi.fn(), remove: vi.fn() }));
const openUrl = vi.hoisted(() => vi.fn());
vi.mock("../model/records", async (original) => ({
  ...(await original<typeof import("../model/records")>()),
  listLearnRecords: () => Promise.resolve([]),
  putLearnRecords: disk.put,
  deleteLearnRecord: disk.remove,
  learnFolder: () => Promise.resolve("C:/learn"),
}));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl }));
vi.mock("../../../integrations/harness/core/learnHelper", () => ({ askLearnAgent: vi.fn() }));
vi.mock("./AgentChoice", () => ({ AgentChoice: () => null }));
vi.mock("../../../app/shell/TitleBar", () => ({ OverlayNav: () => null }));
vi.mock("../../../app/shell/WindowControls", () => ({ WindowControls: () => null }));
vi.mock("../../sessions/ui/AgentMarkdown", () => ({ AgentMarkdown: ({ text }: { text: string }) => text }));

import { INSIGHTS } from "../model/insights";
import { getLearnState, resetLearnStore } from "../model/learnStore";
import { LearnView } from "./LearnView";

let root: Root;
let host: HTMLElement;
const onClose = vi.fn();
const [first, second] = INSIGHTS;

const card = (): HTMLElement | null => host.querySelector<HTMLElement>('[data-insight][role="group"]');
const tiles = (): HTMLElement[] => [...host.querySelectorAll<HTMLElement>("button[data-insight]")];
/** The page has a Saved list of its own. */
const marks = (): HTMLElement => host.querySelector<HTMLElement>('[aria-label="Your marks"]')!;
function button(name: string, from: ParentNode = host): HTMLButtonElement {
  const found = [...from.querySelectorAll("button")].find(
    (entry) => entry.getAttribute("aria-label") === name || entry.textContent?.trim() === name,
  );
  if (!found) throw new Error(`No button "${name}"`);
  return found;
}
const click = (element: HTMLElement): Promise<void> => act(async () => element.click());

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  vi.clearAllMocks();
  disk.put.mockResolvedValue(undefined);
  disk.remove.mockResolvedValue(undefined);
  openUrl.mockResolvedValue(undefined);
  resetLearnStore();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root.render(createElement(LearnView, { onClose, onToggleSidebar: vi.fn() })));
  await click(button("Insights"));
  await click(button("All", marks()));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("Insights in Learn", () => {
  it("opens a card in the list, moves on with Next, and Escape closes only the card", async () => {
    expect(tiles()).toHaveLength(60);
    await click(tiles()[0]);
    expect(card()?.textContent).toContain(first.why);
    expect(tiles()).toHaveLength(59);
    await click(button("Next", card()!));
    expect(card()?.dataset.insight).toBe(second.id);
    await act(async () => {
      document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(card()).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("saves a card, lists it under Saved, and keeps it open when it is taken out", async () => {
    await click(tiles()[0]);
    await click(button("Save: show it more", card()!));
    expect(getLearnState().tables.setting.get(`insight:${first.id}`)?.text).toBe("saved");
    expect(card()?.textContent).toContain("Saved in Learn");
    await click(button("Saved", marks()));
    expect(tiles().map((tile) => tile.dataset.insight)).toEqual([first.id]);
    await click(tiles()[0]);
    await click(button("Save: show it more", card()!));
    expect(getLearnState().tables.setting.size).toBe(0);
    expect(card()?.dataset.insight).toBe(first.id);
    await click(button("Known", marks()));
    expect(host.textContent).toContain("Nothing here yet");
  });

  it("says when a mark couldn't be saved", async () => {
    await click(tiles()[0]);
    disk.put.mockRejectedValueOnce(new Error("Disk full"));
    await click(button("I know this: show it less", card()!));
    expect(card()?.textContent).toContain("Couldn't save");
    expect(getLearnState().tables.setting.size).toBe(0);
  });

  it("shows the ignored version and opens the source", async () => {
    await click(tiles()[0]);
    const picture = (): string => card()?.querySelector('[role="img"]')?.getAttribute("aria-label") ?? "";
    const after = picture();
    await click(button("Before", card()!));
    expect(picture()).not.toBe(after);
    await click(button(first.source!.label, card()!));
    expect(openUrl).toHaveBeenCalledWith(first.source!.url);
  });
});
