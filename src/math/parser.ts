import { isFunctionName } from './builtins';
import { MathError } from './errors';

export type BinaryOperator = '+' | '-' | '*' | '/' | '^';

export type Node =
  | { type: 'number'; value: number }
  | { type: 'name'; name: string }
  | { type: 'negate'; operand: Node }
  | { type: 'binary'; operator: BinaryOperator; left: Node; right: Node }
  | { type: 'call'; name: string; args: Node[] }
  | { type: 'tuple'; items: [Node, Node] };

type Token =
  | { type: 'number'; value: number; text: string }
  | { type: 'name'; text: string }
  | { type: 'symbol'; text: string };

/** Keeps recursion shallow enough that hostile links cannot overflow the stack. */
const MAX_DEPTH = 100;
export const MAX_INPUT_LENGTH = 500;

const NUMBER = /(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
const NAME = /[A-Za-zΑ-ω][A-Za-z0-9_Α-ω]*/y;

const REPLACEMENTS: Record<string, string> = {
  '×': '*',
  '·': '*',
  '⋅': '*',
  '÷': '/',
  '−': '-',
  '–': '-',
  '²': '^2 ',
  '³': '^3 ',
  π: ' pi ',
  '√': ' sqrt ',
};

/** Maps typographic maths characters to the plain syntax the parser reads. */
export function normalize(source: string): string {
  return source.replace(/[×·⋅÷−–²³π√]/g, (char) => REPLACEMENTS[char] ?? char).trim();
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;

  while (index < source.length) {
    const char = source.charAt(index);
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    NUMBER.lastIndex = index;
    const number = NUMBER.exec(source)?.[0];
    if (number !== undefined) {
      index += number.length;
      if (source.charAt(index) === '.') {
        throw new MathError(`“${number}.” has too many decimal points.`);
      }
      tokens.push({ type: 'number', value: Number(number), text: number });
      continue;
    }

    NAME.lastIndex = index;
    const name = NAME.exec(source)?.[0];
    if (name !== undefined) {
      tokens.push({ type: 'name', text: name });
      index += name.length;
      continue;
    }

    if ('+-*/^(),'.includes(char)) {
      tokens.push({ type: 'symbol', text: char });
      index += 1;
      continue;
    }

    throw new MathError(`The character “${char}” is not supported.`);
  }

  return tokens;
}

/**
 * Recursive descent parser. From loosest to tightest:
 *
 *   sum      = product (('+' | '-') product)*
 *   product  = unary (('*' | '/' | implicit) unary)*
 *   unary    = ('+' | '-') unary | power
 *   power    = primary ('^' unary)?
 *   primary  = number | name | call | '(' sum (',' sum)? ')'
 */
class Parser {
  private index = 0;
  private depth = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly userFunctions: ReadonlySet<string>,
  ) {}

  parse(): Node {
    const node = this.sum();
    const rest = this.tokens[this.index];
    if (rest?.text === ')') throw new MathError('There is a “)” without a matching “(”.');
    if (rest?.text === ',') {
      throw new MathError('Unexpected “,”. Write points in parentheses, like (1, 2).');
    }
    if (rest) throw new MathError(`Unexpected “${rest.text}”.`);
    return node;
  }

  private isNext(text: string): boolean {
    const token = this.tokens[this.index];
    return token?.type === 'symbol' && token.text === text;
  }

  private accept(text: string): boolean {
    if (!this.isNext(text)) return false;
    this.index += 1;
    return true;
  }

  private closeParenthesis(): void {
    if (!this.accept(')')) {
      const token = this.tokens[this.index];
      throw new MathError(
        token ? `Expected “)” before “${token.text}”.` : 'A closing “)” is missing.',
      );
    }
  }

  private sum(): Node {
    this.enter();
    let left = this.product();
    for (;;) {
      const operator = this.accept('+') ? '+' : this.accept('-') ? '-' : undefined;
      if (!operator) break;
      left = { type: 'binary', operator, left, right: this.product() };
    }
    this.depth -= 1;
    return left;
  }

  private product(): Node {
    let left = this.unary();
    for (;;) {
      if (this.accept('*')) {
        left = { type: 'binary', operator: '*', left, right: this.unary() };
      } else if (this.accept('/')) {
        left = { type: 'binary', operator: '/', left, right: this.unary() };
      } else if (this.startsImplicitFactor()) {
        left = { type: 'binary', operator: '*', left, right: this.power() };
      } else {
        return left;
      }
    }
  }

  /** `2x`, `2(x + 1)` and `x sin(x)` multiply; `x 2` is more likely a typo. */
  private startsImplicitFactor(): boolean {
    return this.tokens[this.index]?.type === 'name' || this.isNext('(');
  }

  private unary(): Node {
    this.enter();
    let node: Node;
    if (this.accept('-')) node = { type: 'negate', operand: this.unary() };
    else if (this.accept('+')) node = this.unary();
    else node = this.power();
    this.depth -= 1;
    return node;
  }

  private power(): Node {
    const base = this.primary();
    if (!this.accept('^')) return base;
    // The exponent is a unary, which makes ^ right associative and allows 2^-x.
    return { type: 'binary', operator: '^', left: base, right: this.unary() };
  }

  private primary(): Node {
    const token = this.tokens[this.index];
    if (!token) throw new MathError('The expression is incomplete.');

    if (token.type === 'number') {
      this.index += 1;
      return { type: 'number', value: token.value };
    }

    if (token.type === 'name') {
      this.index += 1;
      const isFunction = isFunctionName(token.text) || this.userFunctions.has(token.text);
      if (isFunction && this.accept('(')) {
        return { type: 'call', name: token.text, args: this.callArguments() };
      }
      if (isFunctionName(token.text)) {
        throw new MathError(`Write ${token.text} with parentheses, like ${token.text}(…).`);
      }
      return { type: 'name', name: token.text };
    }

    if (this.accept('(')) {
      const first = this.sum();
      if (this.accept(',')) {
        const second = this.sum();
        if (this.isNext(',')) throw new MathError('A point has two coordinates, like (1, 2).');
        this.closeParenthesis();
        return { type: 'tuple', items: [first, second] };
      }
      this.closeParenthesis();
      return first;
    }

    if (token.text === ')') {
      throw new MathError('Something is missing before “)”.');
    }
    throw new MathError(`Something is missing before “${token.text}”.`);
  }

  private callArguments(): Node[] {
    if (this.accept(')')) return [];
    const args = [this.sum()];
    while (this.accept(',')) args.push(this.sum());
    this.closeParenthesis();
    return args;
  }

  private enter(): void {
    this.depth += 1;
    if (this.depth > MAX_DEPTH) throw new MathError('The expression is nested too deeply.');
  }
}

/**
 * Parses one expression. `userFunctions` holds the names defined as functions
 * elsewhere, so that `f(2)` is a call while `a(2)` multiplies.
 */
export function parseExpression(
  source: string,
  userFunctions: ReadonlySet<string> = new Set(),
): Node {
  if (source.length > MAX_INPUT_LENGTH) {
    throw new MathError(`Entries can have up to ${MAX_INPUT_LENGTH} characters.`);
  }
  return new Parser(tokenize(normalize(source)), userFunctions).parse();
}

/** Every name the expression refers to, not counting called functions. */
export function freeNames(node: Node, names = new Set<string>()): Set<string> {
  switch (node.type) {
    case 'number':
      break;
    case 'name':
      names.add(node.name);
      break;
    case 'negate':
      freeNames(node.operand, names);
      break;
    case 'binary':
      freeNames(node.left, names);
      freeNames(node.right, names);
      break;
    case 'call':
      for (const arg of node.args) freeNames(arg, names);
      break;
    case 'tuple':
      for (const item of node.items) freeNames(item, names);
      break;
  }
  return names;
}
