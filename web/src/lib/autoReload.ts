// After a deploy an open page moves to the new build by itself (PRD FR-29). The same rules as the
// chat, the Hub, the monitor and the gateway:
//  - never in the way: nobody is looking, or nothing was touched for 30 s, or just came back;
//  - nothing lost: unsaved text, open dialogs and running requests come first; after a minute of
//    waiting a small notice appears once;
//  - the server is asked again right before reloading, and must answer with another build;
//  - once per build and tab (sessionStorage). Still the old page afterwards: only the notice.
export const IDLE_MS = 30_000, HIDDEN_IDLE_MS = 5_000, RETURN_MS = 15_000, NOTICE_MS = 60_000;
const TICK_MS = 5_000, CHECK_GAP_MS = 15_000, TRIED_MAX = 10;

export interface Moment { now: number; hidden: boolean; lastInput: number; shownAt: number }

export function isQuiet({ now, hidden, lastInput, shownAt }: Moment): boolean {
  if (hidden) return now - lastInput >= HIDDEN_IDLE_MS;
  if (now - Math.max(lastInput, shownAt) >= IDLE_MS) return true;
  return lastInput < shownAt && now - shownAt < RETURN_MS;
}

/** The build a page belongs to: the hashed assets its HTML loads ('' in development). */
export function buildOf(html: string): string {
  const refs = [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
  return [...new Set(refs)].sort().join(' ');
}

/** Who is using the page: the last touch, and text typed into fields that is still there. */
export function pageActivity() {
  const edited = new Set<Element>();
  let lastInput = 0, shownAt = Date.now();
  const onInput = (e: Event) => {
    if (!e.isTrusted) return;
    lastInput = Date.now();
    const el = e.target;
    if (e.type === 'input' && el instanceof Element && !el.matches('input:is([type="checkbox"], [type="radio"])')) edited.add(el);
  };
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove', 'input']) {
    window.addEventListener(type, onInput, { capture: true, passive: true });
  }
  return {
    shown: () => { shownAt = Date.now(); },
    moment: (): Moment => ({ now: Date.now(), hidden: document.hidden, lastInput, shownAt }),
    /** `kept(el)`: text that survives a reload or is guarded elsewhere (the note editor). */
    unsaved(kept: (el: Element) => boolean): boolean {
      for (const el of [...edited]) {
        const text = 'value' in el ? String(el.value) : el.textContent ?? '';
        if (!el.isConnected || !text.trim()) edited.delete(el);
        else if (!kept(el)) return true;
      }
      return false;
    },
  };
}

export interface AutoReloadOptions {
  running: string;
  /** The build being served now; null when the server does not answer. */
  serving: () => Promise<string | null>;
  moment: () => Moment;
  busy: () => boolean;
  reload: () => void;
  /** Waiting for a quiet moment (false), or the one automatic reload is spent (true). */
  onWaiting: (spent: boolean) => void;
  /** The new build was rolled back. */
  onGone: () => void;
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  key: string;
}

export function autoReload(o: AutoReloadOptions) {
  let pending = '', since = 0, lastCheck = -Infinity, working = false, left = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let told: boolean | null = null;
  const tried = (): string[] => {
    try {
      const list: unknown = JSON.parse(o.storage?.getItem(o.key) ?? '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  };
  const remember = (build: string): boolean => {
    try {
      o.storage?.setItem(o.key, JSON.stringify([...tried(), build].slice(-TRIED_MAX)));
      return tried().includes(build);
    } catch {
      return false;
    }
  };
  const tell = (spent: boolean) => {
    if (told === spent) return;
    told = spent;
    o.onWaiting(spent);
  };
  const stop = () => { clearInterval(timer); timer = undefined; };
  const settle = (build: string | null) => {
    if (build === null) return;
    if (build === o.running) {
      if (pending) o.onGone();
      pending = ''; told = null;
      stop();
      return;
    }
    if (build !== pending) { pending = build; since = o.moment().now; told = null; }
    timer ??= setInterval(() => void attempt(), TICK_MS);
  };
  const free = () => !o.busy() && isQuiet(o.moment());
  async function attempt(): Promise<void> {
    if (!pending || working || left) return;
    if (tried().includes(pending)) { stop(); tell(true); return; }
    if (!free()) {
      const m = o.moment();
      if (!m.hidden && m.now - since >= NOTICE_MS) tell(false);
      return;
    }
    working = true;
    try {
      const build = await o.serving();
      settle(build);
      if (build === null || !pending || tried().includes(pending) || !free()) return;
      stop();
      if (!remember(pending)) { tell(true); return; }
      left = true;
      o.reload();
    } finally {
      working = false;
    }
  }
  return {
    async check(force = false): Promise<void> {
      const { now } = o.moment();
      if (left || (!force && now - lastCheck < CHECK_GAP_MS)) return attempt();
      lastCheck = now;
      const build = await o.serving();
      if (build === null) lastCheck = -Infinity;
      settle(build);
      return attempt();
    },
    idle: free,
  };
}
