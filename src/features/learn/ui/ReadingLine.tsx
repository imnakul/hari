import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { GlassBackdrop } from "../../../app/shell/GlassBackdrop";
import {
  centerNotificationsSnapshot,
  OPEN_NOTIFICATION_SESSION_EVENT,
  subscribeCenterNotifications,
  type CenterNotification,
} from "../../notifications/model/notificationCenter";
import { pickInsight, RECENT_INSIGHTS, type Insight } from "../model/insights";
import { loadLearn } from "../model/learnStore";
import { startLearnSync } from "../model/learnSync";
import { InsightActions, InsightBody, InsightKind, useInsightMarks } from "./InsightParts";
import { play } from "./motion";
import { FOCUS_RING, PrimaryButton } from "./parts";

const HOLD_MS = 11_000;
/** Before the first thought, and before a finished chat is told. */
const SOON_MS = 500;
const AFTER_KNOWN_MS = 900;
const AFTER_CARD_MS = 3_500;
/** A click this soon after a change was meant for the thought before it. */
const SETTLE_MS = 320;
const FADE_MS = 200;
const LEAVE_MS = 220;
const ARRIVE_MS = 560;
const OPEN_MS = 460;
const CLOSE_SPEED = 1.5;
const CARD_LEAVE_MS = 160;
const CARD_ARRIVE_MS = 420;
const EASE_OUT = "cubic-bezier(.22, 1, .36, 1)";
const EASE_IN = "cubic-bezier(.4, 0, 1, 1)";

type Shown = { insight: Insight } | { chat: CenterNotification };

/** The last thoughts shown, in any chat, so a new turn doesn't repeat one. */
let recent: readonly string[] = [];

/** The card grown out of the line: glass, title and body move on their own, by transform and opacity. */
function OpenCard({
  insight,
  onNext,
  onClosed,
  onUse,
}: {
  insight: Insight;
  onNext: () => void;
  onClosed: (used: boolean) => void;
  onUse: (text: string) => void;
}): ReactNode {
  const mark = useInsightMarks().get(insight.id);
  const card = useRef<HTMLDivElement>(null);
  const glass = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLButtonElement>(null);
  const words = useRef<HTMLSpanElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const opening = useRef<(Animation | undefined)[]>([]);
  const leaving = useRef<(Animation | undefined)[]>([]);
  const timer = useRef(0);
  const closing = useRef(false);
  const first = useRef(insight);
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const node = card.current;
    if (!node) return;
    title.current?.focus({ preventScroll: true });
    const line = node.parentElement?.offsetHeight ?? 32;
    const top = node.offsetHeight - line;
    const titleTop = top - ((header.current?.offsetHeight ?? line) - line) / 2;
    const options: KeyframeAnimationOptions = { duration: OPEN_MS, easing: EASE_OUT, fill: "both" };
    opening.current = [
      play(glass.current, [{ opacity: 0, transform: `translateY(${top}px)` }, { opacity: 1, transform: "none" }], options),
      play(header.current, [{ opacity: 0.4, transform: `translateY(${titleTop}px)` }, { opacity: 1, transform: "none" }], options),
      play(words.current, [{ transform: "scale(.76)" }, { transform: "none" }], options),
      play(
        body.current,
        [
          { opacity: 0, transform: "translateY(26px)" },
          { opacity: 0, transform: "translateY(20px)", offset: 0.25 },
          { opacity: 1, transform: "none" },
        ],
        options,
      ),
    ];
    const shown = window.setTimeout(() => setReady(true), OPEN_MS);
    return () => {
      window.clearTimeout(shown);
      window.clearTimeout(timer.current);
      for (const animation of opening.current) animation?.cancel();
    };
  }, []);

  useLayoutEffect(() => {
    if (first.current === insight) return;
    first.current = insight;
    for (const animation of leaving.current) animation?.cancel();
    leaving.current = [];
    if (body.current) body.current.scrollTop = 0;
    for (const part of [words.current, body.current]) {
      play(part, [{ opacity: 0, transform: "translateX(36px)" }, { opacity: 1, transform: "none" }], {
        duration: CARD_ARRIVE_MS,
        easing: EASE_OUT,
      });
    }
  }, [insight]);

  const next = (): void => {
    const node = card.current;
    if (!node || closing.current || timer.current) return;
    // Never shorter than before, so Next stays under the pointer.
    node.style.minHeight = `${node.offsetHeight}px`;
    leaving.current = [words.current, body.current].map((part) =>
      play(part, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(-16px)" }], {
        duration: CARD_LEAVE_MS,
        easing: EASE_IN,
        fill: "forwards",
      }),
    );
    timer.current = window.setTimeout(() => {
      timer.current = 0;
      onNext();
    }, CARD_LEAVE_MS);
  };
  const close = (used = false): void => {
    if (closing.current) return;
    closing.current = true;
    window.clearTimeout(timer.current);
    for (const animation of leaving.current) animation?.cancel();
    for (const animation of opening.current) {
      animation?.updatePlaybackRate(-CLOSE_SPEED);
      animation?.play();
    }
    timer.current = window.setTimeout(() => onClosed(used), OPEN_MS / CLOSE_SPEED);
  };

  return (
    <div
      ref={card}
      role="group"
      aria-label={insight.name}
      tabIndex={-1}
      data-insight-card
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // Escape elsewhere in the chat stops the agent.
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
      className="absolute inset-x-0 bottom-0 isolate rounded-2xl outline-none"
    >
      <div aria-hidden className="absolute inset-0 overflow-hidden rounded-2xl">
        <GlassBackdrop ref={glass} className="popover-backdrop border border-content/10" />
      </div>
      <div className="relative flex flex-col px-3.5 pb-3.5">
        <div ref={header} className="-mr-2 flex min-h-[52px] items-center gap-1 py-1.5">
          <button
            ref={title}
            type="button"
            aria-expanded
            title="Close"
            onClick={() => close()}
            className={`flex min-h-10 min-w-0 flex-1 items-center gap-3 rounded-md text-left ${FOCUS_RING}`}
          >
            <InsightKind label={insight.label} />
            <span
              ref={words}
              className="min-w-0 origin-left text-balance text-[17px] font-semibold leading-snug tracking-[-0.015em]"
            >
              {insight.line}
            </span>
          </button>
          <InsightActions insight={insight} mark={mark} onNext={next} />
        </div>
        <div ref={body} className="max-h-[min(56vh,460px)] overflow-y-auto overscroll-contain">
          <InsightBody key={insight.id} insight={insight} ready={ready}>
            <PrimaryButton
              onClick={() => {
                onUse(`${insight.name}: ${insight.line}`);
                close(true);
              }}
            >
              Use in this message
            </PrimaryButton>
          </InsightBody>
        </div>
      </div>
    </div>
  );
}

function Line({
  visible,
  sessionId,
  open,
  onOpenChange,
  onUse,
}: {
  visible: boolean;
  sessionId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUse: (text: string) => void;
}): ReactNode {
  const marks = useInsightMarks();
  const [shown, setShown] = useState<Shown | null>(null);
  /** A new object starts the clock again, even with the same time. */
  const [wait, setWait] = useState({ ms: SOON_MS });
  const [startedAt] = useState(() => Date.now());
  const [told, setTold] = useState<ReadonlySet<string>>(new Set());
  const root = useRef<HTMLDivElement>(null);
  const say = useRef<HTMLButtonElement>(null);
  const words = useRef<HTMLSpanElement>(null);
  const swap = useRef(0);
  const leaving = useRef<Animation | undefined>(undefined);
  const arrivedAt = useRef(0);
  const refocus = useRef(false);

  useEffect(() => {
    startLearnSync();
    void loadLearn();
  }, []);

  const notices = useSyncExternalStore(subscribeCenterNotifications, centerNotificationsSnapshot);
  const finished = useMemo(
    () =>
      notices.filter(
        ({ id, kind, at, read, seenOnDesktop, sessionId: chat }) =>
          kind === "finished" && at >= startedAt && !read && !seenOnDesktop && chat && chat !== sessionId && !told.has(id),
      ),
    [notices, startedAt, sessionId, told],
  );
  const telling = shown !== null && "chat" in shown;
  const urgent = finished.length > 0 && !telling;
  useEffect(() => {
    if (urgent) setWait({ ms: SOON_MS });
  }, [urgent]);

  const pick = (): Insight => {
    const insight = pickInsight(marks, recent);
    recent = [insight.id, ...recent].slice(0, RECENT_INSIGHTS);
    return insight;
  };
  const stopSwap = (): void => {
    window.clearTimeout(swap.current);
    swap.current = 0;
    leaving.current?.cancel();
  };
  const advance = (): void => {
    if (swap.current) return;
    const swapIn = (): void => {
      swap.current = 0;
      // Oldest first: the list is newest first.
      const chat = finished.at(-1);
      if (chat) setTold((before) => new Set(before).add(chat.id));
      setShown(chat ? { chat } : { insight: pick() });
      setWait({ ms: HOLD_MS });
    };
    if (!shown) return swapIn();
    leaving.current = play(
      words.current,
      [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${telling ? 14 : -14}px)` }],
      { duration: LEAVE_MS, easing: EASE_IN, fill: "forwards" },
    );
    swap.current = window.setTimeout(swapIn, LEAVE_MS);
  };
  const advanceRef = useRef(advance);
  advanceRef.current = advance;

  useEffect(() => {
    if (!visible || open) return;
    const timer = window.setTimeout(() => advanceRef.current(), wait.ms);
    return () => window.clearTimeout(timer);
  }, [visible, open, wait]);
  useEffect(() => stopSwap, [visible]);

  // New words arrive from the right; a finished chat from the left.
  useLayoutEffect(() => {
    if (!shown || open) return;
    arrivedAt.current = performance.now();
    leaving.current?.cancel();
    play(
      words.current,
      [{ opacity: 0, transform: `translateX(${"chat" in shown ? -44 : 44}px)` }, { opacity: 1, transform: "none" }],
      { duration: ARRIVE_MS, easing: EASE_OUT },
    );
    // Only a new thought arrives; closing the card on the same one doesn't.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  useLayoutEffect(() => {
    if (open || !refocus.current) return;
    refocus.current = false;
    say.current?.focus({ preventScroll: true });
  }, [open]);

  // The jump-to-latest button sits in the same place, so it makes room (insightPicture.css).
  const showing = visible && shown !== null;
  useLayoutEffect(() => {
    const column = root.current?.closest<HTMLElement>("[data-chat-column]");
    if (!column || !showing) return;
    column.dataset.readingLine = open ? "open" : "on";
    return () => {
      delete column.dataset.readingLine;
    };
  }, [showing, open]);

  const settling = (): boolean => performance.now() - arrivedAt.current < SETTLE_MS;
  const fade = `transition-opacity duration-200 ${visible ? "" : "opacity-0"}`;
  return (
    <div ref={root} data-reading-line inert={!visible} className="absolute inset-x-1.5 bottom-full z-20 mb-1 h-8 rounded-[10px]">
      {shown ? (
        <>
          <GlassBackdrop className={`agent-chat-fade-in bg-content/[0.04] ${open ? "opacity-0" : fade}`} />
          <div className={`relative flex h-full items-center gap-1 pl-3.5 pr-1 text-content ${open ? "invisible" : fade}`}>
            {"chat" in shown ? (
              <>
                <span role="status" className="min-w-0 flex-1 overflow-hidden text-[13px]">
                  <span ref={words} className="flex items-center gap-2.5">
                    <span aria-hidden className="size-2 shrink-0 rounded-[3px] bg-accent" />
                    <span className="truncate">{shown.chat.title} finished</span>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent(OPEN_NOTIFICATION_SESSION_EVENT, { detail: shown.chat.sessionId }));
                    advance();
                  }}
                  className={`h-6 shrink-0 rounded-md bg-content/10 px-2.5 text-[12px] transition-colors duration-150 hover:bg-content/15 ${FOCUS_RING}`}
                >
                  Open chat
                </button>
              </>
            ) : (
              <>
                <button
                  ref={say}
                  type="button"
                  aria-expanded={false}
                  onClick={() => {
                    stopSwap();
                    onOpenChange(true);
                  }}
                  className={`flex h-7 min-w-0 flex-1 items-center overflow-hidden rounded-md text-left ${FOCUS_RING}`}
                >
                  <span ref={words} className="flex min-w-0 items-center gap-3">
                    <InsightKind label={shown.insight.label} />
                    <span className="truncate text-[13px]">{shown.insight.line}</span>
                  </span>
                </button>
                <InsightActions
                  insight={shown.insight}
                  mark={marks.get(shown.insight.id)}
                  ignoreClick={settling}
                  onKnown={() => setWait({ ms: AFTER_KNOWN_MS })}
                  onNext={advance}
                />
              </>
            )}
          </div>
          {open && "insight" in shown ? (
            <OpenCard
              insight={shown.insight}
              onNext={() => setShown({ insight: pick() })}
              onUse={onUse}
              onClosed={(used) => {
                refocus.current = !used;
                onOpenChange(false);
                setWait({ ms: finished.length ? SOON_MS : AFTER_CARD_MS });
              }}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/**
 * The reading line (fork, L-611): one short thought above the message box while
 * the agent works. It lies over the chat's bottom margin, so nothing moves for it.
 */
export function ReadingLine({
  busy,
  blocked,
  sessionId,
  onUse,
}: {
  busy: boolean;
  /** Something else needs this place: a question, a picker, or the chat is off screen. */
  blocked: boolean;
  sessionId?: string;
  onUse: (text: string) => void;
}): ReactNode {
  const [open, setOpen] = useState(false);
  const on = busy || open;
  const [kept, setKept] = useState(on);
  useEffect(() => {
    if (on) {
      setKept(true);
      return;
    }
    const timer = window.setTimeout(() => setKept(false), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [on]);
  if (!on && !kept) return null;
  return <Line visible={on && (!blocked || open)} sessionId={sessionId} open={open} onOpenChange={setOpen} onUse={onUse} />;
}
