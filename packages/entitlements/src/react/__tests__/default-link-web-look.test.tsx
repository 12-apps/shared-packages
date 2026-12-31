// @vitest-environment jsdom
/**
 * The default link in a browser, as the page gets it: its elements and every
 * style rule they name. The press layer is marked for a device (FUT-9595), and
 * a browser is given nothing for that: what is written here is what was drawn
 * before the mark.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { SurfaceLink } from '../surface-link';
import type { ResolvedWebConfig } from '../web-config';

const CONFIG = { LinkComponent: undefined } as ResolvedWebConfig;

afterEach(cleanup);

/** Every rule on the page that one of the link's own classes selects, in the order written. */
function rulesOf(link: Element): string[] {
  const classes = [link, ...link.querySelectorAll('*')].flatMap((node) => [...node.classList]);
  return [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .map((rule) => rule.cssText)
    .filter((text) => classes.some((name) => text.includes(`.${name}`)));
}

function drawn(size: 'sm' | 'md'): { html: string; rules: string[] } {
  render(
    <SurfaceLink config={CONFIG} size={size} to="/acme/plans">
      See every plan
    </SurfaceLink>,
  );
  const link = screen.getByRole('link');
  return { html: link.outerHTML, rules: rulesOf(link) };
}

it('draws the small link as before: the anchor, its words and an empty press layer 16 px over and 8 px under', () => {
  expect(drawn('sm')).toMatchInlineSnapshot(`
    {
      "html": "<a class="MuiBox-root css-1lunwxm" href="/acme/plans"><span class="MuiTypography-root MuiTypography-body1 css-kv4x6o-MuiTypography-root">See every plan</span><div class="MuiBox-root css-1twyw5r"></div></a>",
      "rules": [
        ".css-1lunwxm {position: relative; -webkit-text-decoration: none; text-decoration: none;}",
        ".css-1lunwxm:focus-visible {outline-width: 2px; outline-style: solid; outline-color: #1976d2; outline-offset: 0px;}",
        ".css-kv4x6o-MuiTypography-root {margin: 0; font-family: "Roboto","Helvetica","Arial",sans-serif; font-weight: 400; font-size: 0.875rem; line-height: 1.3; letter-spacing: 0.00938em; color: #1976d2; font-style: normal; -webkit-text-decoration: underline; text-decoration: underline; -webkit-transition: all 0.2s ease; transition: all 0.2s ease;}",
        ".css-1twyw5r {position: absolute; top: -16px; right: 0rem; bottom: -8px; left: 0rem;}",
      ],
    }
  `);
});

it('draws the body-size link as before: the press layer 8 px over and under', () => {
  expect(drawn('md')).toMatchInlineSnapshot(`
    {
      "html": "<a class="MuiBox-root css-1lunwxm" href="/acme/plans"><span class="MuiTypography-root MuiTypography-body1 css-18yyici-MuiTypography-root">See every plan</span><div class="MuiBox-root css-1w0b7om"></div></a>",
      "rules": [
        ".css-1lunwxm {position: relative; -webkit-text-decoration: none; text-decoration: none;}",
        ".css-1lunwxm:focus-visible {outline-width: 2px; outline-style: solid; outline-color: #1976d2; outline-offset: 0px;}",
        ".css-18yyici-MuiTypography-root {margin: 0; font-family: "Roboto","Helvetica","Arial",sans-serif; font-weight: 400; font-size: 1rem; line-height: 1.5; letter-spacing: 0.00938em; color: #1976d2; font-style: normal; -webkit-text-decoration: underline; text-decoration: underline; -webkit-transition: all 0.2s ease; transition: all 0.2s ease;}",
        ".css-1w0b7om {position: absolute; top: -8px; right: 0rem; bottom: -8px; left: 0rem;}",
      ],
    }
  `);
});

it('hands the browser no mark of the press layer', () => {
  const { html } = drawn('sm');
  expect(html.toLowerCase()).not.toContain('presslayer');
  expect(screen.getByRole('link').lastElementChild?.attributes).toHaveLength(1);
});
