// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  belongsInBackup,
  collectSettings,
  keepSettingsBackedUp,
  mergeSetting,
  needsRestore,
  replaceSettings,
  RESTORED_KEY,
  restoreSettings,
  type SettingsBackup,
} from "./settingsBackup";

beforeEach(() => localStorage.clear());
afterEach(() => vi.useRealTimers());

describe("what goes in the copy", () => {
  it("keeps settings and leaves out secrets, private and short-lived values", () => {
    expect(belongsInBackup("hari.themeHue", "214")).toBe(true);
    expect(belongsInBackup("hari:tab-group:labels", "{}")).toBe(true);
    expect(belongsInBackup("hari.promptMemory", "1")).toBe(true);
    for (const key of [
      "other.app",
      "hari.mcpServers",
      "hari.mcpApplied.opencode",
      "hari.promptHistory",
      "hari.composerDrafts.v1",
      "hari.browser.recents",
      "hari.resources.syncLock",
      "hari.someToken",
      RESTORED_KEY,
    ]) {
      expect(belongsInBackup(key, "1"), key).toBe(false);
    }
    expect(belongsInBackup("hari.x", '{"accessToken":"abc"}')).toBe(false);
    expect(belongsInBackup("hari.x", `ghp_${"a".repeat(36)}`)).toBe(false);
    expect(belongsInBackup("hari.x", '{"token":""}')).toBe(true);
  });
});

describe("restoring", () => {
  it("fills an empty storage and marks it", () => {
    expect(needsRestore(localStorage)).toBe(true);
    const entries = { "hari.themeHue": "214", "hari.uiFont": "geist" };
    expect(restoreSettings(localStorage, { entries })).toBe(2);
    expect(collectSettings(localStorage)).toEqual(entries);
    expect(needsRestore(localStorage)).toBe(false);
  });

  it("marks the storage when there is no copy yet, and ignores bad entries", () => {
    expect(restoreSettings(localStorage, null)).toBe(0);
    expect(needsRestore(localStorage)).toBe(false);
    const entries = { "hari.a": 3, "hari.mcpServers": "{}" };
    expect(restoreSettings(localStorage, { entries })).toBe(0);
  });

  it("lets a setting that exists win", () => {
    expect(mergeSetting("hari.themeHue", "10", "214")).toBeNull();
  });

  it("combines project lists by path, current first", () => {
    const merged = mergeSetting(
      "hari.recentProjects",
      '[{"path":"E:/Dev/acme","openedAt":9}]',
      '[{"path":"e:\\\\dev\\\\acme","openedAt":1},{"path":"E:/Dev/capkit","openedAt":2}]',
    );
    expect(JSON.parse(merged ?? "")).toEqual([
      { path: "E:/Dev/acme", openedAt: 9 },
      { path: "E:/Dev/capkit", openedAt: 2 },
    ]);
  });

  it("combines per-project records, the current entry winning", () => {
    const merged = mergeSetting(
      "hari:tab-group:colors",
      '{"e:/dev/acme":"1"}',
      '{"E:/Dev/acme":"5","e:/dev/capkit":"7"}',
    );
    expect(JSON.parse(merged ?? "")).toEqual({
      "e:/dev/acme": "1",
      "e:/dev/capkit": "7",
    });
  });
});

describe("saving", () => {
  it("saves once per change, retries a failure, and never after a wipe", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    restoreSettings(localStorage, null);
    localStorage.setItem("hari.themeHue", "1");
    const saved: SettingsBackup[] = [];
    const save = vi
      .fn((backup: SettingsBackup): Promise<void> => {
        saved.push(backup);
        return Promise.resolve();
      })
      .mockRejectedValueOnce(new Error("disk full"));
    const stop = keepSettingsBackedUp(localStorage, save);

    await vi.advanceTimersByTimeAsync(15_000);
    expect(save).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(180_000);
    expect(save).toHaveBeenCalledTimes(2);
    expect(saved[0]?.entries).toEqual({ "hari.themeHue": "1" });

    localStorage.clear();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(save).toHaveBeenCalledTimes(2);
    stop();
  });
});

describe("after a backup was restored", () => {
  const backup = (entries: Record<string, string>) => ({ version: 1, entries });

  it("makes the settings the backup's and leaves private values alone", () => {
    localStorage.setItem("hari.themeHue", "10");
    localStorage.setItem("hari.madeSince", "1");
    localStorage.setItem("hari.mcpServers", "mine");
    replaceSettings(localStorage, backup({ "hari.themeHue": "214" }));
    expect(localStorage.getItem("hari.themeHue")).toBe("214");
    expect(localStorage.getItem("hari.madeSince")).toBeNull();
    expect(localStorage.getItem("hari.mcpServers")).toBe("mine");
    expect(needsRestore(localStorage)).toBe(false);
  });

  it("never empties the settings, and puts them back when the storage is full", () => {
    localStorage.setItem("hari.themeHue", "10");
    expect(() => replaceSettings(localStorage, backup({}))).toThrow();
    const store = {
      get length() {
        return localStorage.length;
      },
      key: (index: number) => localStorage.key(index),
      getItem: (key: string) => localStorage.getItem(key),
      removeItem: (key: string) => localStorage.removeItem(key),
      setItem: (key: string, value: string) => {
        if (value === "too big") throw new Error("full");
        localStorage.setItem(key, value);
      },
    } as Storage;
    expect(() =>
      replaceSettings(
        store,
        backup({ "hari.a": "1", "hari.themeHue": "too big" }),
      ),
    ).toThrow("full");
    expect(localStorage.getItem("hari.themeHue")).toBe("10");
    expect(localStorage.getItem("hari.a")).toBeNull();
  });
});
