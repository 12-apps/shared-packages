import type { MarketplaceServerCopy } from "./copy";

/** The marketplace routes' en-US pack. */
export const MARKETPLACE_SERVER_COPY_EN_US = {
  invalidInput: "Invalid data.",
  nothingSaved: "Nothing was saved. Fix the problems listed and send the whole call again.",
  orderNoLongerPending: "This order was already decided or has expired. Refresh the screen.",
  problems: {
    DUPLICATE: "This row repeats one earlier in the same call.",
    NOT_FOUND: "Not found.",
    ALREADY_DECIDED: "This order was already decided.",
    EXPIRED: "This order's acceptance window has passed.",
    CONFLICT: "Someone else decided this order a moment ago.",
    INVALID_REASON: "That reason is not one this marketplace accepts.",
    ITEMS_REQUIRED: "This reason needs the items it is about.",
    UNKNOWN_ITEM: "This item is not in the order.",
    HOST_REFUSED: "The store refused this decision.",
    UNKNOWN_PROVIDER: "Unknown marketplace.",
    NOTHING_TO_UPDATE: "Nothing to update.",
    CATALOG_ITEM_NOT_FOUND: "Product not found.",
  },
  link: {
    problems: {
      UNAVAILABLE: "Connecting through the app is not available for this marketplace.",
      NO_LINK_IN_PROGRESS: "No connection is in progress. Start again from the first step.",
      LINK_EXPIRED: "The code has expired. Get a new code and repeat the steps.",
      CODE_REFUSED: "The marketplace refused the authorization code. Check the code and paste it again.",
      MARKETPLACE_REFUSED: "The marketplace refused the connection request.",
      NOT_LINKED: "This store is not connected through the app. Connect it again.",
      UNKNOWN_MERCHANT: "This store is not among the ones authorized on the marketplace.",
      MERCHANT_TAKEN: "This marketplace store is already connected to another account.",
    },
    tryAgain: "The marketplace did not answer. Try again in a moment.",
  },
  pauses: {
    problems: {
      END_NOT_AFTER_START: "The pause must end after it starts.",
      END_IN_PAST: "The pause must end in the future.",
      AUTOMATIC_PAUSE: "This is the store's automatic pause: it is read-only and ends by itself.",
      REPEATED_ID: "This pause appears more than once.",
    },
    unavailable: {
      NOT_SUPPORTED: "This marketplace offers no store status or pauses through its API.",
      NOT_CONNECTED: "The store has no live connection to this marketplace.",
    },
    forbidden: "The marketplace has not granted the app access to this store (403).",
    refused: "The marketplace refused the request.",
    tooRecent: "The marketplace does not remove a pause in about the first minute after it was created. Try again in a minute.",
    tryAgain: "The marketplace did not answer. Try again shortly.",
  },
  openingHours: {
    unavailable: {
      NOT_SUPPORTED: "This marketplace does not take the store's hours from here.",
      NOT_CONNECTED: "The store is not connected to this marketplace.",
    },
    forbidden: "The marketplace has not given the app access to the store.",
    refused: "The marketplace refused to read the hours.",
    tryAgain: "The marketplace did not answer. Try again in a moment.",
    failures: {
      NOT_CONNECTED: "The store is not connected to this marketplace.",
      REFUSED: "The marketplace refused the hours. It keeps the previous ones.",
      UNANSWERED: "The marketplace did not answer. It keeps the previous hours.",
      WEEK_ALL_CLOSED:
        "Delivery is closed every day, and the marketplace does not take an empty week: it keeps the previous hours. To close the store there, pause it on the marketplace.",
    },
  },
} as const satisfies MarketplaceServerCopy;
