/**
 * The top of the chart's axis: the smallest "nice" value (1, 2, 2.5 or 5 × 10ⁿ per tick) that
 * fits `max` in `ticks` steps. €15,000 → €15k (5k steps); €61,640 → €75k (25k steps).
 */
export function niceAxisTop(max: number, ticks = 3): number {
  if (!(max > 0)) return ticks * 100
  const rawStep = max / ticks
  const magnitude = 10 ** Math.floor(Math.log10(rawStep))
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= rawStep) ?? 10 * magnitude
  return step * ticks
}
