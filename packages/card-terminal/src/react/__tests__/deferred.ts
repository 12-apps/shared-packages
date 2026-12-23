/** A promise the test answers when it chooses: `promise` is handed to the code, `resolve` is the answer. */
export function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  const waiting: ((value: T) => void)[] = [];
  const promise = new Promise<T>((resolve) => waiting.push(resolve));
  return { promise, resolve: (value) => waiting.forEach((answer) => answer(value)) };
}
