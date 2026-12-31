import { describe, expect, it } from "vitest";
import { INSIGHT_SCENES } from "../ui/insightScenes";
import { insightArt } from "./insightArt";
import {
  filterInsights,
  INSIGHT_LABELS,
  INSIGHT_TOPICS,
  insightById,
  insightMarks,
  INSIGHTS,
  markSetting,
  pickInsight,
  type InsightMarks,
} from "./insights";
import type { LearnSetting } from "./types";

const settings = (...rows: LearnSetting[]): ReadonlyMap<string, LearnSetting> => new Map(rows.map((row) => [row.id, row]));
/** Evenly spread numbers, so counts don't depend on luck. */
const spread = (count: number): number[] => Array.from({ length: count }, (_, index) => (index + 0.5) / count);

describe("Insights", () => {
  it("has 60 complete cards, each drawn in both styles", () => {
    expect(INSIGHTS).toHaveLength(60);
    expect(new Set(INSIGHTS.map(({ id }) => id)).size).toBe(60);
    for (const card of INSIGHTS) {
      expect(INSIGHT_LABELS).toContain(card.label);
      expect(INSIGHT_TOPICS).toContain(card.topic);
      for (const text of [card.line, card.name, card.why, card.where, card.avoid]) expect(text.trim(), card.id).not.toBe("");
      // One line above the message box, at a usual window width.
      expect(card.line.length, card.id).toBeLessThanOrEqual(90);
      if (card.source) expect(card.source.url).toMatch(/^https:\/\//);
      expect(insightArt(card.id), card.id).toMatch(/^<svg [\s\S]*<\/svg>$/);
      expect(INSIGHT_SCENES[card.id], card.id).toBeDefined();
    }
    expect(Object.keys(INSIGHT_SCENES).filter((id) => !insightById(id))).toEqual([]);
    expect(insightArt("nothing")).toBeUndefined();
  });

  it("reads marks from Learn's settings and ignores the rest", () => {
    const marks = insightMarks(
      settings(markSetting("fitts", "known"), markSetting("hick", "saved"), { id: "about", text: "saved" }, { id: "insight:jakob", text: "?" }),
    );
    expect([...marks]).toEqual([
      ["fitts", "known"],
      ["hick", "saved"],
    ]);
  });

  it("shows saved cards more, known cards less, and never a recent one", () => {
    const marks: InsightMarks = new Map([
      ["fitts", "known"],
      ["hick", "saved"],
    ]);
    const seen = new Map<string, number>();
    for (const at of spread(6_000)) {
      const { id } = pickInsight(marks, ["jakob"], () => at);
      seen.set(id, (seen.get(id) ?? 0) + 1);
    }
    const plain = seen.get("response") ?? 0;
    expect(seen.get("hick")! / plain).toBeCloseTo(2.5, 1);
    expect(seen.get("fitts")! / plain).toBeCloseTo(0.25, 1);
    expect(seen.has("jakob")).toBe(false);
    // Fewer cards than the recent list: still gives one.
    const [only] = INSIGHTS;
    expect(pickInsight(new Map(), [only.id], () => 0.99, [only])).toBe(only);
  });

  it("filters by topic, kind and mark together", () => {
    const marks: InsightMarks = new Map([["fitts", "saved"]]);
    const all = { topic: "all", label: "all", mark: "all" } as const;
    expect(filterInsights(all, marks)).toHaveLength(60);
    expect(filterInsights({ ...all, mark: "saved" }, marks).map(({ id }) => id)).toEqual(["fitts"]);
    expect(filterInsights({ ...all, topic: "motion", mark: "saved" }, marks)).toEqual([]);
    expect(filterInsights({ ...all, topic: "ux", label: "Law" }, marks).every((card) => card.topic === "ux" && card.label === "Law")).toBe(true);
  });
});
