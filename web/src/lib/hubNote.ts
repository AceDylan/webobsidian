// Notes the Bookmark Hub asks us to open, inside the frame that is already signed in.
//
// The Hub opens a note from elsewhere (a link in an AI chat reply, its own search,
// "查看" after saving to the inbox). It used to load a fresh frame through its
// /vault/open each time — a new sign-in, a second or two. Now, once the workspace is
// restored, we tell the Hub we are ready ({source:'webobsidian', type:'ready'}); from
// then on it posts {source:'hub', type:'open-note', id, path} and we open the note
// here, answering {source:'webobsidian', type:'open-note', id, ok}. Without an answer
// (still loading, signed out meanwhile, an older build) the Hub loads a fresh frame.
//
// Unsaved text (PRD 2.5). The Hub must not throw away a frame that still holds text
// the server does not have:
//   - after `ready`, and whenever it flips, we post the draft state
//     {source:'webobsidian', type:'draft', dirty, blocked, path} (blocked = the last
//     save failed or conflicted and is not resolved);
//   - an open-note we cannot honour because the current note's edits cannot be saved
//     is answered {ok:false, reason:'save-blocked', holding:<current path>} and we stay
//     on that note; other failures carry reason 'not-found' | 'invalid' | 'reauth' | 'error';
//   - {source:'hub', type:'flush', id} saves now and is answered
//     {source:'webobsidian', type:'flush', id, ok, dirty} (ok:true when nothing is unsaved).
// Messages an older Hub does not know are simply ignored by it.
import { fromHub, hubOrigin, isFramed } from './hub';

/**
 * A vault-relative note path, or '' when it is not one: no absolute path, backslash,
 * empty segment, `..` or dot segment (.git, .obsidian), control character. The Hub
 * checks the same before sending; the server checks again when reading.
 */
export function cleanNotePath(value: unknown): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > 512 || /^\/|\\|[\x00-\x1f\x7f]/.test(text)) return '';
  return text.split('/').some((part) => !part || part.startsWith('.')) ? '' : text;
}

export type OpenNoteReason = 'save-blocked' | 'not-found' | 'invalid' | 'reauth' | 'error';

/** Only a confirmed open result can report success to the Hub. */
export interface OpenNoteResult {
  ok: boolean;
  reason?: OpenNoteReason;
  /** The note we stayed on (save-blocked). */
  holding?: string;
}

export interface DraftStatus {
  dirty: boolean;
  blocked: boolean;
  path: string | null;
}

export interface HubNoteBridge {
  /** Save unsaved edits now. */
  flush?: () => Promise<{ ok: boolean; dirty: boolean }>;
  /** Current draft state and a change subscription (returns the unsubscribe). */
  draft?: { get: () => DraftStatus; subscribe: (onChange: () => void) => () => void };
}

/** Post to the framing Hub (only to its origin). */
function toHub(message: Record<string, unknown>, target?: MessageEventSource | null, origin?: string): void {
  const to = origin || hubOrigin();
  if (!isFramed() || !to) return;
  try {
    ((target as Window | null) ?? window.parent).postMessage({ source: 'webobsidian', ...message }, to);
  } catch {
    /* the Hub falls back to fresh frames / its own timeouts */
  }
}

type HubMessage = { source?: unknown; type?: unknown; id?: unknown; path?: unknown };

export function openNoteErrorReason(error: unknown): OpenNoteReason {
  const status = (error as { status?: unknown } | null)?.status;
  return status === 404 ? 'not-found' : status === 400 ? 'invalid' : status === 401 ? 'reauth' : 'error';
}

function isResult(value: unknown): value is OpenNoteResult {
  return Boolean(value) && typeof value === 'object' && typeof (value as OpenNoteResult).ok === 'boolean';
}

/**
 * Opens each note the Hub sends with `open` and answers whether it worked; answers
 * flush requests and reports the draft state when a bridge provides them; announces
 * readiness right away. Returns the unsubscribe.
 */
export function onHubOpenNote(open: (path: string) => Promise<OpenNoteResult>, bridge: HubNoteBridge = {}): () => void {
  const onMessage = (event: MessageEvent) => {
    if (!fromHub(event)) return;
    const data = event.data as HubMessage | null;
    if (!data || typeof data !== 'object' || data.source !== 'hub') return;
    const id = typeof data.id === 'number' || typeof data.id === 'string' ? data.id : null;

    if (data.type === 'flush') {
      if (!bridge.flush) return;
      Promise.resolve()
        .then(() => bridge.flush!())
        .then(
          (r) => toHub({ type: 'flush', id, ok: Boolean(r.ok), dirty: Boolean(r.dirty) }, event.source, event.origin),
          () => toHub({ type: 'flush', id, ok: false, dirty: true }, event.source, event.origin),
        );
      return;
    }

    if (data.type !== 'open-note') return;
    const reply = (result: OpenNoteResult) =>
      toHub(
        {
          type: 'open-note',
          id,
          ok: result.ok,
          ...(result.ok ? {} : { reason: result.reason ?? 'error' }),
          ...(!result.ok && typeof result.holding === 'string' ? { holding: result.holding } : {}),
        },
        event.source,
        event.origin,
      );
    const path = cleanNotePath(data.path);
    if (!path) return reply({ ok: false, reason: 'invalid' });
    Promise.resolve()
      .then(() => open(path))
      .then(
        (result) => reply(isResult(result) ? result : { ok: false, reason: 'error' }),
        (error) => reply({ ok: false, reason: openNoteErrorReason(error) }),
      );
  };
  window.addEventListener('message', onMessage);
  toHub({ type: 'ready' });

  // Draft state: once now, then on every flip of dirty / blocked.
  let stopDraft = () => {};
  if (bridge.draft) {
    const draft = bridge.draft;
    let last = draft.get();
    toHub({ type: 'draft', ...last });
    stopDraft = draft.subscribe(() => {
      const next = draft.get();
      if (next.dirty === last.dirty && next.blocked === last.blocked) return;
      last = next;
      toHub({ type: 'draft', ...next });
    });
  }
  return () => {
    window.removeEventListener('message', onMessage);
    stopDraft();
  };
}
