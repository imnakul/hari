import type { ReactElement } from "react";
import { openWebLink } from "../../browser/model/openWebLink";
import { followName, type FollowedItem } from "../model/followItem";
import { dismissFollowAlert, useFollowedItems } from "../model/followStore";
import { FollowStateIcon } from "./FollowStateIcon";

const TONE = {
  good: "text-emerald-500",
  bad: "text-red-400",
  info: "text-content/60",
} as const;

const BUTTON =
  "min-w-16 flex-1 rounded-md bg-content/10 px-2.5 py-1 text-[11px] font-medium text-content/85 hover:bg-content/20";

/** The followed items with news nobody has closed yet, newest first. */
export function useFollowAlerts(): FollowedItem[] {
  return useFollowedItems()
    .filter((item) => item.alert)
    .sort((a, b) => (b.alert?.at ?? 0) - (a.alert?.at ?? 0))
    .slice(0, 3);
}

/** Fork (L-589): a followed pull request or build has news. Stays until closed. */
export function FollowToast({
  item,
  onFocusSession,
}: {
  item: FollowedItem;
  onFocusSession: (sessionId: string) => void;
}): ReactElement | null {
  const { alert, sessionId } = item;
  if (!alert) return null;
  const name = followName(item.target);
  return (
    <article
      className="approval-toast pointer-events-auto overflow-hidden rounded-xl border border-content/20 border-dashed bg-content/10 shadow-xl backdrop-blur-xl"
      role={alert.tone === "bad" ? "alert" : "status"}
    >
      <div className="flex w-full flex-col gap-1.5 px-3.5 py-3">
        <span className="flex items-center gap-2">
          <FollowStateIcon state={item.state} />
          <span className="min-w-0 flex-1 truncate text-[13px] font-semibold leading-snug text-content">
            {item.title === name ? name : `${name} ${item.title}`}
          </span>
          <span className={`shrink-0 text-[11px] ${TONE[alert.tone]}`}>{alert.text}</span>
        </span>
        <span className="truncate text-[11px] text-content/50">
          {[item.target.repo.split("/")[1], item.detail === alert.text ? "" : item.detail]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      <div className="flex flex-wrap gap-2 border-t border-stroke px-3.5 py-2.5">
        <button
          type="button"
          className={BUTTON}
          onClick={() => {
            openWebLink(item.url);
            dismissFollowAlert(item.id);
          }}
        >
          Open on GitHub
        </button>
        {sessionId ? (
          <button
            type="button"
            className={BUTTON}
            onClick={() => {
              onFocusSession(sessionId);
              dismissFollowAlert(item.id);
            }}
          >
            Open chat
          </button>
        ) : null}
        <button type="button" className={BUTTON} onClick={() => dismissFollowAlert(item.id)}>
          Dismiss
        </button>
      </div>
    </article>
  );
}
