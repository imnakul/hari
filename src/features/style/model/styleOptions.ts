/**
 * Everything the Style panel offers (L-612). Plain data: add a line here and it
 * shows up in its tab, in search and in the text the agent gets (`spec`).
 */
import { INSIGHTS, type Insight } from "../../learn/model/insights";
import { bezierMotion, springMotion, type StyleMotion } from "./styleMotion";

export type StyleTab = "looks" | "parts" | "layout" | "colour" | "type" | "motion" | "rules";

export const STYLE_TABS: readonly { id: StyleTab; label: string }[] = [
  { id: "looks", label: "Looks" },
  { id: "parts", label: "Parts" },
  { id: "layout", label: "Layout" },
  { id: "colour", label: "Colour" },
  { id: "type", label: "Type" },
  { id: "motion", label: "Motion" },
  { id: "rules", label: "Rules" },
];

export type StyleGroup =
  | "look"
  | "part"
  | "layout"
  | "colour"
  | "surface"
  | "type"
  | "weight"
  | "radius"
  | "ease"
  | "effect"
  | "touch"
  | "rule";

/** Headings inside a tab; groups without one fill their tab alone. */
export const STYLE_GROUP_TITLES: Partial<Record<StyleGroup, string>> = {
  colour: "Colour",
  surface: "Surface",
  type: "Typeface",
  weight: "Heading weight",
  radius: "Roundness",
  ease: "How it moves",
  effect: "How it arrives",
  touch: "How it responds",
};

/** Groups where several picks can be used together. */
export const MULTI_GROUPS: ReadonlySet<StyleGroup> = new Set(["part", "effect", "touch", "rule"]);

export type Palette = {
  base: string;
  depth: string;
  light: string;
  ink: string;
  accent: string;
  dark?: true;
};

const palette = (
  base: string,
  depth: string,
  light: string,
  ink: string,
  accent: string,
  dark?: true,
): Palette => ({ base, depth, light, ink, accent, ...(dark ? { dark } : {}) });

export const PALETTES = {
  mist: palette("#b9ccd6", "#7d9bab", "#e9d9c9", "#1f3540", "#39697f"),
  sage: palette("#c3cfb8", "#8ba383", "#efe2b8", "#26352a", "#4c6f4c"),
  apricot: palette("#f0cdb0", "#dd9f7e", "#c9d3c7", "#4a2b20", "#a9553a"),
  rose: palette("#e8c2c6", "#c78794", "#d8d4e4", "#452430", "#94405a"),
  butter: palette("#f0dfa6", "#d9b45c", "#c6d6d3", "#43340f", "#8a6410"),
  lilac: palette("#cfcbe3", "#9a93c4", "#f0d2cf", "#2d2848", "#5d539b"),
  sand: palette("#e3d5c0", "#b99f7f", "#cfd6cf", "#3a2c1c", "#7d5a34"),
  lagoon: palette("#a9cfd2", "#5f9aa3", "#f0dcc0", "#153a41", "#1f6b78"),
  dusk: palette("#44566a", "#2c3b4e", "#a97f78", "#e9edf2", "#e8b48c", true),
  forest: palette("#3f5750", "#263b36", "#a59763", "#e8eee8", "#cfd49a", true),
  plum: palette("#4d4159", "#33293f", "#b07f8e", "#f0eaf2", "#e3b3c0", true),
  graphite: palette("#4b5056", "#33373c", "#8d9297", "#eceef0", "#c9d4dc", true),
} as const satisfies Record<string, Palette>;
export type PaletteId = keyof typeof PALETTES;

export type Surface = {
  fill: number;
  blur: number;
  line: number;
  shadow: string | null;
  kind: "glass" | "opaque" | "edge" | "tint" | "inset";
};

export const SURFACES = {
  clear: { fill: 0.16, blur: 8, line: 0.55, shadow: "0 10px 30px", kind: "glass" },
  frosted: { fill: 0.42, blur: 22, line: 0.65, shadow: "0 14px 34px", kind: "glass" },
  liquid: { fill: 0.1, blur: 3, line: 0.95, shadow: "0 16px 30px", kind: "glass" },
  solid: { fill: 0.92, blur: 0, line: 0, shadow: "0 6px 20px", kind: "opaque" },
  raised: { fill: 0.96, blur: 0, line: 0.9, shadow: "0 18px 38px", kind: "opaque" },
  inset: { fill: 0, blur: 0, line: 0, shadow: null, kind: "inset" },
  outlined: { fill: 0, blur: 0, line: 0, shadow: null, kind: "edge" },
  tint: { fill: 0, blur: 0, line: 0, shadow: null, kind: "tint" },
} as const satisfies Record<string, Surface>;
export type SurfaceId = keyof typeof SURFACES;

export const FONTS = {
  clean: "'Segoe UI Variable Display','Segoe UI',system-ui,sans-serif",
  serif: "'Sitka Display','Sitka Text',Constantia,Georgia,serif",
  friendly: "Candara,'Trebuchet MS',sans-serif",
  engineered: "Bahnschrift,'DIN Alternate','Arial Narrow',sans-serif",
  slab: "Rockwell,'Roboto Slab','Sitka Text',serif",
  mono: "'Cascadia Code',Consolas,ui-monospace,monospace",
} as const;
export type FontId = keyof typeof FONTS;

export type StyleOption = {
  id: string;
  tab: StyleTab;
  group: StyleGroup;
  name: string;
  /** One short line under the name. */
  say: string;
  /** The exact words the agent gets. */
  spec: string;
  /** Extra words that find it in search. */
  feel: string;
  /** Looks only: the picks that come with it. */
  set?: readonly string[];
  /** Layouts only: `grid-template-areas` of the sample. */
  areas?: string;
  palette?: PaletteId;
  surface?: SurfaceId;
  font?: FontId;
  weight?: number;
  radius?: number;
  motion?: StyleMotion;
  insight?: Insight;
  /** Insights worth knowing when using this. */
  rules?: readonly string[];
};

type Extra = Omit<StyleOption, "id" | "tab" | "group" | "name" | "say" | "spec" | "feel">;

function option(
  tab: StyleTab,
  group: StyleGroup,
  id: string,
  name: string,
  say: string,
  spec: string,
  feel: string,
  extra: Extra = {},
): StyleOption {
  return { id, tab, group, name, say, spec, feel, ...extra };
}

const look = (id: string, name: string, say: string, spec: string, feel: string, set: string, rules: string[]) =>
  option("looks", "look", id, name, say, `${name}: ${spec}`, feel, { set: set.split(" "), rules });
const part = (id: string, name: string, say: string, spec: string, feel: string, rules: string[]) =>
  option("parts", "part", id, name, say, `${name}: ${spec}`, feel, { rules });
const layout = (id: string, name: string, say: string, spec: string, feel: string, areas: string, rules: string[]) =>
  option("layout", "layout", id, name, say, `${name}: ${spec}`, feel, { areas, rules });
const colour = (key: PaletteId, name: string, say: string, feel: string) => {
  const { base, depth, light, ink, accent } = PALETTES[key];
  return option(
    "colour", "colour", `c-${key}`, name, say,
    `${name} palette: base ${base}, depth ${depth}, light ${light}, text ${ink}, accent ${accent}`,
    `${feel} colour color palette`,
    { palette: key, rules: ["contrast", "accent"] },
  );
};
const surface = (key: SurfaceId, name: string, say: string, spec: string, feel: string) =>
  option("colour", "surface", `s-${key}`, name, say, `${name}: ${spec}`, `${feel} surface material`, {
    surface: key,
    rules: ["contrast", "region"],
  });
const font = (key: FontId, name: string, say: string, spec: string, feel: string) =>
  option("type", "type", `t-${key}`, name, say, spec, `${feel} font typography typeface`, {
    font: key,
    rules: ["line-length"],
  });
const weight = (value: number, name: string, say: string, feel: string) =>
  option("type", "weight", `w-${value}`, name, say, `Heading weight ${value}`, `${feel} weight font`, {
    weight: value,
    rules: ["squint"],
  });
const radius = (value: number, name: string, say: string, feel: string) =>
  option(
    "type", "radius", `r-${value}`, name, say,
    value
      ? `Corner radius ${value} px on cards; inner corners = outer minus padding`
      : "Square corners, radius 0",
    `${feel} radius roundedness corner shape`,
    { radius: value, rules: ["radius"] },
  );
const effect = (id: string, name: string, say: string, spec: string, feel: string, rules: string[]) =>
  option("motion", "effect", id, name, say, `${name}: ${spec}`, feel, { rules });
const touch = (id: string, name: string, say: string, spec: string, feel: string, rules: string[]) =>
  option("motion", "touch", id, name, say, `${name}: ${spec}`, feel, { rules });

const curve = (
  id: string, name: string, say: string, use: string, feel: string, motion: StyleMotion,
) =>
  option("motion", "ease", id, name, say, `${name}: ${motion.ms} ms, ${motion.css}. ${use}`, feel, {
    motion,
    rules: ["landing", "duration"],
  });
const spring = (
  id: string, name: string, say: string, use: string, feel: string, stiffness: number, damping: number,
) => {
  const motion = springMotion(stiffness, damping);
  return option(
    "motion", "ease", id, name, say,
    `${name}: stiffness ${stiffness}, damping ${damping}, mass 1 (about ${motion.ms} ms)${use}`,
    feel,
    { motion, rules: ["landing", "duration"] },
  );
};

const PICKED: readonly StyleOption[] = [
  look("l-glass", "Soft glass", "Light passing through", "translucent layers over a gentle colour field, generous space, one accent", "premium glass effect light airy expensive apple", "c-mist s-frosted t-clean w-500 r-18 m-soft e-slide", ["accent"]),
  look("l-pro", "Quiet professional", "Calm, clear, nothing loud", "restrained colour, tight alignment, hairline edges, no decoration", "corporate serious business clean calm saas", "c-mist s-outlined t-clean w-500 r-8 m-out e-fade", ["remove"]),
  look("l-premium", "Soft premium", "Warm, raised, unhurried", "warm mid-tones instead of white or black, raised cards with tinted shadows", "luxury expensive soft cards warm not white not black", "c-apricot s-raised t-serif w-400 r-18 m-soft e-one", ["aesthetic"]),
  look("l-editorial", "Editorial", "Type does the talking", "large serif headings, strong size contrast, few containers", "magazine bold serif print reading", "c-butter s-tint t-serif w-700 r-0 m-io e-fade", ["squint"]),
  look("l-play", "Friendly", "Round and lively", "rounded shapes, humanist type, springy feedback on actions only", "fun playful cute bouncy children happy", "c-rose s-solid t-friendly w-700 r-28 m-bouncy e-scale", ["frequency"]),
  look("l-dusk", "Dusk", "Dark without the black", "deep blue-grey surfaces, never pure black, warm accent, low glare", "dark mode night soft dark focused", "c-dusk s-clear t-clean w-500 r-18 m-out e-blur", ["contrast"]),
  look("l-liquid", "Liquid glass", "Thin, wet edges", "very clear layers with bright rims, content stays visible behind, controls float", "premium glass apple ios water transparent", "c-lagoon s-liquid t-clean w-500 r-28 m-soft e-scale", ["contrast"]),
  look("l-clay", "Soft clay", "Pressed and moulded", "matte rounded shapes, long soft shadows, controls that sit into the page", "soft tactile neumorphic warm gentle", "c-sand s-raised t-friendly w-500 r-28 m-soft e-scale x-press", ["aesthetic"]),
  look("l-swiss", "Swiss", "Grid, type, one colour", "strict grid, flush-left sans type, big size steps, one accent and no shadows", "minimal international poster strict clean bold", "c-graphite s-outlined t-clean w-700 r-0 m-out e-one", ["pragnanz"]),
  look("l-studio", "Night studio", "Deep plum, soft light", "dark violet surfaces, frosted panels, pink-grey light, quiet type", "dark premium creative music glass moody not black", "c-plum s-frosted t-clean w-400 r-18 m-soft e-blur", ["contrast"]),
  look("l-workshop", "Workshop", "Precise and useful", "narrow sans headings, tabular numbers, dense rows, hairline edges", "technical dashboard tool data industrial dense", "c-graphite s-outlined t-engineered w-500 r-8 m-snappy e-fade", ["tabular"]),
  look("l-garden", "Garden", "Fresh and unhurried", "muted greens with cream, slab headings, roomy spacing, slow gentle motion", "natural organic calm green wellness food", "c-sage s-solid t-slab w-500 r-18 m-drift e-slide", ["similarity"]),

  part("p-dropdown", "Dropdown", "Pick one from a short list", "opens under its button, grows from it, 3 to 7 options, current one ticked", "select menu options list choose", ["hick", "source"]),
  part("p-popover", "Popover", "A little more, right here", "anchored to its trigger, grows from it, closes on outside click and Esc", "bubble info small panel anchored", ["disclosure", "source"]),
  part("p-modal", "Modal", "Stop and decide", "centred, dims the page, one main action, Esc cancels, focus stays inside", "dialog window confirm overlay", ["undo", "restorff"]),
  part("p-panel", "Side panel", "Details without leaving", "slides from the right, page stays visible, keeps scroll position", "drawer sheet details slide", ["disclosure"]),
  part("p-toast", "Toast", "Done, and you can undo", "bottom centre, one line, Undo where possible, leaves after 5 s", "notification message snackbar saved undo", ["undo", "response"]),
  part("p-tooltip", "Tooltip", "Name for an icon", "400 ms wait on the first, none on the next, one short phrase", "hint hover label help", ["icon-label"]),
  part("p-command", "Command menu", "Type to do anything", "search first, results grouped, arrow keys and Enter", "search palette keyboard cmd k quick", ["recognition"]),
  part("p-switch", "Segmented switch", "Two to four views", "2 to 4 options, the selected background glides between them", "toggle filter views pill", ["transform", "similarity"]),
  part("p-tabs", "Tabs", "Same place, other content", "underline moves to the open tab, content swaps without a jump in height", "navigation sections switch", ["recognition"]),
  part("p-accordion", "Accordion", "Open one, read one", "one open at a time, arrow turns, content fades in as space opens", "collapse expand faq details fold", ["disclosure"]),
  part("p-card", "Card", "One thing, whole and clickable", "picture, title, one line, one action; the whole card is the target", "product item tile preview", ["region", "fitts"]),
  part("p-field", "Form field", "Asks clearly, helps early", "label above, hint below, error in the same place, checked on leaving the field", "input text form validation email", ["placeholder", "errors"]),
  part("p-steps", "Steps", "Where you are, what's left", "3 to 5 named steps, done ones ticked, going back is always possible", "progress wizard stepper onboarding checkout", ["goal", "zeigarnik"]),
  part("p-calendar", "Date picker", "Pick a day at a glance", "one month, today marked, unavailable days dimmed, arrow keys move", "calendar date booking schedule", ["defaults"]),
  part("p-empty", "Empty state", "Nothing yet, here's the start", "says what will be here and gives one button to begin", "blank first run no results zero", ["empty"]),
  part("p-skeleton", "Skeleton", "The shape before the content", "grey shapes in the final layout, slow shimmer, only after 300 ms of waiting", "loading placeholder wait shimmer", ["skeleton", "spinner"]),

  layout("y-bento", "Bento grid", "Mixed tiles, one hero", "one large tile, mixed smaller tiles, equal gaps", "tiles dashboard mixed apple boxes", `"a a b" "a a c" "d d c"`, ["region", "restorff"]),
  layout("y-column", "Single column", "One thing after another", "max width 640 px, one idea per block", "narrow reading simple mobile form", `"a" "a" "b" "c" "d"`, ["line-length", "reading"]),
  layout("y-split", "Split", "Picture one side, action the other", "two halves, content left, action right, stacks on phones", "two columns half hero", `"a b" "a c" "a d"`, ["balance"]),
  layout("y-side", "Sidebar", "List left, detail right", "fixed list on the left, detail on the right", "navigation master detail app", `"c a a" "c a a" "c b d"`, ["recognition", "jakob"]),
  layout("y-cards", "Card grid", "Equal things side by side", "equal cards, auto-fill, minimum 220 px", "gallery products equal grid", `"a b" "c d"`, ["similarity"]),
  layout("y-stack", "Feature stack", "Wide top, trio below", "full-width lead, three equal supports below", "hero landing three features", `"a a a" "a a a" "b c d"`, ["serial"]),
  layout("y-masonry", "Masonry", "Uneven heights, no gaps", "columns of cards at their own height, tight equal gaps", "pinterest photos gallery mixed", `"a b" "a c" "d c"`, ["proximity"]),
  layout("y-rail", "Main and rail", "Work left, helpers right", "main content with a narrow rail of small cards on the right", "sidebar right widgets editor inspector", `"a a b" "a a c" "a a d"`, ["proximity", "squint"]),
  layout("y-zigzag", "Zigzag", "Left, then right, then left", "picture and text swap sides on every row", "landing alternating story scroll", `"a a b" "c d d"`, ["reading"]),

  colour("mist", "Mist", "Blue-grey, warm light", "blue calm cool grey soft"),
  colour("sage", "Sage", "Muted green, cream", "green natural calm organic"),
  colour("apricot", "Apricot", "Warm peach, grey-green", "orange peach warm sunset"),
  colour("rose", "Rose", "Dusty pink, pale violet", "pink soft romantic"),
  colour("butter", "Butter", "Soft yellow, sea mist", "yellow sunny bright warm"),
  colour("lilac", "Lilac", "Grey violet, blush", "purple violet dreamy"),
  colour("sand", "Sand", "Dry beige, stone", "beige brown neutral warm natural"),
  colour("lagoon", "Lagoon", "Sea green, warm shore", "teal turquoise water fresh"),
  colour("dusk", "Dusk", "Deep blue-grey, amber", "dark night navy not black"),
  colour("forest", "Forest", "Deep green, straw", "dark green night not black"),
  colour("plum", "Plum", "Deep violet, blush", "dark purple night not black"),
  colour("graphite", "Graphite", "Soft charcoal, silver", "dark grey neutral not black"),

  surface("clear", "Clear glass", "See right through it", "16% white fill, 8 px blur, bright 1 px top edge", "transparent glass premium light"),
  surface("frosted", "Frosted glass", "Colour comes through, detail doesn't", "42% white fill, 22 px blur, bright 1 px top edge, tinted shadow", "glass blur premium soft"),
  surface("liquid", "Liquid glass", "Thin with a bright rim", "10% white fill, 3 px blur, bright rim all round, long soft shadow", "glass wet apple premium transparent"),
  surface("solid", "Soft solid", "Plain and readable", "opaque, no border, light shadow", "plain card readable simple"),
  surface("raised", "Raised", "Lifted off the page", "opaque, 1 px light edge, long tinted shadow (0 18px 38px)", "premium soft card shadow depth elevated"),
  surface("inset", "Pressed in", "Sits into the page", "a shade darker than the page, soft inner shadow at the top", "inset sunken well neumorphic soft"),
  surface("outlined", "Outlined", "Only an edge", "no fill, 1 px edge at 22% text colour, no shadow", "border line minimal thin"),
  surface("tint", "Flat tint", "A wash of the accent", "12% accent fill, no border, no shadow", "flat colour simple"),

  font("clean", "Clean", "Out of the way", "Clean sans: system interface font, tight headings (-0.02em)", "sans modern neutral system"),
  font("serif", "Editorial serif", "Considered, bookish", "Editorial serif for headings, sans for controls", "serif elegant premium magazine classic"),
  font("friendly", "Friendly", "Soft and human", "Humanist sans: open shapes, slightly larger body", "rounded warm soft playful"),
  font("engineered", "Engineered", "Precise, technical", "Engineered sans: narrow, even strokes, tabular numbers", "technical narrow industrial numbers"),
  font("slab", "Slab", "Sturdy, with feet", "Slab serif headings, sans for body and controls", "slab strong warm craft"),
  font("mono", "Mono", "Every letter the same width", "Monospaced headings and numbers, sans for body", "code terminal technical fixed"),

  weight(300, "Light", "Airy at large sizes", "thin delicate elegant"),
  weight(400, "Regular", "Quiet headings", "light quiet"),
  weight(500, "Medium", "Even, confident", "balanced normal"),
  weight(700, "Bold", "Reads from across the room", "heavy strong loud"),

  radius(0, "Square", "Sharp corners", "sharp corners hard edge"),
  radius(8, "Slight", "Just off square", "small professional"),
  radius(18, "Soft", "Comfortably round", "premium rounded soft"),
  radius(28, "Very round", "Pebble-like", "pill playful round bubbly"),

  curve("m-out", "Ease-out", "Arrives fast, lands softly", "For things that enter", "lands softly gentle stop slow end enter appear smooth", bezierMotion(0.22, 1, 0.36, 1, 240)),
  curve("m-in", "Ease-in", "Starts slow, then leaves", "For things that leave", "leaves exit speeds up accelerate disappear", bezierMotion(0.55, 0, 1, 0.45, 160)),
  curve("m-io", "Ease-in-out", "Gentle at both ends", "For things that move from place to place", "smooth both ends moves across glide", bezierMotion(0.65, 0, 0.35, 1, 320)),
  curve("m-drift", "Slow drift", "Long, quiet arrival", "For large, rare moments such as a page opening", "slow calm cinematic premium luxury unhurried", bezierMotion(0.16, 1, 0.3, 1, 700)),
  spring("m-soft", "Soft spring", "Settles like it has weight", "", "lands softly natural premium weight settle physical apple", 170, 24),
  spring("m-snappy", "Snappy spring", "Quick, no wobble", ". For controls used often", "fast quick responsive tight crisp", 420, 38),
  spring("m-bouncy", "Bouncy spring", "Overshoots, then settles", ". Small elements only", "bounce playful overshoot fun jump", 230, 13),

  effect("e-one", "One at a time", "Each item waits its turn", "each item starts 70 ms after the one before, at most 6 items", "stagger sequence premium order turn cascade", ["staging"]),
  effect("e-fade", "Fade", "Simply appears", "opacity 0 to 1, nothing moves", "simple subtle appear opacity", ["reduced"]),
  effect("e-slide", "Slide and fade", "Drifts in from nearby", "12 px travel with opacity 0 to 1", "drift enter from side move", ["transform"]),
  effect("e-scale", "Grow from source", "Comes out of what you clicked", "scale 0.94 to 1 from the trigger, with fade", "zoom scale pop open origin", ["source"]),
  effect("e-blur", "Focus in", "Blurred, then sharp", "8 px blur to 0 with fade. One element at a time", "blur premium cinematic soft glass", ["staging"]),
  effect("e-wipe", "Uncover", "Revealed edge to edge", "a clip from one side to the other, content itself stays still", "reveal wipe mask clip curtain", ["duration"]),

  touch("x-press", "Press", "Gives a little under the finger", "scale 0.97 while held, back in 150 ms", "click tap button feedback active", ["response"]),
  touch("x-lift", "Lift", "Rises to meet the pointer", "2 px up on hover, shadow grows, 200 ms", "hover card raise shadow", ["frequency"]),
  touch("x-morph", "Grow into place", "The card becomes the page", "the clicked element grows into the next view, everything else fades around it", "shared element morph transition expand hero", ["source", "transform"]),
  touch("x-scroll", "Reveal on scroll", "Arrives as you reach it", "once per element, 12 px and a fade, never on the way back up", "scroll appear view parallax story", ["frequency", "shift"]),
];

const RULES: readonly StyleOption[] = INSIGHTS.map((insight) =>
  option(
    "rules", "rule", `u-${insight.id}`, insight.name, insight.line,
    `${insight.name}: ${insight.line}`,
    `${insight.label} ${insight.topic} ${insight.where} rule`,
    { insight },
  ),
);

export const STYLE_OPTIONS: readonly StyleOption[] = [...PICKED, ...RULES];

const BY_ID: ReadonlyMap<string, StyleOption> = new Map(
  STYLE_OPTIONS.map((entry) => [entry.id, entry]),
);

export function styleOption(id: string): StyleOption | undefined {
  return BY_ID.get(id);
}

export function ruleOptionId(insightId: string): string {
  return `u-${insightId}`;
}
