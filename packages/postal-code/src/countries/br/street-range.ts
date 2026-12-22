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

/** The numbers: "de 612 a 1510", "de 612 ao fim", "até 610", each number maybe a pair ("610/611"), the side maybe in parentheses. */
const NUMBERS = /^(?:de \d+(?:\/\d+)? (?:a \d+(?:\/\d+)?|ao fim)|ate \d+(?:\/\d+)?)(?: \(lado (?:par|impar)\))?$/;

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

/** `street` without its last part when `pattern` is the whole of that part. */
function withoutLast(street: string, pattern: RegExp): string {
  const at = street.lastIndexOf(SEPARATOR);
  if (at === -1 || !pattern.test(plain(street.slice(at + SEPARATOR.length)))) return street;
  return street.slice(0, at).trimEnd() || street;
}

/**
 * The street's name, its trailing range cut. Only whole trailing parts that
 * are a range go, so a name with a dash or a number of its own ("Rua 5 -
 * Setor Sul") stays as it is. Never empty for a street that was not.
 */
export function withoutRange(street: string | null): string | null {
  return street === null ? null : withoutLast(withoutLast(street, SIDE), NUMBERS);
}
