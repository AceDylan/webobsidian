import { api } from './api';

type Ready = { kind: 'ready'; hash: string; content: string };
export type Preview = null | Ready | { kind: 'loading' | 'error'; hash: string } |
  { kind: 'restoring'; hash: string; content: string };

interface Editor {
  activePath: string | null;
  contentPath: string | null;
  contentVersion: string | null;
  dirty: boolean;
  noteLoading: boolean;
  saveBlocked: string | null;
  draftOffer: unknown;
}

export function sameCleanEditor(s: Editor, path: string, version: string | null): boolean {
  return !!version && s.activePath === path && s.contentPath === path && s.contentVersion === version &&
    !s.noteLoading && !s.dirty && !s.draftOffer && !s.saveBlocked;
}

/** A request may finish after another edit or navigation. Never reload the
 *  editor or clear its draft; at most swap an unchanged matching buffer. */
export function restoredEditorPatch(s: Editor, baseVersion: string | null,
  saved: { path: string; version: string; content: string }) {
  return sameCleanEditor(s, saved.path, baseVersion)
    ? { content: saved.content, contentVersion: saved.version } : {};
}

/** One per open dialog. A response may only complete its own pending selection,
 *  including when the same commit is reselected. Only a ready selection can submit. */
export class HistorySelection {
  private current: Preview = null;
  constructor(
    readonly path: string,
    readonly baseVersion: string | null,
    private readonly publish: (s: Preview) => void,
  ) {}

  private set(s: Preview) { this.current = s; this.publish(s); }
  private is(s: Preview) { return this.current === s; }
  invalidate() { this.current = null; }

  async select(hash: string) {
    if (this.current?.kind === 'restoring') return;
    const pending = { kind: 'loading', hash } as const;
    this.set(pending);
    try {
      const result = await api.gitShow(hash, this.path);
      if (!this.is(pending)) return;
      if (result.path !== this.path || result.hash !== hash || typeof result.content !== 'string') throw new Error();
      this.set({ kind: 'ready', hash, content: result.content });
    } catch {
      if (this.is(pending)) this.set({ kind: 'error', hash });
    }
  }

  async restore(shown: Preview, eligible: () => boolean, confirm: () => boolean) {
    if (!this.baseVersion || shown?.kind !== 'ready' || !this.is(shown) || !eligible()) return;
    if (!confirm() || !this.is(shown) || !eligible()) return;
    const pending = { ...shown, kind: 'restoring' } as const;
    this.set(pending);
    try {
      // No preview or client-supplied file body is ever sent for writing.
      const saved = await api.gitRestore(shown.hash, this.path, this.baseVersion);
      if (saved.path !== this.path || saved.hash !== shown.hash || typeof saved.content !== 'string' || !saved.version) {
        throw new Error('Unexpected restore response');
      }
      return { saved, dialogStillOpen: this.is(pending) };
    } catch (err) {
      if (this.is(pending)) this.set(shown);
      throw err;
    }
  }
}
