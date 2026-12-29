/**
 * Fork (L-438): where the user was in the Session overview's Tasks and Notes
 * tabs, per chat, for the life of the app. Closing and reopening the panel, or
 * switching tabs, puts the scroll position and the open item back.
 */
export type PlaceTab = "tasks" | "notes";

export type PanelPlace = {
  scrollTop: number;
  /** The task or note open in the editor half; null when it is closed. */
  openId: string | null;
};

const places = new Map<string, PanelPlace>();
const EMPTY: PanelPlace = { scrollTop: 0, openId: null };

function key(sessionId: string, tab: PlaceTab): string {
  return `${sessionId}:${tab}`;
}

export function panelPlace(sessionId: string, tab: PlaceTab): PanelPlace {
  return places.get(key(sessionId, tab)) ?? EMPTY;
}

export function rememberPanelPlace(
  sessionId: string,
  tab: PlaceTab,
  change: Partial<PanelPlace>,
): void {
  places.set(key(sessionId, tab), { ...panelPlace(sessionId, tab), ...change });
}

/** Drops a chat's places, for a deleted or closed chat. */
/** Asks an already open tab to show an item; `rememberPanelPlace` covers a closed one. */
export const OPEN_PANEL_ITEM_EVENT = "monocode:open-panel-item";

export function openPanelItem(sessionId: string, tab: PlaceTab, openId: string): void {
  rememberPanelPlace(sessionId, tab, { openId });
  window.dispatchEvent(
    new CustomEvent(OPEN_PANEL_ITEM_EVENT, { detail: { sessionId, tab, openId } }),
  );
}

export function forgetPanelPlaces(sessionId: string): void {
  places.delete(key(sessionId, "tasks"));
  places.delete(key(sessionId, "notes"));
}
