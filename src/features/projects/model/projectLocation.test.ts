import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveProjectLocation } from "../../../platform/tauri/fs";
import { archiveProject, loadRecents, rememberProject } from "./recents";
import {
  forgetProjectLocation,
  rememberProjectLocation,
  restoreDroppedProjects,
  synchronizeProjectLocation,
} from "./projectLocation";

vi.mock("../../../platform/tauri/fs", () => ({
  resolveProjectLocation: vi.fn(),
}));

function mockLocalStorage() {
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
      clear: () => data.clear(),
      key: (index: number) => [...data.keys()][index] ?? null,
      get length() {
        return data.size;
      },
    },
  });
}

beforeEach(() => {
  mockLocalStorage();
  vi.mocked(resolveProjectLocation).mockReset();
});

describe("project location synchronization", () => {
  it("records an identity and uses it to follow a rename", async () => {
    vi.mocked(resolveProjectLocation)
      .mockResolvedValueOnce({ path: "/work/hari", identity: "unix:1:2" })
      .mockResolvedValueOnce({
        path: "/work/hari-personal",
        identity: "unix:1:2",
      });

    await rememberProjectLocation("/work/hari");
    await expect(synchronizeProjectLocation("/work/hari")).resolves.toEqual(
      {
        path: "/work/hari-personal",
        identity: "unix:1:2",
        moved: true,
      },
    );
    expect(resolveProjectLocation).toHaveBeenLastCalledWith(
      "/work/hari",
      "unix:1:2",
    );
  });

  it("cannot guess a rename before an identity has been recorded", async () => {
    vi.mocked(resolveProjectLocation).mockResolvedValueOnce(null);
    await expect(
      synchronizeProjectLocation("/work/missing"),
    ).resolves.toBeNull();
    expect(resolveProjectLocation).toHaveBeenCalledWith(
      "/work/missing",
      undefined,
    );
  });

  it("forgets the saved identity when a project is removed", async () => {
    vi.mocked(resolveProjectLocation)
      .mockResolvedValueOnce({ path: "/work/repo", identity: "unix:1:2" })
      .mockResolvedValueOnce(null);
    await rememberProjectLocation("/work/repo");
    forgetProjectLocation("/work/repo");
    await synchronizeProjectLocation("/work/repo");
    expect(resolveProjectLocation).toHaveBeenLastCalledWith(
      "/work/repo",
      undefined,
    );
  });
});

// Fork (L-597)
describe("projects the old limit dropped", () => {
  it("come back once, but not deleted or archived ones", async () => {
    for (const name of ["kept", "dropped", "deleted", "archived"]) {
      vi.mocked(resolveProjectLocation).mockResolvedValueOnce({
        path: `/work/${name}`,
        identity: `unix:1:${name}`,
      });
      await rememberProjectLocation(`/work/${name}`);
    }
    rememberProject("/work/kept");
    forgetProjectLocation("/work/deleted");
    archiveProject("/work/archived");

    expect(restoreDroppedProjects()).toBe(1);
    expect(loadRecents().map((item) => item.path)).toEqual([
      "/work/kept",
      "/work/dropped",
    ]);
    localStorage.setItem("hari.recentProjects", "[]");
    expect(restoreDroppedProjects()).toBe(0);
  });
});
