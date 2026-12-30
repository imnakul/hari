import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect } from "react";
import { IS_WINDOWS } from "../../../platform/tauri/platform";
import { lowMemory, type ResourceSample } from "../model/resourcePressure";

const POLL_MS = 15_000;

/**
 * Fork (L-603): tells `onChange` when Windows runs short of memory and when it
 * has recovered. Unlike `useResourcePressure` it does not need the Process
 * Monitor, and it goes on while the window is hidden, when trimming costs
 * nobody anything. Windows only; `onChange` must be stable.
 */
export function useMemoryPressure(onChange: (low: boolean) => void): void {
  useEffect(() => {
    if (!IS_WINDOWS || !isTauri()) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async (): Promise<void> => {
      try {
        const usage =
          await invoke<Omit<ResourceSample, "stallShare">>("resource_usage");
        if (alive) onChange(lowMemory(usage));
      } catch {
        // The next poll asks again.
      }
      if (alive) timer = setTimeout(() => void poll(), POLL_MS);
    };
    void poll();
    return () => {
      alive = false;
      clearTimeout(timer);
      onChange(false);
    };
  }, [onChange]);
}
