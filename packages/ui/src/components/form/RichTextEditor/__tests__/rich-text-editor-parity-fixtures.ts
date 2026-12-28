/**
 * The markup both sanitisers must treat the same: the web `sanitize()`
 * (RichTextEditor.sanitize.ts) and the native editing page's own
 * (RichTextEditor.page-sanitize.native.ts). The first groups are the inputs
 * rich-text-editor-sanitize.test.ts pins; the rest are what DOMPurify does by
 * default that the page had to copy by hand.
 */

const DOCS =
  '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr">' +
  '<span style="font-weight:700">bold</span> <span style="font-style:italic">ital</span> ' +
  '<span style="font-weight:700;font-style:italic">both</span> <span style="font-weight:400">plain</span></p></b>';

const SPAN_STYLES = [
  'font-weight: bold',
  'font-weight: bolder',
  'font-weight: 600',
  'font-weight: 900',
  'font-style: oblique',
  'font: italic bold 12px Arial',
  'font: 700 11pt Arial',
  'font-weight: 1000',
  'font-style: oblique 10deg',
  'font-weight: 500',
  'font-weight: 50',
  'font-weight: 599',
  'font-weight: normal',
  'font-style: normal',
  'color: red',
  'font: 12px Arial',
];

const B_WEIGHTS = ['font-weight: 50', 'font-weight: 599', 'font-weight: 1000'];

const NESTED_FORMATS = [
  '<p><b><span style="font-weight:700">x</span></b></p>',
  '<p><strong><span style="font-weight:bold">x</span></strong></p>',
  '<p><span style="font-weight:700"><span style="font-weight:700">x</span></span></p>',
  '<p><i><span style="font-style:italic">x</span></i></p>',
  '<p><em><span style="font-weight:700;font-style:italic">x</span></em></p>',
];

const EDITOR_MARKUP = [
  '',
  '   ',
  '\n  <p>leading space</p>',
  '<p>plain</p>',
  '<p><strong>b</strong><em>i</em><u>u</u><s>s</s></p>',
  '<ul><li>one</li><li>two</li></ul><ol><li>three</li></ol>',
  '<blockquote><p>quoted</p></blockquote><pre><code>let x = 1;</code></pre>',
  '<h1>a</h1><h2>b</h2><h3>c</h3><h4>d</h4><h5>e</h5><h6>f</h6>',
  '<div>div<br>line</div>',
  '<p>\u200B</p>',
  '<p><strong>\u200B</strong></p>',
  '<p><em><br></em></p>',
  '<p>a\u200Bb</p>',
  '<p><span>bare span</span></p>',
  '<p><span class="x" style="color:red">styled</span></p>',
  '<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">link</a></p>',
  '<p><img src="https://example.com/a.png" alt="a" style="max-width: 100%; height: auto;"></p>',
  '<p><img src="https://example.com/a.png"></p>',
];

const DOMPURIFY_DEFAULTS = [
  // In the body: a leading script or style is parsed into <head>, where no walk sees it.
  '<p>a<script>alert(1)</script>b</p>',
  '<p>a<style>p{color:red}</style>b</p>',
  '<p>a<noscript>n</noscript>b<xmp><i>x</i></xmp>c</p>',
  '<p>a<svg><a href="https://x.y">in</a><style>s</style></svg>b</p>',
  '<p>a<math><mi>x</mi><mtext><b>t</b></mtext></math>b</p>',
  '<p>a<iframe>frame</iframe>b</p>',
  // One per content-drop word a plain element would not pin: drop it from the list and the text leaks.
  '<p>a<audio>x</audio>b</p>',
  '<p>a<math><mrow>x</mrow></math>b</p>',
  '<p>a<noembed>x</noembed>b</p>',
  '<p>a<noframes>x</noframes>b</p>',
  '<p>a<plaintext>x',
  '<p>a<selectedcontent>x</selectedcontent>b</p>',
  '<p>a<title>x</title>b</p>',
  '<p>a<xmp>x</xmp>b</p>',
  // mXSS: an element with no element child whose text and markup both read as tags.
  '<div>&lt;b&gt;<!--<i>--></div><p>kept</p>',
  '<p>&lt;img src=x&gt;<!--<a>--></p><p>kept</p>',
  '<p>a<!-- comment -->b</p>',
  '<iframe src="https://example.com"></iframe><p>x</p>',
  '<svg><circle r="1"></circle><text>svg text</text></svg><p>x</p>',
  '<math><mi>x</mi></math><p>y</p>',
  '<video><source src="a.mp4">fallback</video>',
  '<template><p>t</p></template><p>x</p>',
  '<table><thead><tr><th>h</th></tr></thead><tbody><tr><td>cell</td></tr></tbody></table>',
  '<section><article><p>nested</p></article></section>',
  '<font color="red">font</font>',
  '<p onclick="alert(1)" id="x" data-x="1" title="t" aria-label="label">attrs</p>',
  '<a href="javascript:alert(1)">js</a>',
  '<a href=" JaVaScRiPt:alert(1)">js spaced</a>',
  '<a href="mailto:a@b.c">mail</a><a href="tel:123">tel</a><a href="/relative">rel</a><a href="#top">hash</a>',
  '<a href="ftp://example.com">ftp</a><a href="data:text/html,x">data link</a>',
  '<img src="data:image/png;base64,AAAA"><img src="javascript:alert(1)"><img src="x" onerror="alert(1)">',
  '<a href="  https://example.com  " target=" _blank ">trimmed</a>',
  '<p class="a&quot;>b">quote</p><p alt="--&gt;">breakout</p><p class="x/>y">self closing</p>',
  '<p class="</style><img src=x>">closing style</p>',
  '<form><input name="attributes"><p>clobbered</p></form><p>kept</p>',
  '<form><p>plain form</p></form>',
  '<textarea><p>in textarea</p></textarea><p>x</p>',
  '<title>t</title><p>x</p>',
  '<noscript><p>n</p></noscript><p>x</p>',
  '<p>&lt;b&gt;escaped&lt;/b&gt;</p>',
  '<p>&lt;script&gt;</p>',
  '<b><i>both renamed</i></b>',
  '<i style="font-style: normal">undone</i><b style="font-weight: normal">undone</b>',
  '<span style="font-weight:700"><b>inner b</b></span>',
  '<p><a href="https://x.y"><img src="https://x.y/i.png"></a></p>',
  '<ul><li><p>para item</p><ul><li>nested</li></ul></li></ul>',
  '<p>unclosed <strong>bold<em>both</p><p>next',
  '<?xml version="1.0"?><p>pi</p>',
  '<body><p>body</p></body>',
  '<html><head><title>x</title></head><body><p>doc</p></body></html>',
];

/** Every input, named by where it came from. */
export const PARITY_FIXTURES: readonly (readonly [string, string])[] = [
  ['Google Docs', DOCS],
  ...SPAN_STYLES.map((style) => [`span "${style}"`, `<p><span style="${style}">x</span></p>`] as const),
  ...B_WEIGHTS.map((style) => [`b "${style}"`, `<p><b style="${style}">x</b></p>`] as const),
  ...NESTED_FORMATS.map((html) => ['nested format', html] as const),
  ...EDITOR_MARKUP.map((html) => ['editor markup', html] as const),
  ...DOMPURIFY_DEFAULTS.map((html) => ['DOMPurify default', html] as const),
];

/**
 * Forms whose named controls shadow a DOM property. DOMPurify drops a form whose
 * control shadows a property it checks, and lifts the content of one it does not
 * check (nextSibling, firstChild). jsdom has no form named getter, so the parity
 * test lays the browser's one over both realms first.
 */
export const CLOBBER_NAMES = [
  'nodeName',
  'removeChild',
  'attributes',
  'childNodes',
  'insertBefore',
  'removeAttributeNode',
  'getAttributeNode',
  'nodeType',
  'nextSibling',
  'firstChild',
] as const;

const DROPPED = new Set([
  'nodeName',
  'removeChild',
  'attributes',
  'childNodes',
  'insertBefore',
  'removeAttributeNode',
  'getAttributeNode',
  'nodeType',
]);

/** Each form, and what DOMPurify makes of it: dropped whole, or (a name it does not check) lifted. */
export const CLOBBER_FIXTURES: readonly (readonly [string, string])[] = CLOBBER_NAMES.map(
  (name) =>
    [
      `<p>a</p><form><input name="${name}"><p>in form</p></form><p>b</p>`,
      DROPPED.has(name) ? '<p>a</p><p>b</p>' : '<p>a</p><p>in form</p><p>b</p>',
    ] as const,
);
