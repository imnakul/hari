/**
 * Insights (fork, L-610): the soft glass picture inside an open card, as data.
 * Each scene is a small screen on a 480 x 300 stage that shows the thought
 * applied ("after") and ignored ("before"). The two differ only in position,
 * scale and opacity, so switching between them stays smooth.
 */
export type Shift = { x?: number; y?: number; s?: number; r?: number; o?: number; blur?: number };
export type SceneTone = "sea" | "moss" | "rose" | "iris" | "mint" | "sand" | "slate" | "plum";

type Common = {
  x: number;
  y: number;
  /** How it differs before. */
  before?: Shift;
  /** Shown in one state only. */
  on?: "before" | "after";
  o?: number;
  /** Played when the picture opens and when the state changes: [delay, length] in ms. */
  move?: { from: Shift; before: readonly [number, number]; after: readonly [number, number] };
};
type Sized = { w: number; h: number; r?: number };
export type SceneItem = Common &
  (
    | ({ kind: "glass" | "clear" | "picture" } & Sized)
    | ({ kind: "fill"; color: string } & Sized)
    | ({ kind: "button"; text?: string; size?: number; color?: string } & Sized)
    | { kind: "bar"; w: number; h?: number; color?: string }
    | { kind: "text"; text: string; size: number; weight?: number; color?: string; w?: number; center?: boolean }
    | { kind: "line"; d: string; width?: number; dash?: string; color?: string }
    | { kind: "tick" | "pointer"; color?: string }
    | { kind: "group"; items: SceneItem[]; w?: number; h?: number }
  );
export type Scene = { tone: SceneTone; orbs: number; items: SceneItem[] };

type Extra = Omit<Partial<Common>, "x" | "y">;
const ACT = "var(--act)";
const INK = "var(--ink)";
const RED = "#c2452f";

const glass = (x: number, y: number, w: number, h: number, r = 18, extra: Extra = {}): SceneItem => ({ kind: "glass", x, y, w, h, r, ...extra });
const clear = (x: number, y: number, w: number, h: number, r = 18, extra: Extra = {}): SceneItem => ({ kind: "clear", x, y, w, h, r, ...extra });
const picture = (x: number, y: number, w: number, h: number, r = 12, extra: Extra = {}): SceneItem => ({ kind: "picture", x, y, w, h, r, ...extra });
const fill = (x: number, y: number, w: number, h: number, r: number, color: string, extra: Extra = {}): SceneItem => ({ kind: "fill", x, y, w, h, r, color, ...extra });
const button = (x: number, y: number, w: number, h: number, text = "", extra: Extra & { size?: number; r?: number; color?: string } = {}): SceneItem => ({ kind: "button", x, y, w, h, text, ...extra });
const bar = (x: number, y: number, w: number, extra: Extra & { h?: number; color?: string } = {}): SceneItem => ({ kind: "bar", x, y, w, o: 0.45, ...extra });
const text = (x: number, y: number, value: string, size = 14, extra: Extra & { weight?: number; color?: string; w?: number; center?: boolean } = {}): SceneItem => ({ kind: "text", x, y, text: value, size, ...extra });
const line = (d: string, extra: Extra & { width?: number; dash?: string; color?: string } = {}): SceneItem => ({ kind: "line", x: 0, y: 0, d, ...extra });
const tick = (x: number, y: number, extra: Extra & { color?: string } = {}): SceneItem => ({ kind: "tick", x, y, ...extra });
const pointer = (x: number, y: number, extra: Extra = {}): SceneItem => ({ kind: "pointer", x, y, ...extra });
const group = (items: SceneItem[], extra: Extra & { w?: number; h?: number } = {}): SceneItem => ({ kind: "group", x: 0, y: 0, items, ...extra });
const each = <T>(list: readonly T[], draw: (value: T, index: number) => SceneItem | SceneItem[]): SceneItem[] => list.flatMap(draw);
const count = (length: number): number[] => Array.from({ length }, (_, index) => index);
const BEFORE: Extra = { on: "before" };
const AFTER: Extra = { on: "after" };

export const INSIGHT_SCENES: Record<string, Scene> = {
  fitts: {
    tone: "sea",
    orbs: 0,
    items: [
      glass(86, 38, 308, 214, 26),
      text(112, 60, "Table for two", 19, { weight: 600 }),
      text(112, 88, "Friday, 8:30 in the evening", 13, { o: 0.72 }),
      ...each(["8:00", "8:30", "9:00"], (time, i) => [glass(112 + i * 74, 126, 66, 36, 12), text(112 + i * 74, 136, time, 13, { weight: 600, w: 66, center: true })]),
      line("M150 236 C180 150 280 170 356 82", { dash: "1 7", ...BEFORE }),
      button(334, 58, 42, 22, "Book", { size: 11, r: 8, ...BEFORE }),
      button(112, 184, 256, 46, "Book", { size: 16, r: 15, on: "after", before: { x: 116, y: -138, s: 0.2 } }),
      pointer(146, 224),
    ],
  },
  hick: {
    tone: "moss",
    orbs: 1,
    items: [
      glass(140, 22, 200, 38, 13),
      text(156, 32, "Sort by", 14, { weight: 600 }),
      line("M312 38 L318 44 L324 38", { width: 2 }),
      group([glass(140, 68, 200, 220, 20), ...each(["Newest", "Price", "Rating", "Popular", "Distance", "Name", "Discount", "Length", "Stock"], (name, i) => text(158, 78 + i * 22.6, name, 12, { o: 0.8 }))], { on: "before" }),
      group(
        [
          glass(140, 68, 200, 144, 20),
          fill(148, 76, 184, 42, 13, "rgb(255 255 255 / 50%)"),
          ...each(["Newest", "Price", "Rating"], (name, i) => text(162, 88 + i * 43, name, 15, { weight: 550 })),
          tick(308, 90),
        ],
        { on: "after", before: { y: 14 } },
      ),
      pointer(292, 146, { before: { x: 14, y: 72 } }),
    ],
  },
  jakob: {
    tone: "sand",
    orbs: 5,
    items: [
      glass(120, 20, 240, 262, 28),
      picture(136, 36, 208, 108, 18),
      bar(140, 160, 120, { h: 9, o: 0.75 }),
      bar(140, 178, 78),
      group([glass(136, 218, 208, 48, 18), ...each(["Home", "Search", "Cart", "You"], (name, i) => text(140 + i * 50, 235, name, 12, { weight: 600, w: 50, center: true, o: i === 2 ? 1 : 0.7 }))], { on: "after", before: { y: 12 } }),
      group([...each(["You", "Home", "Search", "Cart"], (name, i) => [glass([288, 144, 286, 232][i], [48, 100, 112, 196][i], 58, 34, 17), text([288, 144, 286, 232][i], [57, 109, 121, 205][i], name, 12, { weight: 600, w: 58, center: true })])], BEFORE),
      fill(276, 224, 8, 8, 4, ACT, AFTER),
    ],
  },
  response: {
    tone: "iris",
    orbs: 3,
    items: [
      glass(90, 60, 300, 180, 28),
      text(116, 82, "Save this place", 18, { weight: 600 }),
      bar(116, 116, 168),
      bar(116, 132, 116, { o: 0.3 }),
      button(116, 168, 248, 46, "Saved", { size: 15, r: 15, ...AFTER }),
      tick(196, 183, { color: "#fff", ...AFTER }),
      group([glass(116, 168, 248, 46, 15), text(116, 182, "Save", 15, { weight: 600, w: 248, center: true, o: 0.45 })], BEFORE),
      text(116, 254, "Nothing happens for a second", 13, { w: 248, center: true, ...BEFORE }),
      text(116, 254, "Answers in 0.1 seconds", 13, { w: 248, center: true, ...AFTER }),
      pointer(306, 196),
    ],
  },
  miller: {
    tone: "mint",
    orbs: 4,
    items: [
      glass(60, 62, 360, 176, 28),
      text(88, 86, "Card number", 14, { weight: 600, o: 0.75 }),
      glass(84, 118, 312, 58, 16),
      text(100, 132, "4929183320417765", 24, { weight: 600, ...BEFORE }),
      ...each(["4929", "1833", "2041", "7765"], (part, i) => text(100 + i * 73, 132, part, 24, { weight: 600, on: "after", before: { x: -i * 15 } })),
      bar(88, 198, 130, { o: 0.35 }),
    ],
  },
  disclosure: {
    tone: "sea",
    orbs: 1,
    items: [
      glass(104, 24, 272, 252, 26, BEFORE),
      glass(104, 60, 272, 176, 26, AFTER),
      ...each(["Copies", "Pages", "Paper", "Margins", "Scale", "Colour", "Quality"], (name, i) => [text(126, 40 + i * 32, name, 13, { ...BEFORE }), glass(236, 36 + i * 32, 120, 24, 8, BEFORE)]),
      ...each(["Copies", "Pages"], (name, i) => [text(128, 90 + i * 46, name, 15, { weight: 550, ...AFTER }), glass(236, 82 + i * 46, 120, 34, 11, AFTER)]),
      text(128, 194, "More settings", 14, { weight: 600, color: ACT, ...AFTER }),
      line("M228 200 L234 206 L240 200", { width: 2, color: ACT, ...AFTER }),
      pointer(244, 206, AFTER),
    ],
  },
  defaults: {
    tone: "sand",
    orbs: 0,
    items: [
      glass(90, 40, 300, 220, 28),
      text(116, 62, "How should we remind you?", 17, { weight: 600 }),
      ...each(["The day before", "One hour before", "Never"], (name, i) => [glass(114, 98 + i * 48, 252, 40, 13), clear(128, 110 + i * 48, 16, 16, 8), text(156, 108 + i * 48, name, 14, { weight: 550 })]),
      group([fill(114, 98, 252, 40, 13, "rgb(255 255 255 / 42%)"), fill(128, 110, 16, 16, 8, ACT), fill(133, 115, 6, 6, 3, "#fff"), text(284, 110, "Suggested", 12, { weight: 600, color: ACT }), text(156, 108, "The day before", 14, { weight: 550 })], AFTER),
    ],
  },
  placeholder: {
    tone: "iris",
    orbs: 5,
    items: [
      glass(84, 34, 312, 232, 28),
      ...each(["Order number", "Delivery code"], (name, i) => [
        text(110, 58 + i * 98, name, 14, { weight: 600, on: "after", before: { y: 30 } }),
        glass(106, 82 + i * 98, 268, 46, 14),
        text(122, 95 + i * 98, ["48-2071", "7731"][i], 16, { weight: 550 }),
      ]),
      text(106, 134, "Which number was this?", 13, { color: RED, weight: 600, w: 268, center: true, ...BEFORE }),
      fill(161, 192, 1.5, 22, 1, INK, AFTER),
    ],
  },
  recognition: {
    tone: "moss",
    orbs: 3,
    items: [
      glass(84, 36, 312, 50, 18),
      text(104, 51, "Reopen a file", 15, { o: 0.65, ...AFTER }),
      text(104, 51, "Type the full file name", 15, { o: 0.65, ...BEFORE }),
      text(84, 164, "What was it called again?", 15, { w: 312, center: true, weight: 600, o: 0.6, ...BEFORE }),
      group(
        [glass(84, 98, 312, 168, 22), ...each(["Spring poster", "Price list", "Class photos"], (name, i) => [picture(100, 112 + i * 49, 40, 40, 11), text(154, 114 + i * 49, name, 15, { weight: 550 }), bar(154, 138 + i * 49, [70, 96, 62][i], { o: 0.3 })])],
        { on: "after", before: { y: 16 } },
      ),
      pointer(282, 128, AFTER),
    ],
  },
  undo: {
    tone: "rose",
    orbs: 1,
    items: [
      ...each([0, 1, 2], (i) => [glass(70, 34 + i * 62, 340, 52, 16, i === 1 ? { o: 0.25 } : {}), picture(82, 42 + i * 62, 36, 36, 10, i === 1 ? { o: 0.25 } : {}), bar(134, 51 + i * 62, [120, 150, 96][i], { o: i === 1 ? 0.15 : 0.7 }), bar(134, 66 + i * 62, 70, { o: i === 1 ? 0.1 : 0.3 })]),
      group([glass(120, 226, 240, 46, 16), text(140, 240, "Photo deleted", 14, { weight: 550 }), text(300, 240, "Undo", 14, { weight: 700, color: ACT })], { on: "after", before: { y: 18 } }),
      group([fill(0, 0, 480, 300, 0, "rgb(71 42 42 / 28%)"), glass(110, 84, 260, 132, 24), text(110, 106, "Are you sure?", 17, { weight: 600, w: 260, center: true }), bar(170, 138, 140), glass(130, 164, 104, 36, 12), text(130, 173, "Cancel", 13, { weight: 600, w: 104, center: true }), button(246, 164, 104, 36, "Delete", { size: 13, r: 12 })], BEFORE),
      pointer(334, 252, { before: { x: -10, y: -62 } }),
    ],
  },
  errors: {
    tone: "sand",
    orbs: 2,
    items: [
      glass(90, 30, 300, 240, 28),
      ...each(["Name", "Email"], (name, i) => [text(114, 50 + i * 86, name, 13, { weight: 600 }), glass(112, 72 + i * 86, 256, 40, 12)]),
      text(126, 82, "Mira", 14),
      text(126, 168, "mira@studio", 14),
      clear(112, 158, 256, 40, 12, AFTER),
      line("M124 158 H356 A12 12 0 0 1 368 170 V186 A12 12 0 0 1 356 198 H124 A12 12 0 0 1 112 186 V170 A12 12 0 0 1 124 158 Z", { color: RED, width: 2, ...AFTER }),
      text(114, 206, "Add an ending, such as .com", 13, { color: "#9c2f1d", weight: 600, on: "after", before: { y: -8 } }),
      group([fill(112, 34, 256, 34, 11, RED), text(112, 42, "Error 422: invalid input", 13, { color: "#fff", weight: 600, w: 256, center: true })], { on: "before" }),
    ],
  },
  empty: {
    tone: "mint",
    orbs: 0,
    items: [
      glass(80, 28, 320, 244, 28),
      text(104, 48, "Projects", 17, { weight: 600 }),
      text(80, 146, "No data", 14, { w: 320, center: true, o: 0.5, ...BEFORE }),
      group(
        [
          picture(204, 84, 72, 56, 16),
          text(80, 154, "Your projects will live here", 16, { w: 320, center: true, weight: 600 }),
          text(80, 178, "Start with one, name it later.", 13, { w: 320, center: true, o: 0.75 }),
          button(166, 210, 148, 40, "New project", { size: 14, r: 13 }),
        ],
        { on: "after", before: { y: 14 } },
      ),
    ],
  },
  banner: {
    tone: "slate",
    orbs: 3,
    items: [
      glass(56, 26, 368, 248, 26),
      ...each([0, 1, 2, 3, 4], (i) => bar(80, 56 + i * 20, [190, 204, 176, 198, 120][i], BEFORE)),
      ...each([0, 1, 2], (i) => bar(80, 56 + i * 20, [300, 316, 240][i], AFTER)),
      group([fill(300, 50, 102, 200, 16, RED), text(300, 92, "SAVE", 22, { weight: 800, color: "#fff", w: 102, center: true }), text(300, 118, "20% NOW", 15, { weight: 700, color: "#fff", w: 102, center: true })], BEFORE),
      group([glass(76, 124, 328, 62, 18), text(94, 135, "Pay yearly and save 20%", 15, { weight: 600 }), text(94, 157, "Two months free, cancel anytime", 13, { o: 0.75 })], { on: "after", before: { y: 12 } }),
      ...each([0, 1, 2], (i) => bar(80, 206 + i * 20, [316, 290, 180][i], AFTER)),
      ...each([0, 1, 2, 3], (i) => bar(80, 176 + i * 20, [200, 184, 204, 96][i], BEFORE)),
    ],
  },
  reading: {
    tone: "sand",
    orbs: 4,
    items: [
      glass(76, 26, 328, 248, 26),
      ...each(count(10), (i) => bar(102, 54 + i * 21, [270, 254, 276, 262, 240, 274, 258, 268, 250, 130][i], { o: 0.4, ...BEFORE })),
      group(
        [
          text(102, 52, "Moved to Friday, 6 pm", 21, { weight: 650 }),
          bar(102, 92, 220),
          bar(102, 108, 170, { o: 0.3 }),
          ...each(["Bring a mat", "Room 4, first floor"], (point, i) => [tick(106, 142 + i * 32), text(128, 140 + i * 32, point, 15, { weight: 550 })]),
          button(102, 214, 122, 38, "I'll be there", { size: 13, r: 12 }),
        ],
        { on: "after", before: { y: 10 } },
      ),
    ],
  },
  zeigarnik: {
    tone: "plum",
    orbs: 2,
    items: [
      glass(90, 32, 300, 236, 28),
      text(116, 54, "Set up your studio", 18, { weight: 600 }),
      ...each(["Name and logo", "First class", "Take payments"], (name, i) => [
        glass(112, 92 + i * 42, 256, 36, 12),
        text(148, 101 + i * 42, name, 14, { weight: 550, o: i < 2 ? 0.6 : 1 }),
        ...(i < 2 ? [fill(118, 99 + i * 42, 22, 22, 11, ACT), tick(121, 103 + i * 42, { color: "#fff" })] : [clear(118, 99 + i * 42, 22, 22, 11)]),
      ]),
      group([fill(112, 232, 256, 9, 5, "rgb(255 255 255 / 45%)"), fill(112, 232, 171, 9, 5, ACT), text(112, 246, "1 step left", 12, { weight: 600 })], AFTER),
      group([glass(90, 32, 300, 236, 28), text(90, 138, "Welcome!", 22, { weight: 600, w: 300, center: true })], BEFORE),
    ],
  },
  goal: {
    tone: "mint",
    orbs: 5,
    items: [
      glass(76, 58, 328, 184, 28),
      text(102, 82, "Almost there", 20, { weight: 600, ...AFTER }),
      text(102, 82, "Checkout", 20, { weight: 600, ...BEFORE }),
      text(102, 112, "One step left: payment", 14, { o: 0.75, ...AFTER }),
      ...each(["Cart", "Address", "Payment"], (name, i) => [
        fill(102 + i * 94, 154, 86, 10, 5, "rgb(255 255 255 / 50%)", AFTER),
        fill(102 + i * 94, 154, i === 2 ? 30 : 86, 10, 5, ACT, { on: "after", before: { x: -30 } }),
        text(102 + i * 94, 172, name, 13, { weight: 600, o: i === 2 ? 1 : 0.6, ...AFTER }),
      ]),
      bar(102, 132, 220, BEFORE),
      bar(102, 152, 180, { o: 0.3, ...BEFORE }),
      text(102, 192, "Step 3", 14, { o: 0.7, ...BEFORE }),
    ],
  },
  serial: {
    tone: "iris",
    orbs: 0,
    items: [
      glass(134, 14, 212, 272, 30),
      picture(148, 28, 184, 150, 20),
      bar(152, 194, 96, { o: 0.7 }),
      glass(144, 220, 192, 54, 20),
      ...each(count(5), (i) => clear(154 + i * 36, 234, 26, 26, 9)),
      fill(154, 234, 26, 26, 9, ACT, { before: { x: 36 } }),
      fill(298, 234, 26, 26, 9, ACT, { before: { x: -72 } }),
      text(356, 236, "You", 14, { weight: 600, on: "after", before: { x: -8 } }),
      text(84, 236, "Home", 14, { weight: 600, on: "after", before: { x: 8 } }),
    ],
  },
  peak: {
    tone: "rose",
    orbs: 4,
    items: [
      glass(100, 34, 280, 232, 30),
      text(100, 134, "Order #20817 submitted.", 14, { w: 280, center: true, o: 0.7, ...BEFORE }),
      group(
        [
          fill(208, 62, 64, 64, 32, ACT),
          line("M224 95 L236 107 L257 83", { color: "#fff", width: 5 }),
          text(100, 142, "It's on its way", 21, { w: 280, center: true, weight: 650 }),
          text(100, 172, "We'll text you on the day.", 14, { w: 280, center: true, o: 0.75 }),
          glass(160, 208, 160, 38, 13),
          text(160, 218, "Track the parcel", 13, { w: 160, center: true, weight: 600 }),
        ],
        { on: "after", before: { y: 12, s: 0.96 } },
      ),
      ...each(count(8), (i) => fill([124, 160, 318, 346, 138, 340, 184, 300][i], [70, 52, 58, 88, 118, 128, 92, 110][i], 8, 8, i % 2 ? 4 : 2, i % 3 ? "var(--o2)" : "#fff", { on: "after", before: { x: (240 - [124, 160, 318, 346, 138, 340, 184, 300][i]) / 2, y: 20 } })),
    ],
  },
  target: {
    tone: "sea",
    orbs: 2,
    items: [
      glass(70, 84, 340, 132, 26),
      picture(88, 102, 96, 96, 16),
      text(202, 112, "Harbour print", 17, { weight: 600 }),
      bar(202, 144, 110),
      bar(202, 160, 78, { o: 0.3 }),
      line("M379 101 L387 109 M387 101 L379 109", { width: 1.6, ...BEFORE }),
      group([glass(352, 94, 46, 46, 15), line("M368 110 L382 124 M382 110 L368 124", { width: 2.4 })], { on: "after", before: { s: 0.4, x: 8, y: -12 } }),
      { kind: "fill", x: 346, y: 88, w: 58, h: 58, r: 29, color: "color-mix(in srgb, var(--act) 24%, transparent)" },
      text(320, 224, "12 px", 13, { weight: 600, w: 110, center: true, ...BEFORE }),
      text(320, 224, "46 px", 13, { weight: 600, w: 110, center: true, ...AFTER }),
    ],
  },
  dragging: {
    tone: "slate",
    orbs: 0,
    items: [
      ...each(["To do", "Done"], (name, i) => [glass(56 + i * 190, 34, 178, 232, 24), text(74 + i * 190, 50, name, 14, { weight: 600 })]),
      glass(264, 82, 142, 50, 14),
      bar(278, 98, 80, { o: 0.6 }),
      bar(278, 113, 50, { o: 0.3 }),
      line("M160 116 C210 60 250 150 320 182", { dash: "1 7", ...BEFORE }),
      group([glass(74, 82, 142, 62, 14), bar(88, 98, 92, { o: 0.6 }), bar(88, 113, 60, { o: 0.3 })], { before: { x: 62, y: 28, r: 5 } }),
      group([glass(74, 154, 156, 92, 16), text(92, 168, "Move to Doing", 13, { weight: 550 }), fill(80, 193, 144, 34, 10, ACT), text(92, 201, "Move to Done", 13, { weight: 600, color: "#fff" })], { on: "after", before: { y: -12 } }),
      pointer(196, 212, { before: { x: 38, y: -76 } }),
    ],
  },
  spinner: {
    tone: "moss",
    orbs: 4,
    items: [
      ...each([["0.4 s", "Nothing"], ["4 s", "Spinner"], ["20 s", "How much is left"]], ([wait, name], i) => [
        glass(40 + i * 137, 62, 126, 176, 22),
        text(40 + i * 137, 80, wait, 22, { weight: 650, w: 126, center: true }),
        text(40 + i * 137, 204, name, 12, { weight: 600, w: 126, center: true, ...AFTER }),
        text(40 + i * 137, 204, "Spinner", 12, { weight: 600, w: 126, center: true, ...BEFORE }),
        line(`M${103 + i * 137} 132 a24 24 0 1 1 -24 24`, { width: 6, color: ACT, ...(i === 1 ? {} : BEFORE) }),
      ]),
      fill(83, 138, 40, 32, 10, "rgb(255 255 255 / 60%)", AFTER),
      tick(98, 146, AFTER),
      group([fill(330, 150, 94, 9, 5, "rgb(255 255 255 / 55%)"), fill(330, 150, 64, 9, 5, ACT), text(314, 166, "68%", 13, { weight: 600, w: 126, center: true })], AFTER),
    ],
  },
  skeleton: {
    tone: "slate",
    orbs: 1,
    items: [
      glass(76, 28, 328, 244, 28),
      line("M240 122 a28 28 0 1 1 -28 28", { width: 6, ...BEFORE }),
      group(
        [
          picture(96, 48, 288, 104, 18),
          fill(96, 170, 44, 44, 22, "rgb(255 255 255 / 62%)"),
          bar(154, 178, 170, { h: 11, o: 0.28 }),
          bar(154, 198, 110, { h: 9, o: 0.18 }),
          bar(96, 232, 288, { h: 9, o: 0.18 }),
          bar(96, 248, 210, { h: 9, o: 0.18 }),
        ],
        { on: "after" },
      ),
    ],
  },
  proximity: {
    tone: "iris",
    orbs: 3,
    items: [
      glass(104, 22, 272, 256, 26),
      ...each(["Name", "Email", "Phone"], (name, i) => [
        text(132, 36 + i * 80, name, 13, { weight: 600, before: { y: 6 - i * 4 } }),
        glass(128, 58 + i * 80, 224, 36, 12, { before: { y: 24 - i * 9 } }),
        bar(142, 73 + i * 80, [92, 138, 74][i], { before: { y: 24 - i * 9 } }),
      ]),
    ],
  },
  restorff: {
    tone: "mint",
    orbs: 4,
    items: [
      ...each([["Solo", "4"], ["Studio", "12"], ["Team", "28"]], ([name, price], i) => {
        const x = 56 + i * 126;
        return group(
          [
            glass(x, 62, 114, 176, 22),
            ...(i === 1 ? [button(x, 62, 114, 176, "", { r: 22, color: ACT })] : []),
            fill(x, 62, 114, 176, 22, ["#dda344", "#dd7048", "#8371c0"][i], BEFORE),
            text(x + 14, 78, name, 13, { weight: 600, ...(i === 1 ? { color: "#fff" } : {}) }),
            text(x + 14, 96, price, 34, { weight: 600, ...(i === 1 ? { color: "#fff" } : {}) }),
            bar(x + 14, 150, 66, i === 1 ? { color: "#fff", o: 0.7 } : {}),
            bar(x + 14, 165, 48, i === 1 ? { color: "#fff", o: 0.6 } : { o: 0.3 }),
            fill(x + 12, 198, 90, 28, 10, i === 1 ? "#fff" : "rgb(255 255 255 / 45%)"),
            text(x + 12, 205, "Choose", 12, { weight: 600, w: 90, center: true, ...(i === 1 ? { color: "#7c3513" } : {}) }),
          ],
          i === 1 ? { y: -8, w: 480, h: 300, before: { y: 8, s: 0.9 } } as Extra : {},
        );
      }),
    ],
  },
  contrast: {
    tone: "sea",
    orbs: 5,
    items: [
      picture(70, 34, 340, 232, 28),
      glass(92, 128, 296, 118, 22),
      group([text(114, 146, "Harbour walk", 21, { weight: 650, color: "#fff" }), text(114, 178, "Two hours, easy, dogs welcome", 14, { color: "#fff" })], { o: 0.72, on: "before" }),
      group([text(114, 146, "Harbour walk", 21, { weight: 650 }), text(114, 178, "Two hours, easy, dogs welcome", 14)], AFTER),
      text(114, 212, "1.6 to 1", 13, { weight: 700, color: "#fff", ...BEFORE }),
      text(114, 212, "9 to 1", 13, { weight: 700, ...AFTER }),
      tick(162, 212, AFTER),
    ],
  },
  region: {
    tone: "moss",
    orbs: 0,
    items: [
      glass(60, 46, 172, 208, 24, { on: "after", before: { s: 0.94 } }),
      glass(248, 46, 172, 208, 24, { on: "after", before: { s: 0.94 } }),
      ...each(["Delivery", "Payment"], (name, side) => [
        text(80 + side * 188, 64, name, 16, { weight: 600 }),
        ...each([0, 1, 2], (i) => [fill(80 + side * 188, 104 + i * 44, 26, 26, 9, side ? "var(--o2)" : "var(--o1)"), bar(118 + side * 188, 108 + i * 44, [80, 64, 92][(i + side) % 3], { o: 0.65 }), bar(118 + side * 188, 122 + i * 44, 46, { o: 0.3 })]),
      ]),
    ],
  },
  similarity: {
    tone: "rose",
    orbs: 1,
    items: [
      glass(80, 40, 320, 220, 28),
      text(106, 64, "Yoga for beginners", 19, { weight: 600 }),
      text(106, 98, "Tuesdays with Mira", 14, { color: ACT, weight: 600, ...BEFORE }),
      text(106, 98, "Tuesdays with Mira", 14, { o: 0.75, ...AFTER }),
      ...each(["Beginner", "60 min"], (name, i) => [button(106 + i * 98, 132, 88, 32, name, { size: 12, r: 10, ...BEFORE }), text(106 + i * 88, 138, name, 14, { o: 0.75, ...AFTER })]),
      button(106, 200, 120, 40, "Book", { size: 14, r: 13 }),
      button(236, 200, 120, 40, "Share", { size: 14, r: 13, ...AFTER }),
      text(246, 210, "Share", 14, { ...BEFORE }),
    ],
  },
  connected: {
    tone: "plum",
    orbs: 3,
    items: [
      glass(96, 28, 288, 244, 28),
      line("M136 74 V224", { width: 4, color: ACT, ...AFTER }),
      ...each(["Order placed", "Packed", "On its way"], (name, i) => [fill(125, 55 + i * 75, 22, 22, 11, i < 2 ? ACT : "#fff"), text(166, 50 + i * 75, name, 16, { weight: 600 }), bar(166, 76 + i * 75, [96, 70, 118][i], { o: 0.32 })]),
      fill(132, 212, 8, 8, 4, ACT, AFTER),
    ],
  },
  pragnanz: {
    tone: "sand",
    orbs: 5,
    items: [
      glass(150, 46, 180, 180, 44),
      group([line("M190 110 L240 72 L290 110 V196 H190 Z M205 196 V150 H232 V196 M248 150 H276 V172 H248 Z M200 104 H280 M214 92 H266 M262 88 V74 H274 V98", { width: 4 })], BEFORE),
      group([line("M194 122 L240 82 L286 122 V190 H194 Z", { width: 11, color: ACT })], { on: "after" }),
      text(150, 240, "Seen in a glance", 14, { w: 180, center: true, weight: 600, ...AFTER }),
      text(150, 240, "Has to be studied", 14, { w: 180, center: true, weight: 600, ...BEFORE }),
    ],
  },
  aesthetic: {
    tone: "rose",
    orbs: 0,
    items: [
      glass(110, 26, 260, 248, 30, AFTER),
      fill(110, 26, 260, 248, 0, "#e9e4e2", BEFORE),
      picture(128, 44, 224, 100, 20, AFTER),
      fill(120, 36, 240, 90, 0, "#b9adab", BEFORE),
      text(132, 160, "Evening pottery", 19, { weight: 600, ...AFTER }),
      text(120, 132, "EVENING POTTERY", 17, { weight: 700, ...BEFORE }),
      text(132, 188, "Six places left", 14, { o: 0.75, ...AFTER }),
      text(120, 156, "SIX PLACES LEFT", 13, { ...BEFORE }),
      button(132, 218, 216, 38, "Book a place", { size: 14, r: 13, ...AFTER }),
      group([fill(120, 218, 100, 30, 0, "#8b7f7d"), text(120, 225, "BOOK A PLACE", 12, { w: 100, center: true, color: "#fff", weight: 700 })], BEFORE),
    ],
  },
  remove: {
    tone: "sand",
    orbs: 4,
    items: [
      glass(106, 34, 268, 232, 28),
      picture(122, 50, 236, 98, 18),
      text(126, 164, "Slow Sundays", 20, { weight: 650 }),
      text(126, 192, "Bread, butter and a long table", 14, { o: 0.78 }),
      text(126, 224, "See dates", 14, { weight: 700, color: ACT }),
      group([fill(296, 40, 74, 26, 13, RED), text(296, 46, "NEW!", 12, { weight: 800, color: "#fff", w: 74, center: true })], { on: "before" }),
      line("M126 214 H354", { width: 2, ...BEFORE }),
      ...each(count(5), (i) => fill(270 + i * 17, 228, 11, 11, 6, "var(--o1)", BEFORE)),
      line("M132 60 H348 V138 H132 Z", { width: 2, color: "#fff", ...BEFORE }),
    ],
  },
  squint: {
    tone: "slate",
    orbs: 2,
    items: [
      glass(84, 28, 312, 244, 28),
      group([...each([0, 1, 2], (i) => [text(110, 50 + i * 38, ["Summer sale", "New arrivals", "Your account"][i], 20, { weight: 650 }), button(292, 48 + i * 38, 80, 28, ["Shop", "Look", "Open"][i], { size: 12, r: 10 })]), ...each([0, 1, 2], (i) => picture(110 + i * 90, 176, 80, 72, 14))], { on: "before" }),
      group([text(110, 52, "Summer sale", 34, { weight: 700 }), bar(112, 104, 190), bar(112, 120, 140, { o: 0.3 }), button(110, 146, 140, 44, "Shop", { size: 16, r: 14 }), ...each([0, 1, 2], (i) => picture(110 + i * 62, 212, 50, 40, 11, { o: 0.6 }))], { on: "after" }),
    ],
  },
  "line-length": {
    tone: "moss",
    orbs: 5,
    items: [
      glass(30, 40, 420, 220, 26, BEFORE),
      glass(116, 28, 248, 244, 26, AFTER),
      text(52, 58, "The morning market", 17, { weight: 600, ...BEFORE }),
      text(138, 48, "The morning market", 19, { weight: 600, ...AFTER }),
      ...each(count(7), (i) => bar(52, 96 + i * 20, [376, 368, 374, 362, 376, 370, 210][i], { h: 6, ...BEFORE })),
      ...each(count(9), (i) => bar(138, 86 + i * 19, [200, 190, 204, 184, 198, 192, 204, 186, 96][i], { h: 6, on: "after" })),
    ],
  },
  tabular: {
    tone: "mint",
    orbs: 0,
    items: [
      glass(96, 30, 288, 240, 28),
      text(122, 50, "This month", 15, { weight: 600, o: 0.75 }),
      ...each(["1,117.10", "48.00", "908.25", "61.71"], (amount, i) => [
        bar(122, 96 + i * 38, [70, 92, 60, 84][i], { o: 0.5 }),
        ...each(amount.split(""), (char, at) => {
          const fromEnd = amount.length - at;
          const wide = (value: string): number => (value === "1" ? 8 : value === "," || value === "." ? 6 : 14);
          const loose = amount.slice(at).split("").reduce((sum, value) => sum + wide(value), 0);
          const even = amount.slice(at).split("").reduce((sum, value) => sum + (value === "," || value === "." ? 6 : 13), 0);
          return text(358 - even, 86 + i * 38, char, 21, { weight: 600, w: char === "," || char === "." ? 6 : 13, center: true, before: { x: even - loose - [9, 0, 4, 12][i] - (fromEnd > 3 ? 1 : 0) } });
        }),
      ]),
    ],
  },
  balance: {
    tone: "iris",
    orbs: 1,
    items: [
      glass(80, 46, 320, 208, 28),
      text(106, 74, "Learn to throw a bowl in one", 21, { weight: 650, ...BEFORE }),
      text(106, 102, "evening", 21, { weight: 650, ...BEFORE }),
      text(106, 74, "Learn to throw", 21, { weight: 650, on: "after" }),
      text(106, 102, "a bowl in one evening", 21, { weight: 650, on: "after", before: { x: 10 } }),
      bar(108, 148, 236),
      bar(108, 164, 196, { o: 0.32 }),
      button(106, 194, 124, 38, "See dates", { size: 14, r: 13 }),
    ],
  },
  "color-alone": {
    tone: "slate",
    orbs: 4,
    items: [
      glass(84, 40, 312, 220, 28),
      ...each([["Website", "#4c9a6a", "Working"], ["Payments", "#d1a02f", "Slow"], ["Email", RED, "Down"]] as const, ([name, color, state], i) => [
        glass(104, 60 + i * 62, 272, 52, 16),
        text(124, 76 + i * 62, name, 16, { weight: 550 }),
        fill(342, 79 + i * 62, 14, 14, 7, color, BEFORE),
        group([fill(284, 73 + i * 62, 80, 26, 13, color), text(284, 79 + i * 62, state, 12, { weight: 700, color: "#fff", w: 80, center: true })], { on: "after", before: { x: 10 } }),
      ]),
    ],
  },
  "icon-label": {
    tone: "sea",
    orbs: 4,
    items: [
      glass(50, 92, 380, 116, 30),
      ...each(["Library", "Moments", "Archive", "Mixes"], (name, i) => {
        const x = 98 + i * 95;
        return group(
          [
            line([`M${x - 14} 124 V152 M${x - 4} 124 V152 M${x + 5} 126 L${x + 14} 152`, `M${x} 122 L${x + 16} 138 L${x} 154 L${x - 16} 138 Z`, `M${x - 15} 126 H${x + 15} V134 H${x - 15} Z M${x - 12} 134 V153 H${x + 12} V134 M${x - 5} 142 H${x + 5}`, `M${x - 14} 130 H${x - 2} L${x + 14} 148 M${x - 14} 148 H${x - 2} L${x + 14} 130`][i], { width: 3, before: { y: 10 } }),
            text(x - 45, 168, name, 14, { weight: 600, w: 90, center: true, on: "after", before: { y: -6 } }),
          ],
        );
      }),
    ],
  },
  radius: {
    tone: "plum",
    orbs: 0,
    items: [
      glass(90, 40, 300, 220, 40),
      picture(104, 54, 272, 130, 26, AFTER),
      picture(104, 54, 272, 130, 4, BEFORE),
      text(112, 202, "Night garden", 17, { weight: 600 }),
      bar(112, 230, 90, { o: 0.35 }),
      button(286, 200, 90, 46, "Open", { size: 14, r: 26, ...AFTER }),
      button(286, 200, 90, 46, "Open", { size: 14, r: 4, ...BEFORE }),
    ],
  },
  accent: {
    tone: "mint",
    orbs: 1,
    items: [
      glass(86, 30, 308, 240, 28),
      text(112, 52, "Your basket", 19, { weight: 600 }),
      text(112, 52, "Your basket", 19, { weight: 600, color: ACT, ...BEFORE }),
      ...each([0, 1], (i) => [picture(112, 88 + i * 54, 44, 44, 12), bar(170, 96 + i * 54, 110, { o: 0.65 }), bar(170, 114 + i * 54, 64, { o: 0.3 }), glass(330, 96 + i * 54, 40, 28, 9), fill(330, 96 + i * 54, 40, 28, 9, ACT, BEFORE), fill(170, 114 + i * 54, 64, 7, 4, ACT, BEFORE)]),
      button(112, 208, 258, 44, "Pay 46", { size: 15, r: 14 }),
    ],
  },
  staging: {
    tone: "rose",
    orbs: 2,
    items: [
      ...each([0, 1, 2, 3], (i) => clear(48 + i * 99, 86, 86, 128, 20, { o: 0.35 })),
      ...each([0, 1, 2, 3], (i) =>
        group([glass(48 + i * 99, 86, 86, 128, 20), picture(57 + i * 99, 95, 68, 62, 13), bar(57 + i * 99, 168, 52, { o: 0.7 }), bar(57 + i * 99, 184, 34, { o: 0.35 })], {
          before: { y: 26 - (i - 1.5) ** 2 * 13, r: (i - 1.5) * 4, blur: 1.4 },
          move: { from: { y: 90, o: 0 }, before: [200, 420], after: [200 + i * 240, 620] },
        }),
      ),
    ],
  },
  landing: {
    tone: "sand",
    orbs: 5,
    items: [
      line("M40 222 H440", { width: 1.5, o: 0.3 }),
      ...each([0, 1, 2, 3, 4, 5], (i) => clear(40 + [0, 112, 181, 222, 245, 257][i], 106, 158, 88, 22, { o: 0.2 + i * 0.08, before: { x: i * 43.6 - [0, 112, 181, 222, 245, 257][i] } })),
      group([glass(302, 106, 158, 88, 22), picture(313, 118, 60, 64, 13), bar(384, 134, 62, { o: 0.75 }), bar(384, 152, 44, { o: 0.35 })], { move: { from: { x: -262 }, before: [250, 800], after: [250, 900] } }),
    ],
  },
  duration: {
    tone: "iris",
    orbs: 0,
    items: [
      glass(60, 30, 360, 186, 26),
      ...each([0, 1, 2, 3], (i) => bar(84, 58 + i * 34, [120, 96, 134, 80][i], { o: 0.4 })),
      group([glass(250, 42, 158, 162, 20), picture(264, 56, 130, 64, 12), bar(264, 136, 96, { o: 0.7 }), bar(264, 152, 66, { o: 0.35 })], { move: { from: { x: 120, o: 0 }, before: [250, 1500], after: [250, 300] } }),
      fill(60, 242, 360, 10, 5, "rgb(255 255 255 / 45%)"),
      fill(60, 242, 72, 10, 5, ACT, AFTER),
      fill(60, 242, 360, 10, 5, ACT, BEFORE),
      text(60, 260, "300 ms", 14, { weight: 600, ...AFTER }),
      text(60, 260, "1500 ms", 14, { weight: 600, ...BEFORE }),
    ],
  },
  leaving: {
    tone: "plum",
    orbs: 4,
    items: [
      ...each(["Opens", "Closes"], (name, i) => [
        glass(50, 44 + i * 112, 380, 98, 24),
        text(74, 62 + i * 112, name, 17, { weight: 600 }),
        fill(74, 104 + i * 112, 332, 12, 6, "rgb(255 255 255 / 40%)"),
      ]),
      fill(74, 104, 249, 12, 6, ACT),
      text(340, 64, "300 ms", 15, { weight: 600, w: 66, center: true }),
      fill(74, 216, 166, 12, 6, ACT, AFTER),
      fill(74, 216, 332, 12, 6, ACT, BEFORE),
      text(340, 176, "200 ms", 15, { weight: 600, w: 66, center: true, ...AFTER }),
      text(340, 176, "400 ms", 15, { weight: 600, w: 66, center: true, ...BEFORE }),
    ],
  },
  anticipation: {
    tone: "sea",
    orbs: 3,
    items: [
      glass(80, 44, 320, 212, 28),
      text(106, 68, "Ready to send?", 19, { weight: 600 }),
      bar(108, 104, 200),
      bar(108, 120, 150, { o: 0.3 }),
      fill(122, 214, 236, 16, 8, "color-mix(in srgb, var(--ink) 40%, transparent)", { on: "after", before: { y: -10, s: 0.9 } }),
      button(108, 162, 264, 50, "Send", { size: 16, r: 16, before: { y: 12 } }),
      line("M240 156 V142 M233 149 L240 142 L247 149", { width: 2.5, color: ACT, on: "after", before: { y: 8 } }),
      pointer(300, 188, { before: { x: 6, y: 12 } }),
    ],
  },
  follow: {
    tone: "mint",
    orbs: 5,
    items: [
      glass(120, 40, 240, 220, 30, { move: { from: { y: 150, o: 0 }, before: [250, 520], after: [250, 620] } }),
      picture(136, 56, 208, 108, 20, { move: { from: { y: 170, o: 0 }, before: [250, 520], after: [310, 680] } }),
      bar(140, 184, 132, { h: 10, o: 0.75, before: { x: 0 }, move: { from: { y: 180, o: 0 }, before: [250, 520], after: [380, 700] } }),
      bar(140, 206, 88, { o: 0.35, move: { from: { y: 190, o: 0 }, before: [250, 520], after: [440, 720] } }),
      button(270, 216, 74, 30, "Open", { size: 12, r: 11, move: { from: { y: 200, o: 0 }, before: [250, 520], after: [500, 740] } }),
      ...each(["Panel", "Picture", "Words"], (name, i) => text(382, [82, 112, 186][i], name, 13, { weight: 600, o: 0.8, ...AFTER })),
      text(382, 134, "All at once", 13, { weight: 600, o: 0.8, ...BEFORE }),
    ],
  },
  transform: {
    tone: "slate",
    orbs: 1,
    items: [
      glass(48, 48, 184, 172, 24),
      glass(248, 48, 184, 172, 24),
      text(48, 232, "Position", 14, { weight: 600, w: 184, center: true }),
      text(248, 232, "Width", 14, { weight: 600, w: 184, center: true }),
      ...each([0, 1, 2], (i) => clear(68 + i * 22, 104, 76, 58, 14, { o: 0.25 + i * 0.12 })),
      fill(136, 104, 76, 58, 14, ACT, { before: { x: -68 } }),
      ...each([0, 1, 2, 3], (i) => clear(268, 104, 58 + i * 22, 58, 14, { o: 0.45 - i * 0.05 })),
      fill(268, 104, 144, 58, 14, "var(--o1)", { o: 0.7, before: { s: 0.55, x: -32 } }),
      tick(128, 70),
      line("M333 70 L345 82 M345 70 L333 82", { width: 3, color: RED }),
    ],
  },
  source: {
    tone: "moss",
    orbs: 4,
    items: [
      glass(60, 28, 360, 52, 18),
      bar(80, 51, 90, { o: 0.6 }),
      button(354, 36, 54, 36, "Share", { size: 12, r: 11 }),
      group([glass(236, 90, 172, 142, 20), ...each(["Copy link", "Email", "Print"], (name, i) => text(256, 106 + i * 42, name, 15, { weight: 550 }))], { before: { x: -176, y: 48 }, move: { from: { x: 60, y: -76, s: 0.3, o: 0 }, before: [250, 420], after: [250, 420] } }),
      line("M232 176 C290 160 340 120 374 84", { dash: "1 7", ...BEFORE }),
      pointer(394, 62),
    ],
  },
  frequency: {
    tone: "sand",
    orbs: 0,
    items: [
      ...each([["Once", "Finished setup"], ["Daily", "Open a panel"], ["Every minute", "Switch a tab"]], ([often, what], i) => [
        glass(44, 36 + i * 80, 392, 68, 20),
        text(66, 50 + i * 80, often, 16, { weight: 600 }),
        text(66, 73 + i * 80, what, 13, { o: 0.72 }),
        fill(240, 65 + i * 80, 172, 10, 5, "rgb(255 255 255 / 45%)"),
        fill(240, 65 + i * 80, [172, 74, 14][i], 10, 5, ACT, AFTER),
        fill(240, 65 + i * 80, 172, 10, 5, ACT, BEFORE),
      ]),
    ],
  },
  reduced: {
    tone: "iris",
    orbs: 2,
    items: [
      ...each([0, 1, 2], (i) => clear(56 + i * 54, 44 + i * 8, 236, 196, 26, { o: 0.45, ...BEFORE })),
      group([glass(122, 52, 236, 196, 26), picture(138, 68, 204, 96, 16), bar(142, 184, 130, { o: 0.7 }), bar(142, 202, 86, { o: 0.35 })], { before: { x: 44, y: 10, r: 7 }, move: { from: { o: 0 }, before: [250, 200], after: [250, 500] } }),
      line("M74 268 C130 220 330 220 404 262", { dash: "1 7", ...BEFORE }),
      text(122, 262, "Fades in place", 14, { weight: 600, w: 236, center: true, ...AFTER }),
    ],
  },
  shift: {
    tone: "slate",
    orbs: 5,
    items: [
      glass(110, 14, 260, 272, 28),
      picture(126, 30, 228, 104, 18, AFTER),
      group([text(130, 152, "Weekend bread", 18, { weight: 600 }), bar(130, 182, 180), bar(130, 198, 130, { o: 0.3 }), button(130, 224, 110, 38, "Reserve", { size: 13, r: 12 })], { before: { y: -112 } }),
      line("M330 60 V160 M320 150 L330 160 L340 150", { width: 3, color: RED, ...BEFORE }),
      picture(126, 158, 228, 112, 18, { o: 0.45, ...BEFORE }),
      pointer(212, 240, { before: { y: -112 } }),
    ],
  },
  pareto: {
    tone: "rose",
    orbs: 3,
    items: [
      glass(56, 30, 368, 240, 26),
      text(80, 50, "What people use", 16, { weight: 600 }),
      ...each([0, 1, 2, 3, 4, 5, 6, 7], (i) => {
        const h = [142, 112, 34, 26, 20, 16, 12, 10][i];
        return [fill(82 + i * 41, 244 - h, 30, h, 9, i < 2 ? ACT : "rgb(255 255 255 / 62%)", AFTER), fill(82 + i * 41, 178, 30, 66, 9, "rgb(255 255 255 / 62%)", BEFORE)];
      }),
      text(172, 96, "Polish these first", 14, { weight: 600, color: ACT, ...AFTER }),
      text(80, 140, "Everything gets the same care", 14, { o: 0.75, ...BEFORE }),
    ],
  },
  tesler: {
    tone: "plum",
    orbs: 1,
    items: [
      glass(88, 34, 304, 232, 28),
      text(114, 56, "Address", 18, { weight: 600 }),
      group([...each(["Street", "Number", "City", "Region", "Code", "Country"], (name, i) => [glass(112 + (i % 2) * 132, 92 + Math.floor(i / 2) * 54, 124, 42, 12), text(124 + (i % 2) * 132, 104 + Math.floor(i / 2) * 54, name, 13, { o: 0.65 })])], BEFORE),
      group([glass(112, 92, 256, 46, 14), text(128, 106, "12 Harbour", 15, { weight: 550 }), glass(112, 148, 256, 96, 18), fill(119, 155, 242, 39, 12, "rgb(255 255 255 / 50%)"), text(130, 165, "12 Harbour Street, Bristol", 14, { weight: 600 }), text(130, 210, "12 Harbour Lane, Leith", 14, { o: 0.75 })], { on: "after", before: { y: 10 } }),
      pointer(318, 172, AFTER),
    ],
  },
  goodhart: {
    tone: "sand",
    orbs: 2,
    items: [
      ...each([["Tickets closed", "142"], ["Came back", "6"]], ([name, value], i) => [
        glass(56 + i * 190, 44, 178, 212, 26),
        text(76 + i * 190, 64, name, 14, { weight: 600, o: 0.8 }),
        text(76 + i * 190, 84, value, 38, { weight: 650, ...(i ? AFTER : {}) }),
      ]),
      text(266, 84, "71", 38, { weight: 650, color: RED, ...BEFORE }),
      line("M78 222 L112 204 L146 208 L176 176 L212 158", { width: 5, color: ACT }),
      line("M268 176 L302 190 L336 198 L368 212 L402 218", { width: 5, color: ACT, ...AFTER }),
      line("M268 218 L302 210 L336 190 L368 168 L402 150", { width: 5, color: RED, ...BEFORE }),
    ],
  },
  kano: {
    tone: "sea",
    orbs: 4,
    items: [
      glass(110, 24, 260, 252, 28),
      picture(126, 40, 228, 92, 18),
      group([text(126, 148, "Sparkle mode is here!", 17, { weight: 650 }), text(126, 182, "Couldn't sign in", 15, { color: RED, weight: 700 }), text(126, 206, "Couldn't save your work", 15, { color: RED, weight: 700 }), bar(126, 240, 120, { o: 0.3 })], BEFORE),
      group([...each(["Signs in every time", "Never loses work", "Opens fast"], (name, i) => [tick(130, 152 + i * 32), text(154, 150 + i * 32, name, 15, { weight: 550 })]), text(126, 243, "Then the sparkle", 13, { weight: 600, color: ACT })], { on: "after", before: { y: 8 } }),
    ],
  },
  gall: {
    tone: "moss",
    orbs: 5,
    items: [
      glass(40, 184, 88, 76, 18, { on: "after", before: { s: 0.8 } }),
      glass(144, 128, 122, 132, 22, { on: "after", before: { s: 0.8 } }),
      glass(282, 44, 158, 216, 26),
      ...each([0], () => [bar(54, 206, 58, { o: 0.65, ...AFTER }), tick(76, 226, AFTER)]),
      ...each([0, 1], (i) => bar(160, 150 + i * 20, [84, 60][i], { o: 0.6, ...AFTER })),
      picture(160, 192, 90, 52, 12, AFTER),
      picture(298, 60, 126, 70, 14),
      ...each([0, 1, 2, 3], (i) => bar(298, 148 + i * 20, [112, 84, 120, 70][i], { o: 0.5 })),
      button(298, 228, 60, 22, "", { r: 8 }),
      line("M338 48 L352 104 L320 148 L372 194 L346 256", { width: 3, color: RED, ...BEFORE }),
      text(76, 66, "Built in one go", 15, { weight: 600, o: 0.75, ...BEFORE }),
    ],
  },
  five: {
    tone: "iris",
    orbs: 4,
    items: [
      glass(56, 34, 368, 232, 28),
      ...each(count(5), (i) => [fill(84 + i * 64, 60, 44, 44, 22, i % 2 ? "var(--o2)" : "var(--o1)"), fill(99 + i * 64, 69, 14, 14, 7, "#fff", { o: 0.85 }), fill(93 + i * 64, 86, 26, 12, 6, "#fff", { o: 0.85 })]),
      group([fill(84, 132, 312, 12, 6, "rgb(255 255 255 / 45%)"), fill(84, 132, 265, 12, 6, ACT), text(84, 154, "Most problems found", 16, { weight: 600 }), text(84, 180, "Fix them, then test with five more", 14, { o: 0.75 }), ...each(count(5), (i) => clear(84 + i * 30, 212, 22, 22, 11))], AFTER),
      group([...each(count(20), (i) => fill(84 + (i % 10) * 32, 126 + Math.floor(i / 10) * 32, 24, 24, 12, "rgb(255 255 255 / 60%)")), text(84, 204, "25 people, the same problems", 16, { weight: 600 })], BEFORE),
    ],
  },
  watch: {
    tone: "sea",
    orbs: 1,
    items: [
      group([glass(70, 70, 260, 72, 24), text(94, 95, "“Yes, I'd use that daily”", 17, { weight: 600 }), glass(150, 164, 260, 62, 24), text(174, 184, "“Looks great!”", 16, { weight: 550 })], BEFORE),
      group(
        [
          glass(84, 34, 312, 232, 28),
          picture(104, 54, 124, 82, 16),
          bar(246, 64, 110, { o: 0.6 }),
          bar(246, 82, 76, { o: 0.3 }),
          button(104, 206, 120, 38, "Continue", { size: 13, r: 12 }),
          line("M296 216 C340 150 250 130 180 104 C130 90 300 60 340 120 C360 160 260 200 212 230", { dash: "1 7", width: 2.4 }),
          fill(168, 92, 26, 26, 13, "color-mix(in srgb, var(--o1) 60%, transparent)"),
          text(250, 220, "Found it in 14 s", 13, { weight: 600 }),
        ],
        AFTER,
      ),
      pointer(208, 230, AFTER),
    ],
  },
  loss: {
    tone: "rose",
    orbs: 5,
    items: [
      glass(84, 36, 312, 228, 28),
      text(110, 58, "Change your plan", 19, { weight: 600 }),
      group([text(110, 96, "Upgrade now for more features", 14, { o: 0.75 }), bar(110, 130, 220), bar(110, 146, 170, { o: 0.3 }), button(110, 204, 260, 42, "Upgrade", { size: 15, r: 14 })], BEFORE),
      group([...each(["Keep all 48 projects", "Keep your prices", "Go back any time"], (name, i) => [tick(114, 98 + i * 32), text(138, 96 + i * 32, name, 15, { weight: 550 })]), button(110, 204, 260, 42, "Try it for 30 days", { size: 15, r: 14 })], { on: "after", before: { y: 8 } }),
    ],
  },
  anchor: {
    tone: "slate",
    orbs: 0,
    items: [
      ...each([["Studio", "48"], ["Team", "29"], ["Solo", "12"]], ([name, price], i) => {
        const x = 50 + i * 132;
        const jump = [264, 0, -264][i];
        return group([glass(x, 64, 116, 172, 24), text(x + 18, 82, name, 14, { weight: 600, o: 0.8 }), text(x + 18, 104, price, 40, { weight: 650 }), bar(x + 18, 164, 72), bar(x + 18, 180, 52, { o: 0.3 })], { before: { x: jump } });
      }),
      text(50, 250, "Seen first, so 29 feels fair", 14, { weight: 600, ...AFTER }),
      text(50, 250, "12 first, so 29 feels like a lot", 14, { weight: 600, ...BEFORE }),
    ],
  },
  "extra-costs": {
    tone: "mint",
    orbs: 2,
    items: [
      glass(100, 26, 280, 248, 28),
      text(126, 46, "Your order", 18, { weight: 600 }),
      ...each([["Lamp", "40"], ["Shipping", "6"], ["Tax", "8"]], ([name, price], i) => [
        text(126, 86 + i * 30, name, 15, i ? { ...AFTER } : {}),
        text(318, 86 + i * 30, price, 15, { weight: 600, w: 36, center: true, ...(i ? AFTER : {}) }),
      ]),
      line("M126 184 H354", { width: 1.5, o: 0.35 }),
      text(126, 196, "Total", 17, { weight: 650 }),
      text(306, 196, "54", 19, { weight: 700, w: 60, center: true, ...AFTER }),
      text(306, 196, "54", 19, { weight: 700, color: RED, w: 60, center: true, ...BEFORE }),
      text(126, 118, "14 more at the last step", 15, { weight: 600, color: RED, ...BEFORE }),
      button(126, 230, 228, 32, "Pay 54", { size: 14, r: 12 }),
    ],
  },
};
