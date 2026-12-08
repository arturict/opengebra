import type { MathObject, Point } from '../math/evaluate';
import { clipLine } from './clip';
import { sampleFunction } from './sample';
import { formatTick, gridStep, toScreen, toWorld, type Size, type View } from './viewport';

export interface Theme {
  paper: string;
  gridMinor: string;
  gridMajor: string;
  axis: string;
  label: string;
  font: string;
  colors: string[];
}

export interface DrawnObject {
  id: number;
  name?: string;
  color: number;
  object: MathObject;
}

export interface Scene {
  view: View;
  size: Size;
  objects: readonly DrawnObject[];
  theme: Theme;
  /** The point under the pointer or being dragged. */
  activeId?: number | undefined;
}

const CURVE_WIDTH = 2.5;
const POINT_RADIUS = 5.5;
/** Canvas paths misbehave with huge coordinates, so curves are cut off here. */
const MAX_PIXEL = 1e5;

export function renderScene(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const { size, theme } = scene;
  ctx.fillStyle = theme.paper;
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  drawGrid(ctx, scene);
  for (const item of scene.objects) if (item.object.type !== 'point') drawShape(ctx, scene, item);
  for (const item of scene.objects) if (item.object.type === 'point') drawPoint(ctx, scene, item);
}

/** Sharp one pixel lines need half pixel positions. */
const crisp = (value: number) => Math.round(value) + 0.5;

function drawGrid(ctx: CanvasRenderingContext2D, { view, size, theme }: Scene): void {
  const { major, divisions } = gridStep(view.scale);
  const minor = major / divisions;
  const topLeft = toWorld({ x: 0, y: 0 }, view, size);
  const bottomRight = toWorld({ x: size.width, y: size.height }, view, size);
  const columns = range(topLeft.x / minor, bottomRight.x / minor);
  const rows = range(bottomRight.y / minor, topLeft.y / minor);
  const origin = toScreen({ x: 0, y: 0 }, view, size);

  const isMajor = (index: number) => index % divisions === 0;
  const screenX = (index: number) => origin.x + index * minor * view.scale;
  const screenY = (index: number) => origin.y - index * minor * view.scale;

  ctx.lineWidth = 1;
  for (const wantMajor of [false, true]) {
    ctx.strokeStyle = wantMajor ? theme.gridMajor : theme.gridMinor;
    ctx.beginPath();
    for (const index of columns) {
      if (isMajor(index) !== wantMajor) continue;
      ctx.moveTo(crisp(screenX(index)), 0);
      ctx.lineTo(crisp(screenX(index)), size.height);
    }
    for (const index of rows) {
      if (isMajor(index) !== wantMajor) continue;
      ctx.moveTo(0, crisp(screenY(index)));
      ctx.lineTo(size.width, crisp(screenY(index)));
    }
    ctx.stroke();
  }

  ctx.strokeStyle = theme.axis;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, crisp(origin.y));
  ctx.lineTo(size.width, crisp(origin.y));
  ctx.moveTo(crisp(origin.x), 0);
  ctx.lineTo(crisp(origin.x), size.height);
  ctx.stroke();

  // Labels follow the axes, and stay at the edge when an axis is out of sight.
  ctx.font = `13px ${theme.font}`;
  ctx.fillStyle = theme.label;
  const labelY = Math.min(size.height - 20, Math.max(4, origin.y + 5));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const index of columns) {
    if (!isMajor(index) || index === 0) continue;
    text(ctx, theme, formatTick(index * minor, major), screenX(index), labelY);
  }

  ctx.textBaseline = 'middle';
  const axisIsLeft = origin.x < 48;
  ctx.textAlign = axisIsLeft ? 'left' : 'right';
  const labelX = axisIsLeft ? Math.max(6, origin.x + 7) : Math.min(size.width - 6, origin.x - 7);
  for (const index of rows) {
    if (!isMajor(index) || index === 0) continue;
    text(ctx, theme, formatTick(index * minor, major), labelX, screenY(index));
  }
  ctx.textBaseline = 'top';
  text(ctx, theme, '0', labelX, origin.y + 5);
}

function range(from: number, to: number): number[] {
  const first = Math.ceil(from);
  const length = Math.max(0, Math.floor(to) - first + 1);
  return Array.from({ length }, (_, index) => first + index);
}

/** Text with a paper-coloured outline, readable on top of grid lines and curves. */
function text(
  ctx: CanvasRenderingContext2D,
  theme: Theme,
  content: string,
  x: number,
  y: number,
): void {
  ctx.strokeStyle = theme.paper;
  ctx.lineWidth = 4;
  ctx.strokeText(content, x, y);
  ctx.fillText(content, x, y);
}

function drawShape(ctx: CanvasRenderingContext2D, scene: Scene, item: DrawnObject): void {
  const { view, size, theme } = scene;
  const { object } = item;
  const color = theme.colors[item.color] ?? theme.axis;
  ctx.strokeStyle = color;
  ctx.lineWidth = CURVE_WIDTH;
  ctx.beginPath();

  switch (object.type) {
    case 'function': {
      const left = toWorld({ x: 0, y: 0 }, view, size).x;
      const right = toWorld({ x: size.width, y: 0 }, view, size).x;
      const pieces = sampleFunction(object.fn, {
        from: left,
        to: right,
        count: Math.ceil(size.width),
        tolerance: 8 / view.scale,
      });
      for (const piece of pieces) tracePiece(ctx, piece, view, size);
      ctx.stroke();
      return;
    }
    case 'line': {
      const ends = clipLine(toScreen(object.a, view, size), toScreen(object.b, view, size), size);
      if (!ends) return;
      ctx.moveTo(ends[0].x, ends[0].y);
      ctx.lineTo(ends[1].x, ends[1].y);
      ctx.stroke();
      return;
    }
    case 'segment': {
      const a = toScreen(object.a, view, size);
      const b = toScreen(object.b, view, size);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      return;
    }
    case 'circle': {
      const center = toScreen(object.center, view, size);
      ctx.arc(center.x, center.y, object.radius * view.scale, 0, 2 * Math.PI);
      ctx.stroke();
      return;
    }
  }
}

function tracePiece(
  ctx: CanvasRenderingContext2D,
  piece: readonly Point[],
  view: View,
  size: Size,
): void {
  piece.forEach((point, index) => {
    const { x, y } = toScreen(point, view, size);
    const limited = Math.min(MAX_PIXEL, Math.max(-MAX_PIXEL, y));
    if (index === 0) ctx.moveTo(x, limited);
    ctx.lineTo(x, limited);
  });
}

function drawPoint(ctx: CanvasRenderingContext2D, scene: Scene, item: DrawnObject): void {
  const { object } = item;
  if (object.type !== 'point') return;
  const { view, size, theme } = scene;
  const { x, y } = toScreen(object, view, size);
  const color = theme.colors[item.color] ?? theme.axis;

  if (item.id === scene.activeId) {
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, POINT_RADIUS * 2.4, 0, 2 * Math.PI);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Filled points can be dragged. Hollow ones are computed from other objects.
  ctx.beginPath();
  ctx.arc(x, y, POINT_RADIUS, 0, 2 * Math.PI);
  ctx.fillStyle = object.draggable ? color : theme.paper;
  ctx.strokeStyle = object.draggable ? theme.paper : color;
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();

  if (item.name !== undefined) {
    ctx.font = `700 16px ${theme.font}`;
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    text(ctx, theme, item.name, x + 9, y - 9);
  }
}
