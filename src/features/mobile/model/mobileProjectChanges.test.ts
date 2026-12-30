import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { gitDiffFiles, gitFileDiff } from "../../../platform/tauri/fs";
import { loadRecents } from "../../projects/model/recents";
import { mobileProjectChanges, mobileProjectId } from "./mobileWorkspace";

vi.mock("../../../platform/tauri/fs", async (original) => ({
  ...(await original<object>()),
  gitDiffFiles: vi.fn(),
  gitFileDiff: vi.fn(),
}));
vi.mock("../../projects/model/recents", async (original) => ({
  ...(await original<object>()),
  loadRecents: vi.fn(),
  loadPinnedProjects: () => [],
}));

const project = "E:/work/app";
const file = (relative: string) => ({
  relative,
  status: "modified",
  additions: 1,
  deletions: 0,
  staged: false,
  unstaged: true,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(loadRecents).mockReturnValue([{ path: project }] as never);
  vi.mocked(gitDiffFiles).mockResolvedValue({
    branch: "main",
    files: [file("a.txt"), file("slow.txt"), file("c.txt")],
  } as never);
});
afterEach(() => vi.useRealTimers());

it("sends what it read in time, and lists the rest without lines (L-604)", async () => {
  vi.mocked(gitFileDiff).mockImplementation(async (_root, relative) =>
    relative === "slow.txt"
      ? new Promise<never>(() => undefined)
      : ({ original: "", current: "one\n", binary: false, tooLarge: false } as never),
  );
  const changes = mobileProjectChanges(mobileProjectId(project));
  await vi.advanceTimersByTimeAsync(12_000);
  const { files } = await changes;
  expect(files.map((entry) => [entry.relative, entry.lines.length > 0])).toEqual([
    ["a.txt", true],
    ["slow.txt", false],
    ["c.txt", false],
  ]);
});

it("says so when even the list takes too long", async () => {
  vi.mocked(gitDiffFiles).mockReturnValue(new Promise<never>(() => undefined));
  const changes = expect(
    mobileProjectChanges(mobileProjectId(project)),
  ).rejects.toThrow("Git is taking too long");
  await vi.advanceTimersByTimeAsync(12_000);
  await changes;
});
