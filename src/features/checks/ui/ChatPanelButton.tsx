import { useCallback, useRef, useState, type ReactElement } from "react";
import { CheckCheck } from "../../../shared/ui/icons";
import { Popover } from "../../../shared/ui/Popover";
import { useLiveList } from "../../sessions/ui/useLiveList";
import {
  loadTasks,
  peekTasks,
  TASKS_CHANGED_EVENT,
  TASKS_CHANGED_TAURI_EVENT,
} from "../../tasks/tasks";
import { openCheckCount } from "../model/checkItems";
import { ChatPanel } from "./ChatPanel";

/** Fork (L-588): opens the chat's tasks, checks and followed work. */
export function ChatPanelButton({
  chat,
  onOpenTasks,
}: {
  chat: { id: string; cwd: string };
  onOpenTasks: (taskId?: string) => void;
}): ReactElement {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const tasks = useLiveList(loadTasks, peekTasks, TASKS_CHANGED_EVENT, TASKS_CHANGED_TAURI_EVENT);
  const count = openCheckCount(tasks.items, chat.id);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((now) => !now)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={count > 0 ? `Tasks and checks, ${count} to check` : "Tasks and checks"}
        title={count > 0 ? `Tasks and checks (${count} to check)` : "Tasks and checks"}
        className={`flex h-6 min-w-6 items-center justify-center gap-1 rounded-md px-1 transition-colors duration-100 hover:bg-content/5 hover:text-content ${
          open ? "text-accent" : "text-content/50"
        }`}
      >
        <CheckCheck aria-hidden className="size-3.5" strokeWidth={1.75} />
        {count > 0 ? <span className="text-[11px] tabular-nums">{count}</span> : null}
      </button>
      {open ? (
        <Popover
          anchor={trigger}
          side="top"
          align="end"
          gap={8}
          width={380}
          maxHeight={520}
          role="dialog"
          aria-label="Tasks and checks"
          onDismiss={close}
          className="flex flex-col overflow-hidden"
        >
          <ChatPanel
            chat={chat}
            tasks={tasks}
            onClose={close}
            onOpenTasks={(taskId) => {
              close();
              onOpenTasks(taskId);
            }}
          />
        </Popover>
      ) : null}
    </>
  );
}
