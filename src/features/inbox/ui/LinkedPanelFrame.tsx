import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { GlassBackdrop } from "../../../app/shell/GlassBackdrop";
import { IconButton } from "../../../app/shell/TitleBar";
import { useDragResize } from "../../../shared/hooks/useDragResize";
import { PanelLeft } from "../../../shared/ui/icons";

const MIN_WIDTH = 360;
const DEFAULT_WIDTH = 520;

let rememberedWidth = DEFAULT_WIDTH;

/** The resizable sheet beside a chat that shows one item from GitHub. */
export function LinkedPanelFrame({
  label,
  kind,
  busy,
  visible,
  contentKey,
  onClose,
  children,
}: {
  label: string;
  /** What the panel holds, for its close and resize labels. */
  kind: string;
  busy: boolean;
  visible: boolean;
  /** Content fades in again when this changes. */
  contentKey: string;
  onClose: () => void;
  children: ReactNode;
}): ReactElement {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const resize = useDragResize({
    min: MIN_WIDTH,
    max: () =>
      Math.max(
        MIN_WIDTH,
        Math.round(
          (typeof window === "undefined"
            ? DEFAULT_WIDTH / 0.65
            : window.innerWidth) * 0.65,
        ),
      ),
    defaultWidth: DEFAULT_WIDTH,
    initial: rememberedWidth,
    direction: "left",
    onCommit: (width) => {
      rememberedWidth = width;
    },
  });

  useEffect(() => {
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onCloseRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [visible]);

  // The pane takes its full width up front so the sessions reflow once, then
  // the sheet slides in on a transform. Animating the width instead would
  // rewrap the transcript and resize terminals on every frame.
  const [opening, setOpening] = useState(
    () =>
      visible &&
      !(
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      ),
  );
  useEffect(() => {
    if (!visible) setOpening(false);
  }, [visible]);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);

  return (
    <aside
      ref={resize.setPaneRef}
      aria-label={label}
      aria-busy={busy}
      aria-hidden={!visible}
      inert={!visible || undefined}
      data-linked-work-item-panel
      onAnimationEnd={(event) => {
        if (event.animationName === "linked-panel-slide") setOpening(false);
      }}
      className={`relative min-h-0 max-w-full shrink-0 flex-col text-content max-[950px]:absolute max-[950px]:inset-y-0 max-[950px]:right-0 max-[950px]:z-30 max-[950px]:shadow-2xl ${
        visible ? "flex" : "hidden"
      } ${opening ? "overflow-hidden" : ""}`}
    >
      {/* Fork (L-599): still while the sheet slides in over it. Over the chat
          in a narrow window it keeps the normal blur. */}
      <GlassBackdrop panel className="panel-backdrop max-[950px]:[--panel-backdrop-blur:24px]" />
      <div
        role="separator"
        aria-label={`Resize linked ${kind} panel`}
        aria-orientation="vertical"
        onPointerDown={resize.onPointerDown}
        onDoubleClick={resize.onDoubleClick}
        className={`absolute inset-y-0 -left-1 z-20 w-2 cursor-col-resize touch-none ${
          resize.dragging ? "bg-content/15" : "hover:bg-content/10"
        }`}
      />
      <div
        className={`relative flex min-h-0 flex-1 flex-col border-l border-stroke ${
          opening ? "linked-panel-slide" : ""
        }`}
      >
        <div className="absolute top-[5px] right-2 z-30">
          <IconButton label={`Close ${kind} panel`} onClick={onClose}>
            <PanelLeft className="size-3.5" strokeWidth={1.75} />
          </IconButton>
        </div>
        <div
          key={contentKey}
          onAnimationEnd={(event) => {
            if (event.animationName === "linked-panel-reveal") {
              setRevealedKey(contentKey);
            }
          }}
          className={`@container/linked min-h-0 min-w-0 flex-1 ${
            revealedKey === contentKey ? "" : "linked-panel-reveal"
          }`}
        >
          {children}
        </div>
      </div>
    </aside>
  );
}
