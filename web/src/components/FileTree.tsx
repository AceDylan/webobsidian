import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useStore, type TreeSort } from '../lib/store';
import { api, type TreeNode } from '../lib/api';
import { pruneDescendants } from '../lib/tree';
import { pathToUrl } from '../lib/urlsync';
import { rovingIndex } from '../lib/rovingFocus';
import Icon from './Icon';
import { t } from '../lib/i18n';

/** Inline rename box shown in place of a tree row's name (Obsidian-style). */
function RenameInput({ node, onDone }: { node: TreeNode; onDone: () => void }) {
  const loadTree = useStore((s) => s.loadTree);
  const notify = useStore((s) => s.notify);
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    // Select the name but not the extension, like Obsidian.
    const dot = node.type === 'file' ? node.name.lastIndexOf('.') : -1;
    el.setSelectionRange(0, dot > 0 ? dot : node.name.length);
  }, [node.name, node.type]);

  const finish = (commit: boolean) => async () => {
    if (done.current) return;
    done.current = true;
    const name = (ref.current?.value ?? '').trim();
    onDone();
    if (!commit || !name || name === node.name) return;
    const dir = parentDir(node.path);
    const to = dir ? `${dir}/${name}` : name;
    if (to === node.path) return;
    try {
      if (!(await useStore.getState().renamePath(node.path, to))) return;
    } catch (e: any) {
      notify(e?.message ?? t('Rename failed'));
    }
    await loadTree();
  };

  return (
    <input
      ref={ref}
      className="tree-rename"
      defaultValue={node.name}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); void finish(true)(); }
        else if (e.key === 'Escape') { e.preventDefault(); void finish(false)(); }
      }}
      onBlur={finish(true)}
    />
  );
}

function fileIcon(node: TreeNode): string | null {
  const ext = node.ext ?? '';
  if (/\.(md|markdown)$/.test(ext)) return null; // markdown: text only, like Obsidian
  if (/\.(png|jpe?g|gif|svg|webp)$/.test(ext)) return 'image';
  if (ext === '.pdf') return 'file-pdf';
  return 'paperclip';
}

function parentDir(path: string): string {
  const i = path.lastIndexOf('/');
  return i < 0 ? '' : path.slice(0, i);
}

/** Parse the dragged path list from a drag event (multi-select aware). */
function readDragPaths(e: React.DragEvent): string[] {
  const multi = e.dataTransfer.getData('text/wo-paths');
  if (multi) {
    try {
      const arr = JSON.parse(multi);
      if (Array.isArray(arr)) return arr.filter((p): p is string => typeof p === 'string');
    } catch { /* fall through to legacy single */ }
  }
  const single = e.dataTransfer.getData('text/wo-path');
  return single ? [single] : [];
}

/** Move every path into targetDir ('' = vault root). Skips no-ops and self/descendant moves. */
async function moveItemsTo(paths: string[], targetDir: string): Promise<void> {
  const { renamePath, loadTree, setSelected, notify } = useStore.getState();
  let moved = 0;
  for (const from of pruneDescendants(paths)) {
    if (!from) continue;
    const base = from.split('/').pop()!;
    const to = targetDir ? `${targetDir}/${base}` : base;
    if (to === from) continue; // already there
    if (targetDir === from || targetDir.startsWith(`${from}/`)) continue; // into self/descendant
    try {
      if (!(await renamePath(from, to))) continue;
      moved++;
    } catch (err: any) {
      notify(err?.message ?? t('Move failed'));
    }
  }
  setSelected([]);
  await loadTree();
  if (moved > 1) notify(`Moved ${moved} items`);
}

/** Visible tree rows in display order — used for Shift-click range and keyboard roving focus. */
function visibleOrder(): string[] {
  return [...document.querySelectorAll<HTMLElement>('.tree-row[data-path]')]
    .map((el) => el.dataset.path!)
    .filter(Boolean);
}

/** Pure traversal of currently rendered tree paths so the single Tab stop never vanishes. */
function visibleTreePaths(root: TreeNode | null, expanded: string[]): string[] {
  if (!root?.children?.length) return [];
  const openSet = new Set(expanded);
  const out: string[] = [];
  const walk = (nodes: TreeNode[]) => {
    for (const n of nodes) {
      out.push(n.path);
      if (n.type === 'folder' && openSet.has(n.path) && n.children?.length) walk(n.children);
    }
  };
  walk(root.children);
  return out;
}

/** Lightweight external store so only the 2 rows whose Tab-stop boolean flips re-render on arrow keys. */
class TabStopStore {
  current: string | null = null;
  private listeners = new Set<() => void>();
  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };
  set(next: string | null) {
    if (this.current === next) return;
    this.current = next;
    for (const cb of this.listeners) cb();
  }
}

const Node = memo(function Node({
  node,
  depth,
  tabStopStore,
  onFocusPath,
}: {
  node: TreeNode;
  depth: number;
  tabStopStore: TabStopStore;
  onFocusPath: (path: string) => void;
}) {
  const isFolder = node.type === 'folder';
  const toggleFolder = useStore((s) => s.toggleFolder);
  const open = useStore((s) => isFolder && s.expanded.includes(node.path)); // persisted across reloads
  const [dropping, setDropping] = useState(false);
  const isActive = useStore((s) => !isFolder && s.activePath === node.path);
  const openFile = useStore((s) => s.openFile);
  const openToSide = useStore((s) => s.openToSide);
  const loadTree = useStore((s) => s.loadTree);
  const closeTab = useStore((s) => s.closeTab);
  const openContextMenu = useStore((s) => s.openContextMenu);
  const setMovePath = useStore((s) => s.setMovePath);
  const setClipboard = useStore((s) => s.setClipboard);
  const newNote = useStore((s) => s.newNote);
  const newCanvas = useStore((s) => s.newCanvas);
  const newFolder = useStore((s) => s.newFolder);
  const editing = useStore((s) => s.renamingPath === node.path);
  const setRenamingPath = useStore((s) => s.setRenamingPath);
  const toggleBookmark = useStore((s) => s.toggleBookmark);
  const notify = useStore((s) => s.notify);
  const setShareDialog = useStore((s) => s.setShareDialog);
  const isSelected = useStore((s) => s.selected.includes(node.path));
  const setSelected = useStore((s) => s.setSelected);
  const setSelectAnchor = useStore((s) => s.setSelectAnchor);
  const isCut = useStore((s) => s.clipboard?.mode === 'cut' && s.clipboard.path === node.path);
  const isShared = useStore((s) => !isFolder && s.shares.some((sh) => sh.path === node.path && sh.enabled));
  const isBookmarked = useStore((s) => !isFolder && s.bookmarks.includes(node.path));
  const isTabStop = useSyncExternalStore(tabStopStore.subscribe, () => tabStopStore.current === node.path);

  const activateRow = () => {
    setSelected([node.path]);
    setSelectAnchor(node.path);
    if (isFolder) toggleFolder(node.path);
    else openFile(node.path);
  };

  // Click selection: plain = single (+open/toggle), Cmd/Ctrl = toggle one,
  // Shift = range from the anchor across the visible rows (like Obsidian/Finder).
  const onRowClick = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey) {
      const cur = useStore.getState().selected;
      setSelected(cur.includes(node.path) ? cur.filter((p) => p !== node.path) : [...cur, node.path]);
      setSelectAnchor(node.path);
      return;
    }
    if (e.shiftKey) {
      e.preventDefault(); // don't text-select across rows
      const order = visibleOrder();
      const anchor = useStore.getState().selectAnchor ?? node.path;
      const a = order.indexOf(anchor);
      const b = order.indexOf(node.path);
      if (a >= 0 && b >= 0) {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        setSelected(order.slice(lo, hi + 1));
      } else {
        setSelected([node.path]);
      }
      return;
    }
    activateRow();
  };

  const focusRow = (path: string) => {
    onFocusPath(path);
    document.querySelector<HTMLElement>(`.tree-row[data-path="${CSS.escape(path)}"]`)?.focus();
  };

  const onRowKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || editing || e.ctrlKey || e.metaKey || e.altKey) return;
    const order = visibleOrder();
    const next = rovingIndex(order.length, order.indexOf(node.path), e.key, 'y');
    if (next !== null) {
      e.preventDefault();
      e.stopPropagation();
      const target = order[next];
      if (target) focusRow(target);
      return;
    }
    if (e.key === 'ArrowRight') {
      if (isFolder) {
        e.preventDefault();
        e.stopPropagation();
        if (!open) toggleFolder(node.path);
        else if (node.children?.length) focusRow(node.children[0].path);
      }
      return;
    }
    if (e.key === 'ArrowLeft') {
      if (isFolder && open) {
        e.preventDefault();
        e.stopPropagation();
        toggleFolder(node.path);
      } else {
        const parent = parentDir(node.path);
        if (parent) {
          e.preventDefault();
          e.stopPropagation();
          focusRow(parent);
        }
      }
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      activateRow();
    }
  };

  const doDeleteMany = async () => {
    const paths = pruneDescendants(useStore.getState().selected);
    if (!paths.length || !confirm(`Delete ${paths.length} item${paths.length > 1 ? 's' : ''}?`)) return;
    let n = 0;
    for (const p of paths) {
      const r = await api.remove(p).catch(() => null);
      if (r) { void closeTab(p, { gone: true }); n++; }
    }
    setSelected([]);
    await loadTree();
    notify(`Deleted ${n} item${n > 1 ? 's' : ''}`);
  };
  const doMoveMany = () => setMovePath(useStore.getState().selected);

  const doRename = () => setRenamingPath(node.path);
  const doDelete = async () => {
    if (confirm(`Delete "${node.name}"?`)) {
      const r = await api.remove(node.path);
      void closeTab(node.path, { gone: true });
      await loadTree();
      notify(r.deleted ? t('Deleted permanently') : t('Moved to trash'));
    }
  };

  const doCopy = async () => {
    try {
      await api.copy(node.path, node.path, true);
      await loadTree();
      notify(t('Made a copy'));
    } catch (error) { notify(error instanceof Error ? error.message : t('Copy failed')); }
  };
  const doMove = () => setMovePath(node.path);

  const doClipboard = (mode: 'copy' | 'cut') => () => {
    setClipboard({ path: node.path, mode });
    notify(mode === 'cut' ? t('Cut') : t('Copied'));
  };
  const doPaste = async () => {
    const clip = useStore.getState().clipboard;
    if (!clip) return;
    const targetDir = isFolder ? node.path : parentDir(node.path);
    // Never paste a folder into itself or one of its own descendants.
    if (clip.path === targetDir || targetDir === clip.path || targetDir.startsWith(`${clip.path}/`)) {
      notify(t('Cannot paste into itself'));
      return;
    }
    const base = clip.path.split('/').pop()!;
    const srcDir = parentDir(clip.path);
    if (clip.mode === 'cut') {
      if (targetDir === srcDir) { setClipboard(null); return; } // already here — no-op
      const to = targetDir ? `${targetDir}/${base}` : base;
      try {
        if (!(await useStore.getState().renamePath(clip.path, to))) return;
        setClipboard(null);
        await loadTree();
        notify(t('Moved'));
      } catch (e: any) {
        notify(e?.message ?? t('Paste failed'));
      }
      return;
    }
    // copy — recursive server-side copy (works for both files and folders).
    const to = targetDir ? `${targetDir}/${base}` : base;
    try {
      await api.copy(clip.path, to, true);
      await loadTree();
      notify(t('Pasted'));
    } catch (e: any) {
      notify(e?.message ?? t('Paste failed'));
    }
  };

  const copyPath = () => {
    navigator.clipboard?.writeText(node.path).catch(() => {});
    notify(t('Path copied'));
  };
  const copyUrl = () => {
    navigator.clipboard?.writeText(`${location.origin}${pathToUrl(node.path)}`).catch(() => {});
    notify(t('URL copied'));
  };

  const onContext = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const sel = useStore.getState().selected;
    // Right-clicking a row that's part of a multi-selection → bulk actions.
    if (sel.length > 1 && sel.includes(node.path)) {
      openContextMenu({
        x: e.clientX,
        y: e.clientY,
        items: [
          { label: `Move ${sel.length} items to…`, onClick: doMoveMany },
          { label: '', separator: true },
          { label: `Delete ${sel.length} items`, danger: true, onClick: doDeleteMany },
        ],
      });
      return;
    }
    // Right-clicking outside the selection collapses it onto this single row.
    if (!sel.includes(node.path)) { setSelected([node.path]); setSelectAnchor(node.path); }
    const { clipboard: clip, bookmarks: bms } = useStore.getState();
    const items = isFolder
      ? [
          { label: t('New note'), onClick: () => newNote(node.path) },
          { label: t('New canvas'), onClick: () => newCanvas(node.path) },
          { label: t('New folder'), onClick: () => newFolder(node.path) },
          { label: '', separator: true },
          { label: t('Copy'), onClick: doClipboard('copy') },
          { label: t('Cut'), onClick: doClipboard('cut') },
          ...(clip ? [{ label: t('Paste'), onClick: doPaste }] : []),
          { label: '', separator: true },
          { label: t('Rename…'), onClick: doRename },
          { label: t('Move folder to…'), onClick: doMove },
          { label: t('Copy path'), onClick: copyPath },
          { label: t('Copy URL path'), onClick: copyUrl },
          { label: '', separator: true },
          { label: t('Delete'), danger: true, onClick: doDelete },
        ]
      : [
          { label: t('Open'), onClick: () => openFile(node.path) },
          { label: t('Open to the right'), onClick: () => openToSide(node.path) },
          { label: '', separator: true },
          { label: bms.includes(node.path) ? t('Remove bookmark') : t('Bookmark'), onClick: () => toggleBookmark(node.path) },
          ...(/\.(md|markdown|canvas)$/i.test(node.path)
            ? [{ label: t('Share…'), icon: 'globe', onClick: () => setShareDialog(node.path) }]
            : []),
          { label: t('Make a copy'), onClick: doCopy },
          { label: '', separator: true },
          { label: t('Copy'), onClick: doClipboard('copy') },
          { label: t('Cut'), onClick: doClipboard('cut') },
          ...(clip ? [{ label: t('Paste'), onClick: doPaste }] : []),
          { label: '', separator: true },
          { label: t('Rename…'), onClick: doRename },
          { label: t('Move file to…'), onClick: doMove },
          { label: t('Copy URL path'), onClick: copyUrl },
          { label: '', separator: true },
          { label: t('Delete'), danger: true, onClick: doDelete },
        ];
    openContextMenu({ x: e.clientX, y: e.clientY, items });
  };

  const onDragStart = (e: React.DragEvent) => {
    // Drag the whole selection if this row is part of it; otherwise drag just it
    // (and make it the selection, so the highlight matches what's being dragged).
    const sel = useStore.getState().selected;
    const paths = sel.includes(node.path) && sel.length > 1 ? sel : [node.path];
    if (!sel.includes(node.path)) { setSelected([node.path]); setSelectAnchor(node.path); }
    e.dataTransfer.setData('text/wo-paths', JSON.stringify(paths));
    e.dataTransfer.setData('text/wo-path', node.path); // legacy single-path readers
    e.dataTransfer.effectAllowed = 'move';
  };
  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDropping(false);
    const targetDir = isFolder ? node.path : parentDir(node.path);
    await moveItemsTo(readDragPaths(e), targetDir);
  };

  if (isFolder) {
    return (
      <div className="tree-item" role="none">
        <div
          role="treeitem"
          aria-expanded={open}
          aria-selected={isSelected}
          tabIndex={isTabStop ? 0 : -1}
          className={`tree-row folder ${isSelected ? 'selected' : ''} ${dropping ? 'drop-target' : ''}`}
          style={isCut ? { opacity: 0.5 } : undefined}
          data-path={node.path}
          draggable
          onDragStart={onDragStart}
          onClick={onRowClick}
          onFocus={() => onFocusPath(node.path)}
          onKeyDown={onRowKeyDown}
          onContextMenu={onContext}
          onDragOver={(e) => { e.preventDefault(); setDropping(true); }}
          onDragLeave={() => setDropping(false)}
          onDrop={onDrop}
        >
          <span className="twisty">
            <Icon name={open ? 'chevron-down' : 'chevron-right'} size={14} />
          </span>
          {editing ? (
            <RenameInput node={node} onDone={() => setRenamingPath(null)} />
          ) : (
            <span className="name">{node.name}</span>
          )}
        </div>
        {open && (
          <div className="tree-children" role="group">
            {(node.children ?? []).map((c) => (
              <Node key={c.path} node={c} depth={depth + 1} tabStopStore={tabStopStore} onFocusPath={onFocusPath} />
            ))}
          </div>
        )}
      </div>
    );
  }

  const fi = fileIcon(node);
  return (
    <div className="tree-item" role="none">
      <div
        role="treeitem"
        aria-selected={isSelected}
        aria-current={isActive ? 'page' : undefined}
        tabIndex={isTabStop ? 0 : -1}
        className={`tree-row ${isActive ? 'active' : ''} ${isSelected ? 'selected' : ''} ${dropping ? 'drop-target' : ''}`}
        style={isCut ? { opacity: 0.5 } : undefined}
        data-path={node.path}
        draggable
        onDragStart={onDragStart}
        onClick={onRowClick}
        onFocus={() => onFocusPath(node.path)}
        onKeyDown={onRowKeyDown}
        onContextMenu={onContext}
        // A file is a valid drop target too: dropping onto it moves the dragged
        // item into the file's parent folder (Obsidian behaviour). Without this,
        // drops on a file — or anywhere inside an expanded folder's contents —
        // bubble up to the root handler and either no-op or move to the vault root.
        onDragOver={(e) => { e.preventDefault(); setDropping(true); }}
        onDragLeave={() => setDropping(false)}
        onDrop={onDrop}
        title={node.path}
      >
        <span className="twisty leaf" />
        {fi && <span className="twisty"><Icon name={fi} size={14} /></span>}
        {editing ? (
          <RenameInput node={node} onDone={() => setRenamingPath(null)} />
        ) : (
          <span className="name">{node.name.replace(/\.(md|markdown)$/, '')}</span>
        )}
        {isShared && <Icon name="globe" size={12} className="share-globe" />}
        {isBookmarked && <Icon name="bookmark" size={12} className="bm-star" />}
      </div>
    </div>
  );
});

/** All folder paths in the tree (used by the header's Expand-all button). */
export function collectFolderPaths(root: TreeNode | null): string[] {
  if (!root) return [];
  const out: string[] = [];
  const walk = (n: TreeNode) => {
    for (const c of n.children ?? []) {
      if (c.type === 'folder') { out.push(c.path); walk(c); }
    }
  };
  walk(root);
  return out;
}

/**
 * Recursively sort a tree's children by the chosen order. Folders are always
 * grouped first and ordered by name (like Obsidian); the time/name criterion
 * applies to files. Only rendered (expanded) folders' children are shown, so
 * this naturally sorts just what's visible in the panel.
 */
function sortTree(node: TreeNode, order: TreeSort): TreeNode {
  if (!node.children) return node;
  const cmp = (a: TreeNode, b: TreeNode): number => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    if (a.type === 'folder') return a.name.localeCompare(b.name);
    switch (order) {
      case 'name-desc': return -a.name.localeCompare(b.name);
      case 'mtime-desc': return (b.mtime ?? 0) - (a.mtime ?? 0);
      case 'mtime-asc': return (a.mtime ?? 0) - (b.mtime ?? 0);
      case 'ctime-desc': return (b.ctime ?? 0) - (a.ctime ?? 0);
      case 'ctime-asc': return (a.ctime ?? 0) - (b.ctime ?? 0);
      default: return a.name.localeCompare(b.name); // name-asc
    }
  };
  const children = node.children
    .map((c) => (c.type === 'folder' ? sortTree(c, order) : c))
    .sort(cmp);
  return { ...node, children };
}

export default function FileTree() {
  const rawTree = useStore((s) => s.tree);
  const treeSort = useStore((s) => s.treeSort);
  const tree = useMemo(() => (rawTree ? sortTree(rawTree, treeSort) : rawTree), [rawTree, treeSort]);
  const loadTree = useStore((s) => s.loadTree);
  const notify = useStore((s) => s.notify);
  const clipboard = useStore((s) => s.clipboard);
  const setClipboard = useStore((s) => s.setClipboard);
  const openContextMenu = useStore((s) => s.openContextMenu);
  const newNote = useStore((s) => s.newNote);
  const newCanvas = useStore((s) => s.newCanvas);
  const newFolder = useStore((s) => s.newFolder);
  const activePath = useStore((s) => s.activePath);
  const autoReveal = useStore((s) => s.autoReveal);
  const expanded = useStore((s) => s.expanded);
  const setExpanded = useStore((s) => s.setExpanded);
  const tabStopStoreRef = useRef<TabStopStore | null>(null);
  if (!tabStopStoreRef.current) tabStopStoreRef.current = new TabStopStore();
  const tabStopStore = tabStopStoreRef.current;
  const focusedPathRef = useRef<string | null>(null);
  const visiblePaths = useMemo(() => visibleTreePaths(tree, expanded), [tree, expanded]);
  const visibleSet = useMemo(() => new Set(visiblePaths), [visiblePaths]);
  const visibleSetRef = useRef(visibleSet);
  visibleSetRef.current = visibleSet;
  const tabStopPath =
    (focusedPathRef.current && visibleSet.has(focusedPathRef.current) ? focusedPathRef.current : null) ??
    (activePath && visibleSet.has(activePath) ? activePath : null) ??
    visiblePaths[0] ??
    null;
  if (tabStopStore.current === null && tabStopPath !== null) {
    tabStopStore.current = tabStopPath;
  }
  // No deps on purpose: focus moves the store without a render, so an unchanged tabStopPath may still
  // differ from the store (e.g. the focused row was collapsed away). set() is a no-op when equal.
  useLayoutEffect(() => {
    tabStopStore.set(tabStopPath);
  });

  const onFocusPath = useCallback(
    (path: string) => {
      focusedPathRef.current = path;
      if (visibleSetRef.current.has(path)) tabStopStore.set(path);
    },
    [tabStopStore],
  );

  // Auto-reveal: when enabled, expand ancestors of the active file + scroll to it.
  useEffect(() => {
    if (!autoReveal || !activePath || !activePath.includes('.')) return;
    const segs = activePath.split('/');
    segs.pop();
    const ancestors: string[] = [];
    let acc = '';
    for (const s of segs) { acc = acc ? `${acc}/${s}` : s; ancestors.push(acc); }
    const cur = useStore.getState().expanded;
    const missing = ancestors.filter((a) => !cur.includes(a));
    if (missing.length) setExpanded([...cur, ...missing]);
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('wo-reveal-file', { detail: { path: activePath } }));
    }, 60);
  }, [activePath, autoReveal, setExpanded]);

  // "Reveal file in navigation": scroll + flash the row once its folders expand.
  useEffect(() => {
    const onReveal = (e: Event) => {
      const path = (e as CustomEvent<{ path: string }>).detail?.path;
      if (!path) return;
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(`.tree-row[data-path="${CSS.escape(path)}"]`);
        if (!el) return;
        el.scrollIntoView({ block: 'center' });
        el.classList.add('reveal-flash');
        window.setTimeout(() => el.classList.remove('reveal-flash'), 1200);
      });
    };
    window.addEventListener('wo-reveal-file', onReveal);
    return () => window.removeEventListener('wo-reveal-file', onReveal);
  }, []);

  const setSelected = useStore((s) => s.setSelected);

  const onRootDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    // Drop on the empty area = move to the vault root. Only nested items move.
    const paths = readDragPaths(e).filter((p) => p.includes('/'));
    if (paths.length) await moveItemsTo(paths, '');
  };

  // Paste into the vault root (right-click on the empty area of the file tree).
  const pasteToRoot = async () => {
    const clip = useStore.getState().clipboard;
    if (!clip) return;
    const base = clip.path.split('/').pop()!;
    if (clip.mode === 'cut') {
      if (!clip.path.includes('/')) { setClipboard(null); return; } // already at root — no-op
      try {
        if (!(await useStore.getState().renamePath(clip.path, base))) return;
        setClipboard(null);
        await loadTree();
        notify(t('Moved'));
      } catch (e: any) {
        notify(e?.message ?? t('Paste failed'));
      }
      return;
    }
    try {
      await api.copy(clip.path, base, true);
      await loadTree();
      notify(t('Pasted'));
    } catch (e: any) {
      notify(e?.message ?? t('Paste failed'));
    }
  };

  const onRootContext = (e: React.MouseEvent) => {
    e.preventDefault();
    openContextMenu({
      x: e.clientX,
      y: e.clientY,
      items: [
        { label: t('New note'), onClick: () => newNote('') },
        { label: t('New canvas'), onClick: () => newCanvas('') },
        { label: t('New folder'), onClick: () => newFolder('') },
        ...(clipboard
          ? [{ label: '', separator: true }, { label: t('Paste'), onClick: pasteToRoot }]
          : []),
      ],
    });
  };

  if (!tree) return <div style={{ padding: 12, color: 'var(--text-faint)' }}>Loading…</div>;
  if (!tree.children?.length)
    return (
      <div
        onContextMenu={onRootContext}
        style={{ padding: 12, color: 'var(--text-faint)', minHeight: '100%' }}
      >
        Vault is empty.
      </div>
    );
  return (
    <div
      role="tree"
      aria-label={t('File explorer')}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onRootDrop}
      onContextMenu={onRootContext}
      // Click on the empty area below the rows clears the selection.
      onClick={(e) => { if (e.target === e.currentTarget) setSelected([]); }}
      style={{ minHeight: '100%' }}
    >
      {tree.children.map((c) => (
        <Node key={c.path} node={c} depth={0} tabStopStore={tabStopStore} onFocusPath={onFocusPath} />
      ))}
    </div>
  );
}
