// @vitest-environment happy-dom
import { act, createElement, useRef } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { useCentreShift } from "./useCentreShift";

// Fork (L-518): a side panel opening must not show the chat jump and glide.

afterEach(() => vi.unstubAllGlobals());

function Column({ enabled }: { enabled: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useCentreShift(ref, enabled);
  return createElement("div", { ref });
}

it("moves the chat in the same step as the pane's new width, and lets go when off", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let resized = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("innerWidth", 1600);
  let width = 1300;
  const box = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(() => ({ left: 300, width }) as DOMRect);
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => root.render(createElement(Column, { enabled: true })));
  const column = container.firstElementChild as HTMLElement;
  const shift = () => column.style.getPropertyValue("--chat-centre-shift");
  expect(shift()).toBe("-150px");
  width = 1100;
  resized();
  expect(shift()).toBe("-50px");
  act(() => root.render(createElement(Column, { enabled: false })));
  expect(shift()).toBe("");
  act(() => root.unmount());
  box.mockRestore();
});
