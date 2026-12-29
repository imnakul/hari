import Storage from "expo-sqlite/kv-store";
import { useSyncExternalStore } from "react";

/** Fork (Hari, L-595): Resources as a list or a grid, kept over restarts. */
export type ResourceLayout = "list" | "grid";

const KEY = "hari.resources.layout";
const MIN_TILE = 150;
const listeners = new Set<() => void>();
let layout: ResourceLayout | null = null;

function getResourceLayout(): ResourceLayout {
  if (layout === null) {
    try {
      layout = Storage.getItemSync(KEY) === "grid" ? "grid" : "list";
    } catch {
      layout = "list";
    }
  }
  return layout;
}

export function setResourceLayout(next: ResourceLayout): void {
  layout = next;
  for (const listener of listeners) listener();
  void Storage.setItem(KEY, next).catch((reason: unknown) =>
    console.warn("Resources: could not keep the layout", reason),
  );
}

export function useResourceLayout(): ResourceLayout {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, getResourceLayout);
}

/** Two on a phone, up to five where there is room (sideways, a tablet). */
export const gridColumns = (width: number): number => Math.max(2, Math.min(5, Math.floor(width / MIN_TILE)));
