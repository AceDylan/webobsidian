export type RovingAxis = 'x' | 'y';

/**
 * Compute the next focused index for a single-tabstop roving list (tabs, file tree).
 * Stops at either end without wrapping; entering from -1 forward lands on index 0.
 */
export function rovingIndex(count: number, current: number, key: string, axis: RovingAxis): number | null {
  if (count <= 0) return null;
  const prevKey = axis === 'x' ? 'ArrowLeft' : 'ArrowUp';
  const nextKey = axis === 'x' ? 'ArrowRight' : 'ArrowDown';
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (key === nextKey) return current < 0 ? 0 : Math.min(count - 1, current + 1);
  if (key === prevKey) return current < 0 ? count - 1 : Math.max(0, current - 1);
  return null;
}
