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
  dust: ['#8fa3c8', '#d9bf8c'], orbit: 'rgba(31,63,143,0.15)', link: '#7488b5', mutual: '#1f3f8f',
  beacon: ['#b4c5e8', '#cfdaf0'],
  haze: [
    { color: '#cfdaf0', size: 15, dx: 0, dy: 0, a: 0.34 }, { color: '#b4c5e8', size: 9, dx: 0.5, dy: -0.4, a: 0.22 },
    { color: '#efe3cb', size: 6.4, dx: -0.5, dy: 0.3, a: 0.22 },
  ],
  streak: { cool: '#7f9cd8', warm: '#d9bf8c', share: 0.14, a: 0.34, head: 0 },
  ray: { cool: '#7f9cd8', warm: '#b8924f', tip: '#7f9cd8', a: 0.78, tipA: 0 },
  jet: { stops: ['rgba(63,107,201,0.25)', 'rgba(127,156,216,0.1)', 'rgba(127,156,216,0)'], knot: '#b4c5e8', knotA: 0.5 },
  band: ['rgba(180,197,232,0)', 'rgba(63,107,201,0.52)', 'rgba(127,156,216,0.28)', 'rgba(180,197,232,0.15)', 'rgba(180,197,232,0)'],
  tints: ['#1f3f8f', '#2c55b0', '#3f6bc9', '#7f9cd8', '#c9ab72'],
  lens: ['#e3d3ae', '#b4c5e8'], photon: 'rgba(31,63,143,0.3)', loop: '#2c55b0',
  hud: ['#1f3f8f', '#b8924f'], wave: ['#7f9cd8', '#b4c5e8'],
  arc: ['rgba(31,63,143,0.2)', 'rgba(31,63,143,0.75)', '#7f9cd8'],
  root: '#7f9cd8', spark: null, flash: ['#ffffff', '#b4c5e8'], paper: '#f5f6f9',
};
