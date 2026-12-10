import { api } from './api';
import { noteGeneration, useStore } from './store';
import { isFolderPath } from './tree';

export interface UploadOrigin { note: string; generation: number }
export interface PendingAttachment { note: string; path: string }

export function captureUploadOrigin(): UploadOrigin | null {
  const s = useStore.getState();
  const note = s.activePath;
  if (!note || !/\.(md|markdown)$/i.test(note) || note !== s.contentPath || s.noteLoading ||
    s.viewMode === 'reading' || isFolderPath(s.tree, note) || s.draftOffer || s.saveBlocked) return null;
  return { note, generation: noteGeneration() };
}
export function appendAttachment(origin: UploadOrigin, path: string): boolean {
  const now = captureUploadOrigin();
  if (!now || now.note !== origin.note || now.generation !== origin.generation) return false;
  // Complete against current typing, not the buffer at the start of the upload.
  const s = useStore.getState();
  s.setContent(`${s.content}\n![[${path}]]\n`);
  return true;
}

/** Every file from a single paste/drop retains the same original open session,
 *  even if the user switches notes between files in a slow batch. */
export async function uploadNoteImages(
  origin: UploadOrigin, files: File[], onUploaded: (a: PendingAttachment, inserted: boolean) => void,
  onError: (err: unknown) => void,
) {
  for (const file of files) {
    try {
      const { path } = await api.upload(file);
      onUploaded({ note: origin.note, path }, appendAttachment(origin, path));
    } catch (err) { onError(err); }
  }
}

/** Explicit action on a saved upload, after returning to its original note. */
export function insertPendingAttachment(item: PendingAttachment) {
  const now = captureUploadOrigin();
  return !!now && now.note === item.note && appendAttachment(now, item.path);
}
