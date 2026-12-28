import { describe, expect, it, vi } from 'vitest';

import { exactSeen } from './measure';
import { alpha } from '../color';
import { inkFor, type InkTheme } from '../ink-for';

const WHITE = '#FFFFFF';
const BLACK = '#000000';
const DAY: InkTheme = { palette: { background: { default: '#FAFAFA', paper: WHITE } }, uiSurfaces: { raised: WHITE, sunken: '#DCDCDC' } };
const NIGHT: InkTheme = { palette: { background: { default: '#101010', paper: '#1C1C1C' } }, uiSurfaces: { raised: '#2E2E2E', sunken: '#050505' } };
const SCHEMES = [['light', DAY, '#7A7A7A', 'sunken'], ['dark', NIGHT, '#7A7A7A', 'raised']] as const;

const groundsOf = ({ palette, uiSurfaces }: InkTheme): string[] => [palette.background.default, palette.background.paper, uiSurfaces?.raised ?? WHITE, uiSurfaces?.sunken ?? WHITE];
const worst = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));

/** What `inkFor` promises, run by the web lane and by the native one. */
export function inkForCases(entry: { inkFor: typeof inkFor }): void {
  const ask = entry.inkFor;

  describe('inkFor', () => {
    for (const [scheme, theme, ink, hardest] of SCHEMES) {
      for (const text of [undefined, 4.5, 7]) {
        const declared = { ...theme, contrast: text === undefined ? undefined : { text } };
        it(`holds a ${scheme} ink on the page, the paper, raised and sunken at ${text ?? 'the default 4.5'}`, () => {
          const drawn = ask(declared, { ink });
          expect(worst(ink, groundsOf(theme))).toBeLessThan(text ?? 4.5);
          expect(worst(drawn, groundsOf(theme))).toBeGreaterThanOrEqual(text ?? 4.5);
          expect(worst(drawn, groundsOf(theme))).toBe(exactSeen(drawn, theme.uiSurfaces?.[hardest] ?? ''));
          // The nearest step, not the end of the walk.
          expect(worst(drawn, groundsOf(theme))).toBeLessThan((text ?? 4.5) + 1.3);
        });
      }

      it(`gives a ${scheme} ink that holds back byte for byte`, () => {
        const reads = scheme === 'light' ? 'rgba(0, 0, 0, 0.87)' : '#fff';
        expect(ask(theme, { ink: reads })).toBe(reads);
      });

      it(`holds an icon at the nonText number, ${scheme}`, () => {
        const icon = ask(theme, { ink, as: 'nonText' });
        expect(icon).toBe(ink);
        const declared = ask({ ...theme, contrast: { nonText: 5 } }, { ink, as: 'nonText' });
        expect(worst(declared, groundsOf(theme))).toBeGreaterThanOrEqual(5);
      });

      it(`fades a quiet ${scheme} ink only as far as the number allows`, () => {
        const body = scheme === 'light' ? BLACK : WHITE;
        expect(ask(theme, { ink: body, quiet: true })).toBe(alpha(body, 0.8));
        const muted = scheme === 'light' ? 'rgba(0, 0, 0, 0.62)' : 'rgba(255, 255, 255, 0.55)';
        const quiet = ask(theme, { ink: muted, quiet: true });
        expect(worst(quiet, groundsOf(theme))).toBeGreaterThanOrEqual(4.5);
        expect(worst(quiet, groundsOf(theme))).toBeLessThan(worst(muted, groundsOf(theme)));
        expect(worst(alpha(muted, (scheme === 'light' ? 0.62 : 0.55) * 0.8), groundsOf(theme))).toBeLessThan(4.5);
      });
    }

    it('answers for what the component paints, whatever the plain surfaces are', () => {
      const fill = '#6366F1';
      expect(exactSeen(ask(DAY, { ink: '#8A8CF5', on: [fill] }), fill)).toBeGreaterThanOrEqual(4.5);
      expect(ask(DAY, { ink: '#999999', on: [BLACK] })).toBe('#999999');
    });

    it('lays a see-through layer over every plain surface, and one layer over another', () => {
      const wash = 'rgba(0, 0, 0, 0.2)';
      const drawn = ask(DAY, { ink: '#6A6A6A', on: [wash] });
      expect(exactSeen(drawn, '#B0B0B0')).toBeGreaterThanOrEqual(4.5);
      const twice = ask(DAY, { ink: '#404040', on: [WHITE, [wash, 'rgba(0, 0, 0, 0.5)']] });
      expect(exactSeen(twice, '#808080')).toBeGreaterThanOrEqual(4.5);
      expect(ask(DAY, { ink: '#707070', on: [WHITE] })).toBe('#707070');
    });

    it('lays a see-through ink thicker before it changes its shade', () => {
      expect(ask(DAY, { ink: 'rgba(0, 0, 0, 0.4)' })).toMatch(/^rgba\(0, 0, 0, 0\.\d+\)$/);
      const coloured = ask(DAY, { ink: 'rgba(120, 120, 255, 0.5)' });
      expect(worst(coloured, groundsOf(DAY))).toBeGreaterThanOrEqual(4.5);
    });

    it('draws the shade that reads best where none makes the number', () => {
      expect(ask({ ...DAY, contrast: { text: 7 } }, { ink: '#808080', on: ['#777777'] })).toMatch(/^(#000000|rgb\(0, 0, 0\))$/);
    });

    it('stands on the grounds a surface around it states, not on the page', () => {
      expect(ask({ ...DAY, heldOn: ['#202020'] }, { ink: '#FFFFFF' })).toBe('#FFFFFF');
      expect(ask({ ...DAY, backOn: [WHITE] }, { ink: '#707070' })).toBe('#707070');
    });

    it('moves nothing for a theme that states no raised and no sunken surface', () => {
      const { palette } = DAY;
      expect(ask({ palette }, { ink: '#707070' })).toBe('#707070');
      expect(ask({ palette, uiSurfaces: {} }, { ink: '#707070' })).toBe('#707070');
      expect(ask(DAY, { ink: '#707070' })).not.toBe('#707070');
    });

    it('drops a host surface left on a scope of the other scheme', () => {
      const ink = 'rgba(255, 255, 255, 0.7)';
      const dark: InkTheme = { ...DAY, palette: NIGHT.palette };
      expect(ask(dark, { ink })).toBe(ink);
      expect(ask(dark, { ink: '#FFFFFF' })).toBe('#FFFFFF');
      const light: InkTheme = { ...NIGHT, palette: DAY.palette };
      expect(ask(light, { ink: 'rgba(0, 0, 0, 0.6)' })).toBe('rgba(0, 0, 0, 0.6)');
      // The one of the two that still belongs to the page is held on.
      const half: InkTheme = { ...dark, uiSurfaces: { raised: '#2E2E2E', sunken: '#DCDCDC' } };
      expect(exactSeen(ask(half, { ink: '#7A7A7A' }), '#2E2E2E')).toBeGreaterThanOrEqual(4.5);
    });

    it('holds a role on the fill of another once the theme states that fill as its ground', () => {
      const roles = ['#1976D2', '#D32F2F', '#ED6C02', '#0288D1', '#2E7D32'];
      for (const fill of roles) {
        for (const ink of roles.filter((role) => role !== fill)) {
          const drawn = ask({ ...DAY, grounds: [fill] }, { ink });
          const reachable = Math.max(exactSeen(WHITE, fill), exactSeen(BLACK, fill));
          expect(reachable).toBeGreaterThanOrEqual(4.5);
          expect(exactSeen(drawn, fill)).toBeGreaterThanOrEqual(4.5);
        }
      }
    });

    it('leaves out a ground it cannot read, and still holds on the others', () => {
      const theme = { ...DAY, uiSurfaces: { sunken: 'var(--floor)' } };
      expect(ask(theme, { ink: '#707070', on: ['var(--fill)'] })).toBe('#707070');
      expect(worst(ask(theme, { ink: '#999999' }), ['#FAFAFA', WHITE])).toBeGreaterThanOrEqual(4.5);
    });

    it('gives back an ink it cannot read, and says so once in development', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      expect(ask(DAY, { ink: 'var(--brand)' })).toBe('var(--brand)');
      expect(ask(DAY, { ink: 'var(--brand)', quiet: true })).toBe('var(--brand)');
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]?.[0]).toContain('var(--brand)');
      vi.stubEnv('NODE_ENV', 'production');
      ask(DAY, { ink: 'var(--other)' });
      expect(warn).toHaveBeenCalledTimes(1);
      vi.unstubAllEnvs();
      warn.mockRestore();
    });
  });
}
