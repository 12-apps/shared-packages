import { it } from 'vitest';
import { solidAtRest, fillUnderInk } from '../packages/ui/src/components/form/Button/Button.hover';
import { createUiTheme } from '../packages/ui/src/tokens/theme';
import { getContrastRatio } from '../packages/ui/src/tokens/color';
it('p', () => {
  const abs = { white: '#fff', black: '#000' };
  for (const mode of ['light', 'dark'] as const) {
    const t = createUiTheme({ mode });
    for (const r of ['primary','secondary','success','warning','info','danger'] as const) {
      const p = t.palette[r]; const s = solidAtRest(p.main, p.contrastText, abs);
      console.log(mode, r, JSON.stringify(p), getContrastRatio(p.contrastText,p.main).toFixed(2), '=>', JSON.stringify(s), 'hover', fillUnderInk(p.dark, s.ink, abs));
    }
  }
});
