import type { Point, RealFunction } from '../math/evaluate';

export interface SampleOptions {
  from: number;
  to: number;
  /** Number of intervals, usually one per pixel. */
  count: number;
  /** Jumps smaller than this are drawn as they are. */
  tolerance: number;
}

const BISECTIONS = 40;

/**
 * Samples a function into unbroken pieces. Jumps and poles split the curve, and
 * the edges of the domain are located exactly, so √x starts on the axis.
 */
export function sampleFunction(fn: RealFunction, options: SampleOptions): Point[][] {
  const { from, to, count, tolerance } = options;
  const pieces: Point[][] = [];
  let piece: Point[] = [];
  const finish = () => {
    if (piece.length > 0) pieces.push(piece);
    piece = [];
  };

  let previous: Point = { x: from, y: fn(from) };
  if (Number.isFinite(previous.y)) piece.push(previous);

  for (let index = 1; index <= count; index += 1) {
    const x = from + ((to - from) * index) / count;
    const current: Point = { x, y: fn(x) };
    const wasDefined = Number.isFinite(previous.y);
    const isDefined = Number.isFinite(current.y);

    if (wasDefined && isDefined) {
      const gap =
        Math.abs(current.y - previous.y) > tolerance
          ? findJump(fn, previous, current, tolerance)
          : undefined;
      if (gap) {
        piece.push(gap.before);
        finish();
        piece.push(gap.after);
      }
      piece.push(current);
    } else if (wasDefined) {
      piece.push(findEdge(fn, previous, current.x));
      finish();
    } else if (isDefined) {
      piece.push(findEdge(fn, current, previous.x), current);
    }
    previous = current;
  }
  finish();
  return pieces;
}

/**
 * Halves the interval towards the larger change. A continuous function gets
 * arbitrarily close, while a jump or a pole keeps its distance.
 */
function findJump(
  fn: RealFunction,
  left: Point,
  right: Point,
  tolerance: number,
): { before: Point; after: Point } | undefined {
  let before = left;
  let after = right;
  for (let round = 0; round < BISECTIONS; round += 1) {
    const x = (before.x + after.x) / 2;
    if (x === before.x || x === after.x) break;
    const middle: Point = { x, y: fn(x) };
    if (!Number.isFinite(middle.y)) {
      return { before: findEdge(fn, before, x), after: findEdge(fn, after, x) };
    }
    if (Math.abs(middle.y - before.y) > Math.abs(after.y - middle.y)) after = middle;
    else before = middle;
    if (Math.abs(after.y - before.y) <= tolerance / 2) return undefined;
  }
  return { before, after };
}

/** Walks from a defined point towards an undefined x and returns the last defined point. */
function findEdge(fn: RealFunction, defined: Point, undefinedX: number): Point {
  let inside = defined;
  let outside = undefinedX;
  for (let round = 0; round < BISECTIONS; round += 1) {
    const x = (inside.x + outside) / 2;
    const y = fn(x);
    if (Number.isFinite(y)) inside = { x, y };
    else outside = x;
  }
  return inside;
}
