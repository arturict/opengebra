import type { Point } from '../math/evaluate';

/** The visible part of the plane. Both axes share one scale, so circles stay round. */
export interface View {
  centerX: number;
  centerY: number;
  /** CSS pixels per unit. */
  scale: number;
}

export interface Size {
  width: number;
  height: number;
}

export const DEFAULT_VIEW: Readonly<View> = { centerX: 0, centerY: 0, scale: 50 };
export const MIN_SCALE = 1e-4;
export const MAX_SCALE = 1e7;
/** Beyond this, neighbouring pixels stop being distinct floating point numbers. */
export const MAX_CENTER = 1e6;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function clampView(view: View): View {
  return {
    centerX: clamp(view.centerX, -MAX_CENTER, MAX_CENTER),
    centerY: clamp(view.centerY, -MAX_CENTER, MAX_CENTER),
    scale: clamp(view.scale, MIN_SCALE, MAX_SCALE),
  };
}

export function toScreen(point: Point, view: View, size: Size): Point {
  return {
    x: size.width / 2 + (point.x - view.centerX) * view.scale,
    y: size.height / 2 - (point.y - view.centerY) * view.scale,
  };
}

export function toWorld(point: Point, view: View, size: Size): Point {
  return {
    x: view.centerX + (point.x - size.width / 2) / view.scale,
    y: view.centerY - (point.y - size.height / 2) / view.scale,
  };
}

/** Zooms by `factor` while the world point under `anchor` stays where it is. */
export function zoomAt(view: View, size: Size, anchor: Point, factor: number): View {
  const fixed = toWorld(anchor, view, size);
  const scale = clamp(view.scale * factor, MIN_SCALE, MAX_SCALE);
  return clampView({
    centerX: fixed.x - (anchor.x - size.width / 2) / scale,
    centerY: fixed.y + (anchor.y - size.height / 2) / scale,
    scale,
  });
}

export function panBy(view: View, dx: number, dy: number): View {
  return clampView({
    ...view,
    centerX: view.centerX - dx / view.scale,
    centerY: view.centerY + dy / view.scale,
  });
}

export interface GridStep {
  major: number;
  /** How many minor squares fit into one major square. */
  divisions: number;
}

/** Picks a 1, 2 or 5 times power of ten so labels are at least `minPixels` apart. */
export function gridStep(scale: number, minPixels = 80): GridStep {
  const raw = minPixels / scale;
  const power = 10 ** Math.floor(Math.log10(raw));
  const factor = [1, 2, 5, 10].find((candidate) => candidate * power >= raw * (1 - 1e-9)) ?? 10;
  return { major: factor * power, divisions: factor === 2 ? 4 : 5 };
}

export function formatTick(value: number, step: number): string {
  if (value === 0) return '0';
  if (Math.abs(value) >= 1e6 || step < 1e-5) {
    return String(Number(value.toPrecision(8)))
      .replace('-', '−')
      .replace('e+', 'e');
  }
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  return value.toFixed(decimals).replace('-', '−');
}

/** The finest round value a pixel can stand for. Dragged points snap to it. */
export function pixelPrecision(scale: number): number {
  return 10 ** Math.floor(Math.log10(4 / scale));
}

export function roundTo(value: number, precision: number): number {
  return Number((Math.round(value / precision) * precision).toPrecision(12));
}
