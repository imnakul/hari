import { expect, it, vi } from "vitest";
import { gridColumns } from "@/features/resources/resourceLayout";

vi.mock("expo-sqlite/kv-store", () => ({ default: {} }));

it("shows two tiles across on a phone and more where there is room", () => {
  expect([320, 360, 412, 700, 1200].map(gridColumns)).toEqual([2, 2, 2, 4, 5]);
});
