/* Mock-up data. Values here are what the agent would receive. */
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_IN = "cubic-bezier(0.55, 0, 1, 0.45)";
const EASE_IO = "cubic-bezier(0.65, 0, 0.35, 1)";

/** A real spring, sampled into a CSS linear() easing. */
function spring(stiffness, damping, mass = 1) {
  const w = Math.sqrt(stiffness / mass);
  const z = damping / (2 * Math.sqrt(stiffness * mass));
  const at = (t) => {
    if (z < 1) {
      const d = w * Math.sqrt(1 - z * z);
      return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t));
    }
    return 1 - Math.exp(-w * t) * (1 + w * t);
  };
  let end = 0;
  for (let t = 0; t < 3; t += 0.01) if (Math.abs(1 - at(t)) > 0.004) end = t;
  const points = Array.from({ length: 41 }, (_, i) => at((end * i) / 40));
  points[0] = 0;
  points[40] = 1;
  return { ms: Math.round(end * 1000), points, css: `linear(${points.map((p) => +p.toFixed(4)).join(", ")})` };
}
function bezierPoints(x1, y1, x2, y2) {
  const f = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return Array.from({ length: 41 }, (_, i) => {
    const x = i / 40;
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 24; k++) {
      const m = (lo + hi) / 2;
      if (f(x1, x2, m) < x) lo = m;
      else hi = m;
    }
    return f(y1, y2, lo);
  });
}
const SOFT = spring(170, 24);
const BOUNCY = spring(230, 13);

const TABS = [
  { id: "looks", label: "Looks" },
  { id: "parts", label: "Parts" },
  { id: "layout", label: "Layout" },
  { id: "colour", label: "Colour" },
  { id: "type", label: "Type" },
  { id: "motion", label: "Motion" },
  { id: "rules", label: "Rules" },
];

const PALETTES = {
  mist: { a: "#b9ccd6", b: "#7d9bab", c: "#e9d9c9", ink: "#1f3540", accent: "#39697f" },
  sage: { a: "#c3cfb8", b: "#8ba383", c: "#efe2b8", ink: "#26352a", accent: "#4c6f4c" },
  apricot: { a: "#f0cdb0", b: "#dd9f7e", c: "#c9d3c7", ink: "#4a2b20", accent: "#a9553a" },
  rose: { a: "#e8c2c6", b: "#c78794", c: "#d8d4e4", ink: "#452430", accent: "#94405a" },
  butter: { a: "#f0dfa6", b: "#d9b45c", c: "#c6d6d3", ink: "#43340f", accent: "#8a6410" },
  lilac: { a: "#cfcbe3", b: "#9a93c4", c: "#f0d2cf", ink: "#2d2848", accent: "#5d539b" },
  dusk: { a: "#44566a", b: "#2c3b4e", c: "#a97f78", ink: "#e9edf2", accent: "#e8b48c", dark: true },
  forest: { a: "#3f5750", b: "#263b36", c: "#a59763", ink: "#e8eee8", accent: "#cfd49a", dark: true },
};

const SURFACES = {
  clear: { fill: 0.16, blur: 8, line: 0.55, shadow: "0 10px 30px" },
  frosted: { fill: 0.42, blur: 22, line: 0.65, shadow: "0 14px 34px" },
  solid: { fill: 0.92, blur: 0, line: 0.0, shadow: "0 6px 20px" },
  raised: { fill: 0.96, blur: 0, line: 0.9, shadow: "0 18px 38px" },
  outlined: { fill: 0.0, blur: 0, line: 0.0, shadow: "none", edge: true },
  tint: { fill: 0.0, blur: 0, line: 0.0, shadow: "none", tint: true },
};

const FONTS = {
  clean: `"Segoe UI Variable Display","Segoe UI",system-ui,sans-serif`,
  serif: `"Sitka Display","Sitka Text",Constantia,Georgia,serif`,
  friendly: `Candara,"Trebuchet MS",sans-serif`,
  engineered: `Bahnschrift,"DIN Alternate","Arial Narrow",sans-serif`,
};

/* group: only one pick per group, except groups in MULTI. */
const MULTI = new Set(["part", "effect", "rule"]);
const O = (tab, group, id, name, say, spec, feel = "", extra = {}) => ({ tab, group, id, name, say, spec, feel, ...extra });

const OPTIONS = [
  O("looks", "look", "l-glass", "Soft glass", "Light passing through", "Soft glass: translucent layers over a gentle colour field, generous space, one accent", "premium glass effect light airy expensive apple", { set: ["c-mist", "s-frosted", "t-clean", "w-500", "r-18", "m-soft", "e-slide"] }),
  O("looks", "look", "l-pro", "Quiet professional", "Calm, clear, nothing loud", "Quiet professional: restrained colour, tight alignment, hairline edges, no decoration", "corporate serious business clean calm saas", { set: ["c-mist", "s-outlined", "t-clean", "w-500", "r-8", "m-out", "e-fade"] }),
  O("looks", "look", "l-premium", "Soft premium", "Warm, raised, unhurried", "Soft premium: warm mid-tones instead of white or black, raised cards with tinted shadows", "luxury expensive soft cards warm not white not black", { set: ["c-apricot", "s-raised", "t-serif", "w-400", "r-18", "m-soft", "e-one"] }),
  O("looks", "look", "l-editorial", "Editorial", "Type does the talking", "Editorial: large serif headings, strong size contrast, few containers", "magazine bold serif print reading", { set: ["c-butter", "s-tint", "t-serif", "w-700", "r-0", "m-io", "e-fade"] }),
  O("looks", "look", "l-play", "Friendly", "Round and lively", "Friendly: rounded shapes, humanist type, springy feedback on actions only", "fun playful cute bouncy children happy", { set: ["c-rose", "s-solid", "t-friendly", "w-700", "r-28", "m-bouncy", "e-scale"] }),
  O("looks", "look", "l-dusk", "Dusk", "Dark without the black", "Dusk: deep blue-grey surfaces, never pure black, warm accent, low glare", "dark mode night soft dark focused", { set: ["c-dusk", "s-clear", "t-clean", "w-500", "r-18", "m-out", "e-blur"] }),

  O("parts", "part", "p-dropdown", "Dropdown", "Pick one from a short list", "Dropdown: opens under its button, grows from it, 3 to 7 options, current one ticked", "select menu options list choose"),
  O("parts", "part", "p-popover", "Popover", "A little more, right here", "Popover: anchored to its trigger, grows from it, closes on outside click and Esc", "bubble info small panel anchored"),
  O("parts", "part", "p-modal", "Modal", "Stop and decide", "Modal: centred, dims the page, one main action, Esc cancels, focus stays inside", "dialog window confirm overlay"),
  O("parts", "part", "p-panel", "Side panel", "Details without leaving", "Side panel: slides from the right, page stays visible, keeps scroll position", "drawer sheet details slide"),
  O("parts", "part", "p-toast", "Toast", "Done, and you can undo", "Toast: bottom centre, one line, Undo where possible, leaves after 5 s", "notification message snackbar saved undo"),
  O("parts", "part", "p-tooltip", "Tooltip", "Name for an icon", "Tooltip: 400 ms wait on the first, none on the next, one short phrase", "hint hover label help"),
  O("parts", "part", "p-command", "Command menu", "Type to do anything", "Command menu: search first, results grouped, arrow keys and Enter", "search palette keyboard cmd k quick"),
  O("parts", "part", "p-switch", "Segmented switch", "Two to four views", "Segmented switch: 2 to 4 options, the selected background glides between them", "tabs toggle filter views"),

  O("layout", "layout", "y-bento", "Bento grid", "Mixed tiles, one hero", "Bento grid: one large tile, mixed smaller tiles, equal gaps", "tiles dashboard mixed apple boxes", { areas: `"a a b" "a a c" "d d c"` }),
  O("layout", "layout", "y-column", "Single column", "One thing after another", "Single column: max width 640 px, one idea per block", "narrow reading simple mobile form", { areas: `"a" "a" "b" "c" "d"` }),
  O("layout", "layout", "y-split", "Split", "Picture one side, action the other", "Split: two halves, content left, action right, stacks on phones", "two columns half hero", { areas: `"a b" "a c" "a d"` }),
  O("layout", "layout", "y-side", "Sidebar", "List left, detail right", "Sidebar: fixed list on the left, detail on the right", "navigation master detail app", { areas: `"c a a" "c a a" "c b d"` }),
  O("layout", "layout", "y-cards", "Card grid", "Equal things side by side", "Card grid: equal cards, auto-fill, minimum 220 px", "gallery products equal grid", { areas: `"a b" "c d"` }),
  O("layout", "layout", "y-stack", "Feature stack", "Wide top, trio below", "Feature stack: full-width lead, three equal supports below", "hero landing three features", { areas: `"a a a" "a a a" "b c d"` }),

  ...[
    ["mist", "Mist", "Blue-grey, warm light", "blue calm cool grey soft"],
    ["sage", "Sage", "Muted green, cream", "green natural calm organic"],
    ["apricot", "Apricot", "Warm peach, grey-green", "orange peach warm sunset"],
    ["rose", "Rose", "Dusty pink, pale violet", "pink soft romantic"],
    ["butter", "Butter", "Soft yellow, sea mist", "yellow sunny bright warm"],
    ["lilac", "Lilac", "Grey violet, blush", "purple violet dreamy"],
    ["dusk", "Dusk", "Deep blue-grey, amber", "dark night navy not black"],
    ["forest", "Forest", "Deep green, straw", "dark green night not black"],
  ].map(([k, name, say, feel]) => O("colour", "colour", `c-${k}`, name, say, `${name} palette: base ${PALETTES[k].a}, depth ${PALETTES[k].b}, light ${PALETTES[k].c}, text ${PALETTES[k].ink}, accent ${PALETTES[k].accent}`, `${feel} colour color palette`, { key: k })),
  ...[
    ["clear", "Clear glass", "See right through it", "Clear glass: 16% white fill, 8 px blur, bright 1 px top edge", "transparent glass premium light"],
    ["frosted", "Frosted glass", "Colour comes through, detail doesn't", "Frosted glass: 42% white fill, 22 px blur, bright 1 px top edge, tinted shadow", "glass blur premium soft"],
    ["solid", "Soft solid", "Plain and readable", "Soft solid: opaque, no border, light shadow", "plain card readable simple"],
    ["raised", "Raised", "Lifted off the page", "Raised: opaque, 1 px light edge, long tinted shadow (0 18px 38px)", "premium soft card shadow depth elevated"],
    ["outlined", "Outlined", "Only an edge", "Outlined: no fill, 1 px edge at 22% text colour, no shadow", "border line minimal thin"],
    ["tint", "Flat tint", "A wash of the accent", "Flat tint: 12% accent fill, no border, no shadow", "flat colour simple"],
  ].map(([k, name, say, spec, feel]) => O("colour", "surface", `s-${k}`, name, say, spec, `${feel} surface material`, { key: k })),

  ...[
    ["clean", "Clean", "Out of the way", "Clean sans: system interface font, tight headings (-0.02em)", "sans modern neutral system"],
    ["serif", "Editorial serif", "Considered, bookish", "Editorial serif for headings, sans for controls", "serif elegant premium magazine classic"],
    ["friendly", "Friendly", "Soft and human", "Humanist sans: open shapes, slightly larger body", "rounded warm soft playful"],
    ["engineered", "Engineered", "Precise, technical", "Engineered sans: narrow, even strokes, tabular numbers", "technical narrow industrial numbers"],
  ].map(([k, name, say, spec, feel]) => O("type", "type", `t-${k}`, name, say, spec, `${feel} font typography typeface`, { key: k })),
  ...[
    [400, "Regular", "Quiet headings", "light thin quiet"],
    [500, "Medium", "Even, confident", "balanced normal"],
    [700, "Bold", "Reads from across the room", "heavy strong loud"],
  ].map(([w, name, say, feel]) => O("type", "weight", `w-${w}`, name, say, `Heading weight ${w}`, `${feel} weight font`, { key: w })),
  ...[
    [0, "Square", "Sharp corners", "sharp corners hard edge"],
    [8, "Slight", "Just off square", "small professional"],
    [18, "Soft", "Comfortably round", "premium rounded soft"],
    [28, "Very round", "Pebble-like", "pill playful round bubbly"],
  ].map(([r, name, say, feel]) => O("type", "radius", `r-${r}`, name, say, r ? `Corner radius ${r} px on cards; inner corners = outer minus padding` : "Square corners, radius 0", `${feel} radius roundedness corner shape`, { key: r })),

  O("motion", "ease", "m-out", "Ease-out", "Arrives fast, lands softly", `Ease-out: 240 ms, ${EASE_OUT}. For things that enter`, "lands softly gentle stop slow end enter appear smooth", { css: EASE_OUT, ms: 240, pts: bezierPoints(0.22, 1, 0.36, 1) }),
  O("motion", "ease", "m-in", "Ease-in", "Starts slow, then leaves", `Ease-in: 160 ms, ${EASE_IN}. For things that leave`, "leaves exit speeds up accelerate disappear", { css: EASE_IN, ms: 160, pts: bezierPoints(0.55, 0, 1, 0.45) }),
  O("motion", "ease", "m-io", "Ease-in-out", "Gentle at both ends", `Ease-in-out: 320 ms, ${EASE_IO}. For things that move from place to place`, "smooth both ends moves across glide", { css: EASE_IO, ms: 320, pts: bezierPoints(0.65, 0, 0.35, 1) }),
  O("motion", "ease", "m-soft", "Soft spring", "Settles like it has weight", `Soft spring: stiffness 170, damping 24, mass 1 (about ${SOFT.ms} ms)`, "lands softly natural premium weight settle physical apple", { css: SOFT.css, ms: SOFT.ms, pts: SOFT.points }),
  O("motion", "ease", "m-bouncy", "Bouncy spring", "Overshoots, then settles", `Bouncy spring: stiffness 230, damping 13, mass 1 (about ${BOUNCY.ms} ms). Small elements only`, "bounce playful overshoot fun jump", { css: BOUNCY.css, ms: BOUNCY.ms, pts: BOUNCY.points }),
  O("motion", "effect", "e-one", "One at a time", "Each item waits its turn", "One at a time: each item starts 70 ms after the one before, at most 6 items", "stagger sequence premium order turn cascade"),
  O("motion", "effect", "e-fade", "Fade", "Simply appears", "Fade: opacity 0 to 1, nothing moves", "simple subtle appear opacity"),
  O("motion", "effect", "e-slide", "Slide and fade", "Drifts in from nearby", "Slide and fade: 12 px travel with opacity 0 to 1", "drift enter from side move"),
  O("motion", "effect", "e-scale", "Grow from source", "Comes out of what you clicked", "Grow from source: scale 0.94 to 1 from the trigger, with fade", "zoom scale pop open origin"),
  O("motion", "effect", "e-blur", "Focus in", "Blurred, then sharp", "Focus in: 8 px blur to 0 with fade. One element at a time", "blur premium cinematic soft glass"),
];

const LABELS = { Law: "#8fb8d8", Principle: "#a9c79a", Tip: "#e3bd7a", Fact: "#d99f9f", Research: "#b7a9dc" };
const R = (id, label, line, name, why, not, where, source, url, art) => ({ id, label, line, name, why, not, where, source, url, art });
const RULES = [
  R("r1", "Law", "Bigger, closer buttons are quicker to hit.", "Fitts's Law", "The time to reach something grows with its distance and shrinks with its size.", "Not for dangerous actions. Keep Delete smaller and away from the main button.", "Main buttons, phone thumbs, menus that open at the pointer", "Nielsen Norman Group", "https://www.nngroup.com/articles/fitts-law/", "fitts"),
  R("r2", "Law", "More choices take longer to choose from.", "Hick's Law", "Every extra option has to be read and compared before anyone can decide.", "Not for lists people already know, such as countries. Add search there instead.", "Dropdowns, onboarding, pricing, settings", "Laws of UX", "https://lawsofux.com/hicks-law/", "hick"),
  R("r3", "Principle", "Move one thing at a time, and the eye knows where to go.", "Staging", "When everything moves together, nothing leads. A short gap between items gives them an order.", "Not for long lists. After about six items the wait gets annoying.", "Page openings, card grids, menus, success moments", "Interaction Design Foundation", "https://ixdf.org/literature/article/ui-animation-how-to-apply-disney-s-12-principles-of-animation-to-ui-design", "stage"),
  R("r4", "Law", "Things placed close together read as one group.", "Law of Proximity", "Spacing groups things before anyone reads a word, so you often don't need a box or a line.", "Not when space is very tight. Use a divider or a heading there.", "Forms, settings, cards, captions under pictures", "Nielsen Norman Group", "https://www.nngroup.com/articles/gestalt-proximity/", "near"),
  R("r5", "Law", "The one that looks different is the one people remember.", "Von Restorff Effect", "One contrasting item stands out. If several compete, none of them does.", "Never use colour alone. Add a word, size or icon too.", "Main action, recommended plan, unread items", "Laws of UX", "https://lawsofux.com/von-restorff-effect/", "odd"),
  R("r6", "Principle", "Things that arrive should start fast and land softly.", "Soft landing", "A quick start feels like an answer to the click. A slow finish lets the eye catch up.", "Not for things that leave. Those should speed up and go.", "Popovers, side panels, toasts, new list items", "Nielsen Norman Group", "https://www.nngroup.com/articles/animation-duration/", "ease"),
  R("r7", "Law", "People expect your app to work like the ones they already use.", "Jakob's Law", "Most of their time is spent in other products, so familiar patterns need no learning.", "Not a reason to copy the look. Keep the pattern, change the character.", "Navigation, checkout, search, settings", "Laws of UX", "https://lawsofux.com/jakobs-law/"),
  R("r8", "Research", "Under a tenth of a second feels instant.", "Response time limits", "Around one second, people notice the wait but keep their train of thought. Around ten, they leave.", "Not a reason to hide slow work. Show progress when it is slow.", "Button feedback, typing, toggles, loading states", "Nielsen Norman Group", "https://www.nngroup.com/articles/response-times-3-important-limits/"),
  R("r9", "Fact", "Normal text needs a contrast of at least 4.5 to 1.", "Minimum contrast", "This is the WCAG AA level. Large text may go down to 3 to 1.", "Logos and disabled controls are exempt.", "Grey captions, placeholders, text on glass", "W3C", "https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html"),
  R("r10", "Fact", "Tap targets should be at least 24 by 24 pixels.", "Minimum target size", "WCAG 2.2 asks for this at AA level, with exceptions such as links in a sentence.", "It's a minimum, not a goal. Phones deserve more.", "Icon buttons, table rows, close buttons", "W3C", "https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html"),
  R("r11", "Law", "People judge an experience by its best moment and its end.", "Peak-End Rule", "Memory keeps the strongest moment and the last one, not the average.", "A lovely ending can't repair a broken middle.", "Success screens, checkout, onboarding, cancelling", "Laws of UX", "https://lawsofux.com/peak-end-rule/"),
  R("r12", "Research", "People forgive small problems in a design that looks good.", "Aesthetic-usability effect", "Pleasant interfaces feel easier to use, even when they aren't.", "In testing, this can hide real problems. Watch what people do, not what they say.", "First screens, landing pages, usability tests", "Nielsen Norman Group", "https://www.nngroup.com/articles/aesthetic-usability-effect/"),
  R("r13", "Law", "Some complexity can't be removed, only moved.", "Tesler's Law", "Either the product deals with it or the person using it does.", "Don't hide controls that experts need every day.", "Defaults, import, address forms, permissions", "Laws of UX", "https://lawsofux.com/teslers-law/"),
  R("r14", "Tip", "Take one thing away before you call it finished.", "Remove one thing", "The last addition is often decoration. Removing it makes the rest stronger.", "Never remove a label people need to understand an icon.", "Cards, headers, empty states", "Common practice", ""),
];
for (const r of RULES) OPTIONS.push(O("rules", "rule", r.id, r.name, r.line, `${r.name}: ${r.line}`, `${r.label} ${r.where} ${r.why} law rule tip`, { rule: r }));
const byId = new Map(OPTIONS.map((o) => [o.id, o]));
