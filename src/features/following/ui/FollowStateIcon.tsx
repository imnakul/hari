import type { ReactElement } from "react";
import {
  CheckCircle,
  CircleX,
  Clock,
  GitMerge,
  GitPullRequestClosed,
  LoaderCircle,
} from "../../../shared/ui/icons";
import type { FollowState } from "../model/followItem";

const LOOK = {
  waiting: { icon: Clock, tone: "text-content/40", label: "Waiting" },
  running: { icon: LoaderCircle, tone: "text-amber-500", label: "Running" },
  passed: { icon: CheckCircle, tone: "text-emerald-500", label: "Passed" },
  failed: { icon: CircleX, tone: "text-red-400", label: "Failed" },
  merged: { icon: GitMerge, tone: "text-emerald-500", label: "Merged" },
  closed: { icon: GitPullRequestClosed, tone: "text-content/40", label: "Closed" },
} as const;

export function followStateLabel(state: FollowState): string {
  return LOOK[state].label;
}

export function FollowStateIcon({ state }: { state: FollowState }): ReactElement {
  const { icon: Icon, tone } = LOOK[state];
  return (
    <Icon
      aria-hidden
      className={`size-3.5 shrink-0 ${tone} ${state === "running" ? "motion-safe:animate-spin" : ""}`}
      strokeWidth={1.75}
    />
  );
}
