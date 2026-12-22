/**
 * A street without the stretch its code covers. Correios gives a long street
 * one code per stretch of numbers, and a provider sometimes writes that
 * stretch after the name: "Avenida Paulista - de 612 a 1510 - lado par"
 * (FUT-6098).
 */

/** What parts the name, the numbers and the side. */
const SEPARATOR = ' - ';

/** The side alone: "lado par", "lado ímpar". */
const SIDE = /^lado (?:par|impar)$/;

/** One end of a stretch: "612", a pair ("610/611"), or a highway's kilometre ("km 97,802"). */
const END = String.raw`(?:km ?)?\d+(?:[.,]\d+)?(?:/\d+(?:[.,]\d+)?)?`;

/**
 * The numbers: "de 612 a 1510", "do km 47,001 ao fim", "até 610", and a note
 * in parentheses after them (the side, or which town has the rest).
 */
const NUMBERS = new RegExp(String.raw`^(?:d[eo] ${END} (?:ao? ${END}|ao fim)|ate (?:o )?${END})(?: \(.*\))?$`);

/** Numbers told as a stretch or a kilometre inside a text: "do km 5", "de 500", "km 5". */
const STRETCH_WORDS = /(?:^| )(?:d[eo]|ate|km) \d/;

/** Lower case, no accents, single spaces. */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/\s/)
    .filter((word) => word !== '')
    .join(' ');
}

/** `street` parted at its last separator, or `null` when it has none. */
function parted(street: string): { name: string; last: string } | null {
  const at = street.lastIndexOf(SEPARATOR);
  if (at === -1) return null;
  const name = street.slice(0, at).trimEnd();
  return name === '' ? null : { name, last: plain(street.slice(at + SEPARATOR.length)) };
}

/** Whether `street` still ends in numbers of a form {@link NUMBERS} does not read ("Avenida Um - entre 500 e 600"). */
function hasUnreadNumbers(street: string): boolean {
  return /\d/.test(parted(street)?.last ?? '') || STRETCH_WORDS.test(plain(street));
}

/** `street` without its trailing numbers, or as it is. */
function withoutNumbers(street: string): string {
  const parts = parted(street);
  return parts !== null && NUMBERS.test(parts.last) ? parts.name : street;
}

/**
 * The street's name, its trailing range cut. Only whole trailing parts that
 * are a range go, so a name with a dash or a number of its own ("Rua 5 -
 * Setor Sul") stays as it is. A stretch goes whole or not at all: after
 * numbers this does not read, the side stays too, because the numbers without
 * their side would name both. Never empty for a street that was not.
 */
export function withoutRange(street: string | null): string | null {
  if (street === null) return null;
  const parts = parted(street);
  if (parts === null || !SIDE.test(parts.last)) return withoutNumbers(street);
  const name = withoutNumbers(parts.name);
  return name === parts.name && hasUnreadNumbers(name) ? street : name;
}
