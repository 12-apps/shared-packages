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

/** A word of a plain name: letters, with dots, apostrophes and inner hyphens ("Av.", "d'Água", "Mogi-Mirim"). */
const WORD = /^\p{L}[\p{L}\p{M}.'\u2019]*(?:-\p{L}[\p{L}\p{M}.'\u2019]*)*$/u;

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

/** Whether `text` is words alone: no number, and no sign that may set a stretch off. */
function isPlainName(text: string): boolean {
  return text.split(/\s/).every((word) => word === '' || WORD.test(word));
}

/** `street` without the numbers it ends in, or `null` when it does not end in any. */
function beforeNumbers(street: string): string | null {
  const parts = parted(street);
  return parts !== null && NUMBERS.test(parts.last) ? parts.name : null;
}

/**
 * The street's name, its trailing ranges cut. Only whole trailing parts that
 * are a range go, each with its side, so a name with a dash or a number of
 * its own ("Rua 5 - Setor Sul") stays as it is. Never empty for a street that
 * was not.
 *
 * A stretch that was not read would name both sides without its own. So a
 * side with no range before it is cut only from a plain name, words alone;
 * otherwise the street stays as it came. The price is that "Rua 25 de Janeiro
 * - lado par" and "Rua Um - Setor Sul - lado par" keep their side: such a name
 * and a stretch look alike.
 *
 * The limit: a stretch in words with nothing to set it off ("Avenida Um de
 * quinhentos a seiscentos - lado par") reads as a name, and loses its side.
 */
export function withoutRange(street: string | null): string | null {
  if (street === null) return null;
  let name = street;
  for (let parts = parted(name); parts !== null; parts = parted(name)) {
    if (NUMBERS.test(parts.last)) {
      name = parts.name;
    } else if (SIDE.test(parts.last)) {
      const before = beforeNumbers(parts.name);
      if (before === null) return isPlainName(parts.name) ? parts.name : street;
      name = before;
    } else {
      return name;
    }
  }
  return name;
}
