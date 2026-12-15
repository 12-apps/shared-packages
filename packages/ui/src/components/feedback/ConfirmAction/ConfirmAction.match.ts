/**
 * Whether what was typed is the word asked for — trimmed, and in any case.
 * The gate is a pause, not a spelling test: a phone's automatic capital C
 * ("Confirmar") or a held Caps Lock must not lock the act (FUT-3905). Shared
 * by both renderers, so it imports nothing.
 */
export function typedMatches(typed: string, expected: string): boolean {
  return typed.trim().toLocaleLowerCase('pt-BR') === expected.trim().toLocaleLowerCase('pt-BR');
}
