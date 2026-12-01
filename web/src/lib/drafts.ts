// Local draft journal: the last line of defence for unsaved note text.
//
// The editor autosaves to the server, but between a keystroke and a successful save
// the text only lives in this tab. A tab can vanish in that window — the Bookmark Hub
// removes its frame when it locks or a session runs out, the phone kills a background
// tab, the network is down. While a note is dirty its text is therefore copied into
// localStorage (one entry per note path, with the version it was based on). A
// successful save removes the entry. When a note is opened and an entry for it holds
// different text, the editor offers to restore or discard it — never automatically.
//
// Bounded: an entry larger than DRAFT_MAX_CHARS is not kept (a cut-off draft would be
// worse than none), at most DRAFT_MAX_ENTRIES notes are kept, oldest dropped first, and
// a full storage quota drops the oldest other entries before giving up.

export interface Draft {
  path: string;
  content: string;
  /** Server version the text was edited from (null when unknown). */
  baseVersion: string | null;
  /** Epoch ms of the last write. */
  savedAt: number;
}

const PREFIX = 'webobsidian.draft.v1:';
export const DRAFT_MAX_CHARS = 400_000;
export const DRAFT_MAX_ENTRIES = 30;

function storage(): Storage | null {
  try {
    const s = (globalThis as { localStorage?: Storage }).localStorage;
    return s && typeof s.getItem === 'function' ? s : null;
  } catch {
    return null; // storage disabled (privacy mode, sandboxed frame)
  }
}

function parse(path: string, raw: string | null): Draft | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<Draft>;
    if (typeof d.content !== 'string' || typeof d.savedAt !== 'number') return null;
    return {
      path,
      content: d.content,
      baseVersion: typeof d.baseVersion === 'string' ? d.baseVersion : null,
      savedAt: d.savedAt,
    };
  } catch {
    return null;
  }
}

function keys(s: Storage): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (k && k.startsWith(PREFIX)) out.push(k);
  }
  return out;
}

/** Every kept draft, newest first. */
export function listDrafts(): Draft[] {
  const s = storage();
  if (!s) return [];
  const out: Draft[] = [];
  for (const k of keys(s)) {
    const d = parse(k.slice(PREFIX.length), s.getItem(k));
    if (d) out.push(d);
    else s.removeItem(k); // unreadable leftovers
  }
  return out.sort((a, b) => b.savedAt - a.savedAt);
}

export function readDraft(path: string): Draft | null {
  const s = storage();
  return s ? parse(path, s.getItem(PREFIX + path)) : null;
}

export function clearDraft(path: string): void {
  try {
    storage()?.removeItem(PREFIX + path);
  } catch {
    /* nothing to clear */
  }
}

/** Drop the oldest drafts (never `keep`) until at most `max` remain. Returns how many were dropped. */
function prune(s: Storage, keep: string, max: number): number {
  const others = listDrafts().filter((d) => d.path !== keep);
  let dropped = 0;
  while (others.length > Math.max(0, max - 1)) {
    const oldest = others.pop()!;
    s.removeItem(PREFIX + oldest.path);
    dropped++;
  }
  return dropped;
}

/** Keep `draft` for its note. Returns false when it could not be kept (too large, no storage, quota). */
export function writeDraft(draft: Draft): boolean {
  const s = storage();
  if (!s) return false;
  if (draft.content.length > DRAFT_MAX_CHARS) {
    clearDraft(draft.path); // an older, shorter entry would be misleading
    return false;
  }
  const value = JSON.stringify({ content: draft.content, baseVersion: draft.baseVersion, savedAt: draft.savedAt });
  const key = PREFIX + draft.path;
  const isNew = s.getItem(key) === null;
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      s.setItem(key, value);
      if (isNew) prune(s, draft.path, DRAFT_MAX_ENTRIES);
      return true;
    } catch {
      // Quota: make room by dropping the oldest other drafts, a few at a time.
      const remaining = listDrafts().filter((d) => d.path !== draft.path).length;
      if (!remaining || !prune(s, draft.path, Math.max(1, remaining - 2))) return false;
    }
  }
  return false;
}
