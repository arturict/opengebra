import type { Point } from '../math/evaluate';
import { renderScene, type DrawnObject, type Theme } from '../view/render';
import {
  panBy,
  pixelPrecision,
  roundTo,
  toScreen,
  toWorld,
  zoomAt,
  type Size,
  type View,
} from '../view/viewport';

export interface GraphCallbacks {
  getView: () => View;
  getObjects: () => readonly DrawnObject[];
  onViewChange: (view: View) => void;
  onResetView: () => void;
  onPointDrag: (id: number, position: Point) => void;
  /** The pointer position in the plane, or undefined once it leaves. */
  onHover: (position: Point | undefined) => void;
}

const HIT_RADIUS_MOUSE = 12;
const HIT_RADIUS_TOUCH = 24;
const KEYBOARD_PAN = 40;
export const ZOOM_STEP = 1.25;

/** Connects the canvas with pointer, wheel and keyboard input. */
export class Graph {
  private size: Size = { width: 1, height: 1 };
  private readonly pointers = new Map<number, Point>();
  private drag: { pointerId: number; objectId: number; offset: Point } | undefined;
  private hoveredId: number | undefined;
  private theme: Theme | undefined;
  private frame = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: GraphCallbacks,
  ) {
    new ResizeObserver(() => {
      this.measure();
      // Resizing clears the canvas, so draw before the browser paints.
      this.draw();
    }).observe(canvas);

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerEnd);
    canvas.addEventListener('pointercancel', this.onPointerEnd);
    canvas.addEventListener('pointerleave', () => {
      if (this.pointers.size > 0) return;
      this.hoveredId = undefined;
      this.callbacks.onHover(undefined);
      this.requestDraw();
    });
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('keydown', this.onKeyDown);
  }

  setTheme(theme: Theme): void {
    this.theme = theme;
    this.requestDraw();
  }

  requestDraw(): void {
    if (this.frame !== 0) return;
    this.frame = requestAnimationFrame(() => this.draw());
  }

  zoom(factor: number): void {
    const center = { x: this.size.width / 2, y: this.size.height / 2 };
    this.callbacks.onViewChange(zoomAt(this.callbacks.getView(), this.size, center, factor));
  }

  /** The current picture, at least at double resolution so it prints well. */
  async toPng(): Promise<Blob> {
    const output = document.createElement('canvas');
    this.paint(output, Math.max(2, window.devicePixelRatio));
    return new Promise((resolve, reject) => {
      output.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('The browser could not create the image.'));
      }, 'image/png');
    });
  }

  private measure(): void {
    this.size = {
      width: Math.max(1, this.canvas.clientWidth),
      height: Math.max(1, this.canvas.clientHeight),
    };
  }

  private draw(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.paint(this.canvas, window.devicePixelRatio);
  }

  private paint(target: HTMLCanvasElement, ratio: number): void {
    const ctx = target.getContext('2d');
    if (!ctx || !this.theme) return;
    const width = Math.round(this.size.width * ratio);
    const height = Math.round(this.size.height * ratio);
    if (target.width !== width || target.height !== height) {
      target.width = width;
      target.height = height;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    renderScene(ctx, {
      view: this.callbacks.getView(),
      size: this.size,
      objects: this.callbacks.getObjects(),
      theme: this.theme,
      activeId: target === this.canvas ? (this.drag?.objectId ?? this.hoveredId) : undefined,
    });
  }

  private locate(event: MouseEvent): Point {
    const bounds = this.canvas.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }

  private findPoint(at: Point, radius: number): { id: number; screen: Point } | undefined {
    let best: { id: number; screen: Point } | undefined;
    let bestDistance = radius;
    for (const { id, object } of this.callbacks.getObjects()) {
      if (object.type !== 'point' || !object.draggable) continue;
      const screen = toScreen(object, this.callbacks.getView(), this.size);
      const distance = Math.hypot(screen.x - at.x, screen.y - at.y);
      if (distance <= bestDistance) {
        best = { id, screen };
        bestDistance = distance;
      }
    }
    return best;
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    const at = this.locate(event);
    this.canvas.setPointerCapture(event.pointerId);
    this.pointers.set(event.pointerId, at);

    if (this.pointers.size > 1) {
      this.drag = undefined;
    } else {
      const radius = event.pointerType === 'mouse' ? HIT_RADIUS_MOUSE : HIT_RADIUS_TOUCH;
      const hit = this.findPoint(at, radius);
      if (hit) {
        // Keep the grab offset, otherwise the point jumps under the finger.
        const offset = { x: hit.screen.x - at.x, y: hit.screen.y - at.y };
        this.drag = { pointerId: event.pointerId, objectId: hit.id, offset };
      }
    }
    this.canvas.dataset.cursor = this.drag ? 'point' : 'pan';
    this.requestDraw();
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    const at = this.locate(event);
    const view = this.callbacks.getView();
    const previous = this.pointers.get(event.pointerId);

    if (!previous) {
      const hovered = this.findPoint(at, HIT_RADIUS_MOUSE)?.id;
      if (hovered !== this.hoveredId) {
        this.hoveredId = hovered;
        this.requestDraw();
      }
      this.canvas.dataset.cursor = hovered === undefined ? '' : 'point';
    } else if (this.drag?.pointerId === event.pointerId) {
      const { objectId, offset } = this.drag;
      const target = toWorld({ x: at.x + offset.x, y: at.y + offset.y }, view, this.size);
      const precision = pixelPrecision(view.scale);
      this.callbacks.onPointDrag(objectId, {
        x: roundTo(target.x, precision),
        y: roundTo(target.y, precision),
      });
    } else {
      const other = [...this.pointers].find(([id]) => id !== event.pointerId)?.[1];
      this.callbacks.onViewChange(
        other ? this.pinch(view, previous, at, other) : panBy(view, at.x - previous.x, at.y - previous.y),
      );
    }

    if (previous) this.pointers.set(event.pointerId, at);
    this.callbacks.onHover(toWorld(at, this.callbacks.getView(), this.size));
  };

  /** One finger moved while the other one rests: follow their middle and distance. */
  private pinch(view: View, previous: Point, at: Point, other: Point): View {
    const before = Math.hypot(previous.x - other.x, previous.y - other.y);
    const after = Math.hypot(at.x - other.x, at.y - other.y);
    const moved = panBy(view, (at.x - previous.x) / 2, (at.y - previous.y) / 2);
    const middle = { x: (at.x + other.x) / 2, y: (at.y + other.y) / 2 };
    return before > 0 && after > 0 ? zoomAt(moved, this.size, middle, after / before) : moved;
  }

  private readonly onPointerEnd = (event: PointerEvent): void => {
    if (!this.pointers.delete(event.pointerId)) return;
    if (this.drag?.pointerId === event.pointerId) this.drag = undefined;
    if (this.pointers.size === 0) this.canvas.dataset.cursor = '';
    if (event.pointerType !== 'mouse') this.callbacks.onHover(undefined);
    this.requestDraw();
  };

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 30 : event.deltaY;
    // Trackpad pinches arrive as ctrl + wheel with much smaller steps.
    const speed = event.ctrlKey ? 0.01 : 0.0016;
    const factor = Math.exp(-Math.max(-300, Math.min(300, pixels)) * speed);
    const at = this.locate(event);
    this.callbacks.onViewChange(zoomAt(this.callbacks.getView(), this.size, at, factor));
    this.callbacks.onHover(toWorld(at, this.callbacks.getView(), this.size));
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const pan = (dx: number, dy: number) =>
      this.callbacks.onViewChange(panBy(this.callbacks.getView(), dx, dy));
    switch (event.key) {
      case 'ArrowLeft':
        pan(KEYBOARD_PAN, 0);
        break;
      case 'ArrowRight':
        pan(-KEYBOARD_PAN, 0);
        break;
      case 'ArrowUp':
        pan(0, KEYBOARD_PAN);
        break;
      case 'ArrowDown':
        pan(0, -KEYBOARD_PAN);
        break;
      case '+':
      case '=':
        this.zoom(ZOOM_STEP);
        break;
      case '-':
        this.zoom(1 / ZOOM_STEP);
        break;
      case '0':
        this.callbacks.onResetView();
        break;
      default:
        return;
    }
    event.preventDefault();
  };
}
