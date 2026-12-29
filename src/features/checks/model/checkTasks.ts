/**
 * Fork (L-588): "To check" items and the user's own notes live in the Tasks
 * storage under these two tags, so no new database is needed. The normal task
 * lists leave them out (see `filterTasks` and `orderedTasks`).
 */

/** An item Hari took from a reply that asked the user to check something. */
export const CHECK_TAG = "to-check";
/** A line the user added by hand. */
export const OWN_NOTE_TAG = "own-note";

export const CHECK_TAGS: readonly string[] = [CHECK_TAG, OWN_NOTE_TAG];

type Tagged = { tags: readonly string[] };

export function isCheckTask(task: Tagged): boolean {
  return task.tags.some((tag) => CHECK_TAGS.includes(tag));
}

export function isOwnNote(task: Tagged): boolean {
  return task.tags.includes(OWN_NOTE_TAG);
}
