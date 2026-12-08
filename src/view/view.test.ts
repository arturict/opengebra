import { describe, expect, it } from 'vitest';
import { clipLine } from './clip';
import { sampleFunction } from './sample';
import { formatTick, gridStep, panBy, toScreen, toWorld, zoomAt } from './viewport';

const size = { width: 800, height: 600 };
const view = { centerX: 2, centerY: -1, scale: 40 };

describe('viewport', () => {
  it('converts between world and screen', () => {
    expect(toScreen({ x: 2, y: -1 }, view, size)).toEqual({ x: 400, y: 300 });
    expect(toWorld(toScreen({ x: 5, y: 3 }, view, size), view, size)).toEqual({ x: 5, y: 3 });
  });

  it('keeps the point under the cursor fixed while zooming', () => {
    const anchor = { x: 123, y: 456 };
    const zoomed = zoomAt(view, size, anchor, 1.7);
    const before = toWorld(anchor, view, size);
    const after = toWorld(anchor, zoomed, size);
    expect(after.x).toBeCloseTo(before.x, 10);
    expect(after.y).toBeCloseTo(before.y, 10);
  });

  it('moves the plane with the pointer', () => {
    expect(panBy(view, 40, 40)).toEqual({ centerX: 1, centerY: 0, scale: 40 });
  });

  it('labels the grid with round numbers', () => {
    expect(gridStep(80).major).toBe(1);
    expect(gridStep(50).major).toBe(2);
    expect(gridStep(8000).major).toBeCloseTo(0.01);
    expect(formatTick(-1.5, 0.5)).toBe('−1.5');
    expect(formatTick(0.30000000000000004, 0.1)).toBe('0.3');
    expect(formatTick(200, 100)).toBe('200');
  });
});

describe('sampleFunction', () => {
  const options = { from: -5, to: 5, count: 501, tolerance: 0.1 };

  it('draws continuous functions in one piece, even steep ones', () => {
    expect(sampleFunction((x) => x ** 2, options)).toHaveLength(1);
    expect(sampleFunction((x) => x ** 9, options)).toHaveLength(1);
  });

  it('splits at poles and jumps', () => {
    expect(sampleFunction((x) => 1 / x, options)).toHaveLength(2);
    expect(sampleFunction(Math.tan, options)).toHaveLength(5);
    expect(sampleFunction(Math.floor, { ...options, from: -1.5, to: 1.5 })).toHaveLength(4);
  });

  it('finds the edge of the domain', () => {
    const [piece, ...rest] = sampleFunction(Math.sqrt, options);
    expect(rest).toEqual([]);
    expect(piece?.[0]?.x).toBeCloseTo(0, 9);
  });

  it('returns nothing for undefined functions', () => {
    expect(sampleFunction(() => NaN, options)).toEqual([]);
  });
});

describe('clipLine', () => {
  it('extends a line to the edges of the canvas', () => {
    expect(clipLine({ x: 100, y: 300 }, { x: 101, y: 300 }, size)).toEqual([
      { x: 0, y: 300 },
      { x: 800, y: 300 },
    ]);
  });

  it('drops lines that miss the canvas', () => {
    expect(clipLine({ x: -10, y: 0 }, { x: -10, y: 5 }, size)).toBeUndefined();
  });
});
