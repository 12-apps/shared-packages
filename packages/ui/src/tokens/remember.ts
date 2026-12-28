/**
 * Answers kept by key: a style function asks for the same colours on every render. Past `most` it starts over, so a
 * host that picks colours live cannot grow it without end.
 */
export const remember = <T>(most: number): ((key: string, calculate: () => T) => T) => {
  const answers = new Map<string, T>();
  return (key, calculate) => {
    const known = answers.get(key);
    if (known !== undefined) return known;
    const answer = calculate();
    if (answers.size >= most) answers.clear();
    answers.set(key, answer);
    return answer;
  };
};
