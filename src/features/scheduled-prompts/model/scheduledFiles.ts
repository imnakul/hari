import { invoke } from "@tauri-apps/api/core";
import { parseQuickAttachments } from "../../quick-composer/model/quickAttachments";
import type { Attachment } from "../../sessions/model/session";

/**
 * Fork (L-494): the files kept with a scheduled prompt, ready to send. They
 * stay where they were, so one may have been moved or deleted since; the
 * prompt then fails by name rather than go out without it.
 */
export async function scheduledFiles(value: unknown): Promise<Attachment[]> {
  const files = parseQuickAttachments(value);
  if (!files) throw new Error("The scheduled files could not be read");
  const found = await Promise.all(
    files.map((file) => invoke<unknown[]>("inspect_paths", { paths: [file.path] })),
  );
  const missing = files.filter((_, index) => found[index]?.length === 0).map((file) => file.name);
  if (missing.length > 0)
    throw new Error(
      missing.length === 1
        ? `${missing[0]} was moved or deleted, so the prompt was not sent`
        : `These files were moved or deleted, so the prompt was not sent: ${missing.join(", ")}`,
    );
  return files;
}
