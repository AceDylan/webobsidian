// The live connection (/ws: file changes, workspace sync). It drops whenever the server is redeployed or
// the device sleeps; without coming back the page would silently stop updating.
const RETRY_MS = [1_000, 2_000, 5_000, 10_000, 30_000];

export interface LiveSocketOptions {
  open: () => WebSocket;
  onMessage: (message: { type?: string; state?: unknown; originId: string }) => void;
  /** Connected again after a drop: whatever happened in between was missed. */
  onBack: () => void;
}

export function liveSocket({ open, onMessage, onBack }: LiveSocketOptions): () => void {
  let ws: WebSocket, timer: ReturnType<typeof setTimeout> | undefined, tries = 0, dropped = false, closed = false;
  const connect = () => {
    clearTimeout(timer);
    timer = undefined;
    ws = open();
    ws.onopen = () => {
      tries = 0;
      if (dropped) onBack();
      dropped = false;
    };
    ws.onmessage = (event) => {
      try {
        onMessage(JSON.parse(event.data));
      } catch {
        /* ignore */
      }
    };
    ws.onclose = () => {
      if (closed) return;
      dropped = true;
      timer = setTimeout(connect, RETRY_MS[Math.min(tries++, RETRY_MS.length - 1)]);
    };
  };
  // Network back, or looking at the page again: no reason to sit out the pause.
  const now = () => { if (timer !== undefined && !document.hidden) connect(); };
  window.addEventListener('online', now);
  document.addEventListener('visibilitychange', now);
  connect();
  return () => {
    closed = true;
    clearTimeout(timer);
    window.removeEventListener('online', now);
    document.removeEventListener('visibilitychange', now);
    ws.close();
  };
}
