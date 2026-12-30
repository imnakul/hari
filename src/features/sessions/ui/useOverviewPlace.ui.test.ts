// @vitest-environment happy-dom
import { act, createElement, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { useOverviewPlace } from "./useOverviewPlace";

// Fork (L-607): the Session overview joined to the composer.

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Dock({ open }: { open: boolean }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const [rowWidth, onRowWidth] = useState(0);
  useOverviewPlace({
    anchor,
    slot,
    active: open,
    open,
    width: 480,
    centred: false,
    docked: true,
    rowWidth,
    onRowWidth,
  });
  return [
    createElement("span", { ref: anchor, key: "a" }),
    open ? createElement("div", { ref: slot, key: "s" }) : null,
  ];
}

function Row({ open, dock = true }: { open: boolean; dock?: boolean }) {
  return createElement(
    "div",
    null,
    createElement(
      "div",
      { "data-chat-column": "" },
      createElement("div", { "data-session-composer": "" }, createElement("div", { "data-composer-box": "" })),
    ),
    dock ? createElement(Dock, { open }) : null,
  );
}

function setup(width: number) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const render = (open: boolean, dock = true) =>
    act(() => root.render(createElement(Row, { open, dock })));
  render(false);
  const row = container.firstElementChild as HTMLElement;
  return { render, row, column: row.firstElementChild as HTMLElement };
}

it("glides a wide chat aside without narrowing it, and back", () => {
  const { render, row, column } = setup(1840);
  expect(row.hasAttribute("data-overview")).toBe(false);
  render(true);
  expect(row.getAttribute("data-overview")).toBe("attached");
  expect(row.hasAttribute("data-overview-joined")).toBe(true);
  expect(row.hasAttribute("data-overview-glide")).toBe(true);
  expect(row.style.getPropertyValue("--overview-shift")).toBe("-56px");
  expect(column.style.marginRight).toBe("");
  render(false);
  expect(row.hasAttribute("data-overview")).toBe(false);
  expect(row.style.getPropertyValue("--overview-shift")).toBe("");
});

it("narrows a chat with less room, and gives it back when the panel's chat goes", () => {
  const { render, row, column } = setup(1200);
  render(true);
  expect(row.getAttribute("data-overview")).toBe("beside");
  expect(column.style.marginRight).toBe("488px");
  // The empty chat's picture gets the same width back behind the panel.
  expect(row.style.getPropertyValue("--overview-reserve")).toBe("488px");
  render(true, false);
  expect(column.style.marginRight).toBe("");
  expect(row.style.getPropertyValue("--overview-reserve")).toBe("");
  expect(row.hasAttribute("data-overview")).toBe(false);
});
