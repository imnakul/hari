import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { pieceReader, readProblem } from "@/features/share/pieceReader";

const FILE = Uint8Array.from({ length: 10 }, (_, index) => index);
const REJECTED =
  "Call to function 'FileSystemFileHandle.readBytes' has been rejected.\n→ Caused by: Unable to read from a file handle: 'read failed: EBADF (Bad file descriptor)'";

/** Opens `FILE`; each open lasts for that many reads, then Android has closed it. */
function phone(...lasts: number[]) {
  const closed: number[] = [];
  const open = vi.fn(() => {
    const index = open.mock.calls.length - 1;
    let left = lasts[index] ?? 0;
    let offset = 0;
    return {
      get offset() {
        return offset;
      },
      set offset(value: number | null) {
        if (left <= 0) throw new Error(REJECTED);
        offset = value ?? 0;
      },
      readBytes(length: number) {
        if (left <= 0) throw new Error(REJECTED);
        left -= 1;
        const bytes = FILE.slice(offset, offset + length);
        offset += bytes.length;
        return bytes;
      },
      close: () => void closed.push(index),
    };
  });
  return { open, closed };
}

function readAll(reader: ReturnType<typeof pieceReader>, from = 0) {
  const all: number[] = [];
  for (let offset = from; offset < FILE.length; ) {
    const bytes = reader.read(offset, 4);
    all.push(...bytes);
    offset += bytes.length;
  }
  return all;
}

describe("pieceReader (L-606)", () => {
  beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => undefined));
  afterEach(() => vi.restoreAllMocks());

  it("reads a file with one open", () => {
    const { open, closed } = phone(9);
    const reader = pieceReader(open);
    expect(readAll(reader)).toEqual([...FILE]);
    reader.close();
    expect(open).toHaveBeenCalledOnce();
    expect(closed).toEqual([0]);
  });

  it("starts where the computer got to", () => {
    const { open } = phone(9);
    expect(readAll(pieceReader(open), 6)).toEqual([6, 7, 8, 9]);
  });

  it("opens the file again and goes on from the same place, each time Android closes it", () => {
    const { open, closed } = phone(1, 1, 9);
    const reader = pieceReader(open);
    expect(readAll(reader)).toEqual([...FILE]);
    expect(open).toHaveBeenCalledTimes(3);
    reader.close();
    expect(closed).toEqual([0, 1, 2]);
  });

  it("gives up with the reason when a fresh open can't be read either", () => {
    const { open } = phone(1, 0);
    const reader = pieceReader(open);
    reader.read(0, 4);
    expect(() => reader.read(4, 4)).toThrow(
      "Couldn’t read the file on the phone: Unable to read from a file handle: 'read failed: EBADF (Bad file descriptor)'",
    );
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("keeps a message with no cause as it is", () => {
    expect(readProblem(new Error("Permission denied"))).toBe("Couldn’t read the file on the phone: Permission denied");
  });
});
