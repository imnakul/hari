import { describe, expect, it } from "vitest";
import {
  cleanPicks,
  pickedIn,
  pickTitle,
  sampleOf,
  searchStyles,
  splitStyleSection,
  styleBrief,
  togglePick,
  withStyleSection,
  type StylePick,
} from "./stylePicks";
import { PALETTES, STYLE_OPTIONS, styleOption } from "./styleOptions";

const use = (...ids: string[]): StylePick[] => ids.map((id) => ({ id, value: "use" }));
const pickAll = (...ids: string[]): StylePick[] =>
  ids.reduce<StylePick[]>((picks, id) => togglePick(picks, id, "use"), []);

describe("togglePick", () => {
  it("takes a look away with everything it brought, and nothing else", () => {
    const picks = togglePick(use("l-glass"), "p-popover", "use");
    expect(togglePick(picks, "l-glass", "use")).toEqual(use("p-popover"));
  });

  it("removes a pick chosen twice and replaces one in a single group", () => {
    expect(togglePick(use("r-8"), "r-8", "use")).toEqual([]);
    expect(togglePick(use("r-8"), "r-18", "use")).toEqual(use("r-18"));
    expect(pickAll("e-one", "e-fade")).toEqual(use("e-one", "e-fade"));
  });

  it("lets a look set the rest but keeps parts, layout, rules and avoided things", () => {
    const before = togglePick(
      pickAll("p-dropdown", "y-bento", "u-fitts", "c-rose", "e-blur", "l-play"),
      "m-bouncy",
      "avoid",
    );
    const after = togglePick(before, "l-glass", "use");
    const set = styleOption("l-glass")?.set ?? [];
    expect(after.filter((pick) => pick.value === "use").map((pick) => pick.id)).toEqual([
      "p-dropdown", "y-bento", "u-fitts", "l-glass", ...set,
    ]);
    expect(after).toContainEqual({ id: "m-bouncy", value: "avoid" });
    expect(pickedIn(after, "colour")?.id).toBe("c-mist");
  });

  it("uses something that a look brings along even when it was avoided", () => {
    const after = togglePick([{ id: "m-soft", value: "avoid" }], "l-glass", "use");
    expect(after.filter((pick) => pick.id === "m-soft")).toEqual(use("m-soft"));
  });
});

describe("the text the agent gets", () => {
  it("lists values, rules, avoided things and versions", () => {
    const picks: StylePick[] = [...use("r-8", "u-fitts"), { id: "m-bouncy", value: "avoid" }];
    const brief = styleBrief(picks, true);
    expect(brief).toContain("Use these exact values:\n- Corner radius 8 px");
    expect(brief).toContain("Keep in mind:\n- Fitts");
    expect(brief).toContain("Avoid: Bouncy spring\nMake 3 versions.");
    expect(styleBrief([])).toBe("");
    expect(styleBrief([], true)).toBe("Make 3 clearly different versions.");
  });

  it("goes at the end of the message and comes off again", () => {
    const brief = styleBrief(use("s-frosted"));
    const sent = withStyleSection("Make a dropdown\n", brief);
    expect(splitStyleSection(sent)).toEqual({ text: "Make a dropdown", style: brief });
    expect(splitStyleSection(withStyleSection("", brief)).text).toBe("Use this style.");
    expect(withStyleSection("Hello", "")).toBe("Hello");
    const quoted = "Look:\n\n---\nStyle for this message\nwas my heading";
    expect(splitStyleSection(quoted)).toEqual({ text: quoted, style: null });
  });

  it("names the look once, without what it brings along", () => {
    expect(pickTitle(pickAll("l-glass", "c-rose", "p-modal", "y-bento"), true)).toBe(
      "Soft glass, Rose, Modal and 1 more, 3 versions",
    );
  });
});

describe("searchStyles", () => {
  const names = (query: string): string[] => (searchStyles(query) ?? []).map((option) => option.name);

  it("finds things by feeling", () => {
    expect(names("lands softly")).toEqual(expect.arrayContaining(["Ease-out", "Soft spring"]));
    expect(names("Glass Premium Soft Effect")[0]).toMatch(/glass/i);
    expect(names("dropdown")[0]).toBe("Dropdown");
    expect(names("zzz")).toEqual([]);
    expect(searchStyles("the ")).toBeNull();
  });
});

describe("the options", () => {
  it("have their own id, words and picture data", () => {
    expect(new Set(STYLE_OPTIONS.map((option) => option.id)).size).toBe(STYLE_OPTIONS.length);
    for (const option of STYLE_OPTIONS) {
      expect(option.say.length, option.id).toBeLessThan(120);
      for (const id of option.set ?? []) expect(styleOption(id), `${option.id} ${id}`).toBeTruthy();
      for (const id of option.rules ?? []) {
        expect(styleOption(`u-${id}`), `${option.id} ${id}`).toBeTruthy();
      }
    }
  });

  it("keep text readable on every palette", () => {
    const light = (hex: string): number => {
      const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
        const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const [id, entry] of Object.entries(PALETTES)) {
      const [a, b] = [light(entry.base), light(entry.ink)];
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      expect(ratio, id).toBeGreaterThan(4.5);
    }
  });

  it("draw a sample from any picks, and drop unknown stored ones", () => {
    expect(sampleOf(use("c-dusk", "y-side"))).toMatchObject({ palette: "dusk", radius: 18 });
    expect(cleanPicks([{ id: "gone", value: "use" }, { id: "r-8", value: "use" }, 3, null])).toEqual(
      use("r-8"),
    );
    expect(cleanPicks("nope")).toEqual([]);
  });
});
