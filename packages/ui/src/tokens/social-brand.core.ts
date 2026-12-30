/**
 * The social-login providers' OWN colours. Brand rules fix these — a host may
 * not "theme" Google's button — so the override exists only for a provider that
 * changes its guideline.
 */
export const SOCIAL_BRAND = {
  googleLogo: { blue: '#4285F4', green: '#34A853', yellow: '#FBBC05', red: '#EA4335' },
  google: { background: '#ffffff', text: '#1f1f1f', border: '#dadce0', hover: '#f5f5f5', hoverBorder: '#dadce0' },
  // The fill is Facebook's own pressed shade, not its #1877F2: white on #1877F2
  // reads 4.23:1, under AA for a 15-18 px label; on #166fe5 it reads 4.73:1
  // (FUT-7869). The logo keeps the guideline blue. Reverting this one line puts
  // the guideline fill back, as an accepted brand exception, if the owner says so.
  facebook: { background: '#166fe5', text: '#ffffff', hover: '#145dbf', logo: '#1877F2' },
  apple: { background: '#000000', text: '#ffffff', hover: '#1a1a1a' },
} as const;
