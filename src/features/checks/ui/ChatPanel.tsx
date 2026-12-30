import type { ReactElement, RefObject } from "react";
import { storedChoice } from "../../../shared/lib/storedChoice";
import { SegmentedSwitch, type SegmentedOption } from "../../../shared/ui/SegmentedSwitch";
import { FollowingSection } from "../../following/ui/FollowingSection";
import type { ScheduledPrompt } from "../../scheduled-prompts/model/scheduledPrompts";
import { ScheduledSection } from "../../scheduled-prompts/ui/ScheduledSection";
import type { LiveList } from "../../sessions/ui/useLiveList";
import type { Task } from "../../tasks/tasks";
import type { ChecksScope } from "../model/checkItems";
import { ChecksSection } from "./ChecksSection";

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

/** Fork (L-588): things to check, scheduled prompts and followed work, above the composer. Tasks are in the Session overview. */
export function ChatPanel({
  chat,
  tasks,
  cancelEdit,
  onSchedule,
  onClose,
}: {
  chat: Chat;
  tasks: LiveList<Task>;
  /** See `ChecksSection`. */
  cancelEdit: RefObject<(() => void) | null>;
  /** Opens the schedule form, for a new one when null. */
  onSchedule: (schedule: ScheduledPrompt | null) => void;
  onClose: () => void;
}): ReactElement {
  const scope = panelScope.use();
  return (
    <>
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-stroke pl-3 pr-2">
        <h2 className="text-[12.5px] font-medium text-content">Checks and following</h2>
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
        <ChecksSection
          chat={chat}
          scope={scope}
          tasks={tasks}
          cancelEdit={cancelEdit}
          onLeave={onClose}
        />
        <div aria-hidden className="mx-3 h-px bg-stroke" />
        <ScheduledSection chat={chat} scope={scope} onEdit={onSchedule} />
        <div aria-hidden className="mx-3 h-px bg-stroke" />
        <FollowingSection chat={chat} scope={scope} onLeave={onClose} />
      </div>
    </>
  );
}
