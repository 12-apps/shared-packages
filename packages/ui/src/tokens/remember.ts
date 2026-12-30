/**
 * Answers kept by key: a style function asks for the same colours on every render. Past `most` it starts over, so a
 * host that picks colours live cannot grow it without end. With an `owner` (a theme) they are that object's alone:
 * calculated once for it and let go with it.
 */
export const remember = <T>(most: number): ((key: string, calculate: () => T, owner?: object) => T) => {
  const kept = new WeakMap<object, Map<string, T>>();
  return (key, calculate, owner = kept) => {
    const answers = kept.get(owner) ?? new Map<string, T>();
    kept.set(owner, answers);
    const known = answers.get(key);
    if (known !== undefined) return known;
    const answer = calculate();
    if (answers.size >= most) answers.clear();
    answers.set(key, answer);
    return answer;
  };
};
