import { useState, type ReactNode, type Ref } from "react";
import { X } from "../../../shared/ui/icons";
import { estimateTokens } from "../../sessions/model/tokenCosting";
import { FOCUS_RING, IconAction } from "../../learn/ui/parts";
import { PALETTES, type Palette } from "../model/styleOptions";
import { pickTitle, sampleOf, styleBrief } from "../model/stylePicks";
import { clearStyleDraft, useProjectStyle, useStyleDraft } from "../model/styleStore";

/** Opens the Style panel. A dot means the project already has a style. */
export function StyleButton({
  cwd,
  open,
  onToggle,
  ref,
}: {
  cwd: string;
  open: boolean;
  onToggle: () => void;
  ref?: Ref<HTMLButtonElement>;
}): ReactNode {
  const saved = useProjectStyle(cwd).length > 0;
  return (
    <button
      ref={ref}
      type="button"
      aria-label={saved ? "Style (this project has one)" : "Style"}
      title={saved ? "Style: this project has one" : "Style"}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={onToggle}
      className={`relative flex size-6 shrink-0 items-center justify-center rounded-md transition-colors duration-150 hover:bg-content/10 hover:text-content ${open ? "bg-content/10 text-content" : "text-content/50"} ${FOCUS_RING}`}
    >
      <svg aria-hidden viewBox="0 0 24 24" className="size-3.5 fill-none stroke-current" strokeWidth="1.75">
        <circle cx="9" cy="9" r="5.5" />
        <rect x="10.5" y="10.5" width="10" height="10" rx="3" />
      </svg>
      {saved ? <span aria-hidden className="absolute right-0.5 top-0.5 size-1.5 rounded-full bg-accent" /> : null}
    </button>
  );
}

/** The picks that go with the next message, above its text. */
export function StyleChip({ sessionId, panelOpen }: { sessionId: string; panelOpen: boolean }): ReactNode {
  const { picks, versions } = useStyleDraft(sessionId);
  const [reading, setReading] = useState(false);
  const empty = picks.length === 0 && !versions;
  // The row is there as soon as the panel opens, so the first pick doesn't push it up.
  if (empty) {
    return panelOpen ? (
      <div className="flex h-7 items-center px-3 pt-1 text-[12px] text-content/50">Your picks land here</div>
    ) : null;
  }
  const colours: Palette = PALETTES[sampleOf(picks).palette];
  const brief = styleBrief(picks, versions);
  return (
    <div className="px-2.5 pt-2">
      <div className="inline-flex h-7 max-w-full items-center gap-2 rounded-lg bg-content/[0.08] pl-1 pr-0.5">
        <span
          aria-hidden
          className="size-5 shrink-0 rounded-md"
          style={{
            background: `radial-gradient(circle at 30% 25%, ${colours.light}, transparent 60%), linear-gradient(140deg, ${colours.base}, ${colours.accent})`,
          }}
        />
        <button
          type="button"
          aria-expanded={reading}
          title="See what the agent gets"
          onClick={() => setReading(!reading)}
          className={`min-w-0 truncate rounded text-[12px] text-content ${FOCUS_RING}`}
        >
          {pickTitle(picks, versions)}
        </button>
        <IconAction icon={X} label="Clear style" onClick={() => clearStyleDraft(sessionId)} />
      </div>
      {reading ? (
        <div className="agent-chat-fade-in mt-1.5 max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg bg-content/[0.05] px-3 py-2 text-[12px] leading-relaxed text-content/80">
          <strong className="mb-1 block font-semibold text-content">
            What the agent gets: about {estimateTokens(brief)} tokens
          </strong>
          {brief}
        </div>
      ) : null}
    </div>
  );
}
