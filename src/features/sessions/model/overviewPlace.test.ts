import { expect, it } from "vitest";
import { overviewPlace } from "./overviewPlace";

// Fork (L-607): the Session overview joined to the composer.

it("leaves the chat where it is when the panel fits beside it", () => {
  // 552 px free on the right of a centred column.
  expect(overviewPlace({ row: 2000, panel: 480 })).toEqual({ mode: "attached", shift: 0, marks: true });
});

it("moves the chat left only as far as needed", () => {
  // 472 free, 480 + 48 needed.
  expect(overviewPlace({ row: 1840, panel: 480 })).toEqual({ mode: "attached", shift: -56, marks: true });
  // A chat already left of centre has that much less to move.
  expect(overviewPlace({ row: 1840, panel: 480, base: -40 })).toMatchObject({ shift: -16 });
  expect(overviewPlace({ row: 1840, panel: 480, base: -200 })).toMatchObject({ shift: 0 });
});

it("gives up the prompt marks before the chat's width", () => {
  // 247 free on each side, 488 needed.
  expect(overviewPlace({ row: 1390, panel: 480 })).toEqual({ mode: "attached", shift: -241, marks: false });
});

it("narrows the chat when the full column does not fit, then folds", () => {
  expect(overviewPlace({ row: 1383, panel: 480 })).toEqual({ mode: "beside", reserve: 488 });
  expect(overviewPlace({ row: 1000, panel: 480, inset: 6 })).toEqual({ mode: "beside", reserve: 482 });
  expect(overviewPlace({ row: 919, panel: 480 })).toEqual({ mode: "over" });
});
