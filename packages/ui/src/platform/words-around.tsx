import * as React from 'react';

import type { TextBaseProps } from '../components/typography/Text/Text.base';

/** What a container says about the words inside it, in `Text`'s own names and values. */
export type WordsAround = Pick<TextBaseProps, 'align' | 'color' | 'ink' | 'noWrap' | 'wrapAnywhere'>;

/** A container that says what the words inside it look like. */
export interface WordsAroundProps {
  /**
   * What the `Text` and `Heading` inside look like, in `Text`'s own names and values. What one states
   * for itself wins, then the nearest box, key by key. It reaches the caller's own words, never the
   * inside of a library part, and not a bare string; but on the web `wrapAnywhere` is written on the
   * container too, and CSS hands it to everything inside. Where it comes and goes, keep it written
   * (`text={on ? words : undefined}`): a box given one it never had mounts its children again.
   */
  text?: WordsAround;
}

/** `within`: what the words of a text inside a text take, whose place in the line is that text's. Only a container that says something carries it. */
type Around = WordsAround & { within?: Pick<WordsAround, 'color' | 'ink'> };

const NOTHING: Around = {};

const AroundContext = React.createContext(NOTHING);

/** What the nearest container says; a `Text` takes from it only what it does not state itself. */
export const useWordsAround = (): Around => React.useContext(AroundContext);

/** What a `Text` draws: what it states, and for the rest what is around it. Its own lines are what it says about where they break. */
export const saidBy = (own: WordsAround & Pick<TextBaseProps, 'lines' | 'preserveLines'>, around: Around): WordsAround => {
  const { align = around.align, color = around.color, ink = around.ink, wrapAnywhere = around.wrapAnywhere, preserveLines, lines } = own;
  const { noWrap = preserveLines || lines !== undefined ? undefined : around.noWrap } = own;
  return { align, color, ink, noWrap, wrapAnywhere };
};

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
export const wordsInside = (props: WordsAroundProps, children: React.ReactNode): React.ReactNode =>
  'text' in props ? <Inside text={props.text}>{children}</Inside> : children;

/** What a library part returns: the words inside are the part's own, whatever container it stands in. */
export const ownWords = (children: React.ReactNode): React.JSX.Element => saying(NOTHING, children);

/** A text's children: they keep the container's colour and ink, and stay in the line of the text. One of raw HTML takes no child at all. */
export const inLine = <Children extends React.ReactNode>({ within }: Around, children: Children): Children | React.JSX.Element =>
  within && children ? saying(within, children) : children;
