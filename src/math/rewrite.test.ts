import { describe, expect, it } from 'vitest';
import { evaluateEntries } from './evaluate';
import { rewritePoint, rewriteSlider } from './rewrite';

describe('rewritePoint', () => {
  it('keeps the name and replaces the coordinates', () => {
    expect(rewritePoint('A = (1, 2)', -0.5, 3)).toBe('A = (-0.5, 3)');
    expect(rewritePoint('A=(pi, 2)', 0.1 + 0.2, -0)).toBe('A = (0.3, 0)');
    expect(rewritePoint('(1, 2)', 4, 5)).toBe('(4, 5)');
  });
});

describe('rewriteSlider', () => {
  it.each([
    ['a = slider(-5, 5, 1)', 'a = slider(-5, 5, 1, 3)'],
    ['a = slider(-5, 5, 1, 2)', 'a = slider(-5, 5, 1, 3)'],
    ['a = slider(-5, 5)', 'a = slider(-5, 5, 0.1, 3)'],
    ['a = slider(min(-5, 0), 5, 1)', 'a = slider(min(-5, 0), 5, 1, 3)'],
    ['a = (slider(-5, 5, 1))', 'a = (slider(-5, 5, 1, 3))'],
    ['slider1 = slider(-5, 5, 1)', 'slider1 = slider(-5, 5, 1, 3)'],
  ])('%s', (source, expected) => {
    const rewritten = rewriteSlider(source, 3, 0.1);
    expect(rewritten).toBe(expected);
    expect(evaluateEntries([rewritten])[0]).toMatchObject({ ok: true, object: { value: 3 } });
  });
});
