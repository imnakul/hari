// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveImagePreviewMode } from "../../settings/model/imagePreviewSettings";
import { AgentMarkdown } from "./AgentMarkdown";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke, convertFileSrc: (path: string) => path }));

describe("images and folders a reply names (L-586, L-587)", () => {
  let root: Root;
  let container: HTMLDivElement;
  const onOpenFile = vi.fn();
  let files: (path: string) => boolean;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    onOpenFile.mockClear();
    invoke.mockReset();
    files = (path) => path.startsWith("D:/shots/");
    invoke.mockImplementation((command: string, args: { path?: string; paths?: string[] }) => {
      if (command === "stat_files")
        return Promise.resolve(args.paths!.map((path) => ({ path, mtimeMs: files(path) ? 1 : null })));
      if (command === "inspect_paths") return Promise.resolve([{ isDir: true }]);
      if (command === "read_binary_file")
        return Promise.resolve(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).buffer);
      return Promise.resolve(undefined);
    });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    saveImagePreviewMode("hover");
    vi.unstubAllGlobals();
  });

  async function render(text: string, streaming = false): Promise<void> {
    await act(async () =>
      root.render(
        createElement(AgentMarkdown, { text, streaming, cwd: "E:/app", onOpenFile, localMedia: true }),
      ),
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
  const shown = (): (string | null)[] =>
    [...container.querySelectorAll("[data-local-media]")].map((node) => node.getAttribute("data-local-media"));
  const table = (names: string[]): string =>
    ["All in `D:\\shots`.", "", "| Shot | File |", "|---|---|", ...names.map((name) => `| x | \`${name}\` |`)].join("\n");

  it("shows table images in place, from the folder the reply names, with their names", async () => {
    saveImagePreviewMode("always");
    await render(table(["one.png", "two.png"]));
    expect(shown()).toEqual(["D:/shots/one.png", "D:/shots/two.png"]);
    expect(container.querySelector("[data-reply-image]")!.textContent).toContain("one.png");
  });

  it("redraws a reply already on screen when the setting changes", async () => {
    await render(table(["one.png"]));
    expect(shown()).toEqual([]);
    await act(async () => saveImagePreviewMode("always"));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(shown()).toEqual(["D:/shots/one.png"]);
  });

  it("shows no image while the reply streams", async () => {
    saveImagePreviewMode("always");
    await render(table(["one.png"]), true);
    expect(shown()).toEqual([]);
  });

  it("leaves a missing image as its name", async () => {
    saveImagePreviewMode("always");
    files = () => false;
    await render(table(["gone.png"]));
    expect(shown()).toEqual([]);
    expect(container.textContent).toContain("gone.png");
  });

  it("shows six, then the rest on request", async () => {
    saveImagePreviewMode("always");
    await render(table(Array.from({ length: 9 }, (_, index) => `s${index}.png`)));
    expect(shown()).toHaveLength(6);
    const more = [...container.querySelectorAll("button")].find((button) => /more images/.test(button.textContent ?? ""))!;
    expect(more.textContent).toBe("Show 3 more images");
    await act(async () => more.click());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(shown()).toHaveLength(9);
  });

  it("keeps a name inside a sentence and shows its image under the line", async () => {
    saveImagePreviewMode("always");
    await render("In `D:\\shots`, the new settings screen is saved as `one.png` and shows every option we discussed today.");
    expect(shown()).toEqual(["D:/shots/one.png"]);
    expect(container.querySelector("[data-reply-image]")).toBeNull();
  });

  it("opens the file from the named folder, and the folder itself", async () => {
    await render("In `D:\\shots`: `notes.md`");
    const [folder, file] = [...container.querySelectorAll<HTMLElement>("code")];
    await act(async () => file!.click());
    expect(onOpenFile).toHaveBeenCalledWith("D:/shots/notes.md", undefined, { exact: true });
    expect(folder!.getAttribute("role")).toBe("link");
    await act(async () => folder!.click());
    expect(invoke).toHaveBeenLastCalledWith("open_path_with_default_app", { path: "D:\\shots" });
  });
});
