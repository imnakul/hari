import { useLayoutEffect, type RefObject } from "react";
import { centreShift } from "../model/centreShift";

const SHIFT = "--chat-centre-shift";

/**
 * Fork (L-518): sets the chat column's shift (px) that centres it on the
 * window, as a CSS variable on the element. Written straight from the resize
 * callback, which runs before the frame is drawn: when a side panel opens, the
 * pane's new width and the shift that makes up for it show together, so a chat
 * with room for the panel stays still. Not set while disabled.
 */
export function useCentreShift(
  ref: RefObject<HTMLElement | null>,
  enabled: boolean,
): void {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!enabled || !element) return;
    const measure = () => {
      const box = element.getBoundingClientRect();
      const shift = centreShift({
        paneLeft: box.left,
        paneWidth: box.width,
        windowWidth: window.innerWidth,
      });
      element.style.setProperty(SHIFT, `${shift}px`);
    };
    measure();
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(element);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      element.style.removeProperty(SHIFT);
    };
  }, [ref, enabled]);
}
