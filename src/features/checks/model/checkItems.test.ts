import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Block } from "../../sessions/model/session";
import type { Task, TaskChanges } from "../../tasks/tasks";
import { filterTasks } from "../../tasks/tasks";
import { sessionTaskGroups } from "../../tasks/sessionTasks";

const rows: Task[] = [];

vi.mock("../../tasks/tasks", async (original) => ({
  ...(await original<typeof import("../../tasks/tasks")>()),
  loadTasks: async () => rows,
  createTask: async (input: Partial<Task>) => {
    const task = { ...make(`new-${rows.length}`), ...input } as Task;
    rows.push(task);
    return task;
  },
  updateTask: async (id: string, changes: TaskChanges) => {
    const task = rows.find((row) => row.id === id)!;
    if (changes.archived !== undefined) task.archivedAt = changes.archived ? 1 : undefined;
    return task;
  },
}));

const {
  addOwnNote,
  autoChecks,
  checkGroups,
  finalReply,
  MAX_OPEN_CHECKS,
  openCheckCount,
  planChecks,
  saveChecksFromReply,
} = await import("./checkItems");

function make(id: string, over: Partial<Task> = {}): Task {
  return {
    id,
    title: id,
    body: "",
    status: "todo",
    tags: ["to-check"],
    createdAt: 1,
    updatedAt: 1,
    focusDays: [],
    sourceSessionId: "s1",
    ...over,
  };
}

const block = (id: string, role: Block["role"], text: string): Block => ({ id, role, text });
const cwd = "C:/work/app";
const chat = {
  id: "s1",
  cwd,
  blocks: [
    block("u1", "user", "go"),
    block("a1", "assistant", "Working"),
    block("a2", "assistant", "Done.\n\n**Please check:**\n- Open it\n- Close it"),
  ],
};

beforeEach(() => {
  rows.length = 0;
  autoChecks.save("on");
});

describe("saveChecksFromReply", () => {
  it("adds the reply's items to this chat, once", async () => {
    expect(await saveChecksFromReply(chat)).toBe(2);
    expect(rows).toMatchObject([
      { title: "Open it", tags: ["to-check"], sourceSessionId: "s1", sourceBlockId: "a2", projectCwd: cwd },
      { title: "Close it" },
    ]);
    expect(await saveChecksFromReply(chat)).toBe(0);
  });

  it("does not bring back an item ticked from the same reply", async () => {
    await saveChecksFromReply(chat);
    rows[0]!.archivedAt = 5;
    expect(await saveChecksFromReply(chat)).toBe(0);
  });

  it("stays out of the way when off, for inbox asks and without a list", async () => {
    expect(await saveChecksFromReply({ ...chat, inboxAsk: {} })).toBe(0);
    expect(await saveChecksFromReply({ ...chat, blocks: [block("u", "user", "**Please check:**\n- x")] })).toBe(0);
    autoChecks.save("off");
    expect(await saveChecksFromReply(chat)).toBe(0);
  });
});

describe("planChecks", () => {
  it("asks again for an item ticked in an earlier reply", () => {
    const tasks = [make("1", { title: "Open it", sourceBlockId: "a0", archivedAt: 3 })];
    expect(planChecks([{ title: "Open it", body: "" }], tasks, "s1", "a2").add).toHaveLength(1);
  });

  it("retires the oldest automatic items over the cap, never own notes", () => {
    const tasks = [
      make("note", { tags: ["own-note"], createdAt: 0 }),
      ...Array.from({ length: MAX_OPEN_CHECKS }, (_, at) => make(`t${at}`, { createdAt: at + 1 })),
    ];
    expect(planChecks([{ title: "New", body: "" }], tasks, "s1", "a2").retire).toEqual(["t0"]);
  });
});

describe("checkGroups", () => {
  const tasks = [
    make("old", { createdAt: 1, sourceBlockId: "a", projectCwd: cwd }),
    make("new-b", { createdAt: 9, sortOrder: 1, sourceBlockId: "b" }),
    make("new-a", { createdAt: 9, sortOrder: 0, sourceBlockId: "b" }),
    make("note", { tags: ["own-note"] }),
    make("other", { sourceSessionId: "s2", projectCwd: "c:\\work\\app" }),
    make("elsewhere", { sourceSessionId: "s3", projectCwd: "C:/x/y" }),
    make("done", { archivedAt: 2 }),
    make("task", { tags: [] }),
  ];
  const ids = (list: Task[]): string[] => list.map((task) => task.id);

  it("splits replies from own notes, newest reply first", () => {
    const groups = checkGroups(tasks, chat, "session");
    expect(ids(groups.replies)).toEqual(["new-a", "new-b", "old"]);
    expect(ids(groups.notes)).toEqual(["note"]);
  });

  it("adds the project's other chats, and keeps items just ticked", () => {
    expect(ids(checkGroups(tasks, chat, "project").replies)).toContain("other");
    expect(ids(checkGroups(tasks, chat, "project").replies)).not.toContain("elsewhere");
    expect(ids(checkGroups(tasks, chat, "session", new Set(["done"])).replies)).toContain("done");
  });

  it("counts this chat's open items", () => {
    expect(openCheckCount(tasks, "s1")).toBe(4);
  });

  it("keeps them out of the normal task lists", () => {
    expect(ids(filterTasks(tasks))).toEqual(["task"]);
    expect(filterTasks(tasks, { tags: ["own-note"] })).toHaveLength(1);
    expect(ids(sessionTaskGroups(tasks, "s1", cwd).thisChat)).toEqual(["task"]);
  });
});

it("reads only the reply after the last user message", () => {
  expect(finalReply([...chat.blocks, block("u2", "user", "more")])).toBeNull();
  expect(finalReply([...chat.blocks, block("t", "tool", "")])?.id).toBe("a2");
});

it("keeps an own note on one line", async () => {
  expect(await addOwnNote(chat, "  remember\n this ")).toMatchObject({
    title: "remember this",
    tags: ["own-note"],
  });
});
