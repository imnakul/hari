// Fork (Hari, L-606): reads a picked file piece by piece as it is sent.
//
// Android lends a picked photo as an open connection to it, and
// expo-file-system 57 doesn't keep hold of that connection: Android may close
// it between two pieces, more likely the bigger the file, and the next read is
// rejected. The file itself is fine, so it is opened again and read from the
// same place. Expo fixes this in SDK 58.

/** What this needs of Expo's `FileHandle`. */
type Handle = {
  offset: number | null;
  readBytes(length: number): Uint8Array;
  close(): void;
};

/** What went wrong, without Expo's "Call to function … has been rejected" around it. */
export function readProblem(reason: unknown): string {
  const message = reason instanceof Error ? reason.message : String(reason);
  const cause = message.split("Caused by:").pop()?.trim();
  return `Couldn’t read the file on the phone: ${cause || "unknown error"}`;
}

export function pieceReader(open: () => Handle) {
  let handle = open();
  let position = 0;
  const readAt = (offset: number, length: number) => {
    if (position !== offset) handle.offset = offset;
    const bytes = handle.readBytes(length);
    position = offset + bytes.length;
    return bytes;
  };
  const close = () => {
    try {
      handle.close();
    } catch {
      // Android closed it already.
    }
  };
  return {
    /** Up to `length` bytes from `offset`. @throws when the file can't be read even when opened again. */
    read(offset: number, length: number): Uint8Array {
      try {
        return readAt(offset, length);
      } catch (first) {
        console.warn("Share: opening the file again after a failed read", first);
      }
      close();
      try {
        handle = open();
        position = 0;
        return readAt(offset, length);
      } catch (reason) {
        throw new Error(readProblem(reason));
      }
    },
    close,
  };
}
