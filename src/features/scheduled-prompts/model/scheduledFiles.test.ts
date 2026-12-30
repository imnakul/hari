import { beforeEach, expect, it, vi } from "vitest";

const disk = vi.hoisted(() => ({ paths: new Set<string>() }));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async (_command: string, { paths }: { paths: string[] }) =>
    paths.filter((path) => disk.paths.has(path)).map((path) => ({ path })),
  ),
}));

const { scheduledFiles } = await import("./scheduledFiles");

const file = (name: string) => ({
  id: name,
  name,
  mimeType: "application/pdf",
  kind: "file",
  size: 1,
  path: `C:/docs/${name}`,
});

beforeEach(() => {
  disk.paths = new Set(["C:/docs/plan.pdf"]);
});

it("sends nothing extra when a prompt has no files", async () => {
  expect(await scheduledFiles(undefined)).toEqual([]);
});

it("returns the files that are still there", async () => {
  expect(await scheduledFiles([file("plan.pdf")])).toEqual([file("plan.pdf")]);
});

it("names a file that is gone instead of sending without it", async () => {
  await expect(scheduledFiles([file("plan.pdf"), file("old.pdf")])).rejects.toThrow("old.pdf was moved");
});

it("refuses files it can't read back", async () => {
  await expect(scheduledFiles([{ name: "x" }])).rejects.toThrow("could not be read");
});
