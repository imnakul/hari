import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { INSIGHT_SCENES, type SceneItem, type Shift } from "./insightScenes";
import { useReducedMotion } from "./motion";
import "./insightPicture.css";

export type InsightView = "before" | "after";

const STAGE_WIDTH = 480;
/** Where the two soft balls behind the glass sit: [left, top, size] each. */
const ORBS: readonly (readonly (readonly [number, number, number])[])[] = [
  [[250, -60, 270], [-50, 170, 190]],
  [[-40, -50, 240], [320, 130, 210]],
  [[150, -90, 230], [300, 170, 200]],
  [[290, -40, 250], [-60, 120, 200]],
  [[120, 140, 260], [350, -60, 180]],
  [[-30, 90, 230], [300, -70, 220]],
];
/** Glass this small is drawn flat: a blur behind it can't be seen and costs time. */
const SMALL_GLASS = 4_200;

const EASE_AFTER = "cubic-bezier(.22, 1, .36, 1)";

function shifted({ x = 0, y = 0, s = 1, r = 0 }: Shift): string {
  return `translate(${x}px, ${y}px) rotate(${r}deg) scale(${s})`;
}

function itemStyle(item: SceneItem, view: InsightView): CSSProperties {
  const shift = view === "before" ? item.before : undefined;
  const hidden = item.on !== undefined && item.on !== view;
  const style: CSSProperties = {
    left: item.x,
    top: item.y,
    opacity: hidden ? 0 : (shift?.o ?? item.o ?? 1),
    transform: shift ? shifted(shift) : "none",
    filter: shift?.blur ? `blur(${shift.blur}px)` : "none",
  };
  if (item.kind === "line" || item.kind === "group") return { ...style, width: STAGE_WIDTH, height: 300 };
  if ("w" in item && item.w !== undefined) style.width = item.w;
  if ("h" in item && item.h !== undefined) style.height = item.h;
  if (item.kind === "bar") style.height = item.h ?? 7;
  return style;
}

function Shape({ item, view }: { item: SceneItem; view: InsightView }): ReactNode {
  switch (item.kind) {
    case "glass":
      return (
        <div
          className="insight-glass"
          data-small={item.w * item.h < SMALL_GLASS || undefined}
          style={{ borderRadius: item.r }}
        />
      );
    case "clear":
      return <div className="insight-clear" style={{ borderRadius: item.r }} />;
    case "picture":
      return <div className="insight-picture" style={{ borderRadius: item.r }} />;
    case "fill":
      return <div className="insight-fill" style={{ borderRadius: item.r, background: item.color }} />;
    case "button":
      return (
        <div className="insight-button" style={{ borderRadius: item.r ?? 12, fontSize: item.size }}>
          {item.text}
        </div>
      );
    case "bar":
      return <div className="insight-fill" style={{ borderRadius: 9, background: item.color ?? "var(--ink)" }} />;
    case "text":
      return (
        <div
          style={{
            whiteSpace: "nowrap",
            fontSize: item.size,
            fontWeight: item.weight,
            color: item.color,
            textAlign: item.center ? "center" : undefined,
            letterSpacing: item.size > 17 ? "-0.02em" : undefined,
          }}
        >
          {item.text}
        </div>
      );
    case "line":
      return (
        <svg width={STAGE_WIDTH} height={300} viewBox="0 0 480 300" overflow="visible">
          <path
            d={item.d}
            fill="none"
            stroke={item.color ?? "var(--ink)"}
            strokeWidth={item.width ?? 2}
            strokeDasharray={item.dash}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "tick":
      return (
        <svg width={16} height={14} viewBox="0 0 16 14">
          <path
            d="M2 7.5 6 11.5 14 2.5"
            fill="none"
            stroke={item.color ?? "var(--act)"}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "pointer":
      return (
        <svg className="insight-pointer" width={24} height={28} viewBox="0 0 24 28">
          <path d="M3 2v19l5-4.4 3.2 7.6 3.9-1.7-3.2-7.4 6.8-.5z" fill="#fff" stroke="var(--ink)" strokeWidth={1.6} strokeLinejoin="round" />
        </svg>
      );
    case "group":
      return item.items.map((child, index) => <Item key={index} item={child} view={view} />);
  }
}

function Item({ item, view }: { item: SceneItem; view: InsightView }): ReactNode {
  const moving = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const { move } = item;
  useEffect(() => {
    const element = moving.current;
    if (!move || !element?.animate || still) return;
    const [delay, duration] = move[view];
    const animation = element.animate(
      [{ transform: shifted(move.from), opacity: move.from.o ?? 1 }, { transform: "none", opacity: 1 }],
      { delay, duration, easing: view === "after" ? EASE_AFTER : "linear", fill: "backwards" },
    );
    return () => animation.cancel();
  }, [move, view, still]);
  const shape = <Shape item={item} view={view} />;
  return (
    <div className="insight-item" style={itemStyle(item, view)}>
      {move ? (
        <div ref={moving} className="insight-fill">
          {shape}
        </div>
      ) : (
        shape
      )}
    </div>
  );
}

/**
 * One thought drawn as a small glass screen, applied or ignored. Null when a card has no scene.
 * Until `ready`, only its background shows, so an opening card stays light to move.
 */
export function InsightPicture({ id, name, view, ready = true }: { id: string; name: string; view: InsightView; ready?: boolean }): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = (): void => {
      if (element.clientWidth) setScale(element.clientWidth / STAGE_WIDTH);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const scene = INSIGHT_SCENES[id];
  if (!scene) return null;
  return (
    <div
      ref={box}
      role="img"
      aria-label={view === "after" ? `${name}, followed` : `${name}, ignored`}
      className="insight-art"
      data-tone={scene.tone}
    >
      {ready ? <div aria-hidden className="insight-stage" style={{ transform: `scale(${scale})` }}>
        {ORBS[scene.orbs].map(([left, top, size], index) => (
          <div key={index} className={`insight-orb insight-orb-${index + 1}`} style={{ left, top, width: size, height: size }} />
        ))}
        {scene.items.map((item, index) => (
          <Item key={index} item={item} view={view} />
        ))}
      </div> : null}
    </div>
  );
}
