import * as React from 'react';

import type { TextBaseProps } from '../components/typography/Text/Text.base';

/** What a container says about the words inside it, in `Text`'s own names and values. */
export type WordsAround = Pick<TextBaseProps, 'align' | 'color' | 'ink' | 'noWrap' | 'wrapAnywhere'>;

/** `within`: what the words of a text inside a text take, whose place in the line is that text's. Only a container that says something carries it. */
type Around = WordsAround & { within?: Pick<WordsAround, 'color' | 'ink'> };

const NOTHING: Around = {};

const AroundContext = React.createContext(NOTHING);

/** What the nearest container says; a `Text` takes from it only what it does not state itself. */
export const useWordsAround = (): Around => React.useContext(AroundContext);

const saying = (value: Around, children: React.ReactNode): React.JSX.Element => (
  <AroundContext.Provider value={value}>{children}</AroundContext.Provider>
);

/** Says what `text` states, and for each thing it leaves out, what the container around it says. */
function Inside({ text, children }: { text: WordsAround | undefined; children: React.ReactNode }): React.JSX.Element {
  const around = useWordsAround();
  // As a string, the same words are one value, so a container that draws again
  // redraws no `Text` for it; and a key set to `undefined` is left out.
  const own = JSON.stringify({ ...text });
  const value = React.useMemo(() => {
    const said = { ...around, ...(JSON.parse(own) as WordsAround) };
    return { ...said, within: { color: said.color, ink: said.ink } };
  }, [around, own]);
  return saying(value, children);
}

/**
 * A container's children, as they are unless its props carry `text`: a box
 * without the prop adds nothing to the tree. Written as `undefined` it still
 * counts, so turning it on and off keeps the children's state.
 */
export const wordsInside = (props: { text?: WordsAround }, children: React.ReactNode): React.ReactNode =>
  'text' in props ? <Inside text={props.text}>{children}</Inside> : children;

/** What a library part returns: the words inside are the part's own, whatever container it stands in. */
export const ownWords = (children: React.ReactNode): React.JSX.Element => saying(NOTHING, children);

/** A text's children: they keep the container's colour and ink, and stay in the line of the text. One of raw HTML takes no child at all. */
export const inLine = ({ within }: Around, children: React.ReactNode): React.ReactNode =>
  within && children ? saying(within, children) : children;
