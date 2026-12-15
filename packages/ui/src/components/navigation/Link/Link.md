# Link

## Purpose

A link that moves through the host's router without this package importing
one. The host gives its router once, through `LinkPortProvider`; every `Link`
below it, and every `useOpenLink` call, goes through it. The same import
renders an anchor on the web and a pressable `Text` on React Native.

## Props

| Prop       | Type                            | Default   | Description                                                      |
| ---------- | ------------------------------- | --------- | ---------------------------------------------------------------- |
| to         | string                          | -         | The in-app path, or the outside address when `external`          |
| external   | boolean                         | false     | Opens away from the app: a new tab, the host opener, or the OS   |
| replace    | boolean                         | false     | Swaps the current history entry instead of pushing one           |
| underline  | 'hover' \| 'always' \| 'none'   | 'hover'   | How the text is underlined (`hover` draws none on native)        |
| dataTestId | string                          | -         | Root test id                                                     |

## The host port

```tsx
const port: LinkPort = {
  navigate: (to, { replace }) => router.navigate(to, { replace }),
  href: (to) => router.createHref(to), // optional: basename, hash router
  openExternal: (url) => shell.openExternal(url), // optional: Electron, native
};

<LinkPortProvider port={port}>{app}</LinkPortProvider>
```

Without a provider a link is a plain address on the web (a page load). On
native an outside address goes to the OS, and an in-app path does nothing:
the OS has no route for it.

## A control that is not a link

```tsx
const open = useOpenLink();
<Button onClick={() => open(settingsUrl, { external: true })}>Open settings</Button>
```

## Which addresses open

Only a relative path or an `http:`, `https:`, `mailto:` or `tel:` address
(`isOpenable`). Any other scheme, `javascript:` first, renders an inert link
and makes `useOpenLink` do nothing, on both renderers. An external link's
`rel` always keeps `noopener noreferrer`, whatever the caller adds.

## Web behaviour

The anchor carries the real address (`port.href(to)`), so a middle click, a
modified click and "copy link" are left to the browser; only a plain click is
taken over.
