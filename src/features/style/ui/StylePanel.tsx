import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { GlassBackdrop } from "../../../app/shell/GlassBackdrop";
import { Search, X } from "../../../shared/ui/icons";
import { SegmentedSwitch } from "../../../shared/ui/SegmentedSwitch";
import { Toggle } from "../../../shared/ui/Toggle";
import { InsightBody, InsightKind } from "../../learn/ui/InsightParts";
import { play } from "../../learn/ui/motion";
import { FOCUS_RING, IconAction, PrimaryButton } from "../../learn/ui/parts";
import {
  ruleOptionId,
  STYLE_GROUP_TITLES,
  STYLE_TABS,
  styleOption,
  type StyleOption,
  type StyleTab,
} from "../model/styleOptions";
import {
  optionsInTab,
  pickedIn,
  sampleOf,
  searchStyles,
  togglePick,
  type StylePick,
  type StyleValue,
} from "../model/stylePicks";
import { saveProjectStyle, setStyleDraft, useProjectStyle, useStyleDraft } from "../model/styleStore";
import { playPicture, playSample, StylePicture, StyleSampleScreen } from "./StylePictures";

type Scope = "message" | "project";
type View = "screen" | "part";

const SCOPES: readonly { id: Scope; label: string }[] = [
  { id: "message", label: "This message" },
  { id: "project", label: "This project" },
];
const VIEWS: readonly { id: View; label: string }[] = [
  { id: "screen", label: "Screen" },
  { id: "part", label: "Part" },
];
const TALLEST = 540;
const SHORTEST = 280;
/** Room for the window's title bar and the chat's header. */
const TOP_ROOM = 56;
const QUIET_BUTTON = `h-7 shrink-0 rounded-md bg-content/10 px-2.5 text-[12px] text-content transition-colors duration-150 hover:bg-content/15 ${FOCUS_RING}`;

type Section = { key: string; title: string | null; options: StyleOption[] };

/** Search results are grouped by tab, a tab by what its options change. */
function sectionsOf(options: readonly StyleOption[], searching: boolean): Section[] {
  const sections = new Map<string, Section>();
  for (const option of options) {
    const key = searching ? option.tab : option.group;
    const title = searching
      ? (STYLE_TABS.find((tab) => tab.id === option.tab)?.label ?? null)
      : (STYLE_GROUP_TITLES[option.group] ?? null);
    const section = sections.get(key) ?? { key, title, options: [] };
    section.options.push(option);
    sections.set(key, section);
  }
  return [...sections.values()];
}

function StyleCard({
  option,
  value,
  onPick,
}: {
  option: StyleOption;
  value: StyleValue | undefined;
  onPick: (option: StyleOption, value: StyleValue) => void;
}): ReactNode {
  const avoiding = value === "avoid";
  return (
    <div
      data-pick={value}
      className="style-card group/style relative"
      onPointerEnter={(event) => playPicture(event.currentTarget, option)}
    >
      <button
        type="button"
        aria-pressed={value === "use"}
        onClick={() => onPick(option, "use")}
        className={`block w-full rounded-[13px] text-left ${FOCUS_RING}`}
      >
        <StylePicture option={option} />
        <span className={`mx-0.5 mt-1.5 block text-[13px] font-semibold text-content ${avoiding ? "line-through" : ""}`}>
          {option.name}
        </span>
        <span className="mx-0.5 line-clamp-2 text-[12px] leading-snug text-content/65">{option.say}</span>
      </button>
      <button
        type="button"
        aria-pressed={avoiding}
        aria-label={`Avoid ${option.name}`}
        onClick={() => onPick(option, "avoid")}
        className={`absolute right-1.5 top-1.5 h-6 rounded-lg bg-black/65 px-2 text-[12px] text-white transition-opacity duration-150 focus-visible:opacity-100 group-hover/style:opacity-100 ${avoiding ? "" : "opacity-0"} ${FOCUS_RING}`}
      >
        {avoiding ? "Avoiding" : "Avoid"}
      </button>
    </div>
  );
}

/** Keeps the panel inside the window, whatever height the composer has. */
function usePanelHeight(anchor: RefObject<HTMLElement | null>): number {
  const [height, setHeight] = useState(TALLEST);
  useLayoutEffect(() => {
    const panel = anchor.current;
    const composer = panel?.closest("[data-composer]");
    if (!panel || !composer) return;
    const measure = (): void => {
      // The bottom edge sits on the composer, so it stays put when the height changes.
      const room = panel.getBoundingClientRect().bottom - TOP_ROOM;
      setHeight(Math.round(Math.min(TALLEST, Math.max(SHORTEST, room))));
    };
    measure();
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(composer);
    return () => {
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [anchor]);
  return height;
}

export function StylePanel({
  sessionId,
  cwd,
  onClose,
}: {
  sessionId: string;
  cwd: string;
  onClose: () => void;
}): ReactNode {
  const root = useRef<HTMLDivElement>(null);
  const glass = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const draft = useStyleDraft(sessionId);
  const project = useProjectStyle(cwd);
  const [scope, setScope] = useState<Scope>("message");
  const [tab, setTab] = useState<StyleTab>("looks");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>("screen");
  const [lastId, setLastId] = useState<string | null>(null);
  const [rule, setRule] = useState<StyleOption | null>(null);
  const height = usePanelHeight(root);

  const picks = scope === "message" ? draft.picks : project;
  const values = useMemo(() => new Map(picks.map((pick) => [pick.id, pick.value])), [picks]);
  // The sample shows what a message will really look like: the project's style under its own picks.
  const shown = useMemo(
    () => (scope === "message" ? [...project, ...draft.picks] : project),
    [draft.picks, project, scope],
  );
  const results = useMemo(() => searchStyles(query), [query]);
  const sections = useMemo(
    () => sectionsOf(results ?? optionsInTab(tab), results !== null),
    [results, tab],
  );
  const part = pickedIn(shown, "part")?.id;
  const readable = rule ?? (tab === "rules" && !results ? (optionsInTab("rules")[0] ?? null) : null);
  const good = lastId ? styleOption(lastId)?.rules?.map((id) => styleOption(ruleOptionId(id))) : undefined;

  const save = (next: readonly StylePick[]): void => {
    if (scope === "message") setStyleDraft(sessionId, { ...draft, picks: next });
    else saveProjectStyle(cwd, next);
  };
  const pick = (option: StyleOption, value: StyleValue): void => {
    save(togglePick(picks, option.id, value));
    if (option.insight) setRule(option);
    else {
      setRule(null);
      setLastId(option.id);
    }
  };

  const close = (): void => {
    if (closing.current) return;
    closing.current = true;
    const leave = { duration: 150, easing: "cubic-bezier(0.55, 0, 1, 0.45)", fill: "forwards" } as const;
    play(glass.current, [{ opacity: 1 }, { opacity: 0 }], leave);
    const last = play(
      body.current,
      [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(8px) scale(0.985)" }],
      leave,
    );
    if (last) window.setTimeout(onClose, 150);
    else onClose();
  };
  const closeNow = useRef(close);
  useLayoutEffect(() => {
    closeNow.current = close;
  });

  useLayoutEffect(() => {
    const arrive = { duration: 300, easing: "cubic-bezier(0.22, 1, 0.36, 1)" };
    play(glass.current, [{ opacity: 0 }, { opacity: 1 }], arrive);
    play(
      body.current,
      [{ opacity: 0, transform: "translateY(10px) scale(0.985)" }, { opacity: 1, transform: "none" }],
      arrive,
    );
    search.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const composer = root.current?.closest("[data-composer]");
    const onPointer = (event: PointerEvent): void => {
      if (event.target instanceof Node && !composer?.contains(event.target)) closeNow.current();
    };
    // Before the composer's own Esc, which stops a running turn.
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || !(event.target instanceof Node) || !composer?.contains(event.target)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeNow.current();
    };
    document.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, []);

  // Samples inside cards are drawn at 290 px and scaled to the card.
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const measure = (): void => {
      const width = element.querySelector<HTMLElement>(".style-pic")?.clientWidth;
      if (width) element.style.setProperty("--style-k", String(width / 290));
    };
    measure();
    element.scrollTop = 0;
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [sections]);

  useEffect(() => {
    playSample(screen.current, shown);
  }, [shown, view]);

  const openRule = (option: StyleOption): void => {
    setRule(option);
    setTab("rules");
    setQuery("");
  };
  const note =
    scope === "project"
      ? project.length > 0
        ? "Saved. Each chat in this project gets it once."
        : "Pick a style and every new chat in this project starts with it."
      : draft.versions
        ? "Your picks stay the same. The rest varies."
        : "Goes with your next message only.";

  return (
    <div
      ref={root}
      role="dialog"
      aria-label="Style"
      style={{ height }}
      className="@container/style relative isolate overflow-hidden rounded-2xl text-content"
    >
      <GlassBackdrop ref={glass} className="popover-backdrop border border-content/10" />
      <div ref={body} className="relative flex h-full origin-bottom flex-col">
        <div className="flex flex-wrap items-center gap-2 p-2.5 pb-2">
          <div className="max-w-full overflow-x-auto">
            <SegmentedSwitch
              ariaLabel="Style groups"
              options={STYLE_TABS}
              // No tab is marked while search looks through all of them.
              value={results ? ("" as StyleTab) : tab}
              onChange={(next) => {
                setTab(next);
                setQuery("");
                setRule(null);
              }}
            />
          </div>
          <label className="flex h-7 min-w-40 flex-1 items-center gap-2 rounded-md bg-content/[0.06] px-2.5 focus-within:bg-content/10">
            <Search aria-hidden className="size-3.5 shrink-0 text-content/55" strokeWidth={1.75} />
            <input
              ref={search}
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setRule(null);
              }}
              placeholder="Search, or describe it: lands softly"
              aria-label="Search styles"
              className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-content/45 [&::-webkit-search-cancel-button]:hidden"
            />
          </label>
          <IconAction icon={X} label="Close style" onClick={close} />
        </div>
        <div className="grid min-h-0 flex-1 @min-[640px]/style:grid-cols-[minmax(0,1fr)_312px]">
          <div ref={list} className="min-h-0 overflow-y-auto overscroll-contain px-3 pb-3.5">
            {sections.map((section) => (
              <section key={section.key} className="pt-1.5">
                {section.title ? (
                  <h4 className="mb-2 mt-1.5 px-0.5 text-[12px] font-semibold text-content/80">{section.title}</h4>
                ) : null}
                <div className="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-x-2.5 gap-y-3">
                  {section.options.map((option) => (
                    <StyleCard key={option.id} option={option} value={values.get(option.id)} onPick={pick} />
                  ))}
                </div>
              </section>
            ))}
            {sections.length === 0 ? (
              <p className="px-1 py-8 text-center text-[13px] text-content/70">
                Nothing matches “{query.trim()}”. Try a feeling, such as calm, bouncy or premium.
              </p>
            ) : null}
          </div>
          <div className="hidden min-h-0 overflow-y-auto overscroll-contain border-l border-content/10 p-3 @min-[640px]/style:block">
            {readable?.insight ? (
              <div key={readable.id} className="agent-chat-fade-in flex flex-col gap-3">
                <div>
                  <InsightKind label={readable.insight.label} />
                  <h3 className="text-balance text-[16px] font-semibold leading-snug tracking-[-0.01em]">
                    {readable.insight.line}
                  </h3>
                </div>
                <InsightBody insight={readable.insight}>
                  <PrimaryButton onClick={() => pick(readable, "use")}>
                    {values.get(readable.id) === "use" ? `Remove from ${scope}` : `Use in this ${scope}`}
                  </PrimaryButton>
                </InsightBody>
              </div>
            ) : (
              <>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <SegmentedSwitch ariaLabel="Preview" options={VIEWS} value={view} onChange={setView} />
                  <button type="button" className={QUIET_BUTTON} onClick={() => playSample(screen.current, shown)}>
                    Play motion
                  </button>
                </div>
                <div ref={screen}>
                  <StyleSampleScreen
                    live
                    sample={sampleOf(shown)}
                    part={part ?? (view === "part" ? "p-popover" : undefined)}
                    partOnly={view === "part"}
                    press={values.get("x-press") === "use"}
                    lift={values.get("x-lift") === "use"}
                  />
                </div>
                {good?.map((option) =>
                  option?.insight ? (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => openRule(option)}
                      className={`mt-2 flex w-full items-baseline gap-2 rounded-lg px-1.5 py-1 text-left text-[12px] leading-snug text-content/80 transition-colors duration-150 hover:bg-content/[0.07] hover:text-content ${FOCUS_RING}`}
                    >
                      <InsightKind label={option.insight.label} />
                      <span>{option.insight.line}</span>
                    </button>
                  ) : null,
                )}
              </>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-content/10 px-3 py-2">
          <SegmentedSwitch ariaLabel="Use the style for" options={SCOPES} value={scope} onChange={setScope} />
          <span className="min-w-40 flex-1 text-[12px] leading-snug text-content/65">{note}</span>
          {scope === "message" ? (
            <span className="flex items-center gap-2 text-[12px]">
              3 versions
              <Toggle
                label="3 versions"
                on={draft.versions}
                onChange={(versions) => setStyleDraft(sessionId, { ...draft, versions })}
              />
            </span>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            {picks.length > 0 ? (
              <button type="button" className={QUIET_BUTTON} onClick={() => save([])}>
                Clear
              </button>
            ) : null}
            {scope === "message" && draft.picks.length > 0 && cwd ? (
              <button
                type="button"
                className={QUIET_BUTTON}
                onClick={() => {
                  saveProjectStyle(cwd, draft.picks);
                  setStyleDraft(sessionId, { ...draft, picks: [] });
                  setScope("project");
                }}
              >
                {project.length > 0 ? "Replace project style" : "Save for project"}
              </button>
            ) : null}
            <PrimaryButton onClick={close}>Done</PrimaryButton>
          </div>
        </div>
      </div>
    </div>
  );
}
