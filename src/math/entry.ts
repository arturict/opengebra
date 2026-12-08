import { CONSTANTS, isFunctionName, isReserved } from './builtins';
import { MathError } from './errors';
import { freeNames, normalize, parseExpression, type Node } from './parser';

export type Definition =
  /** `f(t) = …`, `y = …`, or a bare expression in x. Only the first has a name. */
  | { kind: 'function'; name?: string; param: string; body: Node }
  /** `x = 3` */
  | { kind: 'vertical'; body: Node }
  /** `A = (1, 2)`, `l = line(A, B)`, or a bare value without a name. */
  | { kind: 'value'; name?: string; body: Node };

const IDENTIFIER = '[A-Za-z\\u0391-\\u03c9][A-Za-z0-9_\\u0391-\\u03c9]*';
const NAME_ONLY = new RegExp(`^${IDENTIFIER}$`);
const FUNCTION_HEAD = new RegExp(`^(${IDENTIFIER})\\s*\\(\\s*(${IDENTIFIER})\\s*\\)$`);

/** The name of the function an entry defines, found without parsing its body. */
export function definedFunctionName(source: string): string | undefined {
  const text = normalize(source);
  const equals = text.indexOf('=');
  if (equals < 0) return undefined;
  return FUNCTION_HEAD.exec(text.slice(0, equals).trim())?.[1];
}

export function parseEntry(
  source: string,
  userFunctions: ReadonlySet<string> = new Set(),
): Definition {
  const text = normalize(source);
  if (text === '') throw new MathError('Type something, like y = x^2.');

  const equals = text.indexOf('=');
  if (equals < 0) {
    const body = parseExpression(text, userFunctions);
    return freeNames(body).has('x')
      ? { kind: 'function', param: 'x', body }
      : { kind: 'value', body };
  }

  const left = text.slice(0, equals).trim();
  const right = text.slice(equals + 1).trim();
  if (left === '') throw new MathError('A name is missing before “=”.');
  if (right === '') throw new MathError('Something is missing after “=”.');
  if (right.includes('=')) throw new MathError('Use only one “=” per entry.');

  const head = FUNCTION_HEAD.exec(left);
  const name = head?.[1];
  const param = head?.[2];
  if (name !== undefined && param !== undefined) {
    if (CONSTANTS.has(param) || isFunctionName(param)) {
      throw new MathError(`“${param}” is built in. Use another variable, like ${name}(x).`);
    }
    const body = parseExpression(right, userFunctions);
    if (name === 'y') return { kind: 'function', param, body };
    assertFree(name);
    return { kind: 'function', name, param, body };
  }

  if (!NAME_ONLY.test(left)) {
    throw new MathError('Start with y =, x =, or a name, like f(x) = x^2 or A = (1, 2).');
  }

  const body = parseExpression(right, userFunctions);
  if (left === 'y') return { kind: 'function', param: 'x', body };
  if (left === 'x') return { kind: 'vertical', body };
  assertFree(left);
  return { kind: 'value', name: left, body };
}

function assertFree(name: string): void {
  if (isReserved(name)) throw new MathError(`“${name}” is built in. Choose another name.`);
}
