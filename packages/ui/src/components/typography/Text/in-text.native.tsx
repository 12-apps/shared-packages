import * as React from 'react';

import { Text } from './Text.native';
import { ownWords } from '../../../platform/words-around';

/**
 * A slot as React Native can render it: React Native refuses text outside a
 * `Text`, so each run of bare strings and numbers, a fragment's included, is
 * drawn as one `Text`; every other node passes through.
 *
 * Every element keeps a key scoped by where it sat (`Children.toArray`'s,
 * prefixed by its fragment's), so two lists with the same keys do not collide
 * and a list that grows does not remount what follows it.
 */
export function inText(node: React.ReactNode): React.ReactNode {
  const out: React.ReactNode[] = [];
  let run = '';
  let runs = 0;
  const flush = () => {
    if (run !== '') out.push(<React.Fragment key={`text-${runs}`}>{ownWords(<Text>{run}</Text>)}</React.Fragment>);
    runs += 1;
    run = '';
  };
  const walk = (children: React.ReactNode, scope: string) => {
    for (const child of React.Children.toArray(children)) {
      if (typeof child === 'string' || typeof child === 'number') {
        run += String(child);
      } else if (React.isValidElement<{ children?: React.ReactNode }>(child)) {
        const key = `${scope}${child.key}`;
        if (child.type === React.Fragment) {
          walk(child.props.children, key);
        } else {
          flush();
          out.push(React.cloneElement(child, { key }));
        }
      } else {
        flush();
        out.push(child);
      }
    }
  };
  walk(node, '');
  flush();
  return out;
}
