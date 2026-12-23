import type { CepFieldBaseProps } from './CepField.base';

export type { CepAddress, CepLookupStatus } from './CepField.base';

/** The web {@link CepField}'s props: the shared contract, plus what only an `<input>` has. */
export interface CepFieldProps extends CepFieldBaseProps {
  /**
   * The `<input>`'s `autocomplete`. Defaults to `postal-code`, which lets the
   * browser offer the signed-in person's own CEP — right on their own address
   * form, wrong on a form for somebody else's (a supplier): pass `off` there,
   * or the owner's CEP goes in and the lookup fills the owner's street
   * (FUT-4140).
   */
  autoComplete?: string;
  /**
   * Whether password managers may treat the box as theirs. `offer` (default)
   * leaves them alone, as the field always has. `ignore` marks the `<input>`
   * with `data-lpignore`, `data-1p-ignore` and `data-bwignore`, so LastPass,
   * 1Password and Bitwarden keep their icon and fill out of a lone CEP box that
   * their heuristics read as a login field (FUT-4444). The browser's own
   * `autocomplete` is untouched: a saved CEP is still offered.
   */
  passwordManagers?: 'offer' | 'ignore';
}
