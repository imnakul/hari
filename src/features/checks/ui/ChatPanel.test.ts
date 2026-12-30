// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Task } from "../../tasks/tasks";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const values = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => void values.set(key, value),
  removeItem: (key: string) => void values.delete(key),
});

const store = vi.hoisted(() => ({ rows: [] as Task[], schedules: [] as unknown[], saved: [] as unknown[] }));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async (command: string, args?: { schedule?: Record<string, unknown> }) => {
    if (command === "scheduled_prompt_list") return store.schedules;
    if (command === "scheduled_prompt_save") {
      store.saved.push(args?.schedule);
      return { ...schedule("saved"), ...args?.schedule };
    }
    if (command === "session_list_by_project") return [];
    return { repo: "me/app", items: [], latest: [{ repo: "me/app", pr: 3, run: 9 }] };
  }),
}));
vi.mock("@tauri-apps/api/webview", () => ({
  getCurrentWebview: () => ({ onDragDropEvent: async () => () => undefined }),
}));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => undefined) }));
vi.mock("../../tasks/tasks", async (original) => ({
  ...(await original<typeof import("../../tasks/tasks")>()),
  loadTasks: async () => [...store.rows],
  peekTasks: () => [...store.rows],
  createTask: async (input: Partial<Task>) => {
    const made = task(`new-${store.rows.length}`, input);
    store.rows.push(made);
    window.dispatchEvent(new Event("hari:tasks-changed"));
    return made;
  },
  updateTask: async (id: string, change: Partial<Task> & { archived?: boolean }) => {
    const at = store.rows.findIndex((row) => row.id === id);
    const next = { ...store.rows[at]!, status: change.status ?? store.rows[at]!.status };
    if (change.title !== undefined) next.title = change.title;
    if (change.body !== undefined) next.body = change.body;
    if (change.archived) next.archivedAt = 1;
    else delete next.archivedAt;
    store.rows[at] = next;
    return next;
  },
}));

function task(id: string, over: Partial<Task> = {}): Task {
  return {
    id,
    title: id,
    body: "",
    status: "todo",
    priority: "none",
    tags: [],
    subtasks: [],
    sortOrder: 0,
    createdAt: 1,
    updatedAt: 1,
    projectCwd: "C:/app",
    sourceSessionId: "s1",
    ...over,
  } as unknown as Task;
}

function schedule(id: string, over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id,
    runAt: Date.now() + 3_600_000,
    projectId: encodeURIComponent("C:/app"),
    projectName: "app",
    text: id,
    createdOn: "desktop",
    status: "waiting",
    createdAt: 1,
    updatedAt: 1,
    ...over,
  };
}

const { ChatPanelButton } = await import("./ChatPanelButton");
const { follow, patchFollowed, unfollow } = await import("../../following/model/followStore");
const { takeCheckReply } = await import("../model/checkReply");

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  values.clear();
  store.schedules = [];
  store.saved = [];
  store.rows = [
    task("Real task"),
    task("Open the menu", { tags: ["to-check"] }),
    task("Mind the port", { tags: ["own-note"] }),
    task("Elsewhere", { tags: ["to-check"], sourceSessionId: "s2" }),
  ];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

const flush = (): Promise<void> => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
const byLabel = (label: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[aria-label="${label}"]`);
const byText = (text: string): HTMLElement | undefined =>
  [...document.querySelectorAll<HTMLElement>("button")].find((entry) => entry.textContent === text);
async function click(element: HTMLElement | null | undefined): Promise<void> {
  expect(element).toBeTruthy();
  await act(async () => element!.click());
  await flush();
}
async function open(): Promise<void> {
  await act(async () =>
    root.render(createElement(ChatPanelButton, { chat: { id: "s1", cwd: "C:/app", title: "My chat", started: true } })),
  );
  await flush();
  await click(container.querySelector<HTMLElement>("button"));
}

it("counts what is left to check and keeps the two kinds apart", async () => {
  await open();
  expect(container.querySelector("button")?.textContent).toBe("2");
  const checks = byLabel("To check")!;
  expect(checks.textContent).toContain("My notes");
  expect(checks.textContent).toContain("From replies");
  expect(checks.textContent).not.toContain("Elsewhere");
  expect(checks.textContent).not.toContain("Real task");
  // Tasks live in the Session overview only.
  expect(byLabel("Tasks")).toBeNull();
  await click(byText("Project"));
  expect(byLabel("To check")!.textContent).toContain("Elsewhere");
});

it("ticks an item off, and lets it be brought back while the panel is open", async () => {
  await open();
  await click(byLabel("Open the menu"));
  expect(byLabel("Open the menu")?.getAttribute("aria-checked")).toBe("true");
  expect(container.querySelector("button")?.textContent).toBe("1");
  await click(byLabel("Open the menu"));
  expect(byLabel("Open the menu")?.getAttribute("aria-checked")).toBe("false");
});

it("adds an own line with Enter and is ready for the next", async () => {
  await open();
  await click(byText("Add"));
  const input = byLabel("Your own note") as HTMLTextAreaElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, "Try dark mode");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  await flush();
  expect(store.rows.at(-1)).toMatchObject({ title: "Try dark mode", tags: ["own-note"] });
  expect(input.value).toBe("");
});

it("puts several notes and failed checks into one message, and stays open", async () => {
  await open();
  await click(byLabel("Doesn’t work: Open the menu"));
  await click(byLabel("Add to chat: Mind the port"));
  expect(takeCheckReply("s1")).toBe("This doesn't work: Open the menu\n\nMind the port");
  expect(byLabel("To check")).not.toBeNull();
});

it("changes an own note in place; Escape leaves it as it was", async () => {
  await open();
  const type = async (text: string): Promise<void> => {
    const box = byLabel("Edit note") as HTMLTextAreaElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, text);
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const press = async (key: string): Promise<void> => {
    await act(async () => {
      byLabel("Edit note")!.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
      );
    });
    await flush();
  };
  await click(byText("Mind the port"));
  await type("Something else");
  await press("Escape");
  expect(byLabel("Edit note")).toBeNull();
  expect(byText("Mind the port")).toBeTruthy();
  await click(byText("Mind the port"));
  await type("Mind port 5173");
  await press("Enter");
  expect(byText("Mind port 5173")).toBeTruthy();
  expect(store.rows[2]!.title).toBe("Mind port 5173");
});

it("keeps a long note whole, with its line breaks", async () => {
  const { addOwnNote, checkText } = await import("../model/checkItems");
  const long = `First line\n${"word ".repeat(100)}end`;
  const saved = await addOwnNote({ id: "s1", cwd: "C:/app" }, long);
  expect(saved.title.length).toBe(200);
  expect(checkText(saved)).toBe(long);
  expect((await addOwnNote({ id: "s1", cwd: "C:/app" }, " Short ")).body).toBe("");
  await open();
  expect(byLabel("To check")!.textContent).toContain(long);
});

const plan = {
  id: "f1",
  name: "plan.pdf",
  mimeType: "application/pdf",
  kind: "file",
  size: 12,
  path: "C:/docs/plan.pdf",
};

it("lists this chat's scheduled prompts with their files, and the project's", async () => {
  store.schedules = [
    schedule("Run the tests", { sessionId: "s1", files: [plan] }),
    schedule("Another chat", { sessionId: "s2" }),
    schedule("Already sent", { sessionId: "s1", status: "sent" }),
  ];
  await open();
  const section = byLabel("Scheduled")!;
  expect(section.textContent).toContain("Run the tests");
  expect(section.textContent).toContain("plan.pdf");
  expect(section.textContent).not.toContain("Another chat");
  expect(section.textContent).not.toContain("Already sent");
  await click(byText("Project"));
  expect(byLabel("Scheduled")!.textContent).toContain("Another chat");
});

it("schedules into this chat, in a form that outlives the panel", async () => {
  await open();
  await click(byText("Schedule"));
  expect(byLabel("Scheduled")).toBeNull();
  const form = document.querySelector('[role="dialog"]')!;
  expect(form.textContent).toContain("My chat");
  const box = form.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, "Check the build");
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(form.querySelector<HTMLElement>('button[type="submit"]'));
  expect(store.saved).toMatchObject([{ sessionId: "s1", text: "Check the build", files: [] }]);
});

it("keeps a schedule's files when it is edited, and can take them off", async () => {
  store.schedules = [schedule("Run the tests", { sessionId: "s1", files: [plan] })];
  await open();
  const edit = async (): Promise<Element> => {
    await click(byLabel("Scheduled")!.querySelector<HTMLElement>('button[aria-label^="Edit"]'));
    return document.querySelector('[role="dialog"]')!;
  };
  let form = await edit();
  await click(form.querySelector<HTMLElement>('button[type="submit"]'));
  expect(store.saved).toMatchObject([{ files: [plan] }]);
  await click(container.querySelector<HTMLElement>("button"));
  form = await edit();
  await click(form.querySelector<HTMLElement>('button[aria-label*="plan.pdf"]'));
  await click(form.querySelector<HTMLElement>('button[type="submit"]'));
  expect(store.saved[1]).toMatchObject({ files: [] });
});

it("shows a loader on the button while this chat's followed work runs", async () => {
  const build = (tag: string) => ({ kind: "build", repo: "me/app", tag }) as const;
  await open();
  const button = container.querySelector("button")!;
  const spins = (): boolean => button.querySelector(".motion-safe\\:animate-spin") !== null;
  await act(async () => void follow(build("v2"), { cwd: "C:/app", sessionId: "s2" }));
  expect(spins()).toBe(false);
  let id = "";
  await act(async () => void (id = follow(build("v1"), { cwd: "C:/app", sessionId: "s1" }).id));
  expect(spins()).toBe(true);
  expect(button.getAttribute("aria-label")).toBe("Checks and following, 2 to check, 1 in progress");
  await act(async () => void patchFollowed(id, (item) => ({ ...item, state: "passed" })));
  expect(spins()).toBe(false);
  await act(async () => unfollow(id));
});

it("turns Auto on and off for the project", async () => {
  await open();
  const auto = (): HTMLElement => byText("Auto")!;
  expect(auto().getAttribute("aria-pressed")).toBe("false");
  await click(auto());
  expect(auto().getAttribute("aria-pressed")).toBe("true");
  expect(document.body.textContent).toContain("New pull requests and builds of this project");
  await click(auto());
  expect(auto().getAttribute("aria-pressed")).toBe("false");
});
