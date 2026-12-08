import { documentFrom, type DocumentState } from './document';

export interface Example {
  title: string;
  entries: string[];
  view?: { centerX: number; centerY: number; scale: number };
}

export const EXAMPLES: readonly Example[] = [
  {
    title: 'First look',
    entries: [
      'f(x) = sin(x) * x',
      'a = slider(-2, 2, 0.1, 0.4)',
      'g(x) = a*x^2 - 3',
      'A = (-4, 3)',
      'B = (3, 4)',
      'l = line(A, B)',
      'c = circle(A, 2)',
    ],
  },
  {
    title: 'Parabola in vertex form',
    entries: [
      'a = slider(-3, 3, 0.1, 1)',
      'h = slider(-5, 5, 0.5, 1)',
      'k = slider(-5, 5, 0.5, -2)',
      'f(x) = a*(x - h)^2 + k',
      'S = (h, k)',
      'x = h',
    ],
  },
  {
    title: 'Triangle and its medians',
    entries: [
      'A = (-4, -2)',
      'B = (5, -1)',
      'C = (0, 4)',
      'c = segment(A, B)',
      'a = segment(B, C)',
      'b = segment(C, A)',
      'm_a = segment(A, midpoint(B, C))',
      'm_b = segment(B, midpoint(C, A))',
      'm_c = segment(C, midpoint(A, B))',
    ],
  },
  {
    title: 'Sine wave',
    entries: [
      'A = slider(0, 4, 0.1, 2)',
      'w = slider(0.1, 5, 0.1, 1)',
      'p = slider(-pi, pi, 0.1, 0)',
      'f(x) = A*sin(w*x + p)',
      'y = sin(x)',
    ],
  },
  {
    title: 'Tangent to a curve',
    entries: [
      'f(x) = x^3/6 - x',
      't = slider(-4, 4, 0.1, 2.5)',
      'm = (f(t + 0.0001) - f(t - 0.0001)) / 0.0002',
      'T = (t, f(t))',
      'g(x) = m*(x - t) + f(t)',
    ],
  },
  {
    title: 'Unit circle',
    entries: [
      't = slider(0, 6.28, 0.01, 0.9)',
      'O = (0, 0)',
      'u = circle(O, 1)',
      'P = (cos(t), sin(t))',
      'r = segment(O, P)',
      's = segment((cos(t), 0), P)',
      'y = sin(x)',
    ],
    view: { centerX: 0, centerY: 0, scale: 160 },
  },
];

export function loadExample(example: Example): DocumentState {
  return documentFrom(example.entries, example.view);
}
