// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import {
  clearStyleDraft,
  forgetStyleContext,
  projectStyle,
  projectStyleTurn,
  recordStyleContext,
  saveProjectStyle,
  setStyleDraft,
  styleDraft,
} from "./styleStore";
import type { StylePick } from "./stylePicks";

const CWD = "C:/work/kiln";
const GLASS: StylePick[] = [{ id: "s-frosted", value: "use" }];

beforeEach(() => localStorage.clear());

describe("message picks", () => {
  it("stay with their chat until cleared", () => {
    setStyleDraft("a", { picks: GLASS, versions: false });
    expect(styleDraft("a").picks).toEqual(GLASS);
    expect(styleDraft("b").picks).toEqual([]);
    clearStyleDraft("a");
    expect(styleDraft("a").picks).toEqual([]);
  });
});

describe("project style", () => {
  it("is kept per folder and removed when empty", () => {
    saveProjectStyle(CWD, GLASS);
    expect(projectStyle("C:\\work\\kiln\\")).toEqual(GLASS);
    expect(projectStyle("C:/work/other")).toEqual([]);
    saveProjectStyle(CWD, []);
    expect(projectStyle(CWD)).toEqual([]);
    localStorage.setItem("hari.projectStyles", "{broken");
    expect(projectStyle(CWD)).toEqual([]);
  });

  it("goes out once, again when changed, and once more after compaction", () => {
    expect(projectStyleTurn("chat", CWD, undefined)).toBeNull();
    saveProjectStyle(CWD, GLASS);

    const first = projectStyleTurn("chat", CWD, undefined);
    expect(first?.context).toContain("Frosted glass");
    recordStyleContext("chat", "native-1", first?.brief ?? "");
    expect(projectStyleTurn("chat", CWD, "native-1")).toBeNull();
    expect(projectStyleTurn("other", CWD, undefined)).not.toBeNull();

    saveProjectStyle(CWD, [{ id: "r-8", value: "use" }]);
    const changed = projectStyleTurn("chat", CWD, "native-1");
    expect(changed?.context).toContain("replaces the earlier one");
    expect(changed?.context).toContain("Corner radius 8 px");
    recordStyleContext("chat", "native-1", changed?.brief ?? "");

    forgetStyleContext("chat");
    expect(projectStyleTurn("chat", CWD, "native-1")?.context).toContain("style for this project");
  });

  it("costs one line when removed, then nothing", () => {
    saveProjectStyle(CWD, GLASS);
    recordStyleContext("chat", "native-1", projectStyleTurn("chat", CWD, undefined)?.brief ?? "");
    saveProjectStyle(CWD, []);
    const removed = projectStyleTurn("chat", CWD, "native-1");
    expect(removed?.context).toContain("removed the project style");
    recordStyleContext("chat", "native-1", "");
    expect(projectStyleTurn("chat", CWD, "native-1")).toBeNull();
  });

  it("goes to a new native session in the same chat", () => {
    saveProjectStyle(CWD, GLASS);
    recordStyleContext("chat", "native-1", projectStyleTurn("chat", CWD, undefined)?.brief ?? "");
    expect(projectStyleTurn("chat", CWD, "native-2")).not.toBeNull();
  });
});
