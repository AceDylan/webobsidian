import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DAY, NIGHT } from '../src/lib/galaxyPalette.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** Split a CSS selector list by top-level commas (ignoring commas inside :is(...), :has(...), etc.). */
function splitSelectors(raw: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      out.push(raw.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = raw.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

/** Collect every style rule selector in CSS, recursing into @media/@supports and skipping @keyframes. */
function collectSelectors(css: string): { selector: string; body: string }[] {
  const clean = stripComments(css);
  const rules: { selector: string; body: string }[] = [];
  const walk = (src: string) => {
    let i = 0;
    while (i < src.length) {
      while (i < src.length && /\s/.test(src[i])) i++;
      if (i >= src.length) break;
      const brace = src.indexOf('{', i);
      if (brace < 0) break;
      const header = src.slice(i, brace).trim();
      let depth = 1;
      let j = brace + 1;
      while (j < src.length && depth > 0) {
        if (src[j] === '{') depth++;
        else if (src[j] === '}') depth--;
        j++;
      }
      const body = src.slice(brace + 1, j - 1);
      i = j;
      if (/^@(?:media|supports|layer)\b/i.test(header)) {
        walk(body);
      } else if (/^@keyframes\b/i.test(header)) {
        continue;
      } else if (!header.startsWith('@')) {
        for (const selector of splitSelectors(header)) {
          rules.push({ selector, body });
        }
      }
    }
  };
  walk(clean);
  return rules;
}

/** Parse custom property declarations from a CSS block body. */
function parseVars(body: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const m of body.matchAll(/(--[a-zA-Z0-9-]+)\s*:\s*([^;]+);/g)) {
    vars[m[1]] = m[2].trim();
  }
  return vars;
}

type RGB = [number, number, number];
const parseHex = (hex: string): RGB => {
  const h = hex.replace(/^#/, '');
  assert.equal(h.length, 6, `expected 6-digit hex, got ${hex}`);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const blendOver = (fg: RGB, alpha: number, bg: RGB): RGB => [
  Math.round(fg[0] * alpha + bg[0] * (1 - alpha)),
  Math.round(fg[1] * alpha + bg[1] * (1 - alpha)),
  Math.round(fg[2] * alpha + bg[2] * (1 - alpha)),
];
const luminance = ([r, g, b]: RGB): number => {
  const c = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a: RGB, b: RGB): number => {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

const starcoreCss = read('src/styles/starcore-light.css');
const haloCss = read('src/styles/halo.css');
const cinematicCss = read('src/styles/cinematic.css');
const galaxyCss = read('src/styles/galaxy.css');
const obsidianCss = read('src/styles/obsidian.css');
const galaxyPaletteSrc = read('src/lib/galaxyPalette.ts');

test('declares all 9 required Starcore Light v1 --sc-* tokens on .halo-theme.theme-light', () => {
  const rules = collectSelectors(starcoreCss).filter((r) => r.selector === '.halo-theme.theme-light');
  assert.ok(rules.length > 0, 'missing .halo-theme.theme-light token block');
  const vars = Object.assign({}, ...rules.map((r) => parseVars(r.body)));
  const expected: Record<string, string> = {
    '--sc-bg': '#F5F6F9',
    '--sc-surface': '#FFFFFF',
    '--sc-text': '#131D33',
    '--sc-muted': '#525E76',
    '--sc-border': '#DFE4ED',
    '--sc-accent': '#1F3F8F',
    '--sc-focus': '#1F3F8F',
    '--sc-gold': '#B8924F',
    '--sc-radius-card': '16px',
    '--sc-radius-control': '10px',
  };
  for (const [k, v] of Object.entries(expected)) {
    assert.equal(vars[k], v, `${k} must be ${v}`);
  }
});

test('every selector in starcore-light.css is scoped inside .halo-theme.theme-light', () => {
  const rules = collectSelectors(starcoreCss);
  assert.ok(rules.length > 20, 'expected substantial rule set in starcore-light.css');
  for (const { selector } of rules) {
    assert.match(
      selector,
      /\.halo-theme\.theme-light(?:\b|$)/,
      `selector leaked outside .halo-theme.theme-light: ${selector}`,
    );
  }
});

test('defines unified 2px solid var(--sc-focus) :focus-visible rules, inset clip guards and motion/touch downgrades', () => {
  const clean = stripComments(starcoreCss);
  const allRules = collectSelectors(starcoreCss);
  const focusRules = allRules.filter((r) => r.selector.includes(':focus-visible'));
  assert.ok(
    focusRules.some((r) => /outline\s*:\s*2px\s+solid\s+var\(--sc-focus\)/.test(r.body)),
    'expected a :focus-visible rule with outline: 2px solid var(--sc-focus)',
  );

  // Clipped controls must use inset focus outlines, and active sapphire segment needs a white separator ring.
  const insetFocus = focusRules.filter(
    (r) =>
      /outline\s*:\s*2px\s+solid\s+var\(--sc-focus\)/.test(r.body) &&
      /outline-offset\s*:\s*-2px/.test(r.body),
  );
  for (const token of ['.palette-input', '.rg-twisty', '.seg button']) {
    assert.ok(
      insetFocus.some((r) => r.selector.includes(token)),
      `expected ${token} in inset (-2px) :focus-visible rule`,
    );
  }
  assert.ok(
    focusRules.some(
      (r) =>
        r.selector.includes('.seg button.active:focus-visible') &&
        /box-shadow\s*:\s*inset\s+0\s+0\s+0\s+4px\s+(?:var\(--sc-surface\)|#fff(?:fff)?)/i.test(r.body),
    ),
    'expected white inner separator on .seg button.active:focus-visible',
  );

  // Settings container is a programmatic focus landing spot, not an interactive control; login errors align icon + text.
  const obsidianRules = collectSelectors(obsidianCss);
  assert.ok(
    obsidianRules.some((r) => r.selector === '.settings-modal:focus' && /outline\s*:\s*none/.test(r.body)),
    'expected .settings-modal:focus { outline: none } in obsidian.css',
  );
  assert.ok(
    obsidianRules.some((r) => r.selector === '.login-card .err' && /display\s*:\s*flex/.test(r.body)),
    'expected .login-card .err { display: flex } in obsidian.css',
  );

  assert.match(clean, /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/);
  const touchMediaMatch = clean.match(
    /@media\s*\(\s*max-width\s*:\s*767px\s*\)\s*,\s*\(\s*hover\s*:\s*none\s*\)\s+and\s+\(\s*pointer\s*:\s*coarse\s*\)\s*\{([\s\S]*?\n)\}/,
  );
  assert.ok(touchMediaMatch, 'expected narrow/touch media block in starcore-light.css');
  const touchRules = collectSelectors(touchMediaMatch[1]);
  assert.ok(
    touchRules.some(
      (r) =>
        r.selector.includes('.fx-boot') &&
        r.selector.includes('.fx-warp') &&
        /display\s*:\s*none/.test(r.body),
    ),
    'expected narrow/touch media block to hide .fx-boot and .fx-warp',
  );
  assert.ok(
    touchRules.some(
      (r) =>
        r.selector === '.fx-cinematic.halo-theme.theme-light .main-pane.fx-materialize' &&
        /animation\s*:\s*none/.test(r.body),
    ),
    'expected narrow/touch media block to disable .fx-cinematic.halo-theme.theme-light .main-pane.fx-materialize',
  );
});

test('task checkbox styling never overrides :checked accent fill', () => {
  const checkboxRules = collectSelectors(starcoreCss).filter(
    (r) => r.selector.includes('.cm-task-checkbox') || r.selector.includes('input[type="checkbox"]'),
  );
  assert.ok(checkboxRules.length >= 2, 'expected task checkbox rules for live editor and preview');
  for (const { selector, body } of checkboxRules) {
    if (/\b(?:background|border-color)\s*:/.test(body)) {
      assert.match(
        selector,
        /:not\(:checked\)/,
        `checkbox background/border rule must guard :not(:checked) so checked boxes keep accent fill: ${selector}`,
      );
    }
  }
});

test('removes legacy ion-blue (#2f5be0 / 47 91 224) from Halo light styles and daylight galaxy palette', () => {
  const legacy = /#2f5be0|47\s+91\s+224|47\s*,\s*91\s*,\s*224/i;
  for (const [name, src] of [
    ['halo.css', haloCss],
    ['cinematic.css', cinematicCss],
    ['galaxy.css', galaxyCss],
    ['galaxyPalette.ts', galaxyPaletteSrc],
  ]) {
    assert.equal(legacy.test(src), false, `${name} still contains legacy ion-blue colour`);
  }
});

test('DAY galaxy paper matches #f5f6f9 and NIGHT palette is byte-for-byte unchanged', () => {
  assert.equal(DAY.paper, '#f5f6f9');
  const NIGHT_SNAPSHOT = {
    day: false,
    blend: 'lighter',
    dust: ['#cfd8ea', '#ffd9a0'],
    orbit: 'rgba(200,210,235,0.07)',
    link: '#dce4f5',
    mutual: '#f2c46d',
    beacon: ['#e8eeff', '#cfdcff'],
    haze: [
      { color: '#ff9a3c', size: 9, dx: 0, dy: 0, a: 0.22 },
      { color: '#ffd28a', size: 5.2, dx: 0, dy: 0, a: 0.42 },
      { color: '#9b7bff', size: 7, dx: 0.8, dy: -0.5, a: 0.08 },
      { color: '#c9cad8', size: 14, dx: 0, dy: 0, a: 0.1 },
    ],
    streak: { cool: '#ebf0ff', warm: '#ffe2b2', share: 1, a: 1, head: 0.8 },
    ray: { cool: '#f6f0ff', warm: '#ffd59a', tip: '#ffe2b0', a: 1, tipA: 0.8 },
    jet: {
      stops: ['rgba(255,236,200,0.38)', 'rgba(190,170,255,0.12)', 'rgba(160,140,255,0)'],
      knot: '#e6dcff',
      knotA: 0.85,
    },
    band: [
      'rgba(255,250,235,0)',
      'rgba(255,244,214,0.8)',
      'rgba(255,196,118,0.38)',
      'rgba(240,128,96,0.16)',
      'rgba(200,100,190,0)',
    ],
    tints: ['#fff6e2', '#ffe0a0', '#f8b860', '#f08a5a', '#d877b8'],
    lens: ['#fff0cf', '#ffc27a'],
    photon: 'rgba(255,248,230,0.3)',
    loop: '#ffc47a',
    hud: ['#f2c46d', '#c3a6ff'],
    wave: ['#ffe1a8', '#c3a6ff'],
    arc: ['rgba(255,190,110,0.25)', 'rgba(255,246,225,0.95)', '#ffd28a'],
    root: '#fff4e0',
    spark: '#fff6e6',
    flash: ['#fff4dc', '#f2c46d'],
    paper: '#050507',
  };
  assert.deepEqual(NIGHT, NIGHT_SNAPSHOT);
});

test('Starcore Light v1 text tokens, primary/danger buttons and 8 semantic colours meet WCAG AA (>= 4.5)', () => {
  const scRules = collectSelectors(starcoreCss).filter((r) => r.selector === '.halo-theme.theme-light');
  const scVars = Object.assign({}, ...scRules.map((r) => parseVars(r.body)));
  const haloRules = collectSelectors(haloCss).filter((r) => r.selector === '.halo-theme.theme-light');
  const haloVars = Object.assign({}, ...haloRules.map((r) => parseVars(r.body)));

  const white = parseHex('#FFFFFF');
  const bg = parseHex(scVars['--sc-bg']);
  const accent = parseHex(scVars['--sc-accent']);
  const softOverBg = blendOver(accent, 0.09, bg);
  const softOverWhite = blendOver(accent, 0.09, white);

  // Text & status tokens on white and #F5F6F9
  for (const name of ['--sc-text', '--sc-muted', '--sc-faint', '--sc-accent', '--sc-accent-hover', '--sc-danger', '--sc-success', '--sc-warning']) {
    const fg = parseHex(scVars[name]);
    assert.ok(contrast(fg, white) >= 4.5, `${name} (${scVars[name]}) on #FFFFFF < 4.5`);
    assert.ok(contrast(fg, bg) >= 4.5, `${name} (${scVars[name]}) on #F5F6F9 < 4.5`);
  }
  // Faint & active ink on soft-indigo active row surface
  assert.ok(contrast(parseHex(scVars['--sc-faint']), softOverBg) >= 4.5, '--sc-faint on active soft-indigo bg < 4.5');
  assert.ok(contrast(parseHex(scVars['--sc-accent-hover']), softOverBg) >= 4.5, '--sc-accent-hover on active soft-indigo bg < 4.5');
  assert.ok(contrast(parseHex(scVars['--sc-accent-hover']), softOverWhite) >= 4.5, '--sc-accent-hover on active soft-indigo white < 4.5');

  // White text on primary, hover and danger buttons
  for (const name of ['--sc-accent', '--sc-accent-hover', '--sc-danger-btn']) {
    assert.ok(contrast(white, parseHex(scVars[name])) >= 4.5, `white text on ${name} (${scVars[name]}) < 4.5`);
  }

  // 8 syntax/callout colours on white, #F5F6F9 and 10% self-tinted callout background
  for (const hue of ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink']) {
    const hex = haloVars[`--color-${hue}`];
    const rgbStr = haloVars[`--color-${hue}-rgb`];
    assert.ok(hex, `missing --color-${hue} on .halo-theme.theme-light`);
    assert.ok(rgbStr, `missing --color-${hue}-rgb on .halo-theme.theme-light`);
    const fg = parseHex(hex);
    assert.equal(rgbStr, fg.join(', '), `--color-${hue}-rgb must match ${hex}`);
    const calloutBg = blendOver(fg, 0.1, white);
    assert.ok(contrast(fg, white) >= 4.5, `--color-${hue} (${hex}) on #FFFFFF < 4.5`);
    assert.ok(contrast(fg, bg) >= 4.5, `--color-${hue} (${hex}) on #F5F6F9 < 4.5`);
    assert.ok(contrast(fg, calloutBg) >= 4.5, `--color-${hue} (${hex}) on 10% callout bg < 4.5`);
  }
});
