import { MAX_INPUT_LENGTH } from '../math/parser';
import { DEFAULT_VIEW, type View } from '../view/viewport';

export const COLOR_COUNT = 8;
export const MAX_ENTRIES = 100;

export interface Entry {
  readonly id: number;
  readonly text: string;
  /** Index into the theme's object colours. */
  readonly color: number;
  readonly visible: boolean;
}

/** Everything that a shared link restores. */
export interface DocumentState {
  readonly entries: readonly Entry[];
  readonly view: View;
}

let nextId = 1;

export function createEntry(text: string, color: number, visible = true): Entry {
  const id = nextId;
  nextId += 1;
  return { id, text: text.slice(0, MAX_INPUT_LENGTH), color: color % COLOR_COUNT, visible };
}

/** The first colour that is used least often. */
export function nextColor(entries: readonly Entry[]): number {
  const uses = new Array<number>(COLOR_COUNT).fill(0);
  for (const entry of entries) uses[entry.color] = (uses[entry.color] ?? 0) + 1;
  return uses.indexOf(Math.min(...uses));
}

export function documentFrom(
  texts: readonly string[],
  view: Readonly<View> = DEFAULT_VIEW,
): DocumentState {
  return { entries: texts.map((text, index) => createEntry(text, index)), view: { ...view } };
}
