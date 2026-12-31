import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Bookmark, Check } from "../../../shared/ui/icons";
import { SearchableSelect } from "../../../shared/ui/SearchableSelect";
import {
  filterInsights,
  INSIGHT_LABELS,
  INSIGHT_TOPIC_LABEL,
  INSIGHT_TOPICS,
  INSIGHTS,
  type Insight,
  type InsightFilter,
  type InsightMark,
  type MarkFilter,
} from "../model/insights";
import { InsightActions, InsightBody, InsightKind, InsightThumb, useInsightMarks } from "./InsightParts";
import { play } from "./motion";
import { EmptyState, FilterChips, FOCUS_RING } from "./parts";

const MOVE: KeyframeAnimationOptions = { duration: 420, easing: "cubic-bezier(.22, 1, .36, 1)" };
const ALL: InsightFilter = { topic: "all", label: "all", mark: "all" };
const MARKS: { id: MarkFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "saved", label: "Saved" },
  { id: "known", label: "Known" },
];
const EMPTY: Record<MarkFilter, string> = {
  all: "Pick another topic or kind.",
  saved: "Press the bookmark on a card to save it here. Saved cards also come more often in the reading line.",
  known: "Press the tick on a card you already know. Known cards come less often in the reading line.",
};

/** Where the person was, so coming back to Learn opens the same place. */
const remembered: { filter: InsightFilter; open: string | null } = { filter: ALL, open: null };

/** Cards slide to their new places when one opens or closes; the opened one fades in. */
function useSlidingTiles(grid: RefObject<HTMLElement | null>, open: string | null, order: string): void {
  const places = useRef(new Map<string, { left: number; top: number }>());
  const lastOpen = useRef(open);
  useLayoutEffect(() => {
    const before = places.current;
    const after = new Map<string, { left: number; top: number }>();
    const changed = lastOpen.current !== open;
    lastOpen.current = open;
    for (const tile of grid.current?.querySelectorAll<HTMLElement>("[data-insight]") ?? []) {
      const id = tile.dataset.insight ?? "";
      const place = { left: tile.offsetLeft, top: tile.offsetTop };
      after.set(id, place);
      const from = before.get(id);
      if (!changed) continue;
      if (id === open) play(tile, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], MOVE);
      else if (from && (from.left !== place.left || from.top !== place.top)) {
        play(
          tile,
          [{ transform: `translate(${from.left - place.left}px, ${from.top - place.top}px)` }, { transform: "none" }],
          MOVE,
        );
      }
    }
    places.current = after;
  }, [grid, open, order]);
}

function Tile({ insight, mark, onOpen }: { insight: Insight; mark: InsightMark | undefined; onOpen: () => void }): ReactNode {
  const Mark = mark === "saved" ? Bookmark : Check;
  return (
    <button
      type="button"
      data-insight={insight.id}
      aria-expanded={false}
      onClick={onOpen}
      className={`group flex flex-col gap-2 rounded-xl text-left ${FOCUS_RING}`}
    >
      <span className="block w-full overflow-hidden rounded-xl transition-transform duration-200 ease-out group-hover:-translate-y-0.5">
        <InsightThumb id={insight.id} />
      </span>
      <span className="flex w-full flex-col gap-0.5 px-0.5">
        <span className="flex items-center gap-1.5">
          <InsightKind label={insight.label} />
          {mark ? (
            <Mark
              role="img"
              aria-label={mark === "saved" ? "Saved" : "Known"}
              className="size-3 text-accent"
              strokeWidth={1.75}
              fill={mark === "saved" ? "currentColor" : "none"}
            />
          ) : null}
        </span>
        <span className="text-pretty text-[13px] leading-snug text-content/85">{insight.line}</span>
      </span>
    </button>
  );
}

function OpenTile({
  insight,
  mark,
  onClose,
  onNext,
}: {
  insight: Insight;
  mark: InsightMark | undefined;
  onClose: () => void;
  onNext: () => void;
}): ReactNode {
  const card = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    card.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, []);
  return (
    <div
      ref={card}
      data-insight={insight.id}
      role="group"
      aria-label={insight.name}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // The page's own Escape closes Learn.
        event.preventDefault();
        onClose();
      }}
      className="col-span-full scroll-my-4 rounded-2xl border border-content/10 bg-content/[0.04] px-4 pb-4"
    >
      <div className="-mr-2 flex min-h-[52px] items-center gap-1">
        <button
          ref={title}
          type="button"
          aria-expanded
          title="Close"
          onClick={onClose}
          className={`flex min-h-10 min-w-0 flex-1 items-center gap-3 rounded-md text-left ${FOCUS_RING}`}
        >
          <InsightKind label={insight.label} />
          <span className="min-w-0 text-balance text-[17px] font-semibold leading-snug tracking-[-0.015em]">{insight.line}</span>
        </button>
        <InsightActions insight={insight} mark={mark} onNext={onNext} />
      </div>
      <InsightBody insight={insight} />
    </div>
  );
}

/** Insights (fork, L-610): short, checked thoughts on UX, design, motion and product. */
export function InsightsPanel(): ReactNode {
  const marks = useInsightMarks();
  const [filter, setFilterState] = useState(remembered.filter);
  const [open, setOpenState] = useState(remembered.open);
  const grid = useRef<HTMLDivElement>(null);
  const setOpen = (id: string | null): void => {
    remembered.open = id;
    setOpenState(id);
  };
  const setFilter = (change: Partial<InsightFilter>): void => {
    remembered.filter = { ...filter, ...change };
    setFilterState(remembered.filter);
    setOpen(null);
  };
  const matching = new Set(filterInsights(filter, marks));
  // The open card stays while it is read, even when its mark no longer fits the filter.
  const list = INSIGHTS.filter((insight) => matching.has(insight) || insight.id === open);
  useSlidingTiles(grid, open, list.map(({ id }) => id).join());

  const close = (): void => {
    const id = open;
    setOpen(null);
    requestAnimationFrame(() =>
      grid.current?.querySelector<HTMLElement>(`[data-insight="${id}"]`)?.focus({ preventScroll: true }),
    );
  };
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <SearchableSelect
          label="Topic"
          variant="pill"
          searchable={false}
          value={filter.topic}
          onChange={(value) => setFilter({ topic: INSIGHT_TOPICS.find((id) => id === value) ?? "all" })}
          options={[
            { value: "all", label: "All topics" },
            ...INSIGHT_TOPICS.map((id) => ({ value: id, label: INSIGHT_TOPIC_LABEL[id] })),
          ]}
        />
        <SearchableSelect
          label="Kind"
          variant="pill"
          searchable={false}
          value={filter.label}
          onChange={(value) => setFilter({ label: INSIGHT_LABELS.find((id) => id === value) ?? "all" })}
          options={[{ value: "all", label: "All kinds" }, ...INSIGHT_LABELS.map((id) => ({ value: id, label: id }))]}
        />
        <FilterChips ariaLabel="Your marks" options={MARKS} value={filter.mark} onChange={(mark) => setFilter({ mark })} />
        <p className="ml-auto text-[12px] tabular-nums text-content/50">
          {list.length} of {INSIGHTS.length}
        </p>
      </div>
      {list.length ? (
        <div
          ref={grid}
          className="relative grid grid-flow-row-dense grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-x-4 gap-y-6"
        >
          {list.map((insight, index) =>
            insight.id === open ? (
              <OpenTile
                key={`open-${insight.id}`}
                insight={insight}
                mark={marks.get(insight.id)}
                onClose={close}
                onNext={() => setOpen(list[(index + 1) % list.length].id)}
              />
            ) : (
              <Tile key={insight.id} insight={insight} mark={marks.get(insight.id)} onOpen={() => setOpen(insight.id)} />
            ),
          )}
        </div>
      ) : (
        <EmptyState title="Nothing here yet">
          <p>{EMPTY[filter.mark]}</p>
        </EmptyState>
      )}
    </div>
  );
}
