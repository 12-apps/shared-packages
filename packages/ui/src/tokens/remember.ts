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

/** {@link remember} for what one theme object answers: calculated once for a theme and let go with it. */
export const rememberFor = <T>(most: number): ((theme: object, key: string, calculate: () => T) => T) => {
  const themes = new WeakMap<object, (key: string, calculate: () => T) => T>();
  return (theme, key, calculate) => {
    const own = themes.get(theme) ?? remember<T>(most);
    themes.set(theme, own);
    return own(key, calculate);
  };
};
