/**
 * The strings of a native tree that sit outside any `Text`. React Native
 * refuses them; react-native-web draws them in the View's own `div`, so finding
 * the words on screen proves nothing. It marks a `Text` with a `css-text-` class.
 */
export function textOutsideText(root: Element): string[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const bare: string[] = [];
  while (walker.nextNode()) {
    const { parentElement, textContent } = walker.currentNode;
    if (!parentElement?.className.includes('css-text-')) bare.push(textContent ?? '');
  }
  return bare;
}
