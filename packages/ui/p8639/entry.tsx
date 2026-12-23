import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { Box } from '../src/components/layout/Box/Box.native';

const q = new URLSearchParams(location.search);
const screen = q.get('screen')!, dark = q.get('dark') === '1';
document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
const ink = dark ? '#e8e8e8' : '#111', cell = dark ? '#2f4f75' : '#bcd4f0';
document.body.style.cssText = `margin:0;font:14px sans-serif;background:${dark ? '#121212' : '#fff'};color:${ink}`;
let commits = 0;
(window as any).commits = () => commits;
const tile = (n: number, style: React.CSSProperties) => <i key={n} style={{ display: 'block', background: cell, outline: `1px solid ${ink}`, fontStyle: 'normal', ...style }}>{n}</i>;
function Page() {
  if (screen === 'loop') {
    return (
      <Box container="k" scroll height={150} style={{ paddingInline: 0 }}>
        <Box direction="column" below={{ container: 'k', width: window.innerWidth - 5, direction: 'row' }}>
          {[1, 2, 3, 4].map((n) => tile(n, { height: 60, width: 60 }))}
        </Box>
      </Box>
    );
  }
  return (
    <Box scroll columns={2} gap={4} p={4} style={{ paddingLeft: -4 }} height={150}>
      {[1, 2, 3, 4, 5, 6].map((n) => tile(n, { height: 60 }))}
    </Box>
  );
}
createRoot(document.getElementById('r')!).render(<React.Profiler id="x" onRender={() => { commits++; }}><Page /></React.Profiler>);
