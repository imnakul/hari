import {
  MULTI_GROUPS,
  STYLE_OPTIONS,
  styleOption,
  type FontId,
  type PaletteId,
  type StyleGroup,
  type StyleOption,
  type StyleTab,
  type SurfaceId,
} from "./styleOptions";

export type StyleValue = "use" | "avoid";
export type StylePick = { id: string; value: StyleValue };

/** What a look doesn't touch when it sets everything else. */
const KEPT_BY_LOOK: ReadonlySet<StyleGroup> = new Set(["look", "rule", "part", "layout"]);

function groupOf(pick: StylePick): StyleGroup | undefined {
  return styleOption(pick.id)?.group;
}

/** Picking the same thing again takes it away; a look takes along what it brought. */
export function togglePick(
  picks: readonly StylePick[],
  id: string,
  value: StyleValue,
): StylePick[] {
  const option = styleOption(id);
  if (!option) return [...picks];
  const picked = picks.some((pick) => pick.id === id && pick.value === "use");
  const brought = picked ? (option.set ?? []) : [];
  const rest = picks.filter(
    (pick) => pick.id !== id && !(pick.value === "use" && brought.includes(pick.id)),
  );
  if (picks.some((pick) => pick.id === id && pick.value === value)) return rest;
  if (value === "avoid") return [...rest, { id, value }];
  const single = !MULTI_GROUPS.has(option.group);
  const open = rest.filter(
    (pick) => pick.value === "avoid" || !single || groupOf(pick) !== option.group,
  );
  if (!option.set) return [...open, { id, value }];
  const set = option.set;
  const kept = open.filter((pick) => {
    const group = groupOf(pick);
    return !set.includes(pick.id) && (pick.value === "avoid" || (!!group && KEPT_BY_LOOK.has(group)));
  });
  return [...kept, { id, value }, ...set.map((entry): StylePick => ({ id: entry, value: "use" }))];
}

/** Keeps only picks this version knows, one per id. */
export function cleanPicks(value: unknown): StylePick[] {
  if (!Array.isArray(value)) return [];
  const result = new Map<string, StylePick>();
  for (const entry of value as unknown[]) {
    if (!entry || typeof entry !== "object") continue;
    const { id, value: kind } = entry as { id?: unknown; value?: unknown };
    if (typeof id !== "string" || !styleOption(id)) continue;
    if (kind === "use" || kind === "avoid") result.set(id, { id, value: kind });
  }
  return [...result.values()];
}

/** The option used from a group; the last one where several are allowed. */
export function pickedIn(picks: readonly StylePick[], group: StyleGroup): StyleOption | undefined {
  let found: StyleOption | undefined;
  for (const pick of picks) {
    const option = pick.value === "use" ? styleOption(pick.id) : undefined;
    if (option?.group === group) found = option;
  }
  return found;
}

/** Everything the sample screen needs, with calm defaults for what isn't picked. */
export type StyleSample = {
  palette: PaletteId;
  surface: SurfaceId;
  font: FontId;
  weight: number;
  radius: number;
  areas: string;
};

export function sampleOf(picks: readonly StylePick[]): StyleSample {
  return {
    palette: pickedIn(picks, "colour")?.palette ?? "mist",
    surface: pickedIn(picks, "surface")?.surface ?? "frosted",
    font: pickedIn(picks, "type")?.font ?? "clean",
    weight: pickedIn(picks, "weight")?.weight ?? 500,
    radius: pickedIn(picks, "radius")?.radius ?? 18,
    areas: pickedIn(picks, "layout")?.areas ?? `"a a b" "a a c" "d d c"`,
  };
}

const VERSIONS_LINE =
  "Make 3 versions. Keep everything above the same in each, and vary the rest clearly.";

/** The exact text the agent gets. */
export function styleBrief(picks: readonly StylePick[], versions = false): string {
  const used: StyleOption[] = [];
  const avoided: string[] = [];
  for (const pick of picks) {
    const option = styleOption(pick.id);
    if (!option) continue;
    if (pick.value === "use") used.push(option);
    else avoided.push(option.name);
  }
  const values = used.filter((option) => option.group !== "rule");
  const rules = used.filter((option) => option.group === "rule");
  const list = (title: string, options: readonly StyleOption[]): string[] =>
    options.length ? [title, ...options.map((option) => `- ${option.spec}`)] : [];
  return [
    ...list("Use these exact values:", values),
    ...list("Keep in mind:", rules),
    ...(avoided.length ? [`Avoid: ${avoided.join(", ")}`] : []),
    ...(versions
      ? [values.length || rules.length ? VERSIONS_LINE : "Make 3 clearly different versions."]
      : []),
  ].join("\n");
}

/** Names for the chip: what a look brings along isn't repeated. */
export function pickNames(picks: readonly StylePick[]): string[] {
  const set = pickedIn(picks, "look")?.set ?? [];
  return picks.flatMap((pick) => {
    const option = styleOption(pick.id);
    if (!option || (pick.value === "use" && set.includes(pick.id))) return [];
    return [pick.value === "avoid" ? `no ${option.name.toLowerCase()}` : option.name];
  });
}

export function pickTitle(picks: readonly StylePick[], versions: boolean): string {
  const names = pickNames(picks);
  const shown = names.slice(0, 3).join(", ");
  const title = names.length > 3 ? `${shown} and ${names.length - 3} more` : shown;
  if (!versions) return title;
  return title ? `${title}, 3 versions` : "3 versions";
}

const STOP_WORDS: ReadonlySet<string> = new Set(
  "a an the that it is to and with of for in like do make please effect very".split(" "),
);
const words = (text: string): string[] => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

const HAYSTACK: readonly { option: StyleOption; name: string; all: readonly string[] }[] =
  STYLE_OPTIONS.map((option) => ({
    option,
    name: option.name.toLowerCase(),
    all: words(`${option.name} ${option.say} ${option.feel} ${option.spec}`),
  }));

/** Search by name or by feeling; null when there is nothing to search for. */
export function searchStyles(query: string): StyleOption[] | null {
  const asked = words(query).filter((word) => !STOP_WORDS.has(word));
  if (asked.length === 0) return null;
  const stems = asked.map((word) => (word.length > 4 ? word.replace(/(ly|ing|s)$/, "") : word));
  return HAYSTACK.map(({ option, name, all }) => {
    const hits = stems.filter((stem) => all.some((word) => word.startsWith(stem))).length;
    return { option, hits, score: hits + (asked.some((word) => name.includes(word)) ? 0.5 : 0) };
  })
    .filter(({ hits }) => hits >= Math.ceil(asked.length * 0.6))
    .sort((a, b) => b.score - a.score)
    .map(({ option }) => option);
}

export function optionsInTab(tab: StyleTab): StyleOption[] {
  return STYLE_OPTIONS.filter((option) => option.tab === tab);
}

const SECTION = "\n\n---\nStyle for this message\n";

/** Puts the picks at the end of the message, where every kind of send carries them. Resending an edited message replaces its old picks. */
export function withStyleSection(text: string, brief: string): string {
  return brief ? `${splitStyleSection(text).text.trimEnd() || "Use this style."}${SECTION}${brief}` : text;
}

/** Takes the style section off a sent message, so the chat can fold it away. */
export function splitStyleSection(text: string): { text: string; style: string | null } {
  const at = text.lastIndexOf(SECTION);
  if (at < 0) return { text, style: null };
  const style = text.slice(at + SECTION.length).trim();
  return /^(Use these exact values:|Keep in mind:|Avoid: |Make 3 )/.test(style)
    ? { text: text.slice(0, at), style }
    : { text, style: null };
}
