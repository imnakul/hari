import type { Ref } from "react";

/**
 * Keep glass beside the interactive content, inside a positioned, isolated
 * frame. Neither this layer nor its ancestors should animate: backdrop-filter
 * already handles compositing without translateZ/backface-visibility hints.
 *
 * Fork (L-599): `panel` is for side panels, whose blur follows Settings →
 * Panel blur. Anything that floats over text leaves it off, since that blur
 * can be 0.
 */
export function GlassBackdrop({
  className = "popover-backdrop",
  panel = false,
  ref,
}: {
  className?: string;
  panel?: boolean;
  ref?: Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 rounded-[inherit] ${panel ? "panel-glass-blur" : "backdrop-blur-xl"} ${className}`}
    />
  );
}
