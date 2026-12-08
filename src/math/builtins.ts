export interface Builtin {
  minArgs: number;
  maxArgs: number;
  apply: (...args: number[]) => number;
}

const unary = (apply: (value: number) => number): Builtin => ({ minArgs: 1, maxArgs: 1, apply });

/** Numeric functions available in every expression. */
export const BUILTINS: ReadonlyMap<string, Builtin> = new Map<string, Builtin>([
  ['sin', unary(Math.sin)],
  ['cos', unary(Math.cos)],
  ['tan', unary(Math.tan)],
  ['asin', unary(Math.asin)],
  ['acos', unary(Math.acos)],
  ['atan', unary(Math.atan)],
  ['sinh', unary(Math.sinh)],
  ['cosh', unary(Math.cosh)],
  ['tanh', unary(Math.tanh)],
  ['sqrt', unary(Math.sqrt)],
  ['cbrt', unary(Math.cbrt)],
  ['exp', unary(Math.exp)],
  ['ln', unary(Math.log)],
  ['log2', unary(Math.log2)],
  [
    'log',
    {
      minArgs: 1,
      maxArgs: 2,
      apply: (value, base) =>
        base === undefined ? Math.log10(value) : Math.log(value) / Math.log(base),
    },
  ],
  ['abs', unary(Math.abs)],
  ['sign', unary(Math.sign)],
  ['floor', unary(Math.floor)],
  ['ceil', unary(Math.ceil)],
  ['round', unary(Math.round)],
  ['mod', { minArgs: 2, maxArgs: 2, apply: (a, b) => a - b * Math.floor(a / b) }],
  ['min', { minArgs: 1, maxArgs: 10, apply: Math.min }],
  ['max', { minArgs: 1, maxArgs: 10, apply: Math.max }],
]);

export const CONSTANTS: ReadonlyMap<string, number> = new Map([
  ['pi', Math.PI],
  ['tau', 2 * Math.PI],
  ['e', Math.E],
]);

/** Functions that take points. `distance` gives a number, the others an object. */
export const GEOMETRY_FUNCTIONS: ReadonlySet<string> = new Set([
  'line',
  'segment',
  'circle',
  'midpoint',
  'distance',
  'slider',
]);

export function isFunctionName(name: string): boolean {
  return BUILTINS.has(name) || GEOMETRY_FUNCTIONS.has(name);
}

/** Names an entry cannot define. */
export function isReserved(name: string): boolean {
  return name === 'x' || name === 'y' || CONSTANTS.has(name) || isFunctionName(name);
}
