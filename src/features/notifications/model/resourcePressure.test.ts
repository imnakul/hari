import { expect, it, vi } from "vitest";
import { emptyPressure, lowMemory, pressureSources, samplePressure } from "./resourcePressure";
const hot = { cpuPercent: 92, memoryPressure: 1, stallShare: 0 };
const cool = { cpuPercent: 30, memoryPressure: 1, stallShare: 0 };
it("ignores transient spikes and uses recovery hysteresis and a cooldown", () => {
  let state = samplePressure(emptyPressure(), hot, 0);
  expect(state.active).toBe(false);
  state = samplePressure(state, cool, 3_000);
  for (let i = 0; i < 3; i++)
    state = samplePressure(state, hot, 6_000 + i * 3_000);
  expect(state.active).toBe(true);
  for (let i = 0; i < 5; i++)
    state = samplePressure(state, cool, 15_000 + i * 3_000);
  expect(state.active).toBe(true);
  state = samplePressure(state, cool, 30_000);
  expect(state.active).toBe(false);
  for (let i = 0; i < 4; i++)
    state = samplePressure(state, hot, 33_000 + i * 3_000);
  expect(state.active).toBe(false);
  expect(samplePressure(state, hot, 75_000).active).toBe(true);
});
it("detects sustained memory pressure and stalls without CPU saturation", () => {
  for (const sample of [
    { ...cool, memoryPressure: 2 },
    { ...cool, stallShare: 0.2 },
  ]) {
    let state = emptyPressure();
    for (let i = 0; i < 3; i++)
      state = samplePressure(state, sample, i * 3_000);
    expect(state.active).toBe(true);
  }
});
it("stays on while either source says so (L-603)", () => {
  const apply = vi.fn();
  const { monitor, memory } = pressureSources(apply);
  memory(true);
  // The Process Monitor reports "fine" when it is switched off.
  monitor(false);
  expect(apply).toHaveBeenLastCalledWith(true);
  memory(false);
  expect(apply).toHaveBeenLastCalledWith(false);
});
it("reads low memory from the system's level, and nothing from a missing one", () => {
  expect([1, 2, 4, null].map((memoryPressure) => lowMemory({ memoryPressure }))).toEqual([
    false,
    true,
    true,
    false,
  ]);
});
