// Where the Hub's light ring should land (PRD FR-23). Switching to this tab, the Hub flies a ring of
// light into the frame and opens the view from there; it asks {source:'hub', type:'beacon', id, wait}
// and gets the galaxy's core back — centre and HUD ring radius, in frame pixels — or `none`, and then
// uses the middle of its stage. The warp flash of this app (CinematicLayer) grows from the same point.
import { fromHub } from './hub';

export interface CoreSpot { x: number; y: number; r: number }

const WAIT_MAX_MS = 1500;
const STEP_MS = 25;

/** The galaxy on screen, if any: tells where its core is, or null while its layout is not settled. */
let source: (() => CoreSpot | null) | null = null;
export function provideCore(fn: () => CoreSpot | null): () => void {
  source = fn;
  return () => { if (source === fn) source = null; };
}

const inView = (s: CoreSpot | null) =>
  s && s.r > 0 && s.x >= 0 && s.y >= 0 && s.x <= window.innerWidth && s.y <= window.innerHeight ? s : null;
const same = (a: CoreSpot, b: CoreSpot) => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 && Math.abs(a.r - b.r) <= 1;

/**
 * The core's place, waiting up to `wait` ms for it: a frame just shown has no size yet, on a cold
 * start the galaxy is still mounting, and panels may still move it — so it must hold for two looks.
 * `expected` = a galaxy is (or is about to be) on screen; otherwise there is nothing to wait for.
 */
export async function coreSpot(wait: number, expected: () => boolean): Promise<CoreSpot | null> {
  const until = Date.now() + Math.min(WAIT_MAX_MS, Math.max(0, wait || 0));
  const look = () => (source ? inView(source()) : null);
  let spot = look();
  while (expected() && Date.now() + STEP_MS <= until) {
    await new Promise((resolve) => setTimeout(resolve, STEP_MS));
    const next = look();
    if (spot && next && same(spot, next)) return next;
    spot = next;
  }
  return spot;
}

/** Answers the Hub's beacon questions. Returns the unsubscribe. */
export function answerHubBeacon(expected: () => boolean): () => void {
  const onMessage = (event: MessageEvent) => {
    if (!fromHub(event)) return;
    const data = event.data as { source?: unknown; type?: unknown; id?: unknown; wait?: unknown } | null;
    if (!data || typeof data !== 'object' || data.source !== 'hub' || data.type !== 'beacon' || !Number.isSafeInteger(data.id)) return;
    const { id } = data, { origin } = event;
    void coreSpot(typeof data.wait === 'number' ? data.wait : 0, expected).then((s) => {
      const at = s ? { x: Math.round(s.x), y: Math.round(s.y), r: Math.round(s.r) } : { none: true };
      window.parent.postMessage({ source: 'webobsidian', type: 'beacon', id, ...at }, origin);
    });
  };
  window.addEventListener('message', onMessage);
  return () => window.removeEventListener('message', onMessage);
}
