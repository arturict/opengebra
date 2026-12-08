import { BUILTINS, CONSTANTS, GEOMETRY_FUNCTIONS } from './builtins';
import { definedFunctionName, parseEntry, type Definition } from './entry';
import { MathError } from './errors';
import { freeNames, type Node } from './parser';

export interface Point {
  x: number;
  y: number;
}

export type RealFunction = (value: number) => number;

export type MathObject =
  | { type: 'function'; fn: RealFunction; cost: number }
  | { type: 'point'; x: number; y: number; draggable: boolean }
  | { type: 'line'; a: Point; b: Point }
  | { type: 'segment'; a: Point; b: Point }
  | { type: 'circle'; center: Point; radius: number }
  | { type: 'number'; value: number }
  | { type: 'slider'; min: number; max: number; step: number; value: number };

export type Evaluation =
  | { ok: true; name?: string; object: MathObject }
  | { ok: false; name?: string; error: string };

/**
 * Functions that call functions multiply their work (f1 = f0 + f0, f2 = f1 + f1, …),
 * so a short link could otherwise freeze the tab.
 */
const MAX_COST = 5000;

interface Scope {
  resolve: (name: string) => MathObject;
  isDefined: (name: string) => boolean;
  /** The function variable, if the expression is inside a function. */
  param?: string;
  cost: number;
}

const KIND_LABEL: Record<MathObject['type'], string> = {
  function: 'a function',
  point: 'a point',
  line: 'a line',
  segment: 'a segment',
  circle: 'a circle',
  number: 'a number',
  slider: 'a slider',
};

/** Evaluates all entries together. Order does not matter; errors stay per entry. */
export function evaluateEntries(sources: readonly string[]): Evaluation[] {
  const userFunctions = new Set<string>();
  for (const source of sources) {
    const name = definedFunctionName(source);
    if (name !== undefined) userFunctions.add(name);
  }

  const owners = new Map<string, number>();
  const definitions = sources.map((source, index): Definition | MathError => {
    try {
      const definition = parseEntry(source, userFunctions);
      const name = definition.kind === 'vertical' ? undefined : definition.name;
      if (name !== undefined) {
        if (owners.has(name)) {
          return new MathError(`“${name}” is already defined. Choose another name.`);
        }
        owners.set(name, index);
      }
      return definition;
    } catch (error) {
      return asMathError(error);
    }
  });

  const results = new Map<number, MathObject | MathError>();
  const inProgress = new Set<number>();

  const evaluateAt = (index: number): MathObject | MathError => {
    const known = results.get(index);
    if (known) return known;
    const definition = definitions[index];
    if (!definition) return new MathError('This entry does not exist.');
    let result: MathObject | MathError;
    if (definition instanceof MathError) {
      result = definition;
    } else {
      inProgress.add(index);
      try {
        result = evaluateDefinition(definition, { resolve, isDefined: (n) => owners.has(n), cost: 0 });
      } catch (error) {
        result = asMathError(error);
      }
      inProgress.delete(index);
    }
    results.set(index, result);
    return result;
  };

  const resolve = (name: string): MathObject => {
    const index = owners.get(name);
    if (index === undefined) throw new MathError(unknownNameMessage(name, (n) => owners.has(n)));
    if (inProgress.has(index)) throw new MathError(`“${name}” depends on itself.`);
    const result = evaluateAt(index);
    if (result instanceof MathError) throw new MathError(`“${name}” has an error. Fix it first.`);
    return result;
  };

  return definitions.map((definition, index): Evaluation => {
    const result = evaluateAt(index);
    const name =
      definition instanceof MathError || definition.kind === 'vertical'
        ? undefined
        : definition.name;
    const label = name === undefined ? {} : { name };
    return result instanceof MathError
      ? { ok: false, ...label, error: result.message }
      : { ok: true, ...label, object: result };
  });
}

function asMathError(error: unknown): MathError {
  if (error instanceof MathError) return error;
  throw error;
}

function unknownNameMessage(
  name: string,
  isDefined: (name: string) => boolean,
  param?: string,
): string {
  if (name === 'x' && param !== undefined) {
    return `The variable of this function is “${param}”, so “x” cannot be used here.`;
  }
  if (name === 'x') return '“x” only works inside a function. Write f(x) = … or y = ….';
  if (name === 'y') return '“y” can only be used as y = …, at the start of an entry.';

  const prefix = [...BUILTINS.keys()]
    .filter((builtin) => name.startsWith(builtin))
    .sort((a, b) => b.length - a.length)[0];
  if (prefix !== undefined && name.length > prefix.length) {
    return `“${name}” is not defined. Did you mean ${prefix}(${name.slice(prefix.length)})?`;
  }
  const letters = [...name];
  const isKnown = (letter: string) =>
    letter === (param ?? 'x') || CONSTANTS.has(letter) || isDefined(letter);
  if (letters.length > 1 && letters.every(isKnown)) {
    return `“${name}” is not defined. To multiply, write ${letters.join('*')}.`;
  }
  const example = /^[A-Z]/.test(name) ? `${name} = (1, 2)` : `${name} = slider(-5, 5, 0.1)`;
  return `“${name}” is not defined. Add it first, for example ${example}.`;
}

function evaluateDefinition(definition: Definition, scope: Scope): MathObject {
  switch (definition.kind) {
    case 'function': {
      const inner: Scope = { ...scope, param: definition.param };
      const fn = compileNumber(definition.body, inner);
      return { type: 'function', fn, cost: inner.cost };
    }
    case 'vertical': {
      const x = constant(definition.body, scope, 'The position');
      return { type: 'line', a: { x, y: 0 }, b: { x, y: 1 } };
    }
    case 'value':
      return evaluateValue(definition.body, scope);
  }
}

function evaluateValue(node: Node, scope: Scope): MathObject {
  if (node.type === 'call') {
    switch (node.name) {
      case 'line':
      case 'segment': {
        const [first, second] = expectArgs(node, 2, 2, `${node.name}(A, B)`);
        const a = constantPoint(first, scope);
        const b = constantPoint(second, scope);
        if (a.x === b.x && a.y === b.y) {
          throw new MathError(`A ${node.name} needs two different points.`);
        }
        return { type: node.name, a, b };
      }
      case 'circle': {
        const [first, second] = expectArgs(node, 2, 2, 'circle(A, 2) or circle(A, B)');
        const center = constantPoint(first, scope);
        const radius = isPointLike(second, scope)
          ? distance(center, constantPoint(second, scope))
          : constant(second, scope, 'The radius');
        if (radius <= 0) throw new MathError('The radius must be greater than 0.');
        return { type: 'circle', center, radius };
      }
      case 'slider':
        return evaluateSlider(node, scope);
    }
  }

  if (isPointLike(node, scope)) {
    const draggable = node.type === 'tuple' && freeNamesExceptConstants(node).length === 0;
    return { type: 'point', ...constantPoint(node, scope), draggable };
  }
  if (node.type === 'name' && !CONSTANTS.has(node.name)) {
    const object = scope.resolve(node.name);
    if (object.type !== 'number' && object.type !== 'slider') return object;
  }
  return { type: 'number', value: constant(node, scope, 'The result') };
}

function evaluateSlider(node: Node & { type: 'call' }, scope: Scope): MathObject {
  const args = expectArgs(node, 2, 4, 'slider(min, max, step)');
  if (args.some((arg) => freeNamesExceptConstants(arg).length > 0)) {
    throw new MathError('Slider limits must be plain numbers, like slider(-5, 5, 0.1).');
  }
  const min = constant(args[0], scope, 'The minimum');
  const max = constant(args[1], scope, 'The maximum');
  if (min >= max) throw new MathError('The slider minimum must be less than its maximum.');
  const step = args[2] ? constant(args[2], scope, 'The step') : (max - min) / 100;
  if (step <= 0) throw new MathError('The slider step must be greater than 0.');
  const wanted = args[3] ? constant(args[3], scope, 'The value') : 1;
  return { type: 'slider', min, max, step, value: snap(wanted, min, max, step) };
}

/** Clamps to the range and rounds to the nearest step, like a range input does. */
export function snap(value: number, min: number, max: number, step: number): number {
  const steps = Math.round((Math.min(max, Math.max(min, value)) - min) / step);
  const lastStep = Math.floor((max - min) / step + 1e-9);
  return Number((min + Math.min(steps, lastStep) * step).toPrecision(12));
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function freeNamesExceptConstants(node: Node): string[] {
  return [...freeNames(node)].filter((name) => !CONSTANTS.has(name));
}

/** Checks the argument count. The first two are always present in geometry calls. */
function expectArgs(
  node: Node & { type: 'call' },
  min: number,
  max: number,
  usage: string,
): [Node, Node, ...Node[]] {
  const [first, second, ...rest] = node.args;
  if (!first || !second || node.args.length < min || node.args.length > max) {
    throw new MathError(`Write ${usage}.`);
  }
  return [first, second, ...rest];
}

function isPointLike(node: Node, scope: Scope): boolean {
  if (node.type === 'tuple') return true;
  if (node.type === 'call') return node.name === 'midpoint';
  if (node.type !== 'name' || node.name === scope.param || CONSTANTS.has(node.name)) return false;
  return scope.resolve(node.name).type === 'point';
}

function constant(node: Node, scope: Scope, what: string): number {
  const value = compileNumber(node, scope)(NaN);
  if (!Number.isFinite(value)) throw new MathError(`${what} is not a real number.`);
  return value;
}

function constantPoint(node: Node, scope: Scope): Point {
  const compiled = compilePoint(node, scope);
  const x = compiled.x(NaN);
  const y = compiled.y(NaN);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new MathError('A coordinate is not a real number.');
  }
  return { x, y };
}

function compilePoint(node: Node, scope: Scope): { x: RealFunction; y: RealFunction } {
  if (node.type === 'tuple') {
    return { x: compileNumber(node.items[0], scope), y: compileNumber(node.items[1], scope) };
  }
  if (node.type === 'call' && node.name === 'midpoint') {
    const [first, second] = expectArgs(node, 2, 2, 'midpoint(A, B)');
    const a = compilePoint(first, scope);
    const b = compilePoint(second, scope);
    return { x: (t) => (a.x(t) + b.x(t)) / 2, y: (t) => (a.y(t) + b.y(t)) / 2 };
  }
  if (node.type === 'name' && node.name !== scope.param && !CONSTANTS.has(node.name)) {
    const object = scope.resolve(node.name);
    if (object.type === 'point') return { x: () => object.x, y: () => object.y };
    throw new MathError(`“${node.name}” is ${KIND_LABEL[object.type]}, but a point is needed here.`);
  }
  throw new MathError('A point is needed here, like A or (1, 2).');
}

/** Turns an expression into a closure over the function variable. Never uses eval. */
function compileNumber(node: Node, scope: Scope): RealFunction {
  scope.cost += 1;
  if (scope.cost > MAX_COST) throw new MathError('This function is too complex to draw.');

  switch (node.type) {
    case 'number': {
      const { value } = node;
      return () => value;
    }
    case 'name':
      return compileName(node.name, scope);
    case 'negate': {
      const operand = compileNumber(node.operand, scope);
      return (t) => -operand(t);
    }
    case 'binary': {
      const left = compileNumber(node.left, scope);
      const right = compileNumber(node.right, scope);
      switch (node.operator) {
        case '+':
          return (t) => left(t) + right(t);
        case '-':
          return (t) => left(t) - right(t);
        case '*':
          return (t) => left(t) * right(t);
        case '/':
          return (t) => left(t) / right(t);
        case '^':
          return (t) => left(t) ** right(t);
      }
      break;
    }
    case 'call':
      return compileCall(node, scope);
    case 'tuple':
      throw new MathError('A point cannot be used in a calculation.');
  }
}

function compileName(name: string, scope: Scope): RealFunction {
  if (name === scope.param) return (t) => t;
  const builtin = CONSTANTS.get(name);
  if (builtin !== undefined) return () => builtin;

  if (!scope.isDefined(name)) {
    throw new MathError(unknownNameMessage(name, scope.isDefined, scope.param));
  }

  const object = scope.resolve(name);
  if (object.type === 'number' || object.type === 'slider') {
    const { value } = object;
    return () => value;
  }
  if (object.type === 'function') {
    throw new MathError(`“${name}” is a function. Write ${name}(${scope.param ?? '2'}).`);
  }
  throw new MathError(`“${name}” is ${KIND_LABEL[object.type]}, but a number is needed here.`);
}

function compileCall(node: Node & { type: 'call' }, scope: Scope): RealFunction {
  const { name } = node;

  if (name === 'distance') {
    const [first, second] = expectArgs(node, 2, 2, 'distance(A, B)');
    const a = compilePoint(first, scope);
    const b = compilePoint(second, scope);
    return (t) => Math.hypot(a.x(t) - b.x(t), a.y(t) - b.y(t));
  }
  if (GEOMETRY_FUNCTIONS.has(name)) {
    throw new MathError(`${name}(…) must be an entry of its own, not part of a calculation.`);
  }

  const builtin = BUILTINS.get(name);
  if (builtin) {
    const { minArgs, maxArgs, apply } = builtin;
    if (node.args.length < minArgs || node.args.length > maxArgs) {
      const expected = minArgs === maxArgs ? `${minArgs}` : `${minArgs} to ${maxArgs}`;
      const noun = maxArgs === 1 ? 'value' : 'values';
      throw new MathError(`${name} needs ${expected} ${noun} in its parentheses.`);
    }
    const args = node.args.map((arg) => compileNumber(arg, scope));
    const [first, second] = args;
    if (first && args.length === 1) return (t) => apply(first(t));
    if (first && second && args.length === 2) return (t) => apply(first(t), second(t));
    return (t) => apply(...args.map((arg) => arg(t)));
  }

  const callee = scope.resolve(name);
  const [argument, ...extra] = node.args;
  if (!argument || extra.length > 0) {
    throw new MathError(`${name} needs 1 value in its parentheses.`);
  }
  if (callee.type !== 'function') throw new MathError(`“${name}” is not a function.`);
  scope.cost += callee.cost;
  const inner = compileNumber(argument, scope);
  const { fn } = callee;
  return (t) => fn(inner(t));
}
