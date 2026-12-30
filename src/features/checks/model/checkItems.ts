import { pathKey } from "../../../shared/lib/paths";
import { storedChoice } from "../../../shared/lib/storedChoice";
import { looksLikeProject } from "../../projects/model/recents";
import type { Block } from "../../sessions/model/session";
import { createTask, loadTasks, updateTask, type Task } from "../../tasks/tasks";
import { CHECK_TAG, isCheckTask, isOwnNote, OWN_NOTE_TAG } from "./checkTasks";
import { checkKey, parseChecks, type FoundCheck } from "./parseChecks";

/** Whether replies fill the "To check" list by themselves. */
export const autoChecks = storedChoice(
  "hari.autoChecks",
  "hari:auto-checks-changed",
  ["on", "off"] as const,
  "on",
);

/** Automatic items one chat keeps open; the oldest leave first. */
export const MAX_OPEN_CHECKS = 20;

export type ChecksScope = "session" | "project";

type ChatRef = { id: string; cwd: string };
type FinishedChat = ChatRef & { blocks: readonly Block[]; inboxAsk?: unknown };

function projectOf(cwd: string): string | undefined {
  return looksLikeProject(cwd) ? cwd : undefined;
}

export type CheckGroups = {
  /** Taken from replies, newest reply first, in the reply's own order. */
  replies: Task[];
  /** The user's own lines, oldest first. */
  notes: Task[];
};

/** The open items of a chat, or of its whole project (this chat included). */
export function checkGroups(
  tasks: readonly Task[],
  chat: ChatRef,
  scope: ChecksScope,
  /** Items ticked while the list is open stay visible, so a slip can be undone. */
  keep: ReadonlySet<string> = new Set(),
): CheckGroups {
  const project = projectOf(chat.cwd);
  const key = scope === "project" && project ? pathKey(project) : null;
  const mine = tasks.filter(
    (task) =>
      isCheckTask(task) &&
      (task.archivedAt === undefined || keep.has(task.id)) &&
      (task.sourceSessionId === chat.id ||
        (key !== null && task.projectCwd !== undefined && pathKey(task.projectCwd) === key)),
  );
  const newestOf = new Map<string, number>();
  const replyKey = (task: Task): string => task.sourceBlockId ?? task.id;
  for (const task of mine)
    newestOf.set(replyKey(task), Math.max(newestOf.get(replyKey(task)) ?? 0, task.createdAt));
  const order = (a: Task, b: Task): number =>
    a.createdAt - b.createdAt || (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  return {
    replies: mine
      .filter((task) => !isOwnNote(task))
      .sort(
        (a, b) =>
          (newestOf.get(replyKey(b)) ?? 0) - (newestOf.get(replyKey(a)) ?? 0) || order(a, b),
      ),
    notes: mine.filter(isOwnNote).sort(order),
  };
}

/** How many open items this chat has: the count on the composer button. */
export function openCheckCount(tasks: readonly Task[], sessionId: string): number {
  return tasks.filter(
    (task) =>
      isCheckTask(task) && task.archivedAt === undefined && task.sourceSessionId === sessionId,
  ).length;
}

/** The last thing the agent wrote after the last user message. */
export function finalReply(blocks: readonly Block[]): Block | null {
  for (let at = blocks.length - 1; at >= 0; at -= 1) {
    const block = blocks[at]!;
    if (block.role === "user") return null;
    if (block.role === "assistant" && block.text.trim()) return block;
  }
  return null;
}

export type ChecksPlan = {
  add: FoundCheck[];
  /** Ids of the oldest automatic items that make room. */
  retire: string[];
};

/** What a finished reply changes in the list. Pure, so repeats are testable. */
export function planChecks(
  found: readonly FoundCheck[],
  tasks: readonly Task[],
  sessionId: string,
  blockId: string,
): ChecksPlan {
  const automatic = tasks.filter(
    (task) => isCheckTask(task) && !isOwnNote(task) && task.sourceSessionId === sessionId,
  );
  const open = automatic.filter((task) => task.archivedAt === undefined);
  const known = new Set(
    automatic
      .filter((task) => task.archivedAt === undefined || task.sourceBlockId === blockId)
      .map((task) => checkKey(task.title)),
  );
  const add = found.filter((item) => !known.has(checkKey(item.title)));
  const over = open.length + add.length - MAX_OPEN_CHECKS;
  const retire =
    over > 0
      ? [...open]
          .sort((a, b) => a.createdAt - b.createdAt)
          .slice(0, over)
          .map((task) => task.id)
      : [];
  return { add, retire };
}

/** Puts what a finished reply asks for into the chat's list. */
export async function saveChecksFromReply(chat: FinishedChat): Promise<number> {
  if (autoChecks.load() === "off" || chat.inboxAsk) return 0;
  const reply = finalReply(chat.blocks);
  if (!reply) return 0;
  const found = parseChecks(reply.text);
  if (found.length === 0) return 0;
  const plan = planChecks(found, await loadTasks(), chat.id, reply.id);
  for (const [index, item] of plan.add.entries())
    await createTask({
      title: item.title,
      body: item.body,
      tags: [CHECK_TAG],
      projectCwd: projectOf(chat.cwd),
      sourceSessionId: chat.id,
      sourceBlockId: reply.id,
      sortOrder: index,
    });
  for (const id of plan.retire) await updateTask(id, { archived: true });
  return plan.add.length;
}

/** The longest note of the user's own. */
export const OWN_NOTE_MAX = 4000;
/** A stored title is cut here (`TITLE_MAX` in `tasks.rs`). */
const TITLE_MAX = 200;

/** What a row shows: a long note is whole in its body, cut in its title. */
export function checkText(task: Task): string {
  return (isOwnNote(task) && task.body) || task.title;
}

function noteFields(text: string): { title: string; body: string } {
  const whole = text.trim();
  const title = whole.replace(/\s+/g, " ");
  return {
    title: [...title].slice(0, TITLE_MAX).join(""),
    body: whole === title && [...title].length <= TITLE_MAX ? "" : whole,
  };
}

/** Changes the text of a note of the user's own. */
export function editOwnNote(id: string, text: string): Promise<Task> {
  return updateTask(id, noteFields(text));
}

/** Adds a note of the user's own to this chat's list. */
export function addOwnNote(chat: ChatRef, text: string): Promise<Task> {
  return createTask({
    ...noteFields(text),
    tags: [OWN_NOTE_TAG],
    projectCwd: projectOf(chat.cwd),
    sourceSessionId: chat.id,
  });
}

/** Ticks an item off, or brings it back. */
export function setCheckDone(id: string, done: boolean): Promise<Task> {
  return updateTask(id, { status: done ? "completed" : "todo", archived: done });
}

/** The start of a reply about an item that failed. */
export function doesNotWorkText(title: string): string {
  return `This doesn't work: ${title}`;
}
