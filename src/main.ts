import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import './styles.css';
import { evaluateEntries, snap, type Evaluation } from './math/evaluate';
import { formatNumber, rewritePoint, rewriteSlider } from './math/rewrite';
import {
  createEntry,
  documentFrom,
  MAX_ENTRIES,
  nextColor,
  type DocumentState,
  type Entry,
} from './state/document';
import { EXAMPLES, loadExample } from './state/examples';
import { decodeHash, encodeHash } from './state/share';
import { getElement } from './ui/dom';
import { Graph, ZOOM_STEP } from './ui/graph';
import { Panel } from './ui/panel';
import { currentTheme, initTheme, readCanvasTheme, toggleTheme } from './ui/theme';
import { Toast } from './ui/toast';
import type { DrawnObject } from './view/render';
import { DEFAULT_VIEW, pixelPrecision, type View } from './view/viewport';

const HASH_DELAY_MS = 300;

const newEntryForm = getElement('new-entry', HTMLFormElement);
const newEntryInput = getElement('new-entry-input', HTMLInputElement);
const newEntryError = getElement('new-entry-error', HTMLElement);
const emptyHint = getElement('empty-hint', HTMLElement);
const readout = getElement('readout', HTMLElement);
const clearButton = getElement('clear', HTMLButtonElement);
const themeButton = getElement('theme', HTMLButtonElement);
const helpDialog = getElement('help-dialog', HTMLDialogElement);
const examplesMenu = getElement('examples-menu', HTMLElement);
const examplesButton = getElement('examples', HTMLButtonElement);
const toast = new Toast(getElement('toast', HTMLElement));

let state: DocumentState = initialState();
let evaluations: Evaluation[] = [];
let objects: DrawnObject[] = [];
let hashTimer = 0;

const panel = new Panel(getElement('entries', HTMLElement), newEntryInput, {
  onEdit: (id, text) => updateEntry(id, (entry) => ({ ...entry, text })),
  onToggle: (id) => updateEntry(id, (entry) => ({ ...entry, visible: !entry.visible })),
  onDelete: (id) => {
    const index = state.entries.findIndex((entry) => entry.id === id);
    const previous = state;
    setState({ ...state, entries: state.entries.filter((entry) => entry.id !== id) });
    panel.focusAt(Math.min(index, state.entries.length));
    offerUndo('Entry deleted', previous);
  },
  onSlide: (id, value) => {
    const object = objectOf(id);
    if (object?.type !== 'slider') return;
    const { min, max, step } = object;
    updateEntry(id, (entry) => ({
      ...entry,
      text: rewriteSlider(entry.text, snap(value, min, max, step), step),
    }));
  },
});

const graph = new Graph(getElement('graph', HTMLCanvasElement), {
  getView: () => state.view,
  getObjects: () => objects,
  onViewChange: setView,
  onResetView: () => setView({ ...DEFAULT_VIEW }),
  onPointDrag: (id, { x, y }) =>
    updateEntry(id, (entry) => ({ ...entry, text: rewritePoint(entry.text, x, y) })),
  onHover: (position) => {
    if (!position) {
      readout.textContent = '';
      return;
    }
    const decimals = Math.min(12, Math.max(0, -Math.log10(pixelPrecision(state.view.scale))));
    const format = (value: number) =>
      (Math.abs(value) >= 1e7 ? formatNumber(value, 6) : value.toFixed(Math.round(decimals)))
        .replace(/^-(?=[0.]*$)/, '')
        .replace('-', '−');
    readout.textContent = `(${format(position.x)}, ${format(position.y)})`;
  },
});

function initialState(): DocumentState {
  const shared = decodeHash(location.hash);
  if (shared) return shared;
  const [first] = EXAMPLES;
  return first ? loadExample(first) : documentFrom([]);
}

function objectOf(id: number) {
  const evaluation = evaluations[state.entries.findIndex((entry) => entry.id === id)];
  return evaluation?.ok ? evaluation.object : undefined;
}

function setState(next: DocumentState): void {
  state = next;
  evaluations = evaluateEntries(state.entries.map((entry) => entry.text));
  objects = state.entries.flatMap((entry, index): DrawnObject[] => {
    const evaluation = evaluations[index];
    if (!evaluation?.ok || !entry.visible) return [];
    const { object, name } = evaluation;
    return [{ id: entry.id, color: entry.color, object, ...(name === undefined ? {} : { name }) }];
  });
  panel.update(state.entries, evaluations);
  emptyHint.hidden = state.entries.length > 0;
  clearButton.disabled = state.entries.length === 0;
  graph.requestDraw();
  scheduleHash();
}

function updateEntry(id: number, change: (entry: Entry) => Entry): void {
  const entries = state.entries.map((entry) => (entry.id === id ? change(entry) : entry));
  setState({ ...state, entries });
}

/** Moving the view does not change any object, so nothing is evaluated again. */
function setView(view: View): void {
  state = { ...state, view };
  graph.requestDraw();
  scheduleHash();
}

/** Browsers limit how often the URL may change, so wait for a pause. */
function scheduleHash(): void {
  window.clearTimeout(hashTimer);
  hashTimer = window.setTimeout(writeHash, HASH_DELAY_MS);
}

function writeHash(): void {
  window.clearTimeout(hashTimer);
  history.replaceState(null, '', encodeHash(state));
}

function offerUndo(message: string, previous: DocumentState): void {
  toast.show(message, {
    label: 'Undo',
    run: () => setState(previous),
  });
}

/** Adds the entry, or explains under the input why it does not work yet. */
function addEntry(text: string): void {
  if (text.trim() === '') return;
  let error: string | undefined;
  if (state.entries.length >= MAX_ENTRIES) {
    error = `A graph can have up to ${MAX_ENTRIES} entries.`;
  } else {
    const result = evaluateEntries([...state.entries.map((entry) => entry.text), text]).at(-1);
    if (result && !result.ok) error = result.error;
  }
  showNewEntryError(error ?? '');
  if (error !== undefined) return;

  setState({
    ...state,
    entries: [...state.entries, createEntry(text.trim(), nextColor(state.entries))],
  });
  newEntryInput.value = '';
  newEntryForm.scrollIntoView({ block: 'nearest' });
}

function showNewEntryError(message: string): void {
  newEntryError.textContent = message;
  newEntryError.hidden = message === '';
  newEntryInput.setAttribute('aria-invalid', String(message !== ''));
}

async function copyLink(): Promise<void> {
  writeHash();
  try {
    await navigator.clipboard.writeText(location.href);
    toast.show('Link copied');
  } catch {
    toast.show('The browser blocked copying. Copy the link from the address bar instead.');
  }
}

async function savePng(): Promise<void> {
  try {
    const url = URL.createObjectURL(await graph.toPng());
    const link = document.createElement('a');
    link.href = url;
    link.download = 'opengebra.png';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    toast.show('Image saved');
  } catch {
    toast.show('The image could not be created. Try a smaller window.');
  }
}

function applyTheme(): void {
  graph.setTheme(readCanvasTheme());
  const isDark = currentTheme() === 'dark';
  themeButton.setAttribute('aria-label', isDark ? 'Use light theme' : 'Use dark theme');
  themeButton.title = isDark ? 'Light theme' : 'Dark theme';
}

function buildExamplesMenu(): void {
  for (const example of EXAMPLES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = example.title;
    button.addEventListener('click', () => {
      const previous = state;
      examplesMenu.hidePopover();
      setState(loadExample(example));
      showNewEntryError('');
      offerUndo(`Opened “${example.title}”`, previous);
    });
    examplesMenu.append(button);
  }
  examplesMenu.addEventListener('beforetoggle', () => {
    const { left, bottom } = examplesButton.getBoundingClientRect();
    examplesMenu.style.left = `${Math.max(8, Math.min(left, window.innerWidth - 248))}px`;
    examplesMenu.style.top = `${bottom + 6}px`;
  });
}

newEntryForm.addEventListener('submit', (event) => {
  event.preventDefault();
  addEntry(newEntryInput.value);
});
newEntryInput.addEventListener('input', () => showNewEntryError(''));

clearButton.addEventListener('click', () => {
  const previous = state;
  setState({ ...state, entries: [] });
  newEntryInput.focus();
  offerUndo('All entries deleted', previous);
});

getElement('copy-link', HTMLButtonElement).addEventListener('click', () => void copyLink());
getElement('save-png', HTMLButtonElement).addEventListener('click', () => void savePng());
getElement('zoom-in', HTMLButtonElement).addEventListener('click', () => graph.zoom(ZOOM_STEP));
getElement('zoom-out', HTMLButtonElement).addEventListener('click', () => graph.zoom(1 / ZOOM_STEP));
getElement('reset-view', HTMLButtonElement).addEventListener('click', () =>
  setView({ ...DEFAULT_VIEW }),
);
getElement('help', HTMLButtonElement).addEventListener('click', () => helpDialog.showModal());
helpDialog.addEventListener('click', (event) => {
  if (event.target === helpDialog) helpDialog.close();
});
themeButton.addEventListener('click', () => {
  toggleTheme();
  applyTheme();
});

window.addEventListener('hashchange', () => {
  const shared = decodeHash(location.hash);
  if (shared) setState(shared);
  else toast.show('This link is not valid. Your current graph is unchanged.');
});

initTheme(applyTheme);
buildExamplesMenu();
setState(state);
applyTheme();
// The canvas does not redraw by itself once the web font arrives.
void document.fonts.load('13px "Atkinson Hyperlegible"').then(() => graph.requestDraw());
void document.fonts.load('700 16px "Atkinson Hyperlegible"').then(() => graph.requestDraw());
if (location.hash.startsWith('#s=') && !decodeHash(location.hash)) {
  toast.show('This link is damaged, so the first example is shown instead.');
}
