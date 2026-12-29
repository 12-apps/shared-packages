// The fixtures of the two rules that pair a role's INK with the ground under it
// (FUT-8228), for `./ui-tokens-selftest-colour.mjs`: which shade is an ink, and
// where `contrastText` may stand. `red` must be refused, `green` left alone.

export const INK_CASES = {
  "role-ink": {
    red: {
      web: [
        `const a = { color: theme.palette.primary.main };`,
        `const b = <Box sx={{ color: 'primary.dark' }} />;`,
        `const c = { iconColor: accent.light };`,
        `const { main } = theme.palette.primary; const d = { color: main };`,
        `const { main: fill } = accent; const h = { color: fill };`,
        `const e = { color: theme.palette.warning.dark };`,
        `const g = <Box sx={{ color: (t) => t.palette.primary.main }} />;`,
        `const f = { color: theme.palette.primary.contrastText };`,
        // A status role's main is a fill too: warning is 3.11 on white in the default theme.
        `const i = { color: theme.palette.error.main };`,
        `const j = <Box sx={{ color: 'success.main' }} />;`,
        `const k = { color: 'warning.main' }; const l = { color: 'info.main' };`,
        // The role is chosen, the shade is written.
        "const m = { color: `${color}.main` };",
        "const n = { color: `${color}.contrastText` };",
        `const o = { color: color + '.main' };`,
        `const p = { color: theme.palette[color]['main'] };`,
        // MUI resolves the bare role to its main.
        `import Typography from '@mui/material/Typography/index.js'; const q = <Typography color="primary" />;`,
        `import { Typography as T } from '../../../mui'; const r = <T color={on ? 'error' : 'text.secondary'} />;`,
        `import CheckIcon from '@mui/icons-material/Check'; const s = <CheckIcon color="success" />;`,
        // A table of the same file.
        `const INK = { brand: theme.palette.primary.main, plain: 'inherit' }; const t = { color: INK[tone] };`,
        `const INK = { brand: theme.palette.primary.main, plain: 'inherit' }; const u = { color: INK.brand };`,
        `const LOOK = { brand: { text: theme.palette.primary.main } }; const v = { color: LOOK[tone].text };`,
        `const LOOK = { brand: { text: theme.palette.primary.main } }; const { text } = LOOK.brand; const w = { color: text };`,
        `const { main: color } = accent; const x = { color };`,
        // The glyph of a button, a box, a ring, and an icon's own prop.
        `import IconButton from '@mui/material/IconButton'; const y = <IconButton color="primary" />;`,
        `import { Checkbox } from '@mui/material'; const z = <Checkbox color="primary" />;`,
        `import { Radio } from '@mui/material'; const a2 = <Radio color="primary" />;`,
        `import { CircularProgress } from '@mui/material'; const b2 = <CircularProgress color="primary" />;`,
        `const c2 = <Check htmlColor={theme.palette.primary.main} />;`,
        `import { Button } from '@mui/material'; const d2 = <Button color="primary">Words</Button>;`,
        `import { Button } from '@mui/material'; const e2 = <Button {...rest} variant="outlined" color="primary">Words</Button>;`,
        `import { Button } from '@mui/material'; const VARIANT = { a: 'contained', b: 'text' }; const f2 = <Button variant={VARIANT[rank]} color="primary" />;`,
        `import { Button } from '@mui/material'; const k2 = <Button variant color="primary" />;`,
        // A list or a pseudo-element with no fill of the role anywhere, and a look whose only fill is the ink.
        `const g2 = <Text sx={[{ mt: 1 }, { color: 'primary.contrastText' }]} />;`,
        `const h2 = { '&::after': { bgcolor: 'primary.main' }, color: 'primary.contrastText' };`,
        `const i2 = { fill: 'primary.contrastText', color: 'primary.contrastText' };`,
        // Two names destructured from each other end, and hide nothing after them.
        `import { a, b } from './x'; const f = () => { const { a } = b; return { color: a }; }; const g = () => { const { b } = a; return b; }; const j2 = { color: accent.main };`,
      ],
      native: [
        // An svg's `fill` in a real style is the glyph, not the ground of the words.
        `const j = StyleSheet.create({ icon: { fill: p.main, color: p.contrastText } });`,
        `const g = <View><Text style={[styles.count, { color: p.contrastText }]}>1</Text></View>;`,
        `const h = { fill: p.contrastText, ink: p.contrastText };`,
        `const a = { color: theme.palette.primary.main };`,
        `const b = <Icon color={accent.main} />;`,
        `const c = { color: theme.palette.danger.main };`,
        `const d = <Icon color="danger.main" />;`,
        "const e = <Icon color={`${tone}.main`} />;",
        `const INK = { brand: accent.main, plain: theme.palette.text.primary }; const f = { color: INK[tone] };`,
      ],
    },
    green: {
      web: [
        `const a = { color: theme.palette.primary.ink }; const b = <Icon color={accent.mark} />;`,
        `const c = { color: theme.palette.error.ink }; const d = <Box sx={{ color: 'success.ink' }} />;`,
        // The token of a table that also holds a fill, and a component that solves its own color prop.
        `const INK = { brand: theme.palette.primary.main, plain: theme.palette.text.primary }; const h = { color: INK.plain };`,
        `import Typography from '@mui/material/Typography/index.js'; import { Text } from '../../typography/Text'; const i = <Typography color="text.secondary" />; const j = <Text color="primary" />;`,
        `import { Link } from '../../navigation/Link'; const s = <Link color="primary" />;`,
        // The fill is around the ink: a state, a spread, the element that holds it.
        `const k = { bgcolor: 'primary.main', '&:hover': { color: 'primary.contrastText' } };`,
        `const FILL = { bgcolor: 'primary.main' }; const l = { ...FILL, color: 'primary.contrastText' };`,
        `const m = { bgcolor: 'primary.main', ...(on ? { color: 'primary.contrastText' } : {}) };`,
        `const n = <Box sx={{ bgcolor: 'primary.main' }}><Box><Icon sx={{ color: 'primary.contrastText' }} /></Box></Box>;`,
        `const o = <Box bgcolor="primary.main" color="primary.contrastText" />;`,
        "const q = { bgcolor: `${color}.main`, color: `${color}.contrastText` };",
        `const p = theme.palette.primary; const r = { backgroundColor: theme.palette.primary.main, color: p.contrastText };`,
        `const e = { borderColor: theme.palette.primary.main };`,
        `const f = { backgroundColor: theme.palette.primary.main, color: theme.palette.primary.contrastText };`,
        `const g = { bgcolor: 'primary.dark', color: 'primary.contrastText' };`,
        `import { IconButton } from '@mui/material'; const t = <IconButton color="inherit" />; const u = <Check htmlColor={theme.palette.primary.mark} />;`,
        `import { Button } from '@mui/material'; const v = <Button variant="contained" color="primary" />; const w = <Button variant={variant} color="primary" />; const x = <Button {...rest} color="primary" />;`,
        // A list is one style: the fill is another item, an item of a list inside, or around the words.
        `const y = <Box sx={[{ bgcolor: 'primary.main' }, sx]}><Typography sx={{ color: 'primary.contrastText' }} /></Box>;`,
        `const z = <Box sx={[{ bgcolor: 'primary.main' }, ...[{ color: 'primary.contrastText' }]]} />;`,
        `const a2 = <Box sx={[{ bgcolor: 'action.hover' }, on && { bgcolor: 'primary.main', color: 'primary.contrastText' }]} />;`,
        `const base = [{ bgcolor: 'primary.main' }, { color: 'primary.contrastText' }]; const b2 = <Box sx={base} />;`,
        `const c2 = { ground: p.main, ink: p.contrastText }; const d2 = { surface: p.main, ink: p.contrastText };`,
        `const e2 = { railGround: p.main, railInk: p.contrastText }; const f2 = { railBackground: p.main, railInk: p.contrastText };`,
        `const g2 = <Box sx={[...[{ bgcolor: 'primary.main' }]]}><Typography sx={{ color: 'primary.contrastText' }} /></Box>;`,
        // The fill is outside a width, a medium or a built selector.
        `const j2 = { bgcolor: 'primary.main', '@media print': { color: 'primary.contrastText' }, [theme.breakpoints.up('md')]: { color: 'primary.contrastText' } };`,
        "const k2 = { bgcolor: 'primary.main', [`&.${classes.on}`]: { color: 'primary.contrastText' } };",
        // A chip fills itself with the role; `htmlColor` is CSS and resolves no role.
        `import { Chip, SvgIcon } from '@mui/material'; const h2 = <Chip color="primary" />; const i2 = <SvgIcon htmlColor="primary" />;`,
      ],
      native: [
        `const b = <View style={[styles.dot, { backgroundColor: p.main }]}><Text style={{ color: p.contrastText }}>1</Text></View>;`,
        `const c = <Pressable style={({ pressed }) => [styles.dot, { backgroundColor: pressed ? p.dark : p.main }]}><Text style={{ color: p.contrastText }}>1</Text></Pressable>;`,
        `const d = <Text style={[{ backgroundColor: p.main }, [{ color: p.contrastText }]]}>1</Text>;`,
        `const e = <ScrollView contentContainerStyle={[{ backgroundColor: p.main }]}><Text style={{ color: p.contrastText }}>1</Text></ScrollView>;`,
        `const f = { container: [styles.dot, { backgroundColor: p.main }], label: [styles.words, { color: p.contrastText }] };`,
        `const g = { ground: fill.main, ink: fill.contrastText }; const h = { fill: p.main, ink: p.contrastText }; const i = { railFill: p.main, railInk: p.contrastText };`,
        `const j = <Rail look={{ fill: p.main, ink: p.contrastText }} />; const k = useMemo(() => ({ fill: p.main, ink: p.contrastText }), [p]);`,
        `const a = { container: { backgroundColor: accent.main }, label: { color: accent.contrastText } };`],
    },
  },
  "brand-ink-ground": {
    red: {
      web: [
        `const a = { backgroundColor: alpha(theme.palette.primary.main, 0.7), color: theme.palette.primary.contrastText };`,
        `const b = { bgcolor: 'background.paper', color: 'primary.contrastText' };`,
        `const c = { backgroundColor: theme.palette.secondary.main, color: theme.palette.primary.contrastText };`,
        "const d = { background: `linear-gradient(90deg, ${p.main}, ${p.dark})`, color: p.contrastText };",
        `const e = { background: sheen(theme), color: theme.palette.primary.onFill };`,
        `const f = { backgroundColor: p.main, color: p.contrastText, '&:hover': { backgroundColor: theme.palette.action.hover } };`,
        `const g = { backgroundColor: theme.palette.background.paper, color: inkOver([accent.main]) };`,
        // The branches crossed: the brand's ink on the branch that paints no brand.
        `const h = { bgcolor: on ? 'primary.main' : 'action.selected', color: on ? 'text.secondary' : 'primary.contrastText' };`,
        `const i = { bgcolor: on ? 'primary.main' : 'action.selected', color: !on ? 'primary.contrastText' : 'text.secondary' };`,
        `const j = { bgcolor: tone !== 'brand' ? 'primary.main' : 'action.selected', color: tone === 'brand' ? 'primary.contrastText' : 'inherit' };`,
        `const h2 = { bgcolor: on ? 'primary.main' : 'action.selected', color: 'primary.contrastText' };`,
        `const k = { bgcolor: on ? 'primary.main' : 'action.selected', color: other ? 'primary.contrastText' : 'inherit' };`,
        `const FILL = { brand: 'action.selected', plain: 'primary.main' }; const INK = { brand: 'primary.contrastText', plain: 'inherit' }; const l = { bgcolor: FILL[tone], color: INK[tone] };`,
        `const PAPER = { bgcolor: 'background.paper' }; const m = { bgcolor: 'primary.main', ...PAPER, color: 'primary.contrastText' };`,
        `const n = <Box sx={{ bgcolor: 'primary.main' }}><Box sx={{ bgcolor: 'background.paper' }}><Icon sx={{ color: 'primary.contrastText' }} /></Box></Box>;`,
        "const o = { bgcolor: `${other}.main`, color: `${color}.contrastText` };",
        "const q = { bgcolor: 'primary.main', backgroundImage: `linear-gradient(90deg, ${a}, ${b})`, color: 'primary.contrastText' };",
        "const r = { backgroundImage: `linear-gradient(90deg, ${a}, ${b})`, bgcolor: 'primary.main', color: 'primary.contrastText' };",
        `const s = { bgcolor: 'background.paper', ...(on ? { bgcolor: 'primary.main' } : {}), color: 'primary.contrastText' };`,
        // A list: the last ground wins, and a crossed branch is still crossed.
        `const t = <Box sx={[{ bgcolor: 'primary.main', color: 'primary.contrastText' }, { bgcolor: 'background.paper' }]} />;`,
        `const d2 = <Box sx={[[{ bgcolor: 'primary.main', color: 'primary.contrastText' }], { bgcolor: 'background.paper' }]} />;`,
        `const e2 = <Box sx={[...[{ bgcolor: 'primary.main', color: 'primary.contrastText' }], { bgcolor: 'background.paper' }]} />;`,
        `const u = <Box sx={[{ bgcolor: 'background.paper' }, sx]}><Typography sx={{ color: 'primary.contrastText' }} /></Box>;`,
        `const v = <Box sx={[{ bgcolor: 'primary.main' }, on ? { bgcolor: 'action.hover' } : {}, on ? { color: 'primary.contrastText' } : {}]} />;`,
        `const w = { ground: 'primary.wash', ink: 'primary.contrastText' };`,
        `const x = { bgcolor: 'primary.bannerWash', color: 'primary.contrastText' };`,
        // Two whole styles, the branches crossed.
        `const g2 = <Box sx={on ? { bgcolor: 'primary.main' } : { bgcolor: 'primary.wash' }}><Typography sx={{ color: on ? 'primary.washInk' : 'primary.contrastText' }} /></Box>;`,
        `const h3 = { bgcolor: 'primary.main', color: on ? 'primary.contrastText' : 'inherit', '&:hover': on ? { bgcolor: 'background.paper' } : { bgcolor: 'primary.dark' } };`,
        // A state in every spelling, and a pseudo-element with words of its own.
        `const y = { bgcolor: 'primary.main', color: 'primary.contrastText', '&.Mui-selected:not(:disabled), & .part': { bgcolor: 'background.paper' } };`,
        `const z = { bgcolor: 'primary.main', color: 'primary.contrastText', ':hover': { bgcolor: 'background.paper' } };`,
        `const a2 = { bgcolor: 'primary.main', color: 'primary.contrastText', '&[aria-selected="true"]': { bgcolor: 'background.paper' } };`,
        `const b2 = { bgcolor: 'primary.main', '&::after': { bgcolor: 'background.paper', color: 'primary.contrastText' } };`,
        `const f2 = { bgcolor: 'background.paper', '@media print': { color: 'primary.contrastText' } };`,
        `const c2 = { bgcolor: 'background.paper', '&::after': { color: 'primary.contrastText' } };`,
      ],
      native: [
        `const d = <View style={[styles.dot, { backgroundColor: theme.palette.background.paper }]}><Text style={{ color: p.contrastText }}>1</Text></View>;`,
        `const e = <Pressable style={({ pressed }) => [{ backgroundColor: p.main }, pressed && { backgroundColor: p.wash }]}><Text style={{ color: p.contrastText }}>1</Text></Pressable>;`,
        `const f = <Text style={({ pressed }) => { return [{ backgroundColor: p.main, color: p.contrastText }, { backgroundColor: p.wash }]; }}>1</Text>;`,
        `const g = <Field labelStyle={[{ backgroundColor: p.main, color: p.contrastText }, { backgroundColor: p.wash }]} />;`,
        // An svg's `fill` in a real style is the glyph, not the ground of the words.
        `const l = <View style={{ backgroundColor: theme.palette.background.paper }}><Icon style={{ fill: p.main, color: p.contrastText }} /></View>;`,
        `const j = { container: on ? { backgroundColor: p.main } : { backgroundColor: p.wash }, label: { color: on ? p.washInk : p.contrastText } };`,
        `const k = <View style={on ? { backgroundColor: p.main } : { backgroundColor: p.wash }}><Text style={{ color: on ? p.washInk : p.contrastText }}>1</Text></View>;`,
        `const h = { fill: p.wash, ink: p.contrastText };`,
        `const i = { fill: on ? p.main : p.wash, ink: on ? p.ink : p.contrastText };`,
        `const a = { container: { backgroundColor: alpha(accent.main, 0.1) }, label: { color: accent.contrastText } };`,
        `const b = { backgroundColor: theme.palette.background.paper, color: accent.contrastText };`,
        `const c = { container: { backgroundColor: on ? accent.main : theme.palette.background.paper }, label: { color: on ? accent.ink : accent.contrastText } };`,
      ],
    },
    green: {
      web: [
        `const a = { backgroundColor: p.main, color: p.contrastText, '&:hover': { backgroundColor: p.hover } };`,
        `const b = { backgroundColor: p.main, color: p.contrastText, '&:hover': { backgroundColor: theme.palette.action.hover, color: p.ink } };`,
        `const c = { backgroundColor: p.wash, color: p.washInk };`,
        // Ink and ground chosen by one condition: each branch is its own pair.
        `const d = { bgcolor: on ? 'primary.main' : 'action.selected', color: on ? 'primary.contrastText' : 'text.secondary' };`,
        `const e = { bgcolor: !on ? 'action.selected' : 'primary.main', color: on ? 'primary.contrastText' : 'text.secondary' };`,
        `const f = { bgcolor: tone === 'brand' ? 'primary.main' : 'action.selected', color: tone !== "brand" ? 'text.secondary' : 'primary.contrastText' };`,
        `const g = { bgcolor: on && ready ? 'primary.main' : 'action.selected', color: on && ready ? 'primary.contrastText' : 'inherit' };`,
        `const h = { bgcolor: on || ready ? 'action.selected' : 'primary.main', color: !(on || ready) ? 'primary.contrastText' : 'inherit' };`,
        `const FILL = { brand: 'primary.main', plain: 'action.selected' }; const INK = { brand: 'primary.contrastText', plain: 'inherit' }; const i = { bgcolor: FILL[tone], color: INK[tone] };`,
        `const j = { bgcolor: 'background.paper', ...(on ? { bgcolor: 'primary.main', color: 'primary.contrastText' } : { color: 'inherit' }) };`,
        `const k = <Box sx={{ bgcolor: on ? 'primary.main' : 'background.paper' }}>{on ? <Icon sx={{ color: 'primary.contrastText' }} /> : null}</Box>;`,
        `const l = <Box sx={{ bgcolor: on ? 'background.paper' : 'primary.main' }}>{on ? null : <Icon sx={{ color: 'primary.contrastText' }} />}</Box>;`,
        `const m = <Box sx={{ bgcolor: on ? 'primary.main' : 'background.paper' }}>{on && <Icon sx={{ color: 'primary.contrastText' }} />}</Box>;`,
        `const n = { bgcolor: 'primary.main', ...(!on && { bgcolor: 'action.selected' }), color: on ? 'primary.contrastText' : 'inherit' };`,
        `const p = { ...(look === 'solid' && { bgcolor: 'primary.main', color: 'primary.contrastText' }), ...(look === 'quiet' && { '&:hover': { bgcolor: 'action.hover' } }) };`,
        `const FILL = { brand: 'primary.main', plain: 'action.selected' }; const o = { bgcolor: FILL[tone], color: tone === 'brand' ? 'primary.contrastText' : 'inherit' };`,
        // One condition picks between two whole styles: of the element, of its words, of a state.
        `const u = <Box sx={on ? { bgcolor: 'primary.main' } : { bgcolor: 'primary.wash' }}><Typography sx={{ color: on ? 'primary.contrastText' : 'primary.washInk' }} /></Box>;`,
        `const v = <Box sx={on ? { bgcolor: 'primary.main' } : { bgcolor: 'background.paper' }}><Typography sx={on ? { color: 'primary.contrastText' } : { color: 'primary.ink' }} />{on && <Icon sx={{ color: 'primary.contrastText' }} />}</Box>;`,
        `const BOX = { brand: { bgcolor: 'primary.main' }, plain: { bgcolor: 'primary.wash' } }; const INK = { brand: 'primary.contrastText', plain: 'primary.washInk' }; const w = <Box sx={BOX[tone]}><Typography sx={{ color: INK[tone] }} /></Box>;`,
        `const x = { bgcolor: 'primary.main', color: on ? 'primary.contrastText' : 'inherit', '&:hover': on ? { bgcolor: 'primary.dark' } : { bgcolor: 'background.paper' } };`,
        // Paint of a pseudo-element or of a part inside is not under the words.
        `const q = { bgcolor: 'primary.main', color: 'primary.contrastText', '&::after': { bgcolor: 'background.paper' }, '&:before': { bgcolor: 'background.paper' }, '&:after': { bgcolor: 'background.paper' } };`,
        `const r = { bgcolor: 'primary.main', color: 'primary.contrastText', '& .MuiSwitch-thumb': { bgcolor: 'background.paper' }, '&:hover .part': { bgcolor: 'action.hover' } };`,
        `const s = { bgcolor: 'primary.main', '&::after': { color: 'primary.contrastText' }, '& .part': { color: 'primary.contrastText' } };`,
        `const t = <Box sx={[{ bgcolor: 'action.hover' }, { bgcolor: 'primary.main' }, { color: 'primary.contrastText' }]} />;`,
      ],
      native: [
        `const e = <View style={[{ backgroundColor: p.wash }, on && { backgroundColor: p.main }]}>{on && <Text style={{ color: p.contrastText }}>1</Text>}</View>;`,
        `const f = { fill: on ? p.main : p.wash, ink: on ? p.contrastText : p.washInk };`,
        `const g = <View style={on ? { backgroundColor: p.main } : { backgroundColor: p.wash }}><Text style={{ color: on ? p.contrastText : p.washInk }}>1</Text></View>;`,
        `const h = { container: on ? { backgroundColor: p.main } : { backgroundColor: p.wash }, label: { color: on ? p.contrastText : p.washInk } };`,
        // A list of DATA is not one style: each item is its own pair.
        `const LOOKS = [{ backgroundColor: p.main, color: p.contrastText }, { backgroundColor: p.wash, color: p.washInk }];`,
        `const a = { backgroundColor: accent.main, color: accent.contrastText };`,
        `const b = { backgroundColor: on ? accent.main : theme.palette.background.paper, color: on ? accent.contrastText : theme.palette.text.primary };`,
        `const c = { container: { backgroundColor: on ? accent.main : theme.palette.action.selected }, label: { color: on ? accent.contrastText : accent.ink } };`,
        `const d = { solid: { backgroundColor: accent.main, color: accent.contrastText }, plain: { backgroundColor: theme.palette.background.paper } };`,
      ],
    },
  },
};
