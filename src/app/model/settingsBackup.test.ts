// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  belongsInBackup,
  collectSettings,
  keepSettingsBackedUp,
  mergeSetting,
  needsRestore,
  RESTORED_KEY,
  restoreSettings,
  type SettingsBackup,
} from "./settingsBackup";

beforeEach(() => localStorage.clear());
afterEach(() => vi.useRealTimers());

describe("what goes in the copy", () => {
  it("keeps settings and leaves out secrets, private and short-lived values", () => {
    expect(belongsInBackup("monocode.themeHue", "214")).toBe(true);
    expect(belongsInBackup("monocode:tab-group:labels", "{}")).toBe(true);
    expect(belongsInBackup("monocode.promptMemory", "1")).toBe(true);
    for (const key of [
      "other.app",
      "monocode.mcpServers",
      "monocode.mcpApplied.opencode",
      "monocode.promptHistory",
      "monocode.composerDrafts.v1",
      "monocode.browser.recents",
      "monocode.resources.syncLock",
      "monocode.someToken",
      RESTORED_KEY,
    ]) {
      expect(belongsInBackup(key, "1"), key).toBe(false);
    }
    expect(belongsInBackup("monocode.x", '{"accessToken":"abc"}')).toBe(false);
    expect(belongsInBackup("monocode.x", `ghp_${"a".repeat(36)}`)).toBe(false);
    expect(belongsInBackup("monocode.x", '{"token":""}')).toBe(true);
  });
});

describe("restoring", () => {
  it("fills an empty storage and marks it", () => {
    expect(needsRestore(localStorage)).toBe(true);
    const entries = { "monocode.themeHue": "214", "monocode.uiFont": "geist" };
    expect(restoreSettings(localStorage, { entries })).toBe(2);
    expect(collectSettings(localStorage)).toEqual(entries);
    expect(needsRestore(localStorage)).toBe(false);
  });

  it("marks the storage when there is no copy yet, and ignores bad entries", () => {
    expect(restoreSettings(localStorage, null)).toBe(0);
    expect(needsRestore(localStorage)).toBe(false);
    const entries = { "monocode.a": 3, "monocode.mcpServers": "{}" };
    expect(restoreSettings(localStorage, { entries })).toBe(0);
  });

  it("lets a setting that exists win", () => {
    expect(mergeSetting("monocode.themeHue", "10", "214")).toBeNull();
  });

  it("combines project lists by path, current first", () => {
    const merged = mergeSetting(
      "monocode.recentProjects",
      '[{"path":"E:/Dev/venu","openedAt":9}]',
      '[{"path":"e:\\\\dev\\\\venu","openedAt":1},{"path":"E:/Dev/capkit","openedAt":2}]',
    );
    expect(JSON.parse(merged ?? "")).toEqual([
      { path: "E:/Dev/venu", openedAt: 9 },
      { path: "E:/Dev/capkit", openedAt: 2 },
    ]);
  });

  it("combines per-project records, the current entry winning", () => {
    const merged = mergeSetting(
      "monocode:tab-group:colors",
      '{"e:/dev/venu":"1"}',
      '{"E:/Dev/venu":"5","e:/dev/capkit":"7"}',
    );
    expect(JSON.parse(merged ?? "")).toEqual({
      "e:/dev/venu": "1",
      "e:/dev/capkit": "7",
    });
  });
});

describe("saving", () => {
  it("saves once per change, retries a failure, and never after a wipe", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    restoreSettings(localStorage, null);
    localStorage.setItem("monocode.themeHue", "1");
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
    expect(saved[0]?.entries).toEqual({ "monocode.themeHue": "1" });

    localStorage.clear();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(save).toHaveBeenCalledTimes(2);
    stop();
  });
});
