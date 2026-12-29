import { useState, type ReactElement } from "react";
import { storedChoice } from "../../../shared/lib/storedChoice";
import { ChevronRight } from "../../../shared/ui/icons";
import { SegmentedSwitch, type SegmentedOption } from "../../../shared/ui/SegmentedSwitch";
import { FollowingSection } from "../../following/ui/FollowingSection";
import type { LiveList } from "../../sessions/ui/useLiveList";
import { sessionTaskGroups } from "../../tasks/sessionTasks";
import { updateTask, type Task, type TaskStatus } from "../../tasks/tasks";
import { TaskStatusMenu } from "../../tasks/ui/TaskStatusIcon";
import type { ChecksScope } from "../model/checkItems";
import { ChecksSection } from "./ChecksSection";
import { PanelEmpty, PanelProblem, PanelSection, PanelTextButton } from "./panelParts";

type Chat = { id: string; cwd: string };

const SCOPES: readonly SegmentedOption<ChecksScope>[] = [
  { id: "session", label: "Session" },
  { id: "project", label: "Project" },
];
export const panelScope = storedChoice(
  "hari.chatPanelScope",
  "hari:chat-panel-scope-changed",
  ["session", "project"] as const,
  "session",
);
/** The panel is for a glance; the Session overview has the whole list. */
const MAX_TASKS = 6;

function TasksSection({
  chat,
  scope,
  tasks,
  onOpenTasks,
}: {
  chat: Chat;
  scope: ChecksScope;
  tasks: LiveList<Task>;
  onOpenTasks: (taskId?: string) => void;
}): ReactElement {
  const [problem, setProblem] = useState("");
  const groups = sessionTaskGroups(tasks.items, chat.id, chat.cwd);
  const open = [...groups.thisChat, ...(scope === "project" ? groups.project : [])].filter(
    (task) => task.status !== "completed",
  );
  const setStatus = async (task: Task, status: TaskStatus): Promise<void> => {
    setProblem("");
    try {
      const saved = await updateTask(task.id, { status });
      tasks.patch(saved, (other) => other.id === saved.id);
    } catch (reason) {
      setProblem(reason instanceof Error ? reason.message : String(reason));
    }
  };
  return (
    <PanelSection
      title="Tasks"
      count={open.length}
      actions={
        <PanelTextButton
          icon={ChevronRight}
          title="Open Tasks in the Session overview"
          onClick={() => onOpenTasks()}
        >
          All tasks
        </PanelTextButton>
      }
    >
      {problem ? <PanelProblem>{problem}</PanelProblem> : null}
      {open.length === 0 && !tasks.loading ? (
        <PanelEmpty>
          {scope === "session" ? "No open tasks in this chat." : "No open tasks in this project."}
        </PanelEmpty>
      ) : (
        <ul>
          {open.slice(0, MAX_TASKS).map((task) => (
            <li key={task.id} className="flex items-center rounded-md pr-1 hover:bg-content/5">
              <TaskStatusMenu
                iconOnly
                status={task.status}
                onChange={(status) => void setStatus(task, status)}
              />
              <button
                type="button"
                title={task.title}
                className="min-w-0 flex-1 truncate py-1 text-left text-[12.5px] text-content/85 hover:text-content"
                onClick={() => onOpenTasks(task.id)}
              >
                {task.title}
              </button>
            </li>
          ))}
        </ul>
      )}
      {open.length > MAX_TASKS ? (
        <PanelEmpty>{open.length - MAX_TASKS} more in All tasks.</PanelEmpty>
      ) : null}
    </PanelSection>
  );
}

/** Fork (L-588): tasks, things to check and followed work, above the composer. */
export function ChatPanel({
  chat,
  tasks,
  onOpenTasks,
  onClose,
}: {
  chat: Chat;
  tasks: LiveList<Task>;
  onOpenTasks: (taskId?: string) => void;
  onClose: () => void;
}): ReactElement {
  const scope = panelScope.use();
  return (
    <>
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-stroke pl-3 pr-2">
        <h2 className="text-[12.5px] font-medium text-content">Tasks and checks</h2>
        <div className="ml-auto">
          <SegmentedSwitch
            ariaLabel="Show items from"
            options={SCOPES}
            value={scope}
            onChange={panelScope.save}
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <TasksSection chat={chat} scope={scope} tasks={tasks} onOpenTasks={onOpenTasks} />
        <ChecksSection chat={chat} scope={scope} tasks={tasks} onLeave={onClose} />
        <div aria-hidden className="mx-3 h-px bg-stroke" />
        <FollowingSection chat={chat} scope={scope} onLeave={onClose} />
      </div>
    </>
  );
}
