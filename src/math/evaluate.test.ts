import { describe, expect, it } from 'vitest';
import { evaluateEntries, snap, type MathObject } from './evaluate';

function objectOf(...sources: string[]): MathObject {
  const result = evaluateEntries(sources).at(-1);
  if (!result?.ok) throw new Error(result?.error ?? 'no entries');
  return result.object;
}

function valueOf(...sources: string[]): number {
  const object = objectOf(...sources);
  if (object.type !== 'number') throw new Error(`expected a number, got ${object.type}`);
  return object.value;
}

function functionOf(...sources: string[]): (x: number) => number {
  const object = objectOf(...sources);
  if (object.type !== 'function') throw new Error(`expected a function, got ${object.type}`);
  return object.fn;
}

function errorOf(...sources: string[]): string {
  const result = evaluateEntries(sources).at(-1);
  if (!result || result.ok) throw new Error('expected an error');
  return result.error;
}

describe('arithmetic', () => {
  it.each([
    ['1 + 2 * 3', 7],
    ['10 - 4 - 3', 3],
    ['12 / 3 / 2', 2],
    ['-3^2', -9],
    ['(-3)^2', 9],
    ['2^3^2', 512],
    ['2^-1', 0.5],
    ['--4', 4],
    ['1.5e2 + .5', 150.5],
    ['2(3 + 4)', 14],
    ['(1 + 1)(2 + 3)', 10],
    ['1/2(4)', 2],
    ['2pi', 2 * Math.PI],
    ['2π', 2 * Math.PI],
    ['3² × 2 − 1', 17],
    ['6 ÷ 4', 1.5],
    ['√(16)', 4],
    ['2e', 2 * Math.E],
  ])('%s = %d', (source, expected) => {
    expect(valueOf(source)).toBeCloseTo(expected, 12);
  });

  it.each([
    ['sin(pi/2)', 1],
    ['ln(e^3)', 3],
    ['log(1000)', 3],
    ['log(8, 2)', 3],
    ['cbrt(-27)', -3],
    ['mod(-1, 3)', 2],
    ['max(1, 5, 3)', 5],
    ['min(4, 2)', 2],
  ])('%s = %d', (source, expected) => {
    expect(valueOf(source)).toBeCloseTo(expected, 12);
  });
});

describe('functions', () => {
  it('reads y =, f(x) = and bare expressions in x', () => {
    expect(functionOf('y = x^2 - 3')(4)).toBe(13);
    expect(functionOf('f(x) = sin(x) * x')(2)).toBeCloseTo(Math.sin(2) * 2);
    expect(functionOf('2x + 1')(3)).toBe(7);
  });

  it('uses the variable named in the definition', () => {
    expect(functionOf('a = 10', 'f(a) = a + 1')(2)).toBe(3);
  });

  it('calls other functions, whatever their order', () => {
    expect(functionOf('f(x) = x + 1', 'g(x) = f(f(x))^2')(1)).toBe(9);
    const [first] = evaluateEntries(['g(x) = 2f(x)', 'f(x) = x + 1']);
    expect(first?.ok && first.object.type === 'function' && first.object.fn(1)).toBe(4);
  });

  it('multiplies a number by parentheses instead of calling it', () => {
    expect(functionOf('a = 3', 'f(x) = a(x + 1)')(1)).toBe(6);
  });

  it('follows the slider value', () => {
    expect(functionOf('a = slider(-5, 5, 1, 2)', 'g(x) = a*x^2')(3)).toBe(18);
    expect(functionOf('a = slider(-5, 5, 1, -1)', 'g(x) = a*x^2')(3)).toBe(-9);
  });
});

describe('geometry', () => {
  const points = ['A = (1, 2)', 'B = (4, -2)'];

  it('creates points and knows which ones can be dragged', () => {
    expect(objectOf('A = (1, 2)')).toEqual({ type: 'point', x: 1, y: 2, draggable: true });
    expect(objectOf('a = 2', 'P = (a, a^2)')).toEqual({
      type: 'point',
      x: 2,
      y: 4,
      draggable: false,
    });
  });

  it('builds lines and segments', () => {
    const ends = { a: { x: 1, y: 2 }, b: { x: 4, y: -2 } };
    expect(objectOf(...points, 'l = line(A, B)')).toEqual({ type: 'line', ...ends });
    expect(objectOf('segment((1, 2), (4, -2))')).toEqual({ type: 'segment', ...ends });
    expect(objectOf('x = 3')).toEqual({ type: 'line', a: { x: 3, y: 0 }, b: { x: 3, y: 1 } });
  });

  it('builds circles from a radius or a second point', () => {
    const center = { x: 1, y: 2 };
    expect(objectOf(...points, 'c = circle(A, 2)')).toEqual({ type: 'circle', center, radius: 2 });
    expect(objectOf(...points, 'c = circle(A, B)')).toEqual({ type: 'circle', center, radius: 5 });
  });

  it('measures distances and finds midpoints', () => {
    expect(valueOf(...points, 'd = distance(A, B) * 2')).toBe(10);
    expect(objectOf(...points, 'M = midpoint(A, B)')).toMatchObject({ x: 2.5, y: 0 });
    expect(functionOf('f(x) = distance((x, 0), (0, 3))')(4)).toBe(5);
  });
});

describe('sliders', () => {
  it('starts at 1 when possible and fills in the step', () => {
    expect(objectOf('a = slider(-5, 5, 1)')).toEqual({
      type: 'slider',
      min: -5,
      max: 5,
      step: 1,
      value: 1,
    });
    expect(objectOf('a = slider(2, 4)')).toMatchObject({ step: 0.02, value: 2 });
  });

  it('snaps to steps inside the range', () => {
    expect(snap(0.34, 0, 1, 0.1)).toBe(0.3);
    expect(snap(99, 0, 10, 3)).toBe(9);
    expect(snap(-99, -5, 5, 1)).toBe(-5);
  });
});

describe('error messages', () => {
  it.each([
    [['y = '], 'missing after'],
    [['= 3'], 'missing before'],
    [['y = (x + 1'], 'closing “)”'],
    [['y = x + 1)'], 'without a matching'],
    [['y = 2 *'], 'incomplete'],
    [['y = * 2'], 'missing before “*”'],
    [['y = x 2'], 'Unexpected “2”'],
    [['y = 1.2.3'], 'decimal points'],
    [['y = x # 2'], '“#” is not supported'],
    [['y = x = 2'], 'only one “=”'],
    [['x^2 + y^2 = 4'], 'Start with'],
    [['y = sin x'], 'with parentheses'],
    [['y = sinx'], 'sin(x)'],
    [['y = sin(x, 2)'], 'needs 1 value'],
    [['a = 2', 'y = ax'], 'a*x'],
    [['y = b*x'], 'b = slider'],
    [['c = circle(Z, 1)'], 'Z = (1, 2)'],
    [['f(t) = x'], 'variable of this function'],
    [['k = x + 1'], 'inside a function'],
    [['sin = 3'], 'built in'],
    [['e = 3'], 'built in'],
    [['A = (1, 2, 3)'], 'two coordinates'],
    [['A = (1, 2)', 'A = (3, 4)'], 'already defined'],
    [['A = (1, 2)', 'y = A + x'], 'is a point'],
    [['f(x) = x', 'y = f + 1'], 'f(x)'],
    [['A = (1, 2)', 'l = line(A)'], 'line(A, B)'],
    [['l = line((1, 1), (1, 1))'], 'two different points'],
    [['c = circle((0, 0), -1)'], 'greater than 0'],
    [['a = slider(5, 1)'], 'less than'],
    [['a = slider(1, 5, 0)'], 'step'],
    [['a = 1/0'], 'not a real number'],
    [['a = sqrt(-1)'], 'not a real number'],
  ])('%j', (sources, expected) => {
    expect(errorOf(...sources)).toContain(expected);
  });

  it('reports circular definitions instead of recursing forever', () => {
    for (const result of evaluateEntries(['a = b + 1', 'b = a + 1'])) expect(result.ok).toBe(false);
    expect(errorOf('f(x) = f(x - 1)')).toContain('depends on itself');
  });

  it('keeps errors local to the entries they affect', () => {
    const results = evaluateEntries(['A = (1,', 'l = line(A, (0, 0))', 'y = x']);
    expect(results.map((result) => result.ok)).toEqual([false, false, true]);
  });
});

describe('untrusted input', () => {
  it('does not reach JavaScript globals or prototypes', () => {
    for (const source of ['alert(1)', 'constructor', 'toString(1)', '__proto__', 'window.x']) {
      expect(evaluateEntries([source])[0]?.ok).toBe(false);
    }
  });

  it('limits nesting and length', () => {
    expect(errorOf('('.repeat(240) + '1' + ')'.repeat(240))).toContain('nested too deeply');
    expect(errorOf('-'.repeat(400) + '1')).toContain('nested too deeply');
    expect(errorOf('1+'.repeat(400) + '1')).toContain('characters');
  });

  it('refuses functions that grow exponentially', () => {
    const chain = Array.from({ length: 40 }, (_, i) => `f${i + 1}(x) = f${i}(x) + f${i}(x)`);
    const results = evaluateEntries(['f0(x) = x', ...chain]);
    expect(results[5]?.ok).toBe(true);
    expect(results.at(-1)?.ok).toBe(false);
  });
});
