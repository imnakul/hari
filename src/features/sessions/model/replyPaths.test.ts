import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  knownReplyFile,
  localFolderPath,
  locateReplyFile,
  openReplyFolder,
  replyFileCandidates,
  replyFolders,
} from "./replyPaths";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke, convertFileSrc: (path: string) => path }));

const CWD = "E:/work/app";

describe("reply folders (L-586)", () => {
  it("knows a folder path from a file, a route and a command", () => {
    expect(localFolderPath("C:\\Users\\me\\My shots", CWD)).toBe("C:/Users/me/My shots");
    expect(localFolderPath("C:\\hari-emu\\", CWD)).toBe("C:/hari-emu");
    expect(localFolderPath("C:\\shots\\one.png", CWD)).toBeUndefined();
    expect(localFolderPath("/api/users", CWD)).toBeUndefined();
    expect(localFolderPath("docs/shots/", CWD)).toBeUndefined();
    expect(localFolderPath("C:\\tools\\run --all", CWD)).toBeUndefined();
    expect(localFolderPath("\\\\server\\share", CWD)).toBeUndefined();
    expect(localFolderPath("C:\\shots", "remote://pc/home/me/app")).toBeUndefined();
  });

  it("lists named folders first, then the folders of files named in full", () => {
    const text = "See `C:\\a\\one.png`. The rest are in `D:\\shots` and `docs/img/`, or C:\\plain.";
    expect(replyFolders(text, CWD)).toEqual(["D:/shots", "E:/work/app/docs/img", "C:/plain", "C:/a"]);
  });

  it("looks elsewhere only for a name inside the project", () => {
    const text = "In `D:\\shots`: `one.png`";
    expect(replyFileCandidates("E:/work/app/one.png", CWD, text)).toEqual(["D:/shots/one.png"]);
    expect(replyFileCandidates("C:/other/one.png", CWD, text)).toEqual([]);
    expect(replyFileCandidates("E:/work/app/one.png", undefined, text)).toEqual([]);
  });
});

describe("finding and opening", () => {
  beforeEach(() => invoke.mockReset());
  const present = (...paths: string[]) =>
    invoke.mockImplementation((_command: string, args?: { paths: string[] }) =>
      Promise.resolve(args?.paths.map((path) => ({ path, mtimeMs: paths.includes(path) ? 1 : null }))),
    );

  it("prefers the project's own file, then the named folder, then nothing", async () => {
    present("E:/work/app/a.png", "D:/shots/a.png");
    expect(await locateReplyFile("E:/work/app/a.png", ["D:/shots/a.png"])).toBe("E:/work/app/a.png");
    present("D:/shots/a.png");
    expect(await locateReplyFile("E:/work/app/a.png", ["D:/shots/a.png"])).toBe("D:/shots/a.png");
    expect(knownReplyFile("E:/work/app/a.png", ["D:/shots/a.png"])).toBe("D:/shots/a.png");
    present();
    expect(await locateReplyFile("E:/work/app/a.png", ["D:/shots/a.png"])).toBeNull();
    expect(knownReplyFile("E:/work/app/a.png", ["D:/shots/a.png"])).toBeNull();
  });

  it("opens a folder but only shows a file in its folder", async () => {
    invoke.mockResolvedValueOnce([{ isDir: true }]).mockResolvedValue(undefined);
    await openReplyFolder("C:/shots");
    expect(invoke).toHaveBeenLastCalledWith("open_path_with_default_app", { path: "C:\\shots" });
    invoke.mockReset();
    invoke.mockResolvedValueOnce([{ isDir: false }]).mockResolvedValue(undefined);
    await openReplyFolder("C:/archive.7z");
    expect(invoke).toHaveBeenLastCalledWith("reveal_path", { path: "C:\\archive.7z" });
  });
});
