/**
 * Insights (fork, L-610): one bold picture per card, as SVG text on a 480 x 300
 * page. The phone uses the same file, so only shapes react-native-svg knows.
 */
const round = (value: number): number => Math.round(value * 10) / 10;
const fade = (opacity: number): string => (opacity === 1 ? "" : ` opacity="${round(opacity * 10) / 10}"`);
const disc = (x: number, y: number, r: number, fill: string, opacity = 1): string =>
  `<circle cx="${round(x)}" cy="${round(y)}" r="${round(r)}" fill="${fill}"${fade(opacity)}/>`;
const ring = (x: number, y: number, r: number, color: string, width: number, dash = ""): string =>
  `<circle cx="${round(x)}" cy="${round(y)}" r="${round(r)}" fill="none" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}" stroke-linecap="round"` : ""}/>`;
const box = (x: number, y: number, w: number, h: number, rx: number, fill: string, opacity = 1, turn = 0): string =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="${rx}" fill="${fill}"${fade(opacity)}${turn ? ` transform="rotate(${turn} ${round(x + w / 2)} ${round(y + h / 2)})"` : ""}/>`;
const shape = (d: string, fill: string, opacity = 1): string => `<path d="${d}" fill="${fill}"${fade(opacity)}/>`;
const line = (d: string, color: string, width: number, dash = "", opacity = 1): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ""}${fade(opacity)}/>`;
const times = (count: number, draw: (index: number) => string): string =>
  Array.from({ length: count }, (_, index) => draw(index)).join("");
const page = (background: string, ...parts: string[]): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 300"><rect width="480" height="300" fill="${background}"/>${parts.join("")}</svg>`;

/** A pie slice from `from` to `to`, in turns clockwise from the top. */
function slice(x: number, y: number, r: number, from: number, to: number, fill: string): string {
  const at = (turn: number): string =>
    `${round(x + r * Math.sin(turn * 2 * Math.PI))} ${round(y - r * Math.cos(turn * 2 * Math.PI))}`;
  return shape(`M${x} ${y} L${at(from)} A${r} ${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${at(to)} Z`, fill);
}

/** A wave across the page whose height is `size(progress)`. */
function wave(y: number, turns: number, size: (progress: number) => number): string {
  const points = Array.from({ length: 97 }, (_, index) => {
    const progress = index / 96;
    return `${round(progress * 520 - 20)} ${round(y + Math.sin(progress * turns * 2 * Math.PI) * size(progress))}`;
  });
  return `M${points.join(" L")}`;
}

const ART: Record<string, () => string> = {
  fitts: () =>
    page("#1f4e5f", line("M86 236 L240 164", "#cfe3e2", 3, "1 11"), disc(352, 112, 150, "#f4b860"), disc(86, 236, 12, "#fff6e6")),
  hick: () =>
    page(
      "#f2c14e",
      line("M70 150 L530 -90", "#3a2e5c", 42),
      line("M70 150 L560 150", "#3a2e5c", 42),
      line("M70 150 L530 390", "#3a2e5c", 42),
      disc(70, 150, 36, "#d9573f"),
    ),
  jakob: () =>
    page(
      "#e8d3b4",
      times(4, (i) => shape(`M${34 + i * 108} 300 V150 a44 44 0 0 1 88 0 V300 Z`, i === 3 ? "#c8553d" : "#4d6a6d")),
      times(4, (i) => disc(104 + i * 108, 214, 6, "#e8d3b4")),
    ),
  response: () =>
    page(
      "#3a2e5c",
      box(224, 14, 32, 40, 8, "#f0b7a4"),
      disc(240, 170, 122, "#f0b7a4"),
      disc(240, 170, 100, "#fff1e4"),
      slice(240, 170, 100, 0, 0.1, "#d9573f"),
      disc(240, 170, 10, "#3a2e5c"),
    ),
  miller: () =>
    page(
      "#cfdccb",
      times(9, (i) => box(48 + i * 36 + Math.floor(i / 3) * 40, 84, 24, 132, 12, ["#2f5d50", "#d98b3a", "#a6423b"][Math.floor(i / 3)])),
    ),
  disclosure: () =>
    page(
      "#9cc3cf",
      `<rect y="118" width="480" height="182" fill="#1f4e5f"/>`,
      shape("M240 44 L286 118 H188 Z", "#fff6e6"),
      shape("M150 118 H338 L372 190 L300 276 L214 284 L122 196 Z", "#5e93a3"),
      shape("M150 118 H240 L214 284 L122 196 Z", "#78a9b7"),
    ),
  defaults: () => page("#d8644a", box(70, 76, 340, 148, 74, "#7a2e3a"), disc(336, 150, 60, "#ffe9d2")),
  placeholder: () =>
    page(
      "#efe2c6",
      box(44, 96, 392, 108, 26, "#fffaf0"),
      times(6, (i) => box(74 + i * 58, 138, 42, 24, 12, "#7b5ea7", 1 - i * 0.17)),
      box(44, 52, 112, 22, 11, "#7b5ea7"),
    ),
  recognition: () =>
    page(
      "#27406b",
      shape("M96 108 L144 192 H48 Z", "#8fb3d9"),
      box(338, 108, 84, 84, 14, "#8fb3d9"),
      disc(240, 150, 74, "#f4b860"),
      disc(240, 150, 44, "#27406b"),
    ),
  undo: () =>
    page(
      "#e9b44c",
      line("M128 118 H296 a62 62 0 0 1 0 124 H176", "#33415c", 36),
      shape("M132 44 V192 L44 118 Z", "#33415c"),
      disc(176, 242, 18, "#c8452f"),
    ),
  errors: () =>
    page(
      "#dfe5dc",
      box(56, 44, 300, 56, 18, "#8ba598"),
      box(56, 122, 300, 56, 18, "#c8452f"),
      box(56, 200, 300, 56, 18, "#8ba598"),
      disc(392, 150, 44, "#f2c14e"),
      box(386, 124, 12, 32, 6, "#4a2c1c"),
      disc(392, 170, 7, "#4a2c1c"),
    ),
  empty: () =>
    page(
      "#f3d9c4",
      `<rect y="226" width="480" height="74" fill="#8a4b38"/>`,
      line("M240 228 V128", "#3f6b4f", 12),
      shape("M240 150 C190 150 150 116 146 64 C204 66 240 96 240 150 Z", "#3f6b4f"),
      shape("M240 176 C284 176 318 148 322 104 C272 106 240 132 240 176 Z", "#6f9a63"),
    ),
  banner: () =>
    page(
      "#efe6d5",
      times(5, (i) => line(`M-10 ${38 + i * 56} C130 ${38 + i * 56} 150 ${i < 2 ? 4 + i * 26 : i === 2 ? 60 : 250 + (i - 3) * 30} 240 ${i < 2 ? 4 + i * 26 : i === 2 ? 60 : 250 + (i - 3) * 30} S350 ${38 + i * 56} 490 ${38 + i * 56}`, "#35524a", 12)),
      box(176, 86, 128, 128, 20, "#e2603f"),
    ),
  reading: () =>
    page(
      "#f5ead3",
      times(6, (row) =>
        times(4, (i) => {
          const x = [40, 152, 250, 372][i] + (row % 2 ? 18 : 0);
          const w = [96, 82, 106, 60][i] - (row % 2 ? 12 : 0);
          const seen = [1, 8, 15, 18, 21].includes(row * 4 + i);
          return box(x, 36 + row * 40, w, 24, 12, seen ? "#d2542f" : "#c9bb9d");
        }),
      ),
    ),
  zeigarnik: () =>
    page(
      "#4b2e4f",
      line("M294 52 A112 112 0 1 0 351 137", "#f0b7a4", 44),
      disc(352, 72, 24, "#f2c14e"),
    ),
  goal: () =>
    page(
      "#2f5d50",
      times(6, (i) => disc(44 + i * 24 + i * i * 4.4, 236 - i * 9 - i * i * 2.6, 9 + i * 2.4, "#f3d9c4", 0.4 + i * 0.12)),
      disc(384, 96, 74, "#f4b860"),
      disc(384, 96, 46, "#2f5d50"),
      disc(384, 96, 22, "#f4b860"),
    ),
  serial: () =>
    page(
      "#d9c7e2",
      times(7, (i) => {
        const h = [214, 128, 84, 64, 78, 120, 214][i];
        return box(34 + i * 60, 268 - h, 46, h, 23, i % 6 ? "#a58bbd" : "#54307a");
      }),
    ),
  peak: () =>
    page(
      "#f4b860",
      shape("M-10 300 L90 214 L150 236 L254 66 L330 206 L392 150 L490 150 V300 Z", "#a6423b"),
      disc(254, 66, 22, "#fff6e6"),
      disc(440, 150, 22, "#fff6e6"),
    ),
  target: () =>
    page(
      "#244b5a",
      box(160, 70, 160, 160, 34, "#f0906a"),
      box(206, 116, 68, 68, 14, "#ffd9bd"),
      line("M160 40 H320 M160 30 V50 M320 30 V50", "#ffd9bd", 5),
      shape("M214 300 V204 a40 40 0 0 1 80 0 V300 Z", "#e7b58f"),
      box(232, 180, 44, 34, 17, "#ffe6cf"),
    ),
  dragging: () =>
    page(
      "#dce3ea",
      line("M112 128 C160 40 310 40 362 122", "#3f5f86", 6, "1 16"),
      box(60, 122, 104, 104, 22, "#3f5f86", 0.3),
      box(312, 122, 104, 104, 22, "#3f5f86"),
      shape("M212 174 L252 144 V204 Z", "#d9573f"),
      shape("M264 144 L304 174 L264 204 Z", "#d9573f"),
    ),
  spinner: () =>
    page(
      "#1e3d3a",
      times(12, (i) => `<g transform="rotate(${i * 30} 240 150)">${box(229, 28, 22, 62, 11, "#f2c14e", 0.08 + i * 0.083)}</g>`),
    ),
  skeleton: () =>
    page(
      "#e7ddcf",
      box(60, 34, 360, 300, 30, "#fffaf2"),
      box(88, 62, 304, 94, 18, "#d8644a"),
      disc(140, 109, 28, "#f4b860"),
      box(88, 178, 210, 22, 11, "#c7b9a6"),
      box(88, 214, 304, 22, 11, "#ddd2c2"),
      box(88, 250, 250, 22, 11, "#ddd2c2"),
    ),
  proximity: () =>
    page(
      "#f0b7a4",
      ...[
        [104, 176],
        [226, 92],
        [366, 190],
      ].map(([x, y]) => times(4, (i) => disc(x + (i % 2 ? 30 : -30), y + (i > 1 ? 30 : -30), 26, "#7a2e3a"))),
    ),
  restorff: () =>
    page(
      "#27406b",
      times(15, (i) =>
        i === 8
          ? `<ellipse cx="324" cy="150" rx="40" ry="48" fill="#ff9466"/>`
          : `<ellipse cx="${72 + (i % 5) * 84}" cy="${64 + Math.floor(i / 5) * 86}" rx="29" ry="36" fill="#5674a4"/>`,
      ),
    ),
  contrast: () =>
    page(
      "#f7efe0",
      `<rect width="240" height="300" fill="#1c2b3a"/>`,
      slice(240, 150, 104, 0.5, 1, "#f7efe0"),
      slice(240, 150, 104, 0, 0.5, "#1c2b3a"),
    ),
  region: () =>
    page(
      "#dfe6d2",
      box(206, 40, 236, 220, 48, "#f2c14e"),
      times(4, (i) => disc(76 + i * 92, 104, 28, i > 1 ? "#7b4b1d" : "#6f8a66")),
      times(4, (i) => box(48 + i * 92, 168, 56, 56, 14, i > 1 ? "#7b4b1d" : "#6f8a66")),
    ),
  similarity: () =>
    page(
      "#f4d7b5",
      times(15, (i) => {
        const x = 72 + (i % 5) * 84;
        const y = 64 + Math.floor(i / 5) * 86;
        return i % 2 ? disc(x, y, 31, "#c8452f") : box(x - 28, y - 28, 56, 56, 12, "#2f6a78");
      }),
    ),
  connected: () =>
    page(
      "#34305c",
      ...[
        [70, 70],
        [150, 226],
        [410, 60],
        [270, 238],
      ].map(([x, y]) => disc(x, y, 20, "#6d66a6")),
      line("M112 146 L236 104 L330 168 L416 214", "#f0b48f", 16),
      ...[
        [112, 146],
        [236, 104],
        [330, 168],
        [416, 214],
      ].map(([x, y]) => disc(x, y, 34, "#f0906a")),
    ),
  pragnanz: () =>
    page(
      "#e9c9bd",
      disc(130, 92, 58, "#3d3a5c"),
      disc(350, 92, 58, "#3d3a5c"),
      disc(240, 252, 58, "#3d3a5c"),
      shape("M130 92 H350 L240 252 Z", "#e9c9bd"),
    ),
  aesthetic: () =>
    page(
      "#f1dfe0",
      times(8, (i) =>
        `<g transform="rotate(${i * 45} 240 150)"><ellipse cx="240" cy="78" rx="34" ry="62" fill="${i === 3 ? "#d8c0c6" : i % 2 ? "#b5476b" : "#d76c86"}"/></g>`,
      ),
      disc(240, 150, 36, "#f2c14e"),
    ),
  remove: () =>
    page(
      "#c9d8d6",
      box(110, 216, 190, 52, 14, "#1f4e5f"),
      box(136, 156, 164, 52, 14, "#2f7382"),
      `<rect x="122" y="96" width="164" height="52" rx="14" fill="none" stroke="#2f7382" stroke-width="4" stroke-dasharray="10 9"/>`,
      box(292, 40, 164, 52, 14, "#e2783f", 1, 16),
    ),
  squint: () =>
    page(
      "#efd9b4",
      shape("M30 150 C120 40 360 40 450 150 C360 260 120 260 30 150 Z", "#fff8ea"),
      disc(240, 150, 84, "#2e5a5c", 0.25),
      disc(240, 150, 68, "#2e5a5c", 0.5),
      disc(240, 150, 52, "#2e5a5c"),
      disc(240, 150, 22, "#132c30"),
      shape("M30 150 C120 40 360 40 450 150 C360 84 120 84 30 150 Z", "#c9683f"),
    ),
  "line-length": () =>
    page(
      "#e4dccb",
      times(5, (i) => box(116, 74 + i * 38, [248, 236, 244, 230, 132][i], 18, 9, "#4b4238")),
      line("M100 40 V264 M380 40 V264", "#d2542f", 6),
      line("M118 40 H362", "#d2542f", 6, "1 15"),
    ),
  tabular: () =>
    page(
      "#8c3f35",
      ...[60, 150, 240, 330, 420].map((x, column) =>
        line(`M${x} 16 V284`, "#d98b6a", 6) +
        times(6, (row) => {
          const y = 40 + row * 38 + (row < [2, 4, 1, 3, 2][column] ? 0 : 30);
          return box(x - 33, y - 16, 66, 32, 16, row === 3 ? "#f2c14e" : "#f6dcc0");
        }),
      ),
    ),
  balance: () =>
    page(
      "#c6d3e4",
      shape("M240 178 L296 272 H184 Z", "#2b3f63"),
      box(56, 158, 368, 20, 10, "#2b3f63"),
      box(76, 74, 140, 84, 18, "#d9573f"),
      box(264, 74, 140, 84, 18, "#e9a13b"),
    ),
  "color-alone": () =>
    page(
      "#23423d",
      disc(96, 150, 54, "#e5e0cf"),
      line("M74 152 L90 168 L120 134", "#23423d", 13),
      shape("M240 92 L304 206 H176 Z", "#e5e0cf"),
      line("M240 134 V166", "#23423d", 13),
      disc(240, 186, 7, "#23423d"),
      box(334, 96, 108, 108, 24, "#e5e0cf"),
      line("M366 128 L410 172 M410 128 L366 172", "#23423d", 13),
    ),
  "icon-label": () =>
    page(
      "#f2c14e",
      box(160, 34, 160, 160, 44, "#3a2e5c"),
      shape("M240 66 L294 114 H280 V160 H200 V114 H186 Z", "#f2c14e"),
      box(150, 218, 180, 34, 17, "#3a2e5c"),
    ),
  radius: () =>
    page(
      "#24505b",
      box(70, 54, 700, 700, 150, "#f4b860"),
      box(108, 92, 700, 700, 112, "#e2783f"),
      box(146, 130, 700, 700, 74, "#a6423b"),
      box(184, 168, 700, 700, 36, "#4b2e3f"),
    ),
  accent: () =>
    page(
      "#dcd9d0",
      times(11, (i) => box(36 + (i % 4) * 106, 38 + Math.floor(i / 4) * 80, 90, 62, 18, "#b4b1a6")),
      box(354, 198, 90, 62, 18, "#e04f2f"),
    ),
  staging: () =>
    page(
      "#3f5e4b",
      times(5, (i) => box(46 + i * 80, [58, 58, 58, 136, 214][i], 62, 260, 31, i === 2 ? "#f0906a" : "#f3d9c4", i < 2 ? 0.55 : 1)),
    ),
  landing: () =>
    page(
      "#d9e2d0",
      `<rect y="214" width="480" height="86" fill="#7f9c86"/>`,
      times(7, (i) => disc(70 + (1 - (1 - i / 7) ** 3) * 330, 172, 42, "#c8452f", 0.1 + i * 0.07)),
      disc(400, 172, 42, "#c8452f"),
    ),
  duration: () =>
    page(
      "#33305a",
      times(21, (i) => {
        const inside = i >= 2 && i <= 10;
        const tall = i % 5 === 0;
        return box(34 + i * 20, tall ? 84 : 112, 10, tall ? 132 : 76, 5, inside ? "#f4a261" : "#6f6aa3");
      }),
    ),
  leaving: () =>
    page(
      "#f0ddc0",
      times(9, (i) => disc(52 + i * 32, 98, 12 + i * 3.4, "#2f6a78", 0.12 + i * 0.05)),
      disc(352, 98, 44, "#2f6a78"),
      times(4, (i) => disc(352 - i * 34, 212, 34 - i * 5, "#d9573f", 0.8 - i * 0.2)),
    ),
  anticipation: () =>
    page(
      "#b9d0cd",
      line("M300 22 C400 80 400 220 300 278", "#7a3b2e", 18),
      line("M300 22 L150 150 L300 278", "#fff6e6", 5),
      line("M96 150 H420", "#24424a", 10),
      shape("M410 122 L468 150 L410 178 Z", "#d9573f"),
      shape("M96 150 L64 126 H112 L136 150 L112 174 H64 Z", "#d9573f"),
    ),
  follow: () =>
    page(
      "#f4b860",
      times(9, (i) => disc(76 + i * 34, 232 - Math.sin(i * 0.62) * 34 - i * 7, 7 + i * 1.8, "#8c3f35", 0.3 + i * 0.08)),
      shape("M392 34 L454 104 L392 196 L330 104 Z", "#8c3f35"),
      shape("M392 34 V196 L330 104 Z", "#c25b45"),
    ),
  transform: () =>
    page(
      "#26394f",
      times(5, (i) => box(46 + i * 60, 158 - i * 25, 112, 112, 26, "#7fb0c4", 0.08 + i * 0.09)),
      box(328, 36, 112, 112, 26, "#f2c14e"),
    ),
  source: () =>
    page(
      "#ecd6cf",
      ...[330, 262, 194, 126].map((r, i) => disc(76, 236, r, ["#dfb4a8", "#cf8d80", "#b5605a", "#8a3b42"][i])),
      disc(76, 236, 20, "#fff1e4"),
    ),
  frequency: () => page("#24524c", line(wave(150, 6.5, (t) => 116 * (1 - t) ** 1.7), "#f4c98b", 16)),
  reduced: () =>
    page(
      "#cfd9ea",
      times(5, (i) => line(wave(54 + i * 48, 7, (t) => 24 * Math.max(0, 1 - t * 1.9)), i === 2 ? "#d2542f" : "#3b4f7a", 11)),
    ),
  shift: () =>
    page(
      "#efe0c4",
      `<rect y="240" width="480" height="60" fill="#6b4630"/>`,
      box(40, 92, 54, 148, 8, "#2f6a78"),
      box(100, 64, 44, 176, 8, "#c8553d"),
      box(150, 112, 60, 128, 8, "#e0a13c"),
      `<rect x="222" y="82" width="70" height="156" rx="8" fill="none" stroke="#6b4630" stroke-width="5" stroke-dasharray="12 11"/>`,
      box(304, 100, 50, 140, 8, "#54744f"),
      box(360, 70, 74, 170, 8, "#2f6a78"),
    ),
  pareto: () =>
    page(
      "#e8e0d0",
      box(32, 32, 272, 236, 26, "#d9573f"),
      times(8, (i) => box(320 + (i % 2) * 66, 32 + Math.floor(i / 2) * 60.6, 56, 54, 14, i ? "#a99f8c" : "#3f5e66")),
    ),
  tesler: () =>
    page(
      "#f3cdb9",
      shape("M240 190 L286 270 H194 Z", "#4b2e4f"),
      `<g transform="rotate(-13 240 184)">${box(40, 174, 400, 20, 10, "#4b2e4f")}</g>`,
      disc(98, 146, 66, "#7a4a86"),
      disc(396, 122, 20, "#d9573f"),
    ),
  goodhart: () =>
    page(
      "#dfe7e6",
      ...[112, 82, 52, 22].map((r, i) => disc(176, 150, r, i % 2 ? "#fffaf0" : "#c8452f")),
      ring(372, 92, 34, "#c8452f", 9),
      disc(372, 92, 9, "#c8452f"),
      line("M372 92 L452 24", "#2d3f4a", 10),
      line("M438 14 L452 24 L456 42", "#2d3f4a", 8),
    ),
  kano: () =>
    page(
      "#2c3e5c",
      box(56, 214, 368, 100, 16, "#5b7399"),
      box(104, 150, 272, 56, 16, "#8fa9c9"),
      box(156, 94, 168, 48, 16, "#dfe6ee"),
      shape("M240 14 L253 43 L285 46 L261 67 L268 98 L240 82 L212 98 L219 67 L195 46 L227 43 Z", "#f4b860"),
    ),
  gall: () =>
    page(
      "#f2e3c2",
      `<rect y="246" width="480" height="54" fill="#8a5a3c"/>`,
      line("M72 246 V212 M190 246 V166 M368 246 V130", "#5c3a26", 14),
      disc(72, 200, 24, "#89a860"),
      disc(190, 148, 54, "#5f8a52"),
      disc(368, 110, 92, "#376349"),
      disc(330, 78, 20, "#d9573f"),
      disc(400, 124, 20, "#d9573f"),
    ),
  five: () =>
    page(
      "#d9573f",
      times(5, (i) =>
        shape(`M${20 + i * 90} 300 V${222 - (i % 2) * 20} a40 40 0 0 1 80 0 V300 Z`, ["#ffe0c2", "#7a2e3a", "#f4b860", "#7a2e3a", "#ffe0c2"][i]) +
        disc(60 + i * 90, 138 - (i % 2) * 20, 32, ["#ffe0c2", "#7a2e3a", "#f4b860", "#7a2e3a", "#ffe0c2"][i]),
      ),
    ),
  watch: () =>
    page(
      "#a9c0a0",
      box(198, 116, 84, 52, 14, "#2b3f3a"),
      box(72, 40, 116, 150, 34, "#2b3f3a"),
      box(292, 40, 116, 150, 34, "#2b3f3a"),
      disc(130, 186, 84, "#2b3f3a"),
      disc(350, 186, 84, "#2b3f3a"),
      disc(130, 186, 58, "#f2c14e"),
      disc(350, 186, 58, "#f2c14e"),
      line("M96 180 A36 36 0 0 1 126 152 M316 180 A36 36 0 0 1 346 152", "#fff6e6", 9),
    ),
  loss: () =>
    page(
      "#e7dff0",
      box(92, 52, 120, 68, 20, "#5f8a6b"),
      box(268, 120, 120, 148, 20, "#b23a48"),
      line("M40 120 H440", "#35284a", 8),
    ),
  anchor: () =>
    page(
      "#1d4a5c",
      ring(240, 58, 24, "#f3d9c4", 14),
      line("M240 84 V256 M182 118 H298", "#f3d9c4", 22),
      line("M126 176 C132 236 184 258 240 258 C296 258 348 236 354 176", "#f3d9c4", 22),
      shape("M96 196 L126 146 L160 192 Z", "#f3d9c4"),
      shape("M320 192 L354 146 L384 196 Z", "#f3d9c4"),
    ),
  "extra-costs": () =>
    page(
      "#8fb0a6",
      shape("M130 -10 H350 V236 L322 214 L295 236 L267 214 L240 236 L212 214 L185 236 L157 214 L130 236 Z", "#fffaf0"),
      box(156, 32, 110, 16, 8, "#b9c4bd"),
      box(290, 32, 34, 16, 8, "#b9c4bd"),
      box(156, 66, 84, 16, 8, "#b9c4bd"),
      box(290, 66, 34, 16, 8, "#b9c4bd"),
      box(156, 100, 96, 16, 8, "#b9c4bd"),
      box(290, 100, 34, 16, 8, "#b9c4bd"),
      box(92, 140, 296, 50, 16, "#d9573f"),
      box(116, 157, 110, 16, 8, "#ffe0d2"),
      box(318, 157, 46, 16, 8, "#ffe0d2"),
    ),
};

/** The card's picture as SVG text; undefined when a card has none. */
export function insightArt(id: string): string | undefined {
  return ART[id]?.();
}
