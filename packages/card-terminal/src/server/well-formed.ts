/**
 * A text as the database keeps it: UTF-8 has no lone UTF-16 surrogate, so a
 * driver sends U+FFFD in its place. A row's code is matched to the one asked
 * for in this form, and the JSON of several rows, where the escape would be
 * refused with every capture beside it, carries it already.
 */
export const wellFormed = (text: string): string => text.replace(/\p{Surrogate}/gu, '\uFFFD');
