# SettingCard

## Purpose

One setting, summarised while closed and edited **in place**. A settings screen
built from these reads as a list of answers ("Sign out after 30 minutes") with
one Edit each, instead of a wall of open forms.

- **Closed:** title, a status pill, a one-line summary, and Edit.
- **Open:** Edit opens the card where it is — no dialog, no route change —
  around the host's form (`children`), a collapsible "learn more" disclosure and
  Cancel / Save.

The card knows nothing about what it edits. The form, the draft and the save
are the host's; the card owns the open/closed state, the save's pending and
failed states, and focus.

Part of the `layout/SettingCard` family, with
[`SettingToggle`](./SettingToggle.md), [`SettingGroup`](./SettingGroup.md) and
[`SettingGrid`](./SettingGrid.md).

## Usage

```tsx
import { SettingCard } from '@12-apps/ui/layout/SettingCard';
import { NumberField } from '@12-apps/ui/form/NumberField';
import { useLocaleCopy } from '@12-apps/i18n/react';
import { SETTING_CARD_COPY } from '@12-apps/ui/locales';

const copy = useLocaleCopy(SETTING_CARD_COPY);
const [draft, setDraft] = useState<number | null>(saved);

<SettingCard
  copy={copy}
  title="Session timeout"
  summary={`Sign out after ${saved} minutes`}
  status={{ label: 'On', color: 'success' }}
  learnMore="A shorter timeout protects shared devices."
  onCancel={() => setDraft(saved)}
  onSave={() => api.saveTimeout(draft)}   // may return a promise
>
  <NumberField label="Minutes" value={draft} onChange={setDraft} min={5} max={240} suffix="min" />
</SettingCard>
```

## Props

| prop | type | default | effect |
|---|---|---|---|
| `copy` | `SettingCardCopy` | **required** | Edit / Cancel / Save / Saving / Learn more / the fallback error. No shipped default — pass `EN_US_SETTING_CARD_COPY`, `PT_BR_SETTING_CARD_COPY`, or `SETTING_CARD_COPY` through `useLocaleCopy`. |
| `title` | `string` | **required** | The setting's name. A heading, and the accessible name of the card's region. |
| `onSave` | `() => void \| Promise<unknown>` | **required** | Persist the draft. See *Saving* below. |
| `children` | `ReactNode` | **required** | The form. Rendered only while open. |
| `summary` | `ReactNode` | — | What a closed card shows under its title: two lines at most, then an ellipsis. While it is cut, an [i] beside the title shows the whole text (hover, or a click/tap that pins it). |
| `closedPreview` | `ReactNode` | — | An unclamped preview below the closed summary. Opening the editor unmounts it. |
| `titleAction` | `ReactNode` | — | A separate action immediately after the heading. It remains available when Edit is disabled and while the form is open. Supply an accessible name for an icon-only action. With this action the full summary is shown inline. |
| `status` | `{ label: string; color?: ColorValue }` | — | The pill beside the title. `label` is always shown, so colour never carries the meaning alone. |
| `learnMore` | `ReactNode` | — | Longer explanation behind a disclosure in the open card. Omit for no disclosure. |
| `onCancel` | `() => void` | — | The card closed without saving. Reset the host's draft here. |
| `open` / `defaultOpen` / `onOpenChange` | | uncontrolled, closed | Controlled or uncontrolled open state. `onOpenChange` hears Edit, Cancel, Escape and a successful save. |
| `disabled` | `boolean` | `false` | Disables Edit. |
| `saveDisabled` | `boolean` | `false` | Disables Save — for a draft the host knows is invalid. |
| `formatError` | `(error: unknown) => string \| undefined` | — | The sentence to show for a rejected save. `undefined` falls back to `copy.saveFailed`. |
| `saveErrorClearKey` | `number` | — | Each change after mount drops a rejected save's line, for a host whose draft went back to the saved value. A save in flight is untouched. Omit it and the line stays until the next save or close. |
| `headingLevel` | `'h2' … 'h6'` | `'h3'` | Where the title sits in the page outline. |
| `icon` | `ReactNode` | — | A decorative glyph before the title. |
| `dataTestId` | `string` | — | Root test id; parts derive `-edit`, `-save`, `-cancel`, `-summary`, `-status`, `-error`, `-saving`, `-body`, `-learn-more`, `-title`. |
| `className`, `sx` | | | Styling hooks on the root `<section>`. |

## Saving

- **Pending.** While the promise `onSave` returned is pending, Save shows a
  spinner and `copy.saving`, the card is `aria-busy`, Cancel is disabled and
  further presses of Save are ignored — `onSave` runs once.
- **Resolved.** The card closes and focus returns to Edit. Update `summary` from
  the saved value in the same handler.
- **Rejected** (or `onSave` throws). The card **stays open**, the draft is
  untouched, and the error appears in a `role="alert"` line that Save is
  described by. The card never prints `error.message` by itself — that string
  is written for a developer; map it with `formatError`.
- **Refusal gone.** The line stays until the next save or close. A host that
  knows the refused value is gone (the person put the saved value back) bumps
  `saveErrorClearKey`, and the line goes; nothing else changes, and a save
  already running still reports its own outcome.

Save is `aria-disabled`, not `disabled`, while pending: a disabled button drops
the focus it holds, and a keyboard user whose save then failed would be sent
back to the top of the page.

## Busy while something uploads

The open card is a form HOLD scope ([`FormHold`](../../form/FormHold/FormHold.md)).
While a field in it holds — `useFormHold('logo', uploading)` — Save is
`aria-disabled`, drawn with the theme's disabled tokens (its label kept at
3:1), and a press does nothing, **without** the saving spinner: the
upload shows its own progress where the photo is, and an upload must not look
like a save. **Cancel stays enabled**: it calls `onCancel`, which is where the
host aborts the upload and restores the saved value. Busy (an upload) and
saving (the card's own write) are separate states; only saving disables Cancel.

The card's scope is ISOLATED: an upload in one card never holds another card's
Save, even under a hold provider the page puts around them, and a card's own
upload does not hold that page provider.

## Cancelling

Cancel (or Escape inside the open card) closes the card and calls `onCancel`.
`children` unmount on close, so any **uncontrolled** state inside the form is
discarded by construction; a controlled draft is the host's to reset in
`onCancel`, as in the example above.

## In a grid

An open card sets `grid-column: 1 / -1` on itself and carries
`data-setting-card-open`, so inside a [`SettingGrid`](./SettingGrid.md) — or any
CSS grid — its form gets the whole row. `height: 100%` lets it match the other
cards in its row while closed.

## Accessibility

- The root is a `<section>` labelled by the title; the title is a real heading
  (`headingLevel`).
- Edit's accessible name is `copy.edit` **plus the title** ("Edit Session
  timeout"), so a grid of cards is not a list of identical buttons.
- **Focus round trip.** Opening moves focus to the first drawn, tabbable element in the
  form — the rule `Dialog` uses (`focusFirstTabbable`, FUT-2696), so a field's
  own `autoFocus` still wins. Closing, by any path, returns focus to Edit. A
  card mounted open does not take focus.
- **No focus trap.** The card is inline and the page around it stays usable; a
  trap would strand a keyboard user who wants to leave mid-edit. Escape
  cancels.
- The "learn more" trigger owns `aria-expanded` / `aria-controls`; the region is
  kept mounted so `aria-controls` always resolves.
- The save failure is `role="alert"`, announced without moving focus.

## Best practices

- Keep `summary` to the current **value** in words, not a description of the
  setting — the title already says what it is.
- Use `status` for a state that changes how the summary reads ("Off",
  "Managed by your organisation"); skip it when the summary says it all.
- A setting that is a single on/off is a [`SettingToggle`](./SettingToggle.md),
  not a card with a switch inside.
