// @vitest-environment happy-dom
/** The Style panel in the composer (L-612): opening, picking, sending, closing. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { registerHarness, type HarnessAdapter } from "../../../integrations/harness/core/registry";
import { projectStyle, setStyleDraft, styleDraft } from "../../style/model/styleStore";
import { Composer } from "./Composer";

vi.mock("@tauri-apps/api/webview", () => ({
  getCurrentWebview: () => ({ onDragDropEvent: async () => () => {} }),
}));

const animate = Element.prototype.animate;
let container: HTMLDivElement;
let root: Root;
let submit: ReturnType<typeof vi.fn>;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const styleButton = (): HTMLButtonElement => container.querySelector('button[aria-haspopup="dialog"][aria-label^="Style"]')!;
const panel = (): HTMLElement | null => container.querySelector('[role="dialog"][aria-label="Style"]');
const button = (name: string): HTMLButtonElement =>
  [...container.querySelectorAll("button")].find(
    (item) => item.getAttribute("aria-label") === name || item.textContent?.trim() === name,
  )!;
const card = (name: string): HTMLButtonElement =>
  [...container.querySelectorAll<HTMLButtonElement>(".style-card > button[aria-pressed]")].find((item) =>
    [...item.querySelectorAll("span")].some((span) => span.textContent === name),
  )!;
const click = async (element: HTMLElement): Promise<void> => {
  await act(async () => element.click());
};

async function mount(initialDraft: string, harness: "claude" | "pi" = "claude"): Promise<void> {
  await act(async () =>
    root.render(
      createElement(Composer, {
        sessionId: "s1",
        focused: false,
        harness,
        model: "",
        runtimeMode: "supervised",
        cwd: "/repo",
        executionCwd: "/repo",
        initialDraft,
        onFocus: vi.fn(),
        onCwdChange: vi.fn(),
        onModelChange: vi.fn(),
        onRuntimeModeChange: vi.fn(),
        onSubmit: submit as never,
      }),
    ),
  );
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // happy-dom rejects cancelled animations outside the test.
  Element.prototype.animate = undefined as never;
  localStorage.clear();
  setStyleDraft("s1", { picks: [], versions: false });
  submit = vi.fn();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  Element.prototype.animate = animate;
  vi.unstubAllGlobals();
});

it("sends the picks at the end of the message, then clears them and closes", async () => {
  await mount("Make the pricing card");
  await click(styleButton());
  expect(panel()).not.toBeNull();
  await click(card("Soft glass"));
  expect(card("Soft glass").getAttribute("aria-pressed")).toBe("true");
  await click(button("Send"));
  await act(() => wait(20));
  const text = submit.mock.calls[0]![0] as string;
  expect(text.startsWith("Make the pricing card\n\n---\nStyle for this message\n")).toBe(true);
  expect(text).toContain("Soft glass");
  expect(styleDraft("s1").picks).toEqual([]);
  expect(panel()).toBeNull();
});

it("keeps the picks when the message is refused", async () => {
  submit.mockReturnValue(false);
  setStyleDraft("s1", { picks: [{ id: "l-glass", value: "use" }], versions: true });
  await mount("Make the pricing card");
  await click(button("Send"));
  await act(() => wait(20));
  expect(submit).toHaveBeenCalledOnce();
  expect(styleDraft("s1").versions).toBe(true);
  expect(container.querySelector("textarea")!.value).toBe("Make the pricing card");
});

it("sends picks on their own", async () => {
  setStyleDraft("s1", { picks: [], versions: true });
  await mount("");
  await click(button("Send"));
  await act(() => wait(20));
  expect(submit.mock.calls[0]![0]).toMatch(/^Use this style\.\n\n---\n/);
});

it("leaves a native command as typed and keeps the picks for the next message", async () => {
  setStyleDraft("s1", { picks: [], versions: true });
  registerHarness({ id: "pi", label: "Pi", commands: { rawSlashCommands: true } } as unknown as HarnessAdapter);
  await mount("/goal ship it", "pi");
  await click(button("Send"));
  await act(() => wait(20));
  expect(submit.mock.calls[0]![0]).toBe("/goal ship it");
  expect(styleDraft("s1").versions).toBe(true);
});

it("saves picks for the project and moves to that set", async () => {
  await mount("");
  await click(styleButton());
  await click(card("Soft glass"));
  await click(button("Save for project"));
  expect(projectStyle("/repo").length).toBeGreaterThan(0);
  expect(styleDraft("s1").picks).toEqual([]);
  expect(panel()!.textContent).toContain("Saved. Each chat in this project gets it once.");
  // Picking it again takes it out of the project's style.
  await click(card("Soft glass"));
  expect(projectStyle("/repo")).toEqual([]);
});

it("closes on Esc, Done and a press outside, back to its button", async () => {
  await mount("");
  const closers: (() => void)[] = [
    () => panel()!.querySelector("input")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
    () => button("Done").click(),
    () => document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })),
  ];
  for (const close of closers) {
    await click(styleButton());
    expect(panel()).not.toBeNull();
    await act(async () => {
      close();
      await wait(170);
    });
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(styleButton());
  }
});
