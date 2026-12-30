import { useEffect, useMemo, useState } from "react";

import type { CardFit } from "./card-fit.base";

/** The part of a device's layout event that is read. */
interface LayoutRead {
  nativeEvent: { layout: { width: number; height: number } };
}

/** What the boxes measured last, in dp. */
export interface Laid {
  page: number;
  width: number;
  column: number;
  body: number;
  fields: number;
}

/** The room the host gives the page at one width; `undefined` until it is known. */
export interface Room {
  width: number;
  height: number | undefined;
}

/**
 * The least of the fields, in dp, worth a scroller of their own: about two
 * fields. With no more room than this over the actions (a phone on its side,
 * very large text) the whole card scrolls with the page instead, as the web
 * lets go of its pinned block in a short window.
 */
export const LEAST_FIELDS = 160;

/** Heights are rounded to the device's pixels, each on its own. */
const ROUNDING = 1;

const UNREAD: Laid = { page: 0, width: 0, column: 0, body: 0, fields: 0 };

/**
 * The room after a layout. The page is as tall as the room or as the card,
 * whichever is taller, so it tells the room only while the card is shorter.
 * At a new width (the phone was turned), or in a page that got shorter than the
 * card (the keyboard took its part), nothing known holds, and the fields are
 * held short first.
 */
export function nextRoom(room: Room, { page, width, column, body }: Laid): Room {
  if (page === 0) return room;
  const known = width === room.width ? room.height : undefined;
  if (known === undefined && body > LEAST_FIELDS + ROUNDING) return { width, height: undefined };
  const spare = column + ROUNDING < page;
  // Shorter, and the card fills it: how much shorter does not show until the fields are held short.
  if (known !== undefined && !spare && page + ROUNDING < known) return { width, height: undefined };
  return { width, height: spare || known === undefined ? page : known };
}

/** How tall the fields may get, so that what is under them ends with the room; `undefined` for as tall as they are. */
export function fieldsCap(room: Room, { column, body }: Laid): number | undefined {
  if (room.height === undefined) return LEAST_FIELDS;
  const left = Math.floor(room.height - (column - body));
  return left <= LEAST_FIELDS ? undefined : left;
}

/**
 * Sizes the fields of a card so that the actions under them stay in view, and
 * scrolls them there. With the keyboard up the host's page scrolls to whatever
 * is left under it.
 */
export function useCardFit(): CardFit {
  const [laid, setLaid] = useState(UNREAD);
  const [room, setRoom] = useState<Room>({ width: 0, height: undefined });
  // After the render, not in the events: one layout reports every box in turn,
  // and a page read beside the column of the layout before it says nothing.
  useEffect(() => {
    setRoom((before) => {
      const next = nextRoom(before, laid);
      return next.width === before.width && next.height === before.height ? before : next;
    });
  }, [laid]);

  const cap = fieldsCap(room, laid);
  const scrolls = room.height !== undefined && cap !== undefined && laid.fields > laid.body + ROUNDING;
  return useMemo(() => {
    const read = (part: "column" | "body" | "fields") => ({
      onLayout: ({ nativeEvent }: LayoutRead): void => {
        const { height } = nativeEvent.layout;
        setLaid((before) => (before[part] === height ? before : { ...before, [part]: height }));
      },
    });
    const readPage = ({ nativeEvent }: LayoutRead): void => {
      const { width, height } = nativeEvent.layout;
      setLaid((before) => ({ ...before, page: height, width }));
    };
    return {
      page: { onLayout: readPage },
      column: read("column"),
      // Always a scroller, with a cap or without: one that came and went would
      // mount the fields again, and the one being typed in would lose its focus.
      body: { scroll: true, maxHeight: cap, ...read("body") },
      fields: read("fields"),
      scrolls,
    };
  }, [cap, scrolls]);
}
