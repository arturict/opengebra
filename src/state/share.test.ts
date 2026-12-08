import { describe, expect, it } from 'vitest';
import { evaluateEntries } from '../math/evaluate';
import { MAX_INPUT_LENGTH } from '../math/parser';
import { createEntry, documentFrom, MAX_ENTRIES, nextColor, type DocumentState } from './document';
import { EXAMPLES } from './examples';
import { decodeHash, encodeHash } from './share';

const withoutIds = (state: DocumentState | undefined) =>
  state && { ...state, entries: state.entries.map(({ text, color, visible }) => ({ text, color, visible })) };

const pack = (value: unknown) => `#s=${btoa(JSON.stringify(value))}`;

describe('share links', () => {
  it('restores entries, colours, visibility and view', () => {
    const state: DocumentState = {
      entries: [createEntry('f(x) = sin(x)', 3), createEntry('A = (1, 2)', 7, false)],
      view: { centerX: -1.25, centerY: 4, scale: 80 },
    };
    expect(withoutIds(decodeHash(encodeHash(state)))).toEqual(withoutIds(state));
  });

  it('survives unicode and an empty document', () => {
    const state = documentFrom(['y = 2π·x²', 'α = √(2)', 'not valid 🙂']);
    expect(withoutIds(decodeHash(encodeHash(state)))).toEqual(withoutIds(state));
    expect(decodeHash(encodeHash(documentFrom([])))?.entries).toEqual([]);
  });

  it('only uses characters that are safe in a URL', () => {
    expect(encodeHash(documentFrom(['y = x^2 + ÿÿÿ>>>???']))).toMatch(/^#s=[A-Za-z0-9_-]+$/);
  });

  it.each([
    '',
    '#',
    '#about',
    '#s=',
    '#s=%%%',
    '#s=AAAA',
    pack(null),
    pack([]),
    pack({ v: 2, e: [], w: [0, 0, 50] }),
    pack({ v: 1, e: 'x', w: [0, 0, 50] }),
    pack({ v: 1, e: [[42, 0, 1]], w: [0, 0, 50] }),
    pack({ v: 1, e: [], w: [0, 'a', 50] }),
    pack({ v: 1, e: [] }),
  ])('rejects %j', (hash) => {
    expect(decodeHash(hash)).toBeUndefined();
  });

  it('limits what a link can contain', () => {
    const entries = Array.from({ length: MAX_ENTRIES + 50 }, () => ['x'.repeat(999), 99, 1]);
    const state = decodeHash(pack({ v: 1, e: entries, w: [1e99, 0, 0] }));
    expect(state?.entries).toHaveLength(MAX_ENTRIES);
    expect(state?.entries[0]?.text).toHaveLength(MAX_INPUT_LENGTH);
    expect(state?.entries[0]?.color).toBe(0);
    expect(state?.view.scale).toBeGreaterThan(0);
    expect(state?.view.centerX).toBeLessThan(1e99);
  });
});

describe('examples', () => {
  it.each(EXAMPLES)('$title has no errors', ({ entries }) => {
    expect(evaluateEntries(entries).filter((result) => !result.ok)).toEqual([]);
  });
});

describe('nextColor', () => {
  it('cycles through colours and reuses freed ones', () => {
    const { entries } = documentFrom(['1', '2', '3']);
    expect(nextColor(entries)).toBe(3);
    expect(nextColor(entries.filter((entry) => entry.color !== 1))).toBe(1);
  });
});
