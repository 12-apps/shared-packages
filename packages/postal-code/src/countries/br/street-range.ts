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

/**
 * A composed name with nothing a stretch could hide behind: Latin letters,
 * accented ones included, and single spaces. The letters are named because
 * Unicode's own class holds signs too ("º", "ʼ").
 */
const PLAIN_NAME = /^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF]+(?: [A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF]+)*$/;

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

/** Whether `street` starts with a range or a side, so that it has no name. */
function isNameless(street: string): boolean {
  const text = street.replace(/^[\s-]+/, '');
  const at = text.indexOf(SEPARATOR);
  const first = plain(at === -1 ? text : text.slice(0, at));
  return NUMBERS.test(first) || SIDE.test(first);
}

/** `street` without the numbers it ends in, or `null` when it does not end in any. */
function beforeNumbers(street: string): string | null {
  const parts = parted(street);
  return parts !== null && NUMBERS.test(parts.last) ? parts.name : null;
}

/**
 * The street's name, its trailing ranges cut. Only whole trailing parts that
 * are a range go, each with its side, so a name with a dash or a number of
 * its own ("Rua 5 - Setor Sul") stays as it is. A street that starts with a
 * range or a side has no name to answer, and comes back as it came. Never
 * empty for a street that was not.
 *
 * A side comes alone too: ApiCEP answers "Praça da Sé - lado ímpar" for
 * 01001-000 and "Praça da Sé - lado par" for 01001-001. But a stretch that was
 * not read would name both sides without its own, so a side with no range
 * before it is cut only from a {@link PLAIN_NAME}; otherwise the street comes
 * back as it came. What that leaves:
 * - A name with any sign or digit keeps a side alone ("Rua 25 de Janeiro -
 *   lado par", "Av. Dr. Arnaldo - lado par").
 * - A stretch in words with nothing to set it off ("Avenida Um de quinhentos
 *   a seiscentos - lado par") reads as a name, and loses its side.
 * - A stretch that was not read stays when a range after it is cut: "Avenida
 *   Um (5 a 9) - de 20 a 30" reads as a numbered name.
 */
export function withoutRange(street: string | null): string | null {
  if (street === null || isNameless(street)) return street;
  let name = street;
  for (let parts = parted(name); parts !== null; parts = parted(name)) {
    if (NUMBERS.test(parts.last)) {
      name = parts.name;
    } else if (SIDE.test(parts.last)) {
      const before = beforeNumbers(parts.name);
      if (before === null) return PLAIN_NAME.test(parts.name.normalize('NFC')) ? parts.name : street;
      name = before;
    } else {
      return name;
    }
  }
  return name;
}
