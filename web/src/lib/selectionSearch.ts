import { useStore, type ContextMenuItem } from './store';
import { t } from './i18n';

/** Only the menu label is abbreviated; the search always uses the original selection. */
export function selectionSearchItems(text: string): ContextMenuItem[] {
  if (!text.trim()) return [];
  return [{ label: t('Search for “{text}”', { text: text.slice(0, 24) }), icon: 'search',
    onClick: () => useStore.getState().searchFor(text) }];
}
