import type { Point } from '../math/evaluate';
import type { Size } from './viewport';

/** The part of the infinite line through a and b inside the canvas (screen pixels). */
export function clipLine(a: Point, b: Point, size: Size): [Point, Point] | undefined {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let start = -Infinity;
  let end = Infinity;
  const sides: [number, number][] = [
    [-dx, a.x],
    [dx, size.width - a.x],
    [-dy, a.y],
    [dy, size.height - a.y],
  ];
  for (const [direction, room] of sides) {
    if (direction === 0) {
      if (room < 0) return undefined;
    } else if (direction < 0) {
      start = Math.max(start, room / direction);
    } else {
      end = Math.min(end, room / direction);
    }
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) return undefined;
  return [
    { x: a.x + start * dx, y: a.y + start * dy },
    { x: a.x + end * dx, y: a.y + end * dy },
  ];
}
