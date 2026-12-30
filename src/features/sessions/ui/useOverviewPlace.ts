import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { GROW_EASE, GROW_IN_MS, GROW_OUT_MS } from "../../../shared/ui/SlidePanel";
import { centreShift } from "../model/centreShift";
import { OVERVIEW_EDGE, overviewPlace } from "../model/overviewPlace";

/** The panel is never shorter than this, unless the pane is. */
const MIN_HEIGHT = 360;
const COMPOSER_BOX = "[data-session-composer] [data-composer-box]";

/** Left and top of `element` inside `row`, without any `translate` in between. */
function offsetIn(element: HTMLElement, row: HTMLElement): { left: number; top: number } {
  let left = 0;
  let top = 0;
  let at: HTMLElement | null = element;
  while (at && at !== row) {
    left += at.offsetLeft;
    top += at.offsetTop;
    at = at.offsetParent as HTMLElement | null;
  }
  return { left, top };
}

function chatColumn(row: HTMLElement): HTMLElement | null {
  return row.querySelector<HTMLElement>(":scope > [data-chat-column]");
}

/** Puts the chat back as it is without the panel. */
function clearPlace(row: HTMLElement): void {
  const column = chatColumn(row);
  if (column) column.style.marginRight = "";
  row.style.removeProperty("--overview-shift");
  row.style.removeProperty("--overview-room");
  row.style.removeProperty("--overview-reserve");
  row.removeAttribute("data-overview");
  row.removeAttribute("data-overview-joined");
  row.removeAttribute("data-overview-marks");
}

/**
 * Fork (L-607): keeps the Session overview's `slot` against the composer's
 * right edge, bottoms level, and moves the chat aside when it needs room.
 * Everything is written as styles on the chat's row, not as state, so a
 * resize or a drag moves both in the frame it happens. The chat and the panel
 * share one `translate`, so they glide together while it opens and closes.
 */
export function useOverviewPlace({
  anchor,
  slot,
  active,
  open,
  width,
  centred,
  docked,
  rowWidth,
  onRowWidth,
}: {
  /** Any element directly inside the chat's row. */
  anchor: RefObject<HTMLElement | null>;
  slot: RefObject<HTMLElement | null>;
  /** The panel is on screen (also while it closes) and joined to the composer. */
  active: boolean;
  open: boolean;
  width: number;
  /** "Centre chat in the window" (L-518) is moving the chat. */
  centred: boolean;
  /** The composer sits at the bottom, not in the middle of an empty chat. */
  docked: boolean;
  rowWidth: number;
  onRowWidth: (width: number) => void;
}): {
  /** The panel's right edge is held by the pane, so its left edge moves. */
  pinned: boolean;
  onLiveWidth: (width: number | null) => void;
} {
  const [pinned, setPinned] = useState(true);
  const live = useRef<number | null>(null);
  const wasOpen = useRef<boolean | null>(null);
  const latest = useRef({ active, open, width, centred, docked });
  latest.current = { active, open, width, centred, docked };

  const place = useCallback((opening = false): boolean => {
    const row = anchor.current?.parentElement;
    const column = row ? chatColumn(row) : null;
    if (!row || !column) return true;
    const now = latest.current;
    const box = column.querySelector<HTMLElement>(COMPOSER_BOX);
    if (box) row.style.setProperty("--grow-from", `${box.offsetHeight}px`);
    const target = slot.current;
    if (!now.active || !target) {
      clearPlace(row);
      return true;
    }
    const pane = row.getBoundingClientRect();
    const panel = live.current ?? now.width;
    const wrap = box?.closest<HTMLElement>(".chat-centre");
    const inset = box && wrap ? Math.max(0, (wrap.offsetWidth - box.offsetWidth) / 2) : 0;
    const base = now.centred
      ? centreShift({ paneLeft: pane.left, paneWidth: pane.width, windowWidth: window.innerWidth })
      : 0;
    const spot = overviewPlace({ row: row.clientWidth, panel, base, inset });
    // Just became too narrow: the next render folds the panel.
    if (spot.mode === "over") {
      clearPlace(row);
      return true;
    }
    const attached = spot.mode === "attached";
    column.style.marginRight = attached ? "" : `${spot.reserve}px`;
    // The empty chat's pixel picture runs on behind the panel by this much.
    row.style.setProperty("--overview-reserve", attached ? "0px" : `${spot.reserve}px`);
    const shift = attached && now.open && !opening ? spot.shift : 0;
    row.style.setProperty("--overview-shift", `${shift}px`);
    target.style.setProperty("--chat-centre-shift", `${attached ? base : 0}px`);
    row.setAttribute("data-overview", spot.mode);
    row.toggleAttribute("data-overview-joined", now.docked && !!box);
    row.toggleAttribute("data-overview-marks", attached && spot.marks);
    // Read after the margin above, which narrows the composer. One px over the
    // composer's border, so the two share a single line.
    const at = box ? offsetIn(box, row) : null;
    const left = at && box ? at.left + box.offsetWidth - 1 : row.clientWidth - panel - OVERVIEW_EDGE;
    const bottom =
      now.docked && at && box ? at.top + box.offsetHeight : row.clientHeight - OVERVIEW_EDGE;
    // Clear of the chat's find bar, which sits in the top right corner.
    const top = Math.max(8, Math.min(Math.max(56, row.clientHeight * 0.12), bottom - MIN_HEIGHT));
    target.style.left = `${left}px`;
    target.style.top = `${top}px`;
    target.style.bottom = `${row.clientHeight - bottom}px`;
    row.style.setProperty(
      "--overview-room",
      attached ? `${Math.max(0, row.clientWidth - left - base - spot.shift)}px` : "0px",
    );
    return !attached || spot.shift < 0;
  }, [anchor, slot]);

  // Opening and closing: the chat glides with the panel, for as long as it moves.
  useLayoutEffect(() => {
    const row = anchor.current?.parentElement;
    const toggled = wasOpen.current !== null && wasOpen.current !== open;
    wasOpen.current = open;
    if (!row || !toggled || !latest.current.active) return;
    // A new slot first stands where the composer is now, so both glide from there.
    if (open && !row.hasAttribute("data-overview")) {
      place(true);
      void row.offsetWidth;
    }
    const ms = open ? GROW_IN_MS : GROW_OUT_MS;
    row.style.setProperty("--overview-glide", `${ms}ms ${GROW_EASE}`);
    row.setAttribute("data-overview-glide", "");
    const stop = () => row.removeAttribute("data-overview-glide");
    const timer = window.setTimeout(stop, ms);
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [anchor, open, place]);

  useLayoutEffect(() => {
    setPinned(place());
  }, [active, open, width, centred, docked, rowWidth, place]);

  useLayoutEffect(() => {
    const row = anchor.current?.parentElement;
    if (!row) return;
    const measure = () => {
      onRowWidth(row.clientWidth);
      place();
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(row);
    const box = row.querySelector(COMPOSER_BOX);
    if (box) observer?.observe(box);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [anchor, docked, onRowWidth, place]);

  // The dock goes away (another chat, a hidden pane): leave nothing on the row.
  useLayoutEffect(() => {
    const row = anchor.current?.parentElement;
    return () => {
      if (row) clearPlace(row);
    };
  }, [anchor]);

  const onLiveWidth = useCallback(
    (next: number | null) => {
      live.current = next;
      place();
    },
    [place],
  );
  return { pinned, onLiveWidth };
}
