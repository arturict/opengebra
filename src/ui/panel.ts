import type { Evaluation, MathObject } from '../math/evaluate';
import { MAX_INPUT_LENGTH } from '../math/parser';
import { formatNumber } from '../math/rewrite';
import type { Entry } from '../state/document';
import { icon } from './dom';

export interface PanelCallbacks {
  onEdit: (id: number, text: string) => void;
  onToggle: (id: number) => void;
  onDelete: (id: number) => void;
  onSlide: (id: number, value: number) => void;
}

/** Errors wait until typing pauses, so half-finished input is not marked wrong. */
const ERROR_DELAY_MS = 800;

/** The list of entries. Rows are reused, so focus survives every update. */
export class Panel {
  private readonly rows = new Map<number, Row>();

  constructor(
    private readonly list: HTMLElement,
    private readonly newInput: HTMLInputElement,
    private readonly callbacks: PanelCallbacks,
  ) {}

  update(entries: readonly Entry[], evaluations: readonly Evaluation[]): void {
    const ids = new Set(entries.map((entry) => entry.id));
    for (const [id, row] of this.rows) {
      if (ids.has(id)) continue;
      row.destroy();
      this.rows.delete(id);
    }

    entries.forEach((entry, index) => {
      const evaluation = evaluations[index];
      if (!evaluation) return;
      let row = this.rows.get(entry.id);
      if (!row) {
        row = new Row(entry.id, this.callbacks, () => this.focusAfter(entry.id));
        this.rows.set(entry.id, row);
      }
      if (this.list.children[index] !== row.element) {
        this.list.insertBefore(row.element, this.list.children[index] ?? null);
      }
      row.update(entry, evaluation);
    });
  }

  /** Focuses the entry at this position, or the empty line after the last one. */
  focusAt(index: number): void {
    const element = this.list.children[index];
    const row = [...this.rows.values()].find((candidate) => candidate.element === element);
    (row?.input ?? this.newInput).focus();
  }

  private focusAfter(id: number): void {
    const element = this.rows.get(id)?.element;
    if (element) this.focusAt([...this.list.children].indexOf(element) + 1);
  }
}

class Row {
  readonly element = document.createElement('li');
  readonly input = document.createElement('input');
  private readonly toggle = document.createElement('button');
  private readonly remove = document.createElement('button');
  private readonly detail = document.createElement('p');
  private readonly sliderBox = document.createElement('div');
  private readonly slider = document.createElement('input');
  private readonly sliderMin = document.createElement('span');
  private readonly sliderMax = document.createElement('span');
  private error = '';
  private errorTimer = 0;

  constructor(id: number, callbacks: PanelCallbacks, onEnter: () => void) {
    this.element.className = 'entry';

    this.toggle.type = 'button';
    this.toggle.className = 'swatch';
    this.toggle.append(document.createElement('span'));
    this.toggle.addEventListener('click', () => callbacks.onToggle(id));

    this.input.type = 'text';
    this.input.className = 'entry-input';
    this.input.maxLength = MAX_INPUT_LENGTH;
    this.input.autocomplete = 'off';
    this.input.autocapitalize = 'off';
    this.input.spellcheck = false;
    this.input.addEventListener('input', () => {
      window.clearTimeout(this.errorTimer);
      this.errorTimer = window.setTimeout(() => this.showError(), ERROR_DELAY_MS);
      callbacks.onEdit(id, this.input.value);
    });
    this.input.addEventListener('blur', () => this.showError());
    this.input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      this.showError();
      onEnter();
    });

    this.remove.type = 'button';
    this.remove.className = 'icon-button entry-remove';
    this.remove.append(icon('close'));
    this.remove.addEventListener('click', () => callbacks.onDelete(id));

    this.detail.id = `entry-${id}-detail`;
    this.detail.className = 'entry-detail';
    this.detail.hidden = true;
    this.input.setAttribute('aria-describedby', this.detail.id);

    this.slider.type = 'range';
    this.slider.addEventListener('input', () => callbacks.onSlide(id, this.slider.valueAsNumber));
    this.sliderBox.className = 'entry-slider';
    this.sliderBox.hidden = true;
    this.sliderBox.append(this.sliderMin, this.slider, this.sliderMax);

    this.element.append(this.toggle, this.input, this.remove, this.sliderBox, this.detail);
  }

  update(entry: Entry, evaluation: Evaluation): void {
    if (this.input.value !== entry.text) this.input.value = entry.text;
    const label = evaluation.name ?? (entry.text.trim() || 'empty entry');
    this.input.setAttribute('aria-label', `Entry ${label}`);
    this.remove.setAttribute('aria-label', `Delete ${label}`);
    this.remove.title = 'Delete';

    const object = evaluation.ok ? evaluation.object : undefined;
    const isDrawn = object !== undefined && object.type !== 'number' && object.type !== 'slider';
    this.element.style.setProperty('--object', `var(--object-${entry.color})`);
    this.element.classList.toggle('is-off', isDrawn && !entry.visible);
    this.toggle.classList.toggle('is-value', !isDrawn);
    this.toggle.disabled = !isDrawn;
    this.toggle.setAttribute('aria-pressed', String(isDrawn && entry.visible));
    this.toggle.setAttribute('aria-label', `Show ${label}`);
    this.toggle.title = !isDrawn ? '' : entry.visible ? 'Hide' : 'Show';

    this.updateSlider(object, label);

    this.error = evaluation.ok ? '' : evaluation.error;
    const isTyping = document.activeElement === this.input && this.errorTimer !== 0;
    if (object) {
      window.clearTimeout(this.errorTimer);
      this.errorTimer = 0;
      this.setDetail(describe(object), false);
    } else if (!isTyping) {
      this.showError();
    } else if (!this.element.classList.contains('has-error')) {
      this.setDetail('', false);
    }
  }

  destroy(): void {
    window.clearTimeout(this.errorTimer);
    this.element.remove();
  }

  private updateSlider(object: MathObject | undefined, label: string): void {
    this.sliderBox.hidden = object?.type !== 'slider';
    if (object?.type !== 'slider') return;
    const { min, max, step, value } = object;
    this.slider.min = String(min);
    this.slider.max = String(max);
    this.slider.step = String(step);
    this.slider.value = String(value);
    this.slider.setAttribute('aria-label', `Value of ${label}`);
    this.sliderMin.textContent = display(min);
    this.sliderMax.textContent = display(max);
  }

  private showError(): void {
    window.clearTimeout(this.errorTimer);
    this.errorTimer = 0;
    if (this.error) this.setDetail(this.error, true);
  }

  private setDetail(text: string, isError: boolean): void {
    if (this.detail.textContent !== text) this.detail.textContent = text;
    this.detail.hidden = text === '';
    this.element.classList.toggle('has-error', isError);
    this.input.setAttribute('aria-invalid', String(isError));
  }
}

const display = (value: number) => formatNumber(value, 5).replace('-', '−');

/** What the entry text does not already say. */
function describe(object: MathObject): string {
  switch (object.type) {
    case 'number':
    case 'slider':
      return `= ${display(object.value)}`;
    case 'point':
      return object.draggable ? '' : `= (${display(object.x)}, ${display(object.y)})`;
    case 'segment':
      return `Length ${display(Math.hypot(object.a.x - object.b.x, object.a.y - object.b.y))}`;
    case 'circle':
      return `Radius ${display(object.radius)}`;
    case 'line': {
      const slope = (object.b.y - object.a.y) / (object.b.x - object.a.x);
      return Number.isFinite(slope) ? `Slope ${display(slope)}` : 'Vertical';
    }
    case 'function':
      return '';
  }
}
