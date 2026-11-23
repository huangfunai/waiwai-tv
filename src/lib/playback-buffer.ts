/** TimeRanges may contain separate islands after seeks; only count the current island. */
export function bufferedAhead(currentTime: number, ranges: Pick<TimeRanges, 'length' | 'start' | 'end'>): number {
  for (let i = 0; i < ranges.length; i++) {
    if (ranges.start(i) <= currentTime + .1 && ranges.end(i) > currentTime) return Math.max(0, ranges.end(i) - currentTime);
  }
  return 0;
}
