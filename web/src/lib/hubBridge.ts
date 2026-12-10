// The store side of the Hub note protocol (hubNote.ts): open a note for the Hub,
// flush unsaved edits on request, and report the draft state.
import { useStore, GRAPH_PATH } from './store';
import type { DraftStatus, HubNoteBridge, OpenNoteResult } from './hubNote';

/** Open `path` for the Hub; ok only when the editor really shows it now. */
export async function openNoteForHub(path: string): Promise<OpenNoteResult> {
  let opened: boolean;
  try {
    opened = await useStore.getState().openFile(path, { exactNote: true });
  } catch (err) {
    const status = (err as { status?: number } | null)?.status;
    return { ok: false, reason: status === 404 ? 'not-found' : status === 400 ? 'invalid' : 'error' };
  }
  const s = useStore.getState();
  if (opened && s.activePath === path && s.contentPath === path) return { ok: true };
  if (s.dirty || s.saveBlocked) {
    return { ok: false, reason: 'save-blocked', ...(s.activePath ? { holding: s.activePath } : {}) };
  }
  return { ok: false, reason: 'error' };
}

export function draftStatus(): DraftStatus {
  const s = useStore.getState();
  return {
    dirty: s.dirty,
    blocked: s.saveBlocked !== null,
    path: s.activePath && s.activePath !== GRAPH_PATH ? s.activePath : null,
  };
}

export const hubBridge: HubNoteBridge = {
  flush: async () => {
    const ok = await useStore.getState().flush();
    return { ok, dirty: useStore.getState().dirty };
  },
  draft: {
    get: draftStatus,
    subscribe: (onChange) => useStore.subscribe(onChange),
  },
};
