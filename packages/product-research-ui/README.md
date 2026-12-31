# @12-apps/product-research-ui

The price research screens: a search form with the recent searches under it, and
one research as it runs (each source's status, the best offer, every offer
ranked by unit price). The same screens draw in a browser and in React Native.

```tsx
import { ResearchHomeScreen, ResearchRunScreen, PT_BR_RESEARCH_MESSAGES } from '@12-apps/product-research-ui';

<ResearchHomeScreen client={client} messages={PT_BR_RESEARCH_MESSAGES} onOpenRequest={open} />;
<ResearchRunScreen client={client} messages={PT_BR_RESEARCH_MESSAGES} requestId={id} />;
```

## The client

The screens read and write only through a `ResearchApiClient` the host
implements over its own API, session and tenancy. `createWebResearch({ client })`
binds one client to both screens; `./manifest/web` declares it.

## Copy

Every string comes from the required `messages` pack: `PT_BR_RESEARCH_MESSAGES`
and `EN_US_RESEARCH_MESSAGES` ship, and a host may pass its own.

`runRetry` is the word of the button that reads again after a failed read, and
neither pack holds it. With it, the error banner holds that button. Without it,
a click anywhere on the banner reads again, which only a browser offers.

`historyLoadFailed` and `historyRetry` say that the recent researches could not
be read, and name the button that reads them again. Both packs hold them; a host
with its own pack may leave them out, and the list then says `runLoadFailed` and
names the button with `runRetry`, or draws none.

## On a phone

`.` and `./manifest/web` carry a `react-native` condition, so Metro resolves the
same screens drawn by the native half of `@12-apps/ui`. A React Native host has
these duties:

- **Give `runRetry`**, or a research that could not be read offers no way to
  read it again: `messages={{ ...PT_BR_RESEARCH_MESSAGES, runRetry }}`.
- **Scroll.** The screens do not scroll by themselves. Mount them inside a
  `ScrollView` of the host, or `Screen` of `@12-apps/ui`.
- **Bubbles.** The hints of the caveats, the unit price and a repeat that is off
  open on a tap or a long press, at the nearest `PortalHost` of `@12-apps/ui`:
  mount one at the app's root.

An offer opens its store in the phone's own browser.
