/**
 * A length only CSS can work out, written as the function that does: a bar's
 * height another part of the page keeps in a custom property
 * (`'var(--bar-height, 0px)'`), or a sum of two of them (`'calc(...)'`). The
 * web writes it as it is; native has no such function and draws nothing for it.
 */
export type BoxLengthExpression = `${'calc' | 'var' | 'min' | 'max' | 'clamp' | 'env'}(${string})`;

const EXPRESSION = /^(?:calc|var|min|max|clamp|env)\(/u;

export const isLengthExpression = (value: unknown): value is BoxLengthExpression =>
  typeof value === 'string' && EXPRESSION.test(value);
