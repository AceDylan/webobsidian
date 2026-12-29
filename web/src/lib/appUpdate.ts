// Moving an open page to a newly deployed build (rules in autoReload.ts), and reloading along with the
// Bookmark Hub: before the Hub reloads itself it asks each frame {source:'hub', type:'idle', id}
// → {source:'webobsidian', type:'idle', id, idle}, and says {type:'reloading'} when it goes.
import { writesInFlight } from './api';
import { autoReload, buildOf, pageActivity } from './autoReload';
import { fromHub, isFramed } from './hub';
import { useStore } from './store';

const CHECK_EVERY_MS = 5 * 60_000;
const TRIED_KEY = 'webobsidian.reloaded';
const PLACE_KEY = 'webobsidian.place';
const PLACE_MS = 60_000;
const PLACE_WAIT_MS = 8_000;
const SCROLLERS = ['.cm-scroller', '.cm-host', '.markdown-preview'].map((s) => `.main-pane ${s}`);

// Read before anything is added to <head> on demand.
const running = typeof document === 'undefined' ? '' : buildOf(document.head.innerHTML);

function session(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

async function servingBuild(): Promise<string | null> {
  try {
    const res = await fetch('/', { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(10_000) });
    // A login page put in front of the site has no build of ours: not an answer.
    return res.ok && !res.redirected ? buildOf(await res.text()) || null : null;
  } catch {
    return null;
  }
}

const playing = () => [...document.querySelectorAll<HTMLMediaElement>('video, audio')].some((m) => !m.paused && !m.ended);

/** Something here would be lost, or cut short, by a reload. */
function busy(unsaved: boolean): boolean {
  const s = useStore.getState();
  return s.dirty || s.saveBlocked !== null || writesInFlight() > 0 || unsaved
    || document.querySelector('.modal-bg, .context-menu, .note-notice') !== null || playing();
}

/** The open note and how far it is scrolled, for the page that replaces this one. */
export function savePlace(): void {
  const at = SCROLLERS.map((s) => document.querySelector(s)?.scrollTop ?? 0);
  const path = useStore.getState().activePath;
  try {
    if (path) session()?.setItem(PLACE_KEY, JSON.stringify({ path, at, time: Date.now() }));
  } catch {
    /* the note opens at its top */
  }
}

interface Place { path: string; at: unknown[] }
const place = typeof window === 'undefined' ? null : takePlace();
function takePlace(): Place | null {
  try {
    const kept = JSON.parse(session()?.getItem(PLACE_KEY) ?? 'null') as (Partial<Place> & { time?: unknown }) | null;
    session()?.removeItem(PLACE_KEY);
    if (!kept || typeof kept.path !== 'string' || !Array.isArray(kept.at) || !(Date.now() - Number(kept.time) < PLACE_MS)) return null;
    return { path: kept.path, at: kept.at };
  } catch {
    return null;
  }
}

/** Reloaded along with the Hub, whose frame always starts at `/`: what was open a moment ago. */
export function resumedPath(): string | null {
  return place && isFramed() && location.pathname === '/' ? place.path : null;
}

/** Scrolls back once the note is on screen; gives up when the reader moves first. */
function restorePlace(): void {
  if (!place || !place.at.some(Boolean)) return;
  const { path, at } = place, until = Date.now() + PLACE_WAIT_MS;
  let moved = false;
  const onMove = () => { moved = true; };
  const types = ['pointerdown', 'wheel', 'touchmove', 'keydown'];
  types.forEach((type) => window.addEventListener(type, onMove, { capture: true, passive: true }));
  const step = () => {
    const s = useStore.getState();
    let there = false;
    if (s.activePath === path && s.contentPath === path) {
      there = true;
      SCROLLERS.forEach((selector, i) => {
        const el = document.querySelector(selector), top = Number(at[i]) || 0;
        if (!top) return;
        if (el) el.scrollTop = top;
        // The editor measures its lines as they come into view: look again until it holds.
        if (!el || Math.abs(el.scrollTop - top) > 2) there = false;
      });
    }
    if (moved || there || Date.now() > until) types.forEach((type) => window.removeEventListener(type, onMove, { capture: true }));
    else window.setTimeout(step, 150);
  };
  step();
}

export interface AppUpdate {
  /** The live connection came back: most likely the server was just redeployed. */
  reconnected: () => void;
  stop: () => void;
}

/** Runs once per page. `notice(text)` shows the fallback notice, null takes it away. */
export function startAppUpdate(notice: (kind: 'waiting' | 'spent' | null) => void): AppUpdate {
  const activity = pageActivity();
  // The note editor's own text is covered by `dirty`.
  const working = () => busy(activity.unsaved((el) => el.closest('.cm-editor') !== null));
  const reload = () => { savePlace(); location.reload(); };
  const updater = autoReload({
    running, serving: servingBuild, moment: activity.moment, busy: working, reload,
    onWaiting: (spent) => notice(spent ? 'spent' : 'waiting'),
    onGone: () => notice(null),
    storage: session(), key: TRIED_KEY,
  });
  const check = (force?: boolean) => { if (running) void updater.check(force); };

  const onVisible = () => {
    if (document.hidden) return;
    activity.shown();
    check();
  };
  const onOnline = () => check(true);
  const onMessage = (event: MessageEvent) => {
    if (!fromHub(event)) return;
    const data = event.data as { source?: unknown; type?: unknown; id?: unknown } | null;
    if (!data || typeof data !== 'object' || data.source !== 'hub') return;
    if (data.type === 'enter') onVisible();
    else if (data.type === 'reloading') savePlace();
    else if (data.type === 'idle' && Number.isSafeInteger(data.id)) {
      window.parent.postMessage({ source: 'webobsidian', type: 'idle', id: data.id, idle: updater.idle() }, event.origin);
    }
  };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onOnline);
  window.addEventListener('message', onMessage);
  const timer = window.setInterval(() => check(), CHECK_EVERY_MS);
  restorePlace();
  return {
    reconnected: onOnline,
    stop: () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('message', onMessage);
      window.clearInterval(timer);
    },
  };
}
