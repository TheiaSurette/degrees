// cubic-bezier(.3, 1.27, .55, 1) reaches a little past the destination
// before settling. The x coordinate is elapsed time, not the curve parameter.
export function springProgress(progress: number) {
  if (progress <= 0) return 0;
  if (progress >= 1) return 1;

  let lower = 0;
  let upper = 1;
  for (let iteration = 0; iteration < 12; iteration++) {
    const t = (lower + upper) / 2;
    const u = 1 - t;
    const x = 3 * u * u * t * 0.3 + 3 * u * t * t * 0.55 + t ** 3;
    if (x < progress) lower = t;
    else upper = t;
  }

  const t = (lower + upper) / 2;
  const u = 1 - t;
  return 3 * u * u * t * 1.27 + 3 * u * t * t + t ** 3;
}
