import { memo, type CSSProperties, type ReactNode } from "react";
import { InsightThumb } from "../../learn/ui/InsightParts";
import { play } from "../../learn/ui/motion";
import {
  FONTS,
  PALETTES,
  SURFACES,
  styleOption,
  type Palette,
  type StyleOption,
  type SurfaceId,
} from "../model/styleOptions";
import { sampleOf, type StylePick, type StyleSample } from "../model/stylePicks";
import "./stylePanel.css";

type Vars = CSSProperties & Record<`--${string}`, string | number>;

const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const white = (alpha: number): string => `rgb(255 255 255 / ${Math.round(alpha * 100)}%)`;
const mix = (colour: string, percent: number, into = "transparent"): string =>
  `color-mix(in srgb, ${colour} ${percent}%, ${into})`;

function surfaceVars(id: SurfaceId, colours: Palette): Vars {
  const surface = SURFACES[id];
  const dark = !!colours.dark;
  const shadows: string[] = [];
  if (surface.line > 0) {
    shadows.push(
      `inset 0 1px 0 ${white(surface.line * (dark ? 0.4 : 1))}`,
      `inset 0 0 0 1px ${white((dark ? 0.08 : 0.2) + (id === "liquid" ? 0.2 : 0))}`,
    );
  }
  if (surface.kind === "edge") shadows.push(`inset 0 0 0 1px ${mix(colours.ink, 26)}`);
  if (surface.kind === "inset") {
    shadows.push(`inset 0 3px 8px ${mix("#0a1218", 34)}`, `inset 0 -1px 0 ${white(dark ? 0.12 : 0.6)}`);
  }
  if (surface.shadow) shadows.push(`${surface.shadow} -14px ${mix(dark ? "#0a1218" : colours.ink, 45)}`);
  const fill = {
    glass: `linear-gradient(150deg, ${white(surface.fill * (dark ? 0.5 : 1.25))}, ${white(surface.fill * (dark ? 0.18 : 0.6))})`,
    opaque: dark ? mix(colours.base, 86, "#fff") : mix(colours.base, 22, "#fff"),
    edge: "transparent",
    tint: mix(colours.accent, 20),
    inset: mix(colours.ink, dark ? 9 : 10),
  }[surface.kind];
  return { "--s-surface": fill, "--s-blur": `${surface.blur}px`, "--s-shadow": shadows.join(",") || "none" };
}

function sampleVars(sample: StyleSample): Vars {
  const colours: Palette = PALETTES[sample.palette];
  return {
    "--s-base": colours.base,
    "--s-depth": colours.depth,
    "--s-light": colours.light,
    "--s-ink": colours.ink,
    "--s-accent": colours.accent,
    "--s-on-accent": colours.dark ? "#2a2018" : "#fff",
    "--s-float": colours.dark ? mix(colours.depth, 88, "#fff") : white(0.8),
    "--s-font": FONTS[sample.font],
    "--s-weight": sample.weight,
    "--s-radius": `${sample.radius}px`,
    ...surfaceVars(sample.surface, colours),
  };
}

function Row({ on = false, end, children }: { on?: boolean; end?: string; children: ReactNode }): ReactNode {
  return (
    <span className="style-part-row" data-on={on || undefined}>
      <span>{children}</span>
      {end ? <span>{end}</span> : null}
    </span>
  );
}
const Main = ({ children }: { children: ReactNode }): ReactNode => (
  <span className="style-part-main">{children}</span>
);
const Quiet = ({ children }: { children: ReactNode }): ReactNode => (
  <span className="style-part-quiet">{children}</span>
);
const Line = ({ width }: { width: string }): ReactNode => (
  <span className="style-part-line" style={{ width, marginTop: 7 }} />
);

type Part = { width: number; height: number; origin: string; body: ReactNode; at?: CSSProperties; dim?: true };

const DAYS = Array.from({ length: 21 }, (_, day) => day + 6);

/** The parts, drawn at 12 px and placed in the middle unless `at` says otherwise. */
const PARTS: Record<string, Part> = {
  "p-dropdown": {
    width: 150, height: 124, origin: "50% 0",
    body: <><Row on end="✓">Newest first</Row><Row>Price</Row><Row>Nearest</Row><Row>Places left</Row></>,
  },
  "p-popover": {
    width: 180, height: 66, origin: "20% 100%",
    body: <span className="block px-1.5 py-1"><strong>Glazing</strong>Bring one fired pot. Aprons are here.</span>,
  },
  "p-modal": {
    width: 208, height: 112, origin: "50% 50%", dim: true,
    body: (
      <span className="block p-2">
        <strong>Cancel this class?</strong>You'll get your money back.
        <span className="mt-2.5 block text-right"><Quiet>Keep it</Quiet><Main>Cancel class</Main></span>
      </span>
    ),
  },
  "p-panel": {
    width: 150, height: 0, origin: "100% 50%", at: { right: 8, top: 8, bottom: 8 },
    body: <span className="block p-1.5"><strong>Thursday</strong><Row end="Stoneware">Clay</Row><Row end="3">Seats</Row><span className="mt-2 block"><Main>Book</Main></span></span>,
  },
  "p-toast": {
    width: 206, height: 0, origin: "50% 100%", at: { left: "50%", bottom: 16, marginLeft: -103 },
    body: <span className="flex items-center justify-between pl-2"><span>Place booked</span><Quiet>Undo</Quiet></span>,
  },
  "p-tooltip": {
    width: 116, height: 70, origin: "50% 100%",
    body: <span className="block text-center">Add to calendar</span>,
  },
  "p-command": {
    width: 224, height: 124, origin: "50% 0",
    body: <><span className="opacity-65"><Row>Type to search classes</Row></span><Row on end="↵">Book wheel throwing</Row><Row>Move my booking</Row><Row>Message the studio</Row></>,
  },
  "p-switch": {
    width: 206, height: 42, origin: "50% 50%",
    body: <span className="grid grid-cols-3 text-center"><Row on>Week</Row><Row>Month</Row><Row>Mine</Row></span>,
  },
  "p-tabs": {
    width: 216, height: 92, origin: "50% 0",
    body: (
      <>
        <span className="flex gap-4 px-2 pt-1">
          {["About", "Dates", "Price"].map((name, index) => (
            <span key={name} className={`pb-1.5 ${index === 1 ? "border-b-2 border-(--s-accent,#39697f) font-semibold" : "opacity-65"}`}>{name}</span>
          ))}
        </span>
        <span className="block px-2 pb-2 pt-1"><Line width="86%" /><Line width="60%" /></span>
      </>
    ),
  },
  "p-accordion": {
    width: 206, height: 116, origin: "50% 0",
    body: <><Row end="⌃"><strong>What do I bring?</strong></Row><span className="block px-2 pb-1.5">Old clothes. We have the clay.</span><Row end="⌄">Can I cancel?</Row><Row end="⌄">Is there parking?</Row></>,
  },
  "p-card": {
    width: 144, height: 136, origin: "50% 100%",
    body: <><span className="style-sample-photo block h-[62px]" style={{ "--s-light": "#e9d9c9", "--s-depth": "#7d9bab", "--s-accent": "#39697f", borderRadius: 9 } as Vars} /><span className="block px-1.5 pb-1"><strong>Raku firing</strong>Sunday, 4 places</span></>,
  },
  "p-field": {
    width: 200, height: 92, origin: "50% 50%",
    body: <span className="block p-1.5"><strong>Email</strong><span className="my-1 block rounded-lg border-[1.5px] border-(--s-accent,#39697f) px-2 py-1">you@example.com</span><span className="opacity-75">We send one reminder.</span></span>,
  },
  "p-steps": {
    width: 226, height: 58, origin: "0 50%",
    body: (
      <span className="grid grid-cols-3 gap-1.5 p-1">
        {["Class", "Time", "Pay"].map((name, index) => (
          <span key={name}>
            <span className="mb-1.5 block h-1.5 rounded-full bg-(--s-accent,#39697f)" style={{ opacity: index < 2 ? 1 : 0.22 }} />
            <span className={index === 1 ? "font-semibold" : "opacity-75"}>{index === 0 ? "✓ " : ""}{name}</span>
          </span>
        ))}
      </span>
    ),
  },
  "p-calendar": {
    width: 176, height: 122, origin: "50% 0",
    body: (
      <span className="block px-1">
        <strong>March</strong>
        <span className="mt-1 grid grid-cols-7 text-center text-[11px] leading-[22px]">
          {DAYS.map((day) => (
            <span key={day} className={day === 12 ? "style-part-main !p-0" : day % 7 === 0 ? "opacity-35" : ""}>{day}</span>
          ))}
        </span>
      </span>
    ),
  },
  "p-empty": {
    width: 196, height: 116, origin: "50% 50%",
    body: <span className="flex flex-col items-center gap-1 p-2 text-center"><strong>No pots yet</strong><span>They show up here after your first class.</span><span className="mt-1"><Main>Find a class</Main></span></span>,
  },
  "p-skeleton": {
    width: 196, height: 92, origin: "0 50%",
    body: <span className="flex gap-2.5 p-2"><span className="style-part-line !size-11 shrink-0 !rounded-[10px]" /><span className="flex-1"><Line width="70%" /><Line width="100%" /><Line width="46%" /></span></span>,
  },
};

function PartShape({ id }: { id: string }): ReactNode {
  const part = PARTS[id];
  if (!part) return null;
  const at = part.at ?? {
    left: "50%",
    top: "50%",
    marginLeft: -part.width / 2,
    marginTop: -part.height / 2,
  };
  return (
    <span className="style-part" data-style-part style={{ width: part.width, transformOrigin: part.origin, ...at }}>
      <span className="style-part-box block" style={part.at && "top" in part.at ? { height: "100%" } : undefined}>{part.body}</span>
      {id === "p-tooltip" ? (
        <span className="style-part-box mx-auto mt-2 grid size-9 place-items-center">
          <svg aria-hidden viewBox="0 0 24 24" className="size-[18px] fill-none stroke-current" strokeWidth="1.8" strokeLinecap="round">
            <rect x="4" y="5.5" width="16" height="14.5" rx="3" /><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4" />
          </svg>
        </span>
      ) : null}
    </span>
  );
}

/** A small booking screen drawn with the picks, or only the picked part on its background. */
export function StyleSampleScreen({
  sample,
  part,
  partOnly = false,
  live = false,
  press = false,
  lift = false,
}: {
  sample: StyleSample;
  part?: string;
  partOnly?: boolean;
  /** The one beside the list: real blur, and it answers the pointer. */
  live?: boolean;
  press?: boolean;
  lift?: boolean;
}): ReactNode {
  return (
    <div
      aria-hidden
      className={`style-sample ${live ? "style-live" : ""}`}
      data-press={press || undefined}
      data-lift={lift || undefined}
      style={sampleVars(sample)}
    >
      {partOnly ? null : (
        <>
          <div className="style-sample-top"><b>Kiln Studio</b><i /></div>
          <div className="style-sample-grid" style={{ gridTemplateAreas: sample.areas }}>
            <div className="style-surface" style={{ gridArea: "a" }} data-style-move>
              <i className="style-sample-photo" /><b>Wheel throwing</b><span>Thursday, 6:30</span>
            </div>
            <div className="style-surface" style={{ gridArea: "b" }} data-style-move><b>3 left</b><span>places</span></div>
            <div className="style-surface" style={{ gridArea: "c" }} data-style-move><b>Glazing</b><span>Saturday</span></div>
            <div className="style-surface" style={{ gridArea: "d" }} data-style-move><b>Your pots</b><span>2 ready to collect</span></div>
          </div>
          <div className="style-sample-action" data-style-move>Book a place</div>
        </>
      )}
      {part ? (
        <div className="style-part-stage" data-dim={PARTS[part]?.dim}><PartShape id={part} /></div>
      ) : null}
    </div>
  );
}

function Tile({ x, go = true, ...style }: { x: number; go?: boolean } & CSSProperties): ReactNode {
  return (
    <i
      className="style-tile"
      data-go={go || undefined}
      style={{ width: 32, height: 44, top: 28, left: `calc(${x}% - 16px)`, ...style }}
    />
  );
}

const MOTION_PICTURES: Record<string, ReactNode> = {
  "e-one": [22, 41, 60, 79].map((x, i) => <Tile key={x} x={x} opacity={1 - i * 0.26} translate={`0 ${i * 5}px`} />),
  "e-fade": <><Tile x={28} opacity={0.18} /><Tile x={50} opacity={0.5} /><Tile x={72} /></>,
  "e-slide": <><Tile x={44} opacity={0.14} /><Tile x={58} opacity={0.32} /><Tile x={72} /></>,
  "e-scale": <><Tile x={50} scale="1.45" opacity={0.3} /><Tile x={50} scale="1.1" opacity={0.55} /><Tile x={50} scale="0.7" /></>,
  "e-blur": <><Tile x={28} filter="blur(7px)" /><Tile x={50} filter="blur(3px)" /><Tile x={72} /></>,
  "e-wipe": <><Tile x={50} go={false} width={92} left="calc(50% - 46px)" opacity={0.22} /><Tile x={50} width={92} left="calc(50% - 46px)" clipPath="inset(0 38% 0 0)" /></>,
  "x-press": <><Tile x={50} go={false} width={96} height={36} top={32} left="calc(50% - 48px)" opacity={0.3} /><Tile x={50} width={88} height={32} top={34} left="calc(50% - 44px)" /></>,
  "x-lift": <><Tile x={50} go={false} width={70} top={36} left="calc(50% - 35px)" opacity={0.28} /><Tile x={50} width={70} top={22} left="calc(50% - 35px)" boxShadow="inset 0 1px 0 #fff, 0 22px 18px -12px rgb(20 16 44 / 75%)" /></>,
  "x-morph": <><Tile x={50} go={false} width={118} height={76} top={12} left="calc(50% - 59px)" opacity={0.38} /><Tile x={50} width={34} height={26} top={54} left="calc(50% - 51px)" /></>,
  "x-scroll": <><Tile x={50} go={false} width={92} height={24} top={-6} left="calc(50% - 46px)" /><Tile x={50} go={false} width={92} height={24} top={27} left="calc(50% - 46px)" /><Tile x={50} width={92} height={24} top={64} left="calc(50% - 46px)" opacity={0.42} /></>,
};

/** Every eighth sample of the curve, so close together means slow. */
const TRAIL = [0, 8, 16, 24, 32, 40];

/** What an option looks like. Decorative: its name and line say the same in words. */
export const StylePicture = memo(function StylePicture({ option }: { option: StyleOption }): ReactNode {
  switch (option.group) {
    case "look":
      return (
        <span aria-hidden className="style-pic">
          <StyleSampleScreen sample={sampleOf((option.set ?? []).map((id): StylePick => ({ id, value: "use" })))} />
        </span>
      );
    case "part":
      return <span aria-hidden className="style-pic style-pic-part"><span><PartShape id={option.id} /></span></span>;
    case "layout":
      return (
        <span aria-hidden className="style-pic style-pic-layout">
          <span style={{ gridTemplateAreas: option.areas }}>
            {["a", "b", "c", "d"].map((area) => <i key={area} style={{ gridArea: area }} />)}
          </span>
        </span>
      );
    case "colour": {
      const colours: Palette = PALETTES[option.palette ?? "mist"];
      const ball = (colour: string, shine: string): string =>
        `radial-gradient(circle at 32% 28%, ${shine}, transparent 50%), ${colour}`;
      return (
        <span aria-hidden className="style-pic style-pic-colour" style={{ background: `linear-gradient(150deg, ${colours.base}, ${colours.depth})` }}>
          <i style={{ left: "20%", top: -34, width: 104, height: 104, background: ball(colours.light, "#ffffff88") }} />
          <i style={{ left: "50%", top: 26, width: 96, height: 96, background: ball(colours.accent, "#ffffff66"), boxShadow: `0 14px 24px -8px ${mix(colours.dark ? "#0a1218" : colours.ink, 55)}` }} />
          <i style={{ left: "10%", top: 56, width: 26, height: 26, background: colours.ink }} />
        </span>
      );
    }
    case "surface":
      return (
        <span
          aria-hidden
          className="style-pic style-pic-surface"
          style={{
            background:
              "radial-gradient(circle at 26% 40%, #d9875f 0 23px, transparent 24px), radial-gradient(circle at 74% 66%, #39697f 0 27px, transparent 28px), linear-gradient(150deg, #d5e0e2, #8eaab4)",
            ...surfaceVars(option.surface ?? "frosted", PALETTES.mist),
          }}
        >
          <i className="style-surface" />
        </span>
      );
    case "type":
    case "weight":
      return (
        <span
          aria-hidden
          className="style-pic style-pic-type"
          style={{ fontFamily: FONTS[option.font ?? "clean"], fontWeight: option.weight ?? 400 }}
        >
          Rag
        </span>
      );
    case "radius":
      return (
        <span aria-hidden className="style-pic style-pic-radius">
          <i style={{ borderRadius: (option.radius ?? 0) * 1.9 }} />
        </span>
      );
    case "ease": {
      const points = option.motion?.points ?? [];
      const path = points
        .map((y, i) => `${i ? "L" : "M"}${(22 + i * 3).toFixed(1)} ${(62 - y * 38).toFixed(1)}`)
        .join("");
      return (
        <span aria-hidden className="style-pic style-pic-ease">
          <svg viewBox="0 0 164 100" preserveAspectRatio="none"><path vectorEffect="non-scaling-stroke" d={path} /></svg>
          {TRAIL.map((at, i) => (
            <Tile
              key={at}
              x={0}
              go={i === TRAIL.length - 1}
              width={20}
              height={16}
              top={74}
              borderRadius={5}
              left={`calc(12% + ${points[at] ?? 0} * (76% - 20px))`}
              opacity={i === TRAIL.length - 1 ? 1 : 0.16 + i * 0.09}
            />
          ))}
        </span>
      );
    }
    case "effect":
    case "touch":
      return (
        <span aria-hidden className={`style-pic style-pic-${option.group}`}>{MOTION_PICTURES[option.id]}</span>
      );
    case "rule":
      return (
        <span aria-hidden className="style-pic [&>span]:!aspect-auto [&>span]:h-full">
          {option.insight ? <InsightThumb id={option.insight.id} /> : null}
        </span>
      );
  }
});

const HOVER_FRAMES: Record<string, Keyframe[]> = {
  "e-one": [{ opacity: 0, translate: "0 26px" }, { opacity: 1, translate: "0 0" }],
  "e-fade": [{ opacity: 0 }, { opacity: 1 }],
  "e-slide": [{ opacity: 0, translate: "-30px 0" }, {}],
  "e-scale": [{ opacity: 0, scale: 0.4 }, {}],
  "e-blur": [{ opacity: 0, filter: "blur(12px)" }, {}],
  "e-wipe": [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)" }],
  "x-press": [{ scale: 1.09 }, { scale: 0.95 }, { scale: 1 }],
  "x-lift": [{ translate: "0 14px" }, { translate: "0 0" }],
  "x-morph": [{}, { transform: "translate(42px, -17px) scale(3.4, 2.9)", opacity: 0.7 }, {}],
  "x-scroll": [{ opacity: 0, translate: "0 30px" }, { opacity: 1, translate: "0 0" }],
};

/** Shows a motion option moving, when the pointer reaches its card. */
export function playPicture(card: HTMLElement, option: StyleOption): void {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const tiles = [...card.querySelectorAll<HTMLElement>("[data-go]")];
  if (option.motion) {
    const travel = (card.querySelector(".style-pic")?.clientWidth ?? 164) * 0.76 - 20;
    play(tiles[0] ?? null, [{ transform: `translateX(${-travel}px)` }, { transform: "none" }], {
      duration: option.motion.ms * 1.6,
      easing: option.motion.css,
    });
    return;
  }
  const frames = HOVER_FRAMES[option.id];
  if (!frames) return;
  tiles.forEach((tile, i) =>
    play(tile, frames, {
      duration: option.id === "x-morph" ? 1100 : 520,
      easing: EASE_OUT,
      delay: option.id === "e-one" ? i * 130 : 0,
      fill: "backwards",
    }),
  );
}

/** Plays the sample the way the picks say it should arrive. */
export function playSample(root: HTMLElement | null, picks: readonly StylePick[]): void {
  if (!root || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const has = (id: string): boolean => picks.some((pick) => pick.id === id && pick.value === "use");
  const motion =
    picks.map((pick) => (pick.value === "use" ? styleOption(pick.id)?.motion : undefined)).filter(Boolean).pop() ??
    styleOption("m-out")?.motion;
  if (!motion) return;
  const from: Keyframe = { opacity: 0 };
  const to: Keyframe = { opacity: 1 };
  const moves: string[] = [];
  const chosen = ["e-fade", "e-scale", "e-blur", "e-wipe"].some(has);
  if (has("e-slide") || !chosen) moves.push("translateY(12px)");
  if (has("e-scale")) moves.push("scale(0.94)");
  if (moves.length > 0) Object.assign(from, { transform: moves.join(" ") }) && Object.assign(to, { transform: "none" });
  if (has("e-blur")) Object.assign(from, { filter: "blur(8px)" }) && Object.assign(to, { filter: "blur(0)" });
  if (has("e-wipe")) {
    Object.assign(from, { opacity: 1, clipPath: "inset(0 100% 0 0)" });
    Object.assign(to, { clipPath: "inset(0 0% 0 0)" });
  }
  const gap = has("e-one") ? 70 : 0;
  const items = [...root.querySelectorAll<HTMLElement>("[data-style-move]")];
  const options = (delay: number): KeyframeAnimationOptions => ({
    duration: motion.ms, easing: motion.css, delay, fill: "backwards",
  });
  items.forEach((item, i) => play(item, [from, to], options(i * gap)));
  play(
    root.querySelector<HTMLElement>("[data-style-part]"),
    [from, to],
    options(items.length > 0 ? 180 + items.length * gap : 0),
  );
}
