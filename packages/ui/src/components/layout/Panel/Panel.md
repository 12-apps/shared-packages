# Panel

## Purpose

A framed card that never outgrows its container: a header (title, and a hint
the narrow frame drops), a body that scrolls inside it, an optional fixed band
under the body, and a footer of 48px actions that stays on screen. Built for
one-question steps (a first-run step, a setup form) that must fit any window.

Narrow is the panel's OWN width (a container query on the web, its laid-out
width on native), never the screen's: below `narrowBelow` px the hint goes and
the footer stacks full width, the submit on top.

## Props

| Prop        | Type                                           | Default | Description                                                    |
| ----------- | ---------------------------------------------- | ------- | -------------------------------------------------------------- |
| title       | ReactNode                                      | -       | The heading, usually a `Heading`                               |
| hint        | ReactNode                                      | -       | One line under the title; not drawn in the narrow frame        |
| children    | ReactNode                                      | -       | The body; scrolls inside the panel                             |
| aside       | ReactNode                                      | -       | A band under the body that does not scroll                     |
| actions     | { label, onClick, variant?, color?, … }[]      | -       | The footer's other actions, before the submit (outline neutral) |
| submit      | { label, disabled?, loading?, dataTestId? }    | -       | The footer's primary action; runs `onSubmit`, disabled without it |
| onSubmit    | () => void                                     | -       | With it the web panel is a `form`: Enter in a field submits    |
| maxWidth    | number                                         | 620     | The widest the panel gets, in px                               |
| narrowBelow | number                                         | 480     | The panel width, in px, below which the frame is narrow        |
| dataTestId  | string                                         | -       | Root id; `-hint`, `-body`, `-aside`, `-footer`, `-submit`, `-action-<i>` |

The title names the panel: the `section` (or `form`) is `aria-labelledby` it.
On native a bare string in any slot is drawn in a `Text`.

## Usage

```tsx
<Panel
  title={<Heading level="h1" size="h3" weight="bold">{copy.title}</Heading>}
  hint={<Text size="sm" color="secondary" as="p">{copy.hint}</Text>}
  aside={<Input label={copy.nameLabel} value={name} onChange={…} />}
  actions={[{ label: copy.back, onClick: back }]}
  submit={{ label: copy.confirm, disabled: !ready }}
  onSubmit={confirm}
>
  <RadioGroup variant="rows" … />
</Panel>
```

Hold it shorter than its content (a flex column with `minHeight: 0`) and the
body scrolls while the header and footer stay.
