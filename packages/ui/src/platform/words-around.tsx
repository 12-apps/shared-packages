import * as React from 'react';

import type { TextBaseProps, TextOwnSize } from '../components/typography/Text/Text.base';
import type { SizeValue } from '../tokens/vocabulary';

/** What a container says about the words inside it, in `Text`'s own names and values. */
export type WordsAround = Pick<TextBaseProps, 'align' | 'color' | 'ink' | 'noWrap' | 'wrapAnywhere'> & {
  /** `Text`'s `size` in design px or as `px(N)`, never a step: a `Heading` keeps its own. */
  size?: Exclude<TextOwnSize, SizeValue>;
};

/** A container that says what the words inside it look like. */
export interface WordsAroundProps {
  /**
   * What the `Text` and `Heading` inside look like, in `Text`'s own names and values. What one states
   * for itself wins, then the nearest box, key by key. It reaches the caller's own words, never the
   * inside of a library part, and not a bare string; but on the web `wrapAnywhere` and `size` are written
   * on the container too, and CSS hands them to everything inside. Where it comes and goes, keep it written
   * (`text={on ? words : undefined}`): a box given one it never had mounts its children again.
   */
  text?: WordsAround;
}

/** A container further out breaks the words. The web box writes that in CSS, which goes on into a library part, so a part does not stop it. */
interface Breaks { breaks?: boolean }

/** `within`: what the words of a text inside a text take, whose place in the line is that text's. Only a container that says something carries it. */
type Around = WordsAround & Breaks & { within?: Pick<WordsAround, 'color' | 'ink'> & Breaks };

const NOTHING: Around = {};
const ONLY_BREAKS: Around = { breaks: true };

const AroundContext = React.createContext(NOTHING);

/** What the nearest container says; a `Text` takes from it only what it does not state itself. */
export const useWordsAround = (): Around => React.useContext(AroundContext);

/** Whether words that state `wrapAnywhere={false}` have to write it, to stop the break a container hands down; elsewhere they write nothing. */
export const keepsWhole = (own: WordsAround['wrapAnywhere'], { breaks }: Around): boolean => own === false && breaks === true;

/** What a `Text` draws: what it states, and for the rest what is around it. Its own lines are what it says about where they break. */
export const saidBy = (own: Omit<WordsAround, 'size'> & Pick<TextBaseProps, 'lines' | 'preserveLines'>, around: Around): Omit<WordsAround, 'size'> => {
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
    const stated = JSON.parse(own) as WordsAround;
    const said = { ...around, ...stated };
    const breaks = stated.wrapAnywhere === undefined ? around.breaks : Boolean(stated.wrapAnywhere);
    return { ...said, breaks, within: { color: said.color, ink: said.ink, breaks } };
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

function Own({ children }: { children: React.ReactNode }): React.JSX.Element {
  return saying(useWordsAround().breaks ? ONLY_BREAKS : NOTHING, children);
}

/** What a library part returns: the words inside are the part's own, whatever container it stands in. */
export const ownWords = (children: React.ReactNode): React.JSX.Element => <Own>{children}</Own>;

/** What is drawn outside the container's own box (a portal): nothing it says reaches there, nor the break its CSS hands down. */
export const outsideWords = (children: React.ReactNode): React.JSX.Element => saying(NOTHING, children);

/** A text's children: they keep the container's colour and ink, and stay in the line of the text. One of raw HTML takes no child at all. */
export const inLine = <Children extends React.ReactNode>({ within }: Around, children: Children): Children | React.JSX.Element =>
  within && children ? saying(within, children) : children;
