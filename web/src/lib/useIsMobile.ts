import { useEffect, useState } from 'react';

/** Phone-sized touch layout breakpoint (matches the CSS `@media (max-width: 768px)`). */
export const MOBILE_QUERY = '(max-width: 768px)';

/**
 * Foldable inner screen / small tablet (FR-17.4): wider than a phone, too narrow for a
 * note between two docked sidebars (771px left the note ~175px). The sidebars become
 * drawers here, the rest of the chrome stays desktop. Decided by width, not orientation.
 */
export const COMPACT_QUERY = '(min-width: 768.02px) and (max-width: 899.98px)';

export function usesDrawerLayout(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia &&
    (window.matchMedia(MOBILE_QUERY).matches || window.matchMedia(COMPACT_QUERY).matches);
}

function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/** Reactive `true` when the viewport is phone-sized. Drives drawer-based mobile UI. */
export function useIsMobile(): boolean {
  return useMedia(MOBILE_QUERY);
}

/** Reactive `true` in the 769–899px band (sidebars as drawers, desktop chrome). */
export function useIsCompact(): boolean {
  return useMedia(COMPACT_QUERY);
}
