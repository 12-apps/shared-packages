# Text Component

## Overview

The Text component is a versatile typography component that provides consistent text styling across the application. It supports multiple variants, sizes, colors, and styling options while maintaining accessibility standards.

## Usage

```tsx
import { Text } from '@procurement/ui';

// Basic usage
<Text>Basic text content</Text>

// With variant
<Text variant="heading">Heading text</Text>
<Text variant="caption">Caption text</Text>
<Text variant="code">Inline code</Text>

// With colors
<Text color="primary">Primary text</Text>
<Text color="secondary">Secondary text</Text>
<Text color="success">Success text</Text>

// With sizes
<Text size="xs">Extra small text</Text>
<Text size="lg">Large text</Text>

// With styling
<Text weight="bold" italic>Bold italic text</Text>
<Text underline strikethrough>Decorated text</Text>

// Custom HTML element
<Text as="p">Paragraph element</Text>
<Text as="span">Inline span element</Text>
```

## Props

| Prop            | Type                                                                          | Default     | Description                             |
| --------------- | ----------------------------------------------------------------------------- | ----------- | --------------------------------------- |
| `variant`       | `'body' \| 'heading' \| 'caption' \| 'overline' \| 'figure' \| 'code'`       | `'body'`    | Text variant affecting typography style |
| `color`         | `'primary' \| 'secondary' \| 'success' \| 'warning' \| 'danger' \| 'neutral'` | `'neutral'` | Text color from theme palette. `secondary` uses muted text color for less emphasis |
| `size`          | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl'` or a `number` or `'px(12)'`             | `'md'`      | A step of the scale, or a size in design px (`88`, `13.5`) for a screen read from afar: `rem` on the web, dp on native, at a 1.2 line height unless `lineHeight` says otherwise. `'px(12)'` is that very px on the web, at any type scale, for words inside a mark drawn in px |
| `below`         | `{ width, container?, size }`| -     | The `size` the text takes while a container is narrower than `width` design px (strictly), at that size's own line height. `container` names a `Box container`; unset asks the nearest one. No container: no change. A container query on the web; native reads the box's measured width. Not for going under 12px. Story: `Typography/Text` › "BelowContainer". |
| `weight`        | `'light' \| 'normal' \| 'medium' \| 'semibold' \| 'bold' \| 'extrabold' \| 'black'` | `'normal'`  | Font weight; `extrabold` is 800 and `black` 900, for a count or a title on a TV |
| `family`        | `'mono'`                                                                      | -           | Set the text in a monospace font. Only the family changes: size, weight, line height, tracking and colour stay the variant's or the props', with none of the `code` variant's ground, border or padding. Web: CSS `monospace`; native: the theme's `monospaceFontFamily`, else the platform's own |
| `as`            | `React.ElementType`                                                           | `'span'`    | HTML element to render                  |
| `italic`        | `boolean`                                                                     | `false`     | Apply italic styling                    |
| `underline`     | `boolean`                                                                     | `false`     | Apply underline decoration              |
| `strikethrough` | `boolean`                                                                     | `false`     | Apply strikethrough decoration          |
| `align`         | `'start' \| 'center' \| 'end'`                                                | -           | Where each line sits across the box. Web: `text-align`, and the Text becomes a block of its own; native: `textAlign` (`left`/`center`/`right`). Unset is the start side on both |
| `ink`           | `'main' \| 'onTint' \| 'light' \| 'dark' \| 'deep' \| 'disabled' \| 'darkAsTyped' \| 'onFillAsTyped' \| 'onWhite' \| 'deepOnWhite' \| 'inverse' \| 'inverseDefault' \| 'onFill' \| 'onPage' \| 'onWash' \| 'onSolid'` | `'main'`    | The step of `color` drawn, held at the contrast the theme declares (see [Colors and contrast](#colors-and-contrast)). `onTint` reads on a `Box` tinted with the same colour: a role's dark step by day and light step by night; `secondary` takes 30% of the body ink. It holds on a wash of up to 18%. `light` and `dark` are that step of a role in both modes (`warning.dark` by day and by night), as `Box`'s `borderStep`; the text inks have no steps and draw as `main`. `deep` is the role's `main` with 22% black mixed in, in both modes, for words that say more than `main` without going as far as `dark`. `disabled` is the theme's ink for the words of a control that is off (`text.disabled`), whatever the colour; it skips the contrast rule, which WCAG does not ask of a control nobody can use, so it is only for that control's own words, never to fade a text that is there to be read. `darkAsTyped` is `dark` exactly as the theme types it, and skips the contrast rule: only for a colour already on a screen that must not change. `onFillAsTyped` is `onFill` the same way: the role's `contrastText` exactly as typed, the ink an `Icon` with `ink="onFill"` draws beside it. `onWhite` is for a ground that is white by night too (`Box` with `bg="white"`): the role's `main` by day and 35% toward black by night, and the day's body ink (the host's `common.black` at 0.87) for the text inks, as typed. `deepOnWhite` is the same from the `deep` step. `inverse` is the page's surface (`background.paper`) and `inverseDefault` its ground (`background.default`) whatever the colour, for text on a `Box` with `bg="inverse"`: a `Text` cannot see the box it sits in, so the ground is named rather than guessed. `onFill` is the role's `contrastText`, for text on a `Box` filled with that colour (`<Box bg="primary"><Text color="primary" ink="onFill">`): the ink the theme solves to read on the role's `main`, dark on a yellow brand and white on a navy one; the text inks have no fill and draw as `main`. `onPage` is the role's `main` on the page and the surfaces, for an active label or a link that must read as text. `onWash` is `onPage` also held on the raised paper of a popover and under the theme's hover and selected washes and a neutral button's pressed wash over each ground, for a brand label on a row that is checked or pressed. `onSolid` is the ink for a `Box` with `bgStep="solid"` (`<Box bg="primary" bgStep="solid"><Text color="primary" ink="onSolid">`): the pair a native solid `Button` draws at rest, a brand's colour as typed under the ink that reads on it, or a signal's stepped until its ink reads. Both draw the text inks as `main` |
| `noWrap`        | `boolean`                                                                     | `false`     | Keep the text on one line. Web: `white-space: nowrap` (a longer line runs past the box); native: `numberOfLines={1}`, clipped to the box |
| `wrapAnywhere`  | `boolean \| 'break-word'` | `false`     | Let a word wider than its box break at any character. Web: `overflow-wrap: anywhere` (also lowers the box's min-content width, so a long unbroken name no longer widens its flex row); native: accepted, React Native already breaks such a word. `'break-word'` breaks a word only when it is wider than a whole line and keeps the longest word in the min-content width (`overflow-wrap: break-word`), for a box sized from its content; native: the same as `true`. `false` keeps the words whole inside a `Box` that breaks them, and anywhere else writes nothing |
| `preserveLines` | `boolean`                                                                     | `false`     | Keep the text's own line breaks and indentation, long lines still wrapping (`white-space: pre-wrap` on the web); native: accepted, React Native always keeps them. `noWrap` and `truncate` win |
| `tabularNums`   | `boolean`                                                                     | `false`     | Every digit the same width, so a code or a count does not jitter as it changes. Web: `font-variant-numeric`; native: `fontVariant` |
| `tracking`      | `number`                                                                      | -           | Letter spacing in em of the drawn size (`0.08`); replaces the variant's own tracking. Native multiplies it out against the size |
| `lineHeight`    | `number`                                                                      | -           | The line height as a ratio of the size (`1.05`); replaces the step's own. Native multiplies it out |
| `truncate`      | `boolean`                                                                     | `false`     | One line, cut with an ellipsis where the box ends (a flex child also needs `minWidth={0}` on its box); native: `numberOfLines={1}`, tail ellipsis |
| `fitLine`       | `boolean`                                                                     | `false`     | One line, whole: the text's own size where it fits its box and only as much smaller as it needs where it does not, never cut. For the one figure a card leads with. Web: measured before the paint and again when the box or the text changes, on a block of its own (a flex child also needs `minWidth={0}` on its box; a grid track needs `minmax(0, 1fr)`, as a plain `1fr` grows to the line instead), with no fade; native: `numberOfLines={1}` with `adjustsFontSizeToFit`. `noWrap`, `wrapAnywhere`, `preserveLines`, `truncate`, `lines` and `balance` say nothing beside it |
| `lines`         | `number`                                                                      | -           | At most this many lines, the last cut with an ellipsis. Web: a line clamp (`-webkit-line-clamp`, a block of its own); native: `numberOfLines`, tail ellipsis. A whole number from 1, or nothing is clamped; `truncate` wins |
| `balance`       | `boolean`                                                                     | `false`     | Even out the lines of a wrapping text, so no lone word ends it. Web: `text-wrap: balance` on a block of its own (a browser balances only a block container, so the default `<span>` and `as="span"` become one); `noWrap` and `truncate` win (one line). Native: a no-op, React Native has no equivalent |
| `transition`    | `'none'`                                                                      | -           | Every change of the text lands at once. Unset, the web fades a change over 0.2s; native: accepted, React Native fades nothing |
| `children`      | `React.ReactNode`                                                             | -           | Text content                            |

## Colors

The `color` prop determines the text color using the theme palette:

- **neutral** (default): Uses primary text color for maximum readability
- **secondary**: Uses muted/secondary text color for less emphasis (e.g., descriptions, captions)
- **primary**: Uses the primary brand color for emphasis
- **success**: Green color for positive messages
- **warning**: Orange/yellow color for warnings
- **danger**: Red color for errors or critical messages

### Colors and contrast

The ink is calculated from the theme, never written here. `theme.contrast`
declares the least ratio (`text`, 4.5 when it states none). A colour that reads
is drawn as the theme states it; any other takes the nearest shade that does:

- `main` holds on the page, the paper, and the raised and sunken surfaces the
  theme states (`uiSurfaces`). A theme that states none is held on the first two.
- `onTint` and `onWash` hold on the grounds each one names.
- `darkAsTyped` is the one step that is not held: a role's dark step as the
  theme types it, whatever it reads at. It is allowed only to keep a colour
  that is already on a screen and must not change; anything new takes `dark`.
- `onFill` and `onSolid` hold on the fill the `Box` around paints (its `bg`, or a
  role's step in the web's `sx`), a see-through one laid over the page. With no
  fill around they hold on the page, as any other ink.
- `onPage` and `onWash` keep to the page inside a filled `Box` too: a paper
  of your own opened from it reads the same theme and stands on the page.
- A `caption` is drawn quieter, as far as that number allows. `fade={false}`
  keeps the full ink; `captionFade: false` in the theme's options keeps it for
  every caption whose `fade` is unset.

A `Text` on a `Box` that is no page (a palette fill, `inverse`,
`inverse-opaque`, or `white` by night) keeps the ink the theme typed where that
reads at the declared contrast (`contrast.brand` on a brand's fill,
`contrast.text` on any other), and takes the nearest one that does where it does
not. The `Box` only says which fill it painted; the `Text` calculates its own ink
there, so `theme.palette.text` stays as typed inside the `Box`. That holds for the
plain inks: for a role's colour name the ink that reads
on the fill (`onFill`, `inverse`), or state the fill in the `grounds` of the
theme around it.

A colour whose ratio cannot be read (`var(--brand)`) is drawn as given and
reported in development.

## Variants

### Body

Default text variant for general content with standard typography settings.

### Heading

Text styled for headings with appropriate font weight and sizing.

### Caption

Smaller text for captions, labels, and secondary information.

### Overline

A section's title over a group of fields: the caption's size, drawn in capitals
and tracked out (0.04em), semibold unless `weight` says otherwise, and never
faded. Write the words in their normal case: the capitals are drawn
(`text-transform` on the web, `textTransform` on native), so a screen reader
reads the word. Give it the heading element the page needs with `as`.

```tsx
<Text variant="overline" as="h3">Ajustes</Text>
```

### Figure

The one number a tile exists for: 28px, bold (700), on a 1.1 line. An explicit
`size`, `weight` or `lineHeight` wins; `size="md"` is the default, so it draws
the 28px.

```tsx
<Text variant="figure">12</Text>
```

### Code

Monospace text with background styling for inline code snippets. For a
monospace font alone, set `family="mono"` on any variant:

```tsx
// A code read aloud or typed: 28px, bold, on a 1.1 line, spread letters.
<Text variant="figure" family="mono" tracking={0.12}>7K4P9Q</Text>
```

## Accessibility

- Uses semantic HTML elements through the `as` prop
- Maintains proper color contrast ratios for all color variants
- Supports screen readers with appropriate text content
- Respects user's motion preferences for animations

## Best Practices

- Use appropriate variants for content hierarchy
- Choose colors that maintain good contrast ratios
- Use the `as` prop to render semantically correct HTML elements
- Combine styling props thoughtfully to maintain readability
- Consider responsive design when choosing sizes

## Examples

### Content Hierarchy

```tsx
<Text variant="heading" size="xl" weight="bold">Main Heading</Text>
<Text variant="body" size="md">Body text content goes here.</Text>
<Text variant="caption" size="sm" color="secondary">Additional details</Text>
```

### Alignment

```tsx
// Centred, on the web and on React Native alike — no `sx`, no `style`.
<Text align="center">Aproxime o cartão do leitor</Text>
```

`align` uses `Box`'s words (`start`, `center`, `end`). On the web it is CSS
`text-align`, and the Text becomes a block, since alignment needs a line box of
its own; on native it is the style's `textAlign`, with `start`/`end` as React
Native's `left`/`right`.

### From the box around

`align`, `color`, `ink`, `noWrap` and `wrapAnywhere` left out come from the `text` of
the nearest `Box` or `Stack`, when one says them. What the `Text` states wins. See
"The words inside" in `Box.md`.

```tsx
<Stack text={{ align: 'center', color: 'secondary' }}>
  <Text>Centred and secondary</Text>
  <Text color="danger">Centred, in the danger colour</Text>
</Stack>
```

### Balanced Wrapping

```tsx
// A question that must not end on a lone word. `as="p"` or the default span: both become a block.
<Text balance>Desconectar a impressora do balcão número 1?</Text>
```

A browser balances only short blocks (Chromium stops at 6 lines); past that the
text wraps as usual. On native the prop is accepted and changes nothing.

### Inline Code

```tsx
<Text>
  Use the <Text variant="code">useState</Text> hook for state management.
</Text>
```

### Decorated Text

```tsx
<Text weight="bold" color="danger" underline>
  Important notice
</Text>
```

### Custom Elements

```tsx
<Text as="h2" variant="heading" size="lg">Section Title</Text>
<Text as="p" variant="body">Paragraph content</Text>
```
