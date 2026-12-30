import { afterEach, describe, expect, it, vi } from "vitest";
import {
  killPty,
  resizePty,
  markUnsupportedNotified,
  PTY_SUPPORTED,
  PTY_UNSUPPORTED_MESSAGE,
  stopPty,
  subscribePty,
  trimReplay,
  writePty,
} from "./pty";
import { invoke } from "@tauri-apps/api/core";
import { decodePtyChunk } from "./pty";

const { listeners } = vi.hoisted(() => ({
  listeners: new Map<string, (event: { payload: unknown }) => void>(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async () => undefined),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: async (
    eventName: string,
    handler: (event: { payload: unknown }) => void,
  ) => {
    listeners.set(eventName, handler);
    return () => listeners.delete(eventName);
  },
}));

// The listeners stay registered between tests: pty.ts keeps its event bridge
// for 500ms after the last view leaves, and its unlisten removes them.
afterEach(() => {
  vi.useRealTimers();
});

const KB = 1024;

describe("decodePtyChunk", () => {
  it("decodes a valid base64 payload", () => {
    // "hi" in base64
    const chunk = decodePtyChunk("aGk=");
    expect(chunk).not.toBeNull();
    expect(Array.from(chunk!)).toEqual([104, 105]);
  });

  it("returns null instead of throwing on a malformed payload", () => {
    expect(() => decodePtyChunk("not valid base64!!!")).not.toThrow();
    expect(decodePtyChunk("not valid base64!!!")).toBeNull();
  });
});

describe("PTY output offsets and lazy replay", () => {
  it("preserves byte offsets across live delivery and an unmounted view", async () => {
    const id = `term-${Date.now()}-${Math.random()}`;
    const live: number[] = [];
    const unsubscribe = subscribePty(
      id,
      (_chunk, start) => live.push(start),
      () => undefined,
    );
    const emit = listeners.get("pty-data");
    expect(emit).toBeTypeOf("function");
    emit?.({ payload: { id, data: "aGk=" } }); // "hi", bytes 0–1
    unsubscribe();
    emit?.({ payload: { id, data: "eHk=" } }); // "xy", bytes 2–3

    const replay: number[] = [];
    const stopReplay = subscribePty(
      id,
      (_chunk, start) => replay.push(start),
      () => undefined,
    );

    expect(live).toEqual([0]);
    expect(replay).toEqual([2]);
    stopReplay();
    emit?.({ payload: { id, data: "bGF0ZQ==" } }); // Late bytes from the stopped owner.
    const restarted: number[] = [];
    const stopFresh = subscribePty(
      id,
      (_chunk, start) => restarted.push(start),
      () => undefined,
      { fresh: true },
    );
    expect(restarted).toEqual([]); // Never replay the previous process into its replacement.
    emit?.({ payload: { id, data: "bmV3" } });
    expect(restarted).toEqual([0]);
    stopFresh();
    await killPty(id);
  });
});

describe("stopping a PTY", () => {
  it("still tells an open view its shell exited after a process-monitor stop (L-125)", async () => {
    const id = `term-${Date.now()}-${Math.random()}`;
    const exits: (number | null)[] = [];
    const unsubscribe = subscribePty(
      id,
      () => undefined,
      (code) => exits.push(code),
    );
    await stopPty(id);
    listeners.get("pty-exit")?.({ payload: { id, code: null } });
    expect(exits).toEqual([null]);
    unsubscribe();
    await killPty(id);
  });

  it("drops a closing view's handlers before the kill reports the exit", async () => {
    const id = `term-${Date.now()}-${Math.random()}`;
    const exits: (number | null)[] = [];
    const unsubscribe = subscribePty(
      id,
      () => undefined,
      (code) => exits.push(code),
    );
    await killPty(id);
    listeners.get("pty-exit")?.({ payload: { id, code: null } });
    expect(exits).toEqual([]);
    unsubscribe();
  });
});

describe("trimReplay", () => {
  it("keeps a small buffer whole", () => {
    const sizes = [KB, KB, KB];
    expect(trimReplay(sizes, 3 * KB)).toEqual({ drop: 0, bytes: 3 * KB });
  });

  it("drops oldest chunks once the byte budget is exceeded", () => {
    // Ten 32KB chunks is 320KB, over the 256KB budget.
    const sizes = Array(10).fill(32 * KB);
    const { drop, bytes } = trimReplay(sizes, 320 * KB);
    expect(drop).toBe(2);
    expect(bytes).toBe(256 * KB);
  });

  it("bounds a flood of tiny chunks by count", () => {
    const sizes = Array(250).fill(4);
    const { drop } = trimReplay(sizes, 1000);
    expect(sizes.length - drop).toBe(200);
  });

  it("keeps the newest chunk even when it alone exceeds the budget", () => {
    const sizes = [KB, 512 * KB];
    const { drop, bytes } = trimReplay(sizes, 513 * KB);
    expect(drop).toBe(1);
    expect(bytes).toBe(512 * KB);
  });

  it("never drops the only chunk", () => {
    const sizes = [512 * KB];
    expect(trimReplay(sizes, 512 * KB)).toEqual({ drop: 0, bytes: 512 * KB });
  });
});

describe("PTY platform support", () => {
  it("is supported on every platform the Rust backend implements", () => {
    // Unix (fork/openpty) + Windows (ConPTY). Flip this back only if a
    // backend platform is ever dropped.
    expect(PTY_SUPPORTED).toBe(true);
  });

  it("keeps the unsupported message identical to the Rust backend rejection", () => {
    // Must match pty_spawn/pty_resize in src-tauri/src/pty.rs; TerminalView
    // compares backend errors against this string to stop retrying.
    expect(PTY_UNSUPPORTED_MESSAGE).toBe(
      "Terminals are supported on macOS and Linux.",
    );
  });

  it("notifies unsupported only once per terminal id", () => {
    const id = `term-${Date.now()}-${Math.random()}`;
    expect(markUnsupportedNotified(id)).toBe(true);
    expect(markUnsupportedNotified(id)).toBe(false);
    expect(markUnsupportedNotified(`${id}-other`)).toBe(true);
  });
});

describe("one call at a time per terminal (L-601)", () => {
  /** Holds every backend call until it is settled by hand. */
  function holdCalls() {
    const calls: {
      args: unknown;
      done: () => void;
      fail: (error: unknown) => void;
    }[] = [];
    vi.mocked(invoke).mockImplementation((_command, args) => {
      return new Promise<undefined>((resolve, reject) => {
        calls.push({ args, done: () => resolve(undefined), fail: reject });
      });
    });
    return calls;
  }
  afterEach(() => {
    vi.mocked(invoke).mockImplementation(async () => undefined);
  });

  it("keeps typing in order, merged while the terminal is busy", async () => {
    const calls = holdCalls();
    const first = writePty("lane-a", "a");
    const second = writePty("lane-a", "b");
    const third = writePty("lane-a", "c");
    void writePty("lane-b", "x");
    expect(calls.map((call) => call.args)).toEqual([
      { id: "lane-a", data: "a" },
      { id: "lane-b", data: "x" },
    ]);
    calls[1]!.done();
    calls[0]!.done();
    await first;
    await vi.waitFor(() => expect(calls).toHaveLength(3));
    expect(calls[2]!.args).toEqual({ id: "lane-a", data: "bc" });
    calls[2]!.done();
    await Promise.all([second, third]);
  });

  it("still sends what was typed after a failed call", async () => {
    const calls = holdCalls();
    const first = writePty("lane-c", "a");
    const second = writePty("lane-c", "b");
    calls[0]!.fail(new Error("broken"));
    await expect(first).rejects.toThrow("broken");
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]!.args).toEqual({ id: "lane-c", data: "b" });
    calls[1]!.done();
    await second;
  });

  it("sends only the newest size", async () => {
    const calls = holdCalls();
    void resizePty("lane-d", 80, 24);
    void resizePty("lane-d", 90, 24);
    const last = resizePty("lane-d", 100, 30);
    calls[0]!.done();
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]!.args).toEqual({ id: "lane-d", cols: 100, rows: 30 });
    calls[1]!.done();
    await last;
  });

  it("drops waiting input when the terminal is stopped", async () => {
    const calls = holdCalls();
    void writePty("lane-e", "a");
    const waiting = writePty("lane-e", "b");
    const stopped = stopPty("lane-e");
    // A new shell under the same id starts with a clean line.
    void writePty("lane-e", "new");
    for (const call of [...calls]) call.done();
    await expect(waiting).rejects.toThrow("Terminal is not running");
    await stopped;
    expect(calls.map((call) => call.args)).toEqual([
      { id: "lane-e", data: "a" },
      { id: "lane-e" },
      { id: "lane-e", data: "new" },
    ]);
  });
});
