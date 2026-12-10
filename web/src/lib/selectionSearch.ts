import { useStore, type ContextMenuItem } from './store';
import { t } from './i18n';

/** Only the menu label is abbreviated; the search always uses the original selection. */
export function selectionSearchItems(text: string): ContextMenuItem[] {
  if (!text.trim()) return [];
  return [{ label: t('Search for “{text}”', { text: text.slice(0, 24) }), icon: 'search',
    onClick: () => useStore.getState().searchFor(text) }];
}

/** Read selections inside this pane only. Read-only rendered widgets can have a
 *  native selection even when CodeMirror's own selection is still a caret. */
export function paneSelection(root: HTMLElement, fallback = '') {
  const sel = root.ownerDocument.getSelection();
  if (sel?.anchorNode && sel.focusNode && root.contains(sel.anchorNode) && root.contains(sel.focusNode)) {
    return sel.toString() || fallback;
  }
  return fallback;
}
