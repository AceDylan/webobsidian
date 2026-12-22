/**
 * Colours of the galaxy (星图) scene. NIGHT adds light onto black; DAY (Halo light, PRD FR-21) lays
 * ink onto pearl: same geometry and motion, its own colours. Only colours and strengths live here.
 */
export interface GalaxyPalette {
  day: boolean;
  /** How light layers combine: added up at night, plain ink by day. */
  blend: GlobalCompositeOperation;
  dust: [cool: string, warm: string];
  orbit: string;
  link: string;
  /** Two-way links, the warp ring. */
  mutual: string;
  beacon: [spike: string, glow: string];
  /** Glows behind the core: colour, size and offset in body radii, strength. */
  haze: { color: string; size: number; dx: number; dy: number; a: number }[];
  /** Streaks racing out of the core: share of them drawn, strength, and strength of the bright head. */
  streak: { cool: string; warm: string; share: number; a: number; head: number };
  ray: { cool: string; warm: string; tip: string; a: number; tipA: number };
  jet: { stops: [string, string, string]; knot: string; knotA: number };
  /** Accretion disk: band stops (0, .05, .3, .62, 1) and particle tints from the inside out. */
  band: [string, string, string, string, string];
  tints: [string, string, string, string, string];
  lens: [string, string];
  photon: string;
  loop: string;
  hud: [string, string];
  wave: [string, string];
  arc: [halo: string, core: string, tip: string];
  /** Where a conduit leaves the core. */
  root: string;
  /** Surges and growing tips; null = the folder's own colour. */
  spark: string | null;
  flash: [string, string];
  /** Backdrop of a saved screenshot. */
  paper: string;
}

export const NIGHT: GalaxyPalette = {
  day: false, blend: 'lighter',
  dust: ['#cfd8ea', '#ffd9a0'], orbit: 'rgba(200,210,235,0.07)', link: '#dce4f5', mutual: '#f2c46d',
  beacon: ['#e8eeff', '#cfdcff'],
  haze: [
    { color: '#ff9a3c', size: 9, dx: 0, dy: 0, a: 0.22 }, { color: '#ffd28a', size: 5.2, dx: 0, dy: 0, a: 0.42 },
    { color: '#9b7bff', size: 7, dx: 0.8, dy: -0.5, a: 0.08 }, { color: '#c9cad8', size: 14, dx: 0, dy: 0, a: 0.1 },
  ],
  streak: { cool: '#ebf0ff', warm: '#ffe2b2', share: 1, a: 1, head: 0.8 },
  ray: { cool: '#f6f0ff', warm: '#ffd59a', tip: '#ffe2b0', a: 1, tipA: 0.8 },
  jet: { stops: ['rgba(255,236,200,0.38)', 'rgba(190,170,255,0.12)', 'rgba(160,140,255,0)'], knot: '#e6dcff', knotA: 0.85 },
  band: ['rgba(255,250,235,0)', 'rgba(255,244,214,0.8)', 'rgba(255,196,118,0.38)', 'rgba(240,128,96,0.16)', 'rgba(200,100,190,0)'],
  tints: ['#fff6e2', '#ffe0a0', '#f8b860', '#f08a5a', '#d877b8'],
  lens: ['#fff0cf', '#ffc27a'], photon: 'rgba(255,248,230,0.3)', loop: '#ffc47a',
  hud: ['#f2c46d', '#c3a6ff'], wave: ['#ffe1a8', '#c3a6ff'],
  arc: ['rgba(255,190,110,0.25)', 'rgba(255,246,225,0.95)', '#ffd28a'],
  root: '#fff4e0', spark: '#fff6e6', flash: ['#fff4dc', '#f2c46d'], paper: '#050507',
};

export const DAY: GalaxyPalette = {
  day: true, blend: 'source-over',
  dust: ['#8fa3d9', '#c4a5f5'], orbit: 'rgba(71,85,150,0.16)', link: '#7387d8', mutual: '#6366f1',
  beacon: ['#a9b8ea', '#b9c6f5'],
  haze: [
    { color: '#c7d2fe', size: 15, dx: 0, dy: 0, a: 0.5 }, { color: '#a5b4fc', size: 9, dx: 0.5, dy: -0.4, a: 0.32 },
    { color: '#67e8f9', size: 6.4, dx: -0.5, dy: 0.3, a: 0.34 }, { color: '#f0abfc', size: 6, dx: 0.9, dy: 0.5, a: 0.2 },
  ],
  streak: { cool: '#38bdf8', warm: '#a78bfa', share: 0.4, a: 0.5, head: 0 },
  ray: { cool: '#818cf8', warm: '#22b8d6', tip: '#22b8d6', a: 1.1, tipA: 0 },
  jet: { stops: ['rgba(129,140,248,0.26)', 'rgba(167,139,250,0.1)', 'rgba(167,139,250,0)'], knot: '#a5b4fc', knotA: 0.5 },
  band: ['rgba(165,243,252,0)', 'rgba(103,214,240,0.62)', 'rgba(129,140,248,0.34)', 'rgba(192,132,252,0.18)', 'rgba(244,114,182,0)'],
  tints: ['#0891b2', '#0ea5e9', '#6366f1', '#a855f7', '#ec4899'],
  lens: ['#4f46e5', '#0891b2'], photon: 'rgba(14,116,144,0.35)', loop: '#6366f1',
  hud: ['#0891b2', '#7c3aed'], wave: ['#22b8d6', '#a78bfa'],
  arc: ['rgba(99,102,241,0.2)', 'rgba(79,70,229,0.75)', '#818cf8'],
  root: '#38a9c9', spark: null, flash: ['#ffffff', '#a5b4fc'], paper: '#f1f4fd',
};
