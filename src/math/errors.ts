/** A problem with what the user typed. The message is shown as is. */
export class MathError extends Error {
  override name = 'MathError';
}
