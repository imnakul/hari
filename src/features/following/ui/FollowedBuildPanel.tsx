import { useMemo, type ReactElement } from "react";
import { ExternalLink } from "../../../shared/ui/icons";
import { openUrl } from "@tauri-apps/plugin-opener";
import { PANEL_ICON_BUTTON } from "../../checks/ui/panelParts";
import { useGithubPrChecks } from "../../inbox/hooks/useGithubPrChecks";
import { InboxPrChecks } from "../../inbox/ui/InboxPrChecks";
import { LinkedPanelFrame } from "../../inbox/ui/LinkedPanelFrame";
import { followBuildJobs } from "../model/followCheck";
import { followName, isInProgress, type FollowedItem } from "../model/followItem";
import { useFollowedItems } from "../model/followStore";
import { FollowStateIcon, followStateLabel } from "./FollowStateIcon";

/** Fork (L-589): a followed build beside the chat, with its jobs and their steps. */
export function FollowedBuildPanel({
  item: opened,
  cwd,
  visible,
  onClose,
}: {
  item: FollowedItem;
  cwd: string;
  visible: boolean;
  onClose: () => void;
}): ReactElement {
  // Its latest state while it is followed, else as it was when opened.
  const item = useFollowedItems().find((one) => one.id === opened.id) ?? opened;
  const { target } = opened;
  const loader = useMemo(
    () => ({ key: opened.id, load: () => followBuildJobs(target) }),
    [opened.id, target],
  );
  const going = isInProgress(item);
  const view = useGithubPrChecks({
    cwd,
    repo: target.repo,
    number: 0,
    enabled: true,
    open: going,
    poll: visible,
    // Ending is news: read the jobs once more.
    revision: going ? 0 : 1,
    loader,
  });
  const name = followName(target);
  const waiting = view.checks?.checks.length === 0;

  return (
    <LinkedPanelFrame
      label={`Followed build ${name}`}
      kind="build"
      busy={view.loading}
      visible={visible}
      contentKey={opened.id}
      onClose={onClose}
    >
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex h-9 shrink-0 items-center gap-2 border-b border-stroke pl-4 pr-11">
          <span className="min-w-0 flex-1 truncate text-[12px] text-content/55">{target.repo}</span>
          <button
            type="button"
            className={PANEL_ICON_BUTTON}
            aria-label={`Open ${name} on GitHub`}
            title="Open on GitHub"
            onClick={() => void openUrl(item.url)}
          >
            <ExternalLink aria-hidden className="size-3.5" strokeWidth={1.75} />
          </button>
        </header>
        <div data-inbox-detail-scroll className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
          <h1 className="px-2 text-[15px] font-medium leading-snug text-content [overflow-wrap:anywhere]">
            {item.title === name ? name : `${name} ${item.title}`}
          </h1>
          <p className="mb-6 mt-1.5 flex items-center gap-1.5 px-2 text-[12px] text-content/55">
            <FollowStateIcon state={item.state} />
            {item.detail || followStateLabel(item.state)}
          </p>
          {waiting ? (
            <p className="px-2 text-[13px] text-content/50">
              GitHub shows no jobs for this build yet.
            </p>
          ) : (
            <InboxPrChecks
              view={view}
              onRefresh={view.refresh}
              cwd={cwd}
              repo={target.repo}
              label="Build jobs"
            />
          )}
        </div>
      </div>
    </LinkedPanelFrame>
  );
}
