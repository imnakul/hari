import { CHAT_COLUMN_WIDTH } from "./centreShift";

/** Room the chat keeps beside the open panel; with less, the panel folds. */
export const OVERVIEW_MIN_CHAT = 440;
/** Gap between the panel and the pane's right edge. */
export const OVERVIEW_EDGE = 8;
/** The same gap with the prompt marks standing in it. */
const MARKS_EDGE = 48;

export type OverviewPlace =
  /** Too narrow: a button opens the panel over the chat. */
  | { mode: "over" }
  /** The chat column gives up `reserve` px on its right for the panel. */
  | { mode: "beside"; reserve: number }
  /**
   * The full-width column fits next to the panel: it only moves sideways by
   * `shift` (0 or less), so the chat is not laid out again. `marks`: the
   * prompt marks still have room right of the panel.
   */
  | { mode: "attached"; shift: number; marks: boolean };

/**
 * Fork (L-607): where the Session overview goes when it is joined to the
 * composer's right edge.
 */
export function overviewPlace({
  row,
  panel,
  base = 0,
  inset = 0,
}: {
  /** Width of the whole chat pane. */
  row: number;
  panel: number;
  /** How far the column already stands from the pane's centre (L-518). */
  base?: number;
  /** Space between the column's edge and the composer box. */
  inset?: number;
}): OverviewPlace {
  if (row - panel < OVERVIEW_MIN_CHAT) return { mode: "over" };
  const need = panel + OVERVIEW_EDGE - inset;
  const spare = row - CHAT_COLUMN_WIDTH - need;
  if (spare < 0) return { mode: "beside", reserve: need };
  const extra = MARKS_EDGE - OVERVIEW_EDGE;
  const marks = spare >= extra;
  // The furthest right the column may stand, from the pane's centre.
  const limit = (marks ? spare - extra : spare) - (row - CHAT_COLUMN_WIDTH) / 2;
  return { mode: "attached", shift: Math.min(0, Math.floor(limit - base)), marks };
}
