export const SEEDS: Record<string, any> = {
  def: {}, 'c-7': { contrast: { text: 7 } }, 'c-3': { contrast: { text: 3 } },
  lime: { p: '#7ED957' }, navy: { p: '#0B1F4B' }, grey: { p: '#8A8A8A' }, translucent: { p: 'rgba(21,101,192,0.6)' },
  green: { p: '#0E9F6E' }, red: { p: '#D42B1F' }, blue: { p: '#1565C0' },
  'green-7': { p: '#0E9F6E', contrast: { text: 7 } }, 'red-7': { p: '#D42B1F', contrast: { text: 7 } }, 'blue-7': { p: '#1565C0', contrast: { text: 7 } }, 'translucent-7': { p: 'rgba(21,101,192,0.6)', contrast: { text: 7 } },
};
export const opts = (k: string, mode: 'light' | 'dark'): any => { const s = SEEDS[k]; return { mode, ...(s.contrast ? { contrast: s.contrast } : {}), ...(s.p ? { palette: { primary: s.p, secondary: s.p } } : {}) }; };
