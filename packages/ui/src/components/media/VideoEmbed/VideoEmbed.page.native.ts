import { PLAYER_ORIGIN } from './VideoEmbed.core';

const ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (text: string): string => text.replace(/[&<>"]/g, (char) => ESCAPES[char] ?? char);

/**
 * The page the native web view draws: the player's frame, and the two-way
 * bridge between it and the app. As on the web, only the player's own frame and
 * origin are heard.
 */
export function playerPage(src: string, title: string): string {
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;background:transparent}iframe{display:block;width:100%;height:100%;border:0}</style></head>
<body><iframe src="${escapeHtml(src)}" title="${escapeHtml(title)}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
<script>
var frame = document.querySelector('iframe');
window.say = function (message) { frame.contentWindow.postMessage(message, '${PLAYER_ORIGIN}'); };
window.addEventListener('message', function (event) {
  if (event.origin !== '${PLAYER_ORIGIN}' || event.source !== frame.contentWindow || typeof event.data !== 'string') return;
  window.ReactNativeWebView.postMessage(event.data);
});
</script></body></html>`;
}

/** The script that hands one message to the player; a message sent before the page exists is dropped. */
export function sayScript(message: string): string {
  return `window.say && window.say(${JSON.stringify(message)}); true;`;
}
