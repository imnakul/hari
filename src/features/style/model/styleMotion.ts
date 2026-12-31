/** One way of moving, as CSS and as points for drawing its curve. */
export type StyleMotion = {
  css: string;
  ms: number;
  /** 41 samples of the progress, from 0 to 1. */
  points: readonly number[];
};

const SAMPLES = 40;

/** A real spring, sampled into a CSS `linear()` easing. */
export function springMotion(stiffness: number, damping: number, mass = 1): StyleMotion {
  const speed = Math.sqrt(stiffness / mass);
  const ratio = damping / (2 * Math.sqrt(stiffness * mass));
  const at = (t: number): number => {
    if (ratio >= 1) return 1 - Math.exp(-speed * t) * (1 + speed * t);
    const swing = speed * Math.sqrt(1 - ratio * ratio);
    return (
      1 -
      Math.exp(-ratio * speed * t) *
        (Math.cos(swing * t) + ((ratio * speed) / swing) * Math.sin(swing * t))
    );
  };
  let end = 0;
  for (let step = 0; step < 300; step += 1) {
    if (Math.abs(1 - at(step / 100)) > 0.004) end = step / 100;
  }
  const points = Array.from({ length: SAMPLES + 1 }, (_, i) =>
    i === SAMPLES ? 1 : at((end * i) / SAMPLES),
  );
  return {
    css: `linear(${points.map((point) => Number(point.toFixed(4))).join(", ")})`,
    ms: Math.round(end * 1000),
    points,
  };
}

export function bezierMotion(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  ms: number,
): StyleMotion {
  const curve = (a: number, b: number, t: number): number =>
    3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  const points = Array.from({ length: SAMPLES + 1 }, (_, i) => {
    if (i === SAMPLES) return 1;
    let low = 0;
    let high = 1;
    for (let step = 0; step < 24; step += 1) {
      const middle = (low + high) / 2;
      if (curve(x1, x2, middle) < i / SAMPLES) low = middle;
      else high = middle;
    }
    return curve(y1, y2, low);
  });
  return { css: `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`, ms, points };
}
