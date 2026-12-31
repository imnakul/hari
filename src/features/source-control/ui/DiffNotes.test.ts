// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../files/editor/syntaxTokens", () => ({
  highlightDiffFile: vi.fn(() => Promise.resolve(null)),
}));

import { ADD_TO_CHAT_EVENT, type AddToChatRequest } from "../../sessions/model/quoteDraft";
import { addDiffNote, diffNotes, removeDiffNote } from "../model/diffNotes";
import { buildUnifiedFile } from "../model/unifiedDiff";
import { UnifiedDiffView } from "./UnifiedDiffView";

let container: HTMLDivElement;
let root: Root;
const sent: string[] = [];
const onAdd = (event: Event): void => void sent.push((event as CustomEvent<AddToChatRequest>).detail.text);

const model = (path: string) => {
  const diff = buildUnifiedFile("alpha\nbeta\n", "alpha\nBETA\n");
  return { id: path, path, label: path, additions: diff.additions, deletions: diff.deletions, blocks: diff.blocks };
};
const show = (notesScope: string): Promise<void> =>
  act(async () => root.render(createElement(UnifiedDiffView, { notesScope, files: [model("a.ts"), model("b.ts")] })));
const buttons = (text: string): HTMLButtonElement[] =>
  [...document.querySelectorAll("button")].filter(
    (one) => one.getAttribute("aria-label") === text || one.textContent?.trim() === text,
  );
const click = (one: HTMLButtonElement): Promise<void> => act(async () => one.click());

async function note(line: HTMLButtonElement, text: string): Promise<void> {
  await click(line);
  const input = document.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(buttons("Add note")[0]);
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  window.addEventListener(ADD_TO_CHAT_EVENT, onAdd);
  sent.length = 0;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  window.removeEventListener(ADD_TO_CHAT_EVENT, onAdd);
  for (const scope of ["C:/app", "C:/other"]) for (const { id } of diffNotes(scope)) removeDiffNote(scope, id);
  vi.unstubAllGlobals();
});

it("collects notes across files, marks their lines, and adds them to the chat once", async () => {
  await show("C:/app");
  const line = buttons("Comment on line 2");
  await note(line[line.length - 1], "Second file");
  await note(buttons("Comment on line 2")[0], "First file");
  expect(sent).toEqual([]);
  expect(buttons("Comment on line 2 (has a note)")).toHaveLength(2);

  await click(buttons("2 notes")[0]);
  await click(buttons("Add 2 notes to chat")[0]);
  expect(sent).toHaveLength(1);
  expect(sent[0].indexOf("First file")).toBeLessThan(sent[0].indexOf("Second file"));
  expect(sent[0].match(/Diff comment on/g)).toHaveLength(2);
  expect(diffNotes("C:/app")).toEqual([]);
  expect(buttons("Comment on line 2 (has a note)")).toHaveLength(0);
});

it("keeps projects apart and lets one note be removed", async () => {
  const line = { kind: "add", text: "BETA", oldNumber: null, newNumber: 2 } as never;
  addDiffNote("C:\\app\\", { path: "a.ts", line }, "Mine");
  addDiffNote("C:/app", { path: "a.ts", line }, "  ");
  await show("C:/other");
  expect(buttons("1 note")).toHaveLength(0);
  await show("C:/app");
  await click(buttons("1 note")[0]);
  await click(buttons("Remove note on a.ts:2")[0]);
  expect(diffNotes("C:/app")).toEqual([]);
  expect(buttons("1 note")).toHaveLength(0);
});
