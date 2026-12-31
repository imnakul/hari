import { openUrl } from "@tauri-apps/plugin-opener";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bookmark, Check, ChevronRight, ExternalLink } from "../../../shared/ui/icons";
import { SegmentedSwitch, type SegmentedOption } from "../../../shared/ui/SegmentedSwitch";
import { insightArt } from "../model/insightArt";
import { insightMarks, markSetting, markSettingId, type Insight, type InsightLabel, type InsightMark, type InsightMarks } from "../model/insights";
import { removeLearn, saveLearn, useLearnState } from "../model/learnStore";
import { InsightPicture, type InsightView } from "./InsightPicture";
import { FOCUS_RING, IconAction } from "./parts";

const SAID_MS = 1_300;
const VIEWS: SegmentedOption<InsightView>[] = [
  { id: "before", label: "Before" },
  { id: "after", label: "After" },
];

export function useInsightMarks(): InsightMarks {
  const { setting } = useLearnState().tables;
  return useMemo(() => insightMarks(setting), [setting]);
}

export function InsightKind({ label }: { label: InsightLabel }): ReactNode {
  return (
    <span data-label={label} className="insight-label shrink-0 text-[12px] font-semibold">
      {label}
    </span>
  );
}

/** The bold picture, small. Decorative: the words beside it say the same. */
export function InsightThumb({ id }: { id: string }): ReactNode {
  const src = useMemo(() => {
    const art = insightArt(id);
    return art && `data:image/svg+xml,${encodeURIComponent(art)}`;
  }, [id]);
  if (!src) return null;
  return (
    <span className="insight-grain relative block aspect-[8/5] w-full overflow-hidden rounded-[inherit]">
      <img src={src} alt="" loading="lazy" draggable={false} className="size-full object-cover" />
    </span>
  );
}

/** Tick shows a card less, Save shows it more, Next moves on. Says what happened for a moment. */
export function InsightActions({
  insight,
  mark,
  onKnown,
  onNext,
  ignoreClick,
}: {
  insight: Insight;
  mark: InsightMark | undefined;
  onKnown?: () => void;
  onNext: () => void;
  /** True just after the card changed, so a click meant for the last one doesn't mark this one. */
  ignoreClick?: () => boolean;
}): ReactNode {
  const [said, setSaid] = useState("");
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const say = useCallback((text: string): void => {
    window.clearTimeout(timer.current);
    setSaid(text);
    timer.current = window.setTimeout(() => setSaid(""), SAID_MS);
  }, []);
  const toggle = (next: InsightMark): void => {
    if (ignoreClick?.()) return;
    const off = mark === next;
    const done = off
      ? removeLearn("setting", markSettingId(insight.id))
      : saveLearn({ kind: "setting", value: markSetting(insight.id, next) });
    done.catch(() => say("Couldn't save"));
    if (next === "known") say(off ? "Back to normal" : "Shown less often");
    else say(off ? "Removed" : "Saved in Learn");
    if (next === "known" && !off) onKnown?.();
  };
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <span role="status" className="pointer-events-none px-1 text-[12px] text-content/70">
        {said ? <span className="agent-chat-fade-in">{said}</span> : null}
      </span>
      <IconAction
        icon={Check}
        label="I know this: show it less"
        aria-pressed={mark === "known"}
        on={mark === "known"}
        onClick={() => toggle("known")}
      />
      <IconAction
        icon={Bookmark}
        label="Save: show it more"
        aria-pressed={mark === "saved"}
        on={mark === "saved"}
        filled={mark === "saved"}
        onClick={() => toggle("saved")}
      />
      <IconAction icon={ChevronRight} label="Next" onClick={onNext} />
    </div>
  );
}

/** A thought in full: how it looks when followed and ignored, why, where, and when not to. */
export function InsightBody({
  insight,
  ready = true,
  children,
}: {
  insight: Insight;
  /** False while the card is still opening: the picture waits. */
  ready?: boolean;
  /** The main action, when there is one. */
  children?: ReactNode;
}): ReactNode {
  const [view, setView] = useState<InsightView>("after");
  const [failed, setFailed] = useState(false);
  const { source } = insight;
  return (
    <div className="@container/insight">
      <div className="grid gap-x-5 gap-y-4 @min-[560px]/insight:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-2 self-start">
          <InsightPicture id={insight.id} name={insight.name} view={view} ready={ready} />
          <SegmentedSwitch ariaLabel="Before or after" options={VIEWS} value={view} onChange={setView} />
        </div>
        <div className="flex min-w-0 flex-col gap-2.5 text-[13px] leading-relaxed">
          <div>
            <h3 className="font-semibold text-content">{insight.name}</h3>
            <p className="text-pretty text-content/80">{insight.why}</p>
          </div>
          <dl className="flex flex-col gap-2">
            <div>
              <dt className="font-semibold text-content">Where it applies</dt>
              <dd className="text-pretty text-content/80">{insight.where}</dd>
            </div>
            <div>
              <dt className="font-semibold text-content">When not to</dt>
              <dd className="text-pretty text-content/80">{insight.avoid}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap items-center gap-3 pt-1 text-[12px] text-content/60">
            {children}
            {source ? (
              <button
                type="button"
                title={source.url}
                onClick={() => {
                  setFailed(false);
                  openUrl(source.url).catch(() => setFailed(true));
                }}
                className={`inline-flex min-w-0 items-center gap-1 rounded underline-offset-2 hover:text-content hover:underline ${FOCUS_RING}`}
              >
                <span className="truncate">{source.label}</span>
                <ExternalLink aria-hidden className="size-3 shrink-0" strokeWidth={1.75} />
              </button>
            ) : (
              <span>Common practice</span>
            )}
            {failed ? <span role="alert">Couldn't open the link.</span> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
