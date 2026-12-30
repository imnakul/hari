// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AgentMarkdown } from "./AgentMarkdown";
import { MarkdownTableContext } from "./markdownBlockContext";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
  convertFileSrc: (path: string) => path,
}));
vi.mock("../../../platform/tauri/platform", async (original) => ({
  ...(await original<object>()),
  IS_WINDOWS: true,
}));

let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const text = "```powershell\nnpm test\n```\n\n```json\n{}\n```";
const runButtons = () =>
  container.querySelectorAll<HTMLButtonElement>('button[aria-label="Run in PowerShell"]');

async function render(onRunCommand?: (code: string) => void): Promise<void> {
  await act(async () =>
    root.render(
      createElement(
        MarkdownTableContext.Provider,
        { value: { onRunCommand } },
        createElement(AgentMarkdown, { text }),
      ),
    ),
  );
}

it("runs a PowerShell block from its Run button, and only that kind (L-600)", async () => {
  const run = vi.fn();
  await render(run);
  expect(runButtons()).toHaveLength(1);
  await act(async () => runButtons()[0]!.click());
  expect(run).toHaveBeenCalledExactlyOnceWith("npm test");
});

it("has no Run button where commands can't run", async () => {
  await render();
  expect(runButtons()).toHaveLength(0);
});
