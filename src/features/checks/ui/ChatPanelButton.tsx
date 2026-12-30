import { useCallback, useRef, useState, type ReactElement } from "react";
import { CheckCheck, LoaderCircle } from "../../../shared/ui/icons";
import { Popover, type PopoverDismissReason } from "../../../shared/ui/Popover";
import { followedFor, isInProgress } from "../../following/model/followItem";
import { useFollowedItems } from "../../following/model/followStore";
import type { ScheduledPrompt } from "../../scheduled-prompts/model/scheduledPrompts";
import { ScheduledPromptForm } from "../../scheduled-prompts/ui/ScheduledPromptForm";
import { useLiveList } from "../../sessions/ui/useLiveList";
import {
  loadTasks,
  peekTasks,
  TASKS_CHANGED_EVENT,
  TASKS_CHANGED_TAURI_EVENT,
} from "../../tasks/tasks";
import { openCheckCount } from "../model/checkItems";
import { ChatPanel, panelScope } from "./ChatPanel";

/** Fork (L-588): opens the chat's checks, scheduled prompts and followed work. */
export function ChatPanelButton({
  chat,
}: {
  /** `started` is false until its first message: nothing can be sent into it later yet. */
  chat: { id: string; cwd: string; title: string; started: boolean };
}): ReactElement {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [scheduling, setScheduling] = useState<{ schedule: ScheduledPrompt | null } | null>(null);
  const tasks = useLiveList(loadTasks, peekTasks, TASKS_CHANGED_EVENT, TASKS_CHANGED_TAURI_EVENT);
  const count = openCheckCount(tasks.items, chat.id);
  const running = followedFor(useFollowedItems(), chat, panelScope.use()).filter(isInProgress).length;
  const notes = [
    count > 0 ? `${count} to check` : "",
    running > 0 ? `${running} in progress` : "",
  ].filter(Boolean);
  const close = useCallback(() => setOpen(false), []);
  const cancelEdit = useRef<(() => void) | null>(null);
  const dismiss = useCallback((reason: PopoverDismissReason) => {
    if (reason === "escape" && cancelEdit.current) cancelEdit.current();
    else setOpen(false);
  }, []);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((now) => !now)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={["Checks and following", ...notes].join(", ")}
        title={notes.length > 0 ? `Checks and following (${notes.join(", ")})` : "Checks and following"}
        className={`flex h-6 min-w-6 items-center justify-center gap-1 rounded-md px-1 transition-colors duration-100 hover:bg-content/5 hover:text-content ${
          open ? "text-accent" : "text-content/50"
        }`}
      >
        {running > 0 ? (
          <LoaderCircle
            aria-hidden
            className="size-3.5 motion-safe:animate-spin"
            strokeWidth={1.75}
          />
        ) : (
          <CheckCheck aria-hidden className="size-3.5" strokeWidth={1.75} />
        )}
        {count > 0 ? <span className="text-[11px] tabular-nums">{count}</span> : null}
      </button>
      {open ? (
        <Popover
          anchor={trigger}
          side="top"
          align="end"
          gap={8}
          width={480}
          maxHeight={560}
          role="dialog"
          aria-label="Checks and following"
          onDismiss={dismiss}
          className="flex flex-col overflow-hidden"
        >
          <ChatPanel
            chat={chat}
            tasks={tasks}
            cancelEdit={cancelEdit}
            onSchedule={(schedule) => {
              // The panel closes on a click outside it, so the form can't live inside.
              close();
              setScheduling({ schedule });
            }}
            onClose={close}
          />
        </Popover>
      ) : null}
      {scheduling ? (
        <ScheduledPromptForm
          schedule={scheduling.schedule}
          initialCwd={chat.cwd}
          initialTarget={chat.started ? { id: chat.id, title: chat.title } : undefined}
          onClose={() => setScheduling(null)}
        />
      ) : null}
    </>
  );
}
