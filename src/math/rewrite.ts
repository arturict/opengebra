import { normalize } from './parser';

/** Formats a number for entry text: plain digits, without rounding noise. */
export function formatNumber(value: number, digits = 10): string {
  const rounded = Number(value.toPrecision(digits));
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

/**
 * The entry text is the only place where state lives, so dragging a point or a
 * slider writes the new value back into it.
 */
export function rewritePoint(source: string, x: number, y: number): string {
  const equals = source.indexOf('=');
  const head = equals < 0 ? '' : `${source.slice(0, equals).trimEnd()} = `;
  return `${head}(${formatNumber(x)}, ${formatNumber(y)})`;
}

/** Sets the fourth argument of `slider(min, max, step, value)`. */
export function rewriteSlider(source: string, value: number, step: number): string {
  const text = normalize(source);
  const open = text.indexOf('(', text.indexOf('slider'));
  const { args, close } = readArguments(text, open);
  const [min = '', max = '', stepText = formatNumber(step)] = args;
  const list = [min, max, stepText, formatNumber(value)].join(', ');
  return `${text.slice(0, open + 1)}${list}${text.slice(close)}`;
}

/** Splits the call whose parenthesis is at `open` into its top-level arguments. */
function readArguments(text: string, open: number): { args: string[]; close: number } {
  const args: string[] = [];
  let depth = 0;
  let start = open + 1;
  for (let index = start; index < text.length; index += 1) {
    const char = text.charAt(index);
    if ((char === ',' || char === ')') && depth === 0) {
      args.push(text.slice(start, index).trim());
      start = index + 1;
      if (char === ')') return { args, close: index };
    }
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
  }
  return { args, close: text.length };
}
