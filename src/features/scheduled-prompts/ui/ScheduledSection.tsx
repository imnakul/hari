import type { ReactElement } from "react";
import { Plus } from "../../../shared/ui/icons";
import type { ChecksScope } from "../../checks/model/checkItems";
import { PanelEmpty, PanelProblem, PanelSection, PanelTextButton } from "../../checks/ui/panelParts";
import { useScheduledPrompts } from "../hooks/useScheduledPrompts";
import { upcomingFor, type ScheduledPrompt } from "../model/scheduledPrompts";
import { ScheduleRow } from "./ScheduledButton";

/** Fork (L-494, L-588): the prompts still to be sent in this chat or project. */
export function ScheduledSection({
  chat,
  scope,
  onEdit,
}: {
  chat: { id: string; cwd: string };
  scope: ChecksScope;
  /** Opens the form, for a new one when null. */
  onEdit: (schedule: ScheduledPrompt | null) => void;
}): ReactElement {
  const { state } = useScheduledPrompts();
  const all = state.kind === "ready" ? state.schedules : [];
  const items = upcomingFor(all, chat, scope);
  const elsewhere = scope === "session" ? upcomingFor(all, chat, "project").length : 0;
  return (
    <PanelSection
      title="Scheduled"
      count={items.length}
      actions={
        <PanelTextButton icon={Plus} title="Schedule a prompt" onClick={() => onEdit(null)}>
          Schedule
        </PanelTextButton>
      }
    >
      {state.kind === "error" ? (
        <PanelProblem>Couldn’t load scheduled prompts: {state.message}</PanelProblem>
      ) : items.length > 0 ? (
        <ul className="flex flex-col">
          {items.map((schedule) => (
            <ScheduleRow key={schedule.id} schedule={schedule} onEdit={() => onEdit(schedule)} />
          ))}
        </ul>
      ) : state.kind === "loading" ? (
        <PanelEmpty>Loading…</PanelEmpty>
      ) : (
        <PanelEmpty>
          {elsewhere > 0
            ? `Nothing for this chat. ${elsewhere} waiting in this project.`
            : "Prompts set to send here later show up here."}
        </PanelEmpty>
      )}
    </PanelSection>
  );
}
