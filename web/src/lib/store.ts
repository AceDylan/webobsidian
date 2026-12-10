import { create } from 'zustand';
import { api, ApiError, type TreeNode, type ShareRecord } from './api';
import { findNode } from './tree';
import { clearDraft, listDrafts, readDraft, writeDraft, type Draft } from './drafts';
import { t } from './i18n';
import { findAnchor, wikiTarget, type NoteAnchor } from './headings';
import { usesDrawerLayout } from './useIsMobile';

/** Per-tab id so we can ignore the echo of our own server-pushed state change. */
export const CLIENT_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export type ViewMode = 'live' | 'source' | 'reading';
export type TreeSort =
  | 'name-asc' | 'name-desc'
  | 'mtime-desc' | 'mtime-asc'
  | 'ctime-desc' | 'ctime-asc';
const TREE_SORTS: TreeSort[] = ['name-asc', 'name-desc', 'mtime-desc', 'mtime-asc', 'ctime-desc', 'ctime-asc'];

/** Sentinel tab path for the Graph view (it lives in a tab, like Obsidian). */
export const GRAPH_PATH = 'graph://view';

export interface Tab {
  path: string;
  title: string;
}

export interface OpenFileOptions {
  /** Open only if the note contains the requested heading or block. */
  heading?: NoteAnchor;
  /** The Hub supplied a canonical note path, not an Obsidian-style link. */
  exactNote?: boolean;
}

/** A color group in the graph (nodes matching `query` are tinted `color`). */
export interface GraphGroup {
  query: string;
  color: string;
}

export type GraphMode = 'galaxy' | 'graph';

/** Persisted Graph view filters/display/forces — mirrors Obsidian's graph panel. */
export interface GraphSettings {
  // filters
  search: string;
  tags: boolean;
  attachments: boolean;
  existingOnly: boolean;
  orphans: boolean;
  // groups
  groups: GraphGroup[];
  // display (Obsidian's native ranges/defaults)
  arrows: boolean;
  textFade: number; // -3..3, default 0 — higher = labels need more zoom
  nodeSize: number; // 0.1..5, default 1
  linkThickness: number; // 0.1..5, default 1
  // forces (Obsidian's native ranges/defaults)
  centerForce: number; // 0..1, default 0.52
  repelForce: number; // 0..20, default 10
  linkForce: number; // 0..1, default 1
  linkDistance: number; // 30..500, default 250
}

export const DEFAULT_GRAPH_SETTINGS: GraphSettings = {
  search: '',
  tags: false,
  attachments: false,
  existingOnly: false,
  orphans: true,
  groups: [],
  arrows: false,
  textFade: 0,
  nodeSize: 1,
  linkThickness: 1,
  centerForce: 0.52,
  repelForce: 10,
  linkForce: 1,
  linkDistance: 250,
};

export interface ContextMenuItem {
  label: string;
  danger?: boolean;
  separator?: boolean;
  icon?: string;
  onClick?: () => void;
  submenu?: ContextMenuItem[];
}

export interface ContextMenuState {
  x: number;
  y: number;
  items: ContextMenuItem[];
}

interface AppState {
  authed: boolean;
  setAuthed: (v: boolean) => void;
  mustChangePassword: boolean;
  setMustChangePassword: (v: boolean) => void;

  tree: TreeNode | null;
  loadTree: () => Promise<void>;

  tabs: Tab[];
  activePath: string | null;
  /** Back/forward navigation stack of visited paths (incl. GRAPH_PATH). */
  history: string[];
  histIndex: number;
  goBack: () => void;
  goForward: () => void;
  content: string;
  /** Version of activePath that `content` was opened from. */
  contentVersion: string | null;
  /**
   * The path `content` belongs to. Editing and saving only happen while it equals
   * `activePath`; while a switch is loading it is null (or the previous path) and
   * the editor is read-only, so text can never be written into the wrong note.
   */
  contentPath: string | null;
  /** A switch to another note is loading: the current note is read-only meanwhile. */
  noteLoading: boolean;
  dirty: boolean;
  /** Last save of the active note failed and is not resolved yet (null = fine). */
  saveBlocked: 'conflict' | 'error' | null;
  /** An unsaved local draft of the active note that differs from the server (offered, never applied unasked). */
  draftOffer: Draft | null;
  /** Put the offered draft into the editor (it then autosaves over the server text). */
  restoreDraft: () => void;
  /** Forget the offered draft. */
  discardDraft: () => void;
  /**
   * Save conflict: write the local text to a sibling "conflict copy" note, then load the
   * server's version of the original. Nothing is overwritten and nothing is lost.
   */
  saveConflictCopy: () => Promise<void>;
  /** Re-read `path` (the active note) from the server, dropping unsaved local edits. */
  reloadActive: () => Promise<void>;
  viewMode: ViewMode;
  setViewMode: (m: ViewMode) => void;

  // expanded folders in the file tree (persisted)
  expanded: string[];
  toggleFolder: (path: string) => void;
  setExpanded: (paths: string[]) => void;
  // file tree sort order + auto-reveal active file (both persisted)
  treeSort: TreeSort;
  setTreeSort: (s: TreeSort) => void;
  autoReveal: boolean;
  toggleAutoReveal: () => void;

  // split pane (open to the side)
  splitPath: string | null;
  splitContent: string;
  /** Which edge the split pane is docked to ('right' = columns, 'down' = rows). */
  splitDirection: 'right' | 'down';
  openToSide: (path: string, direction?: 'right' | 'down') => Promise<void>;
  closeSplit: () => void;

  recent: string[];
  removeRecent: (path: string) => void;
  bookmarks: string[];
  toggleBookmark: (path: string) => void;

  /** Path(s) the "Move to…" folder picker is acting on (null = closed). An array = bulk move. */
  movePath: string | string[] | null;
  setMovePath: (path: string | string[] | null) => void;

  /** Multi-selected file/folder paths in the tree (Shift/Cmd-click); never persisted. */
  selected: string[];
  setSelected: (paths: string[]) => void;
  /** Anchor row for Shift-click range selection. */
  selectAnchor: string | null;
  setSelectAnchor: (path: string | null) => void;

  /** File/folder copied or cut, awaiting paste (session-local, never persisted). */
  clipboard: { path: string; mode: 'copy' | 'cut' } | null;
  setClipboard: (c: { path: string; mode: 'copy' | 'cut' } | null) => void;

  leftPanel: 'files' | 'search' | 'tags' | 'bookmarks';
  setLeftPanel: (p: 'files' | 'search' | 'tags' | 'bookmarks') => void;
  rightPanel: 'backlinks' | 'outgoing' | 'tags' | 'outline';
  setRightPanel: (p: 'backlinks' | 'outgoing' | 'tags' | 'outline') => void;
  /** Query pushed into the search panel (e.g. clicking a tag node in the graph). */
  searchQuery: string;
  searchRequestId: number;
  setSearchQuery: (q: string) => void;
  searchFor: (q: string) => void;
  leftOpen: boolean;
  rightOpen: boolean;
  toggleLeft: () => void;
  toggleRight: () => void;
  /** Mobile-only overlay drawer; device-local (never persisted/broadcast). */
  mobileDrawer: 'left' | 'right' | null;
  setMobileDrawer: (d: 'left' | 'right' | null) => void;

  paletteOpen: boolean;
  paletteMode: 'all' | 'commands' | 'files';
  setPalette: (v: boolean, mode?: 'all' | 'commands' | 'files') => void;
  settingsOpen: boolean;
  setSettings: (v: boolean) => void;
  /** Open (true) or close (false) the Trash modal. */
  trashOpen: boolean;
  setTrash: (v: boolean) => void;
  /** Open (true) or close (false) the Graph view tab. */
  setGraph: (v: boolean) => void;
  openGraph: () => Promise<boolean>;
  graphSettings: GraphSettings;
  /** Graph tab mode: 星图 galaxy (default) or the Obsidian-style 关系图 (PRD 2.0). */
  graphMode: GraphMode;
  setGraphMode: (m: GraphMode) => void;
  setGraphSettings: (patch: Partial<GraphSettings>) => void;
  resetGraphSettings: () => void;

  contextMenu: ContextMenuState | null;
  openContextMenu: (m: ContextMenuState) => void;
  closeContextMenu: () => void;

  /** Public share links (FR-10) — cached so the tree can badge shared notes. */
  shares: ShareRecord[];
  loadShares: () => Promise<void>;
  /** Note path whose Share dialog is open (null = closed). */
  shareDialogPath: string | null;
  setShareDialog: (path: string | null) => void;
  /** Note path whose Version history modal is open (null = closed). */
  versionHistoryPath: string | null;
  setVersionHistory: (path: string | null) => void;
  /** Expand ancestor folders + scroll the file into view in the file tree. */
  revealInTree: (path: string) => void;

  toast: string;
  /** Show a toast. ms=0 keeps it until another notify() replaces it. */
  notify: (msg: string, ms?: number) => void;

  /**
   * Show `path`. Saves unsaved edits first; resolves false (and stays put) when they
   * cannot be saved or a later navigation superseded this one. Throws when the note
   * cannot be read (e.g. 404).
   */
  openFile: (path: string, opts?: OpenFileOptions) => Promise<boolean>;
  headingJump: { path: string; generation: number; target: NoteAnchor } | null;
  openWikilink: (target: string, sourcePath?: string | null) => Promise<void>;
  /**
   * Close a tab. Closing the active tab saves first (resolves false and keeps the tab
   * when that fails) and then shows the last remaining tab with its own text.
   * `gone`: the file was deleted/moved — nothing is saved, and tabs inside a removed
   * folder close too.
   */
  closeTab: (path: string, opts?: { gone?: boolean }) => Promise<boolean>;
  /**
   * Before renaming/moving `paths`: save the active note when it is (inside) one of
   * them. Resolves false when unsaved edits cannot be saved (the caller must not move).
   */
  prepareMove: (paths: string[]) => Promise<boolean>;
  /** The single UI entry point for moving or renaming a path (including directories). */
  renamePath: (from: string, to: string) => Promise<boolean>;
  /** Save unsaved edits now. Resolves true when nothing unsaved is left. */
  flush: () => Promise<boolean>;
  setContent: (c: string) => void;
  save: () => Promise<void>;
  createNote: (path: string, body?: string) => Promise<void>;
  /** Obsidian-style: create & open a fresh "Untitled" note (no prompt). `dir` = target folder, '' = vault root. */
  newNote: (dir?: string) => Promise<void>;
  /** Obsidian-style: create a fresh "Untitled" folder (no prompt) and start inline-renaming it. */
  newFolder: (dir?: string) => Promise<void>;
  /** Obsidian-style: create & open a fresh "Untitled.canvas" (empty JSON Canvas). `dir` = target folder. */
  newCanvas: (dir?: string) => Promise<void>;
  /** Tree path currently being inline-renamed (null = none); FileTree shows an input for it. */
  renamingPath: string | null;
  setRenamingPath: (path: string | null) => void;
  openDailyNote: () => Promise<void>;
  /** Re-fetch content for the active/split tabs (after reload or remote sync). */
  hydrate: () => Promise<void>;
  /** Load persisted workspace state from the server and apply it. */
  loadUiState: (landingPath?: string) => Promise<void>;
  /** Apply a workspace state pushed from another tab/device. */
  applyRemoteState: (state: any, originId: string) => Promise<void>;
}

const TEXT_RE = /\.(md|markdown|txt|json|csv|canvas|css|js|ya?ml)$/i;

// ---- server-side workspace persistence (shared across browsers/devices) ----
const PERSIST_KEYS = [
  'tabs', 'activePath', 'viewMode', 'expanded', 'splitPath', 'splitDirection',
  'recent', 'bookmarks', 'leftPanel', 'rightPanel', 'leftOpen', 'rightOpen', 'graphSettings', 'graphMode',
  'treeSort', 'autoReveal',
] as const;

function pickPersisted(s: any): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const k of PERSIST_KEYS) o[k] = s[k];
  return o;
}

/**
 * Merge persisted graph settings over defaults. Settings saved before the move
 * to Obsidian-native slider units (all sliders were normalized 0..1) are detected
 * by linkDistance ≤ 1 — keep the filters/groups but reset display/forces.
 */
function migrateGraphSettings(gs: unknown): GraphSettings {
  if (!gs || typeof gs !== 'object') return DEFAULT_GRAPH_SETTINGS;
  const merged = { ...DEFAULT_GRAPH_SETTINGS, ...(gs as Partial<GraphSettings>) };
  if (typeof merged.linkDistance !== 'number' || merged.linkDistance <= 1) {
    const d = DEFAULT_GRAPH_SETTINGS;
    Object.assign(merged, {
      textFade: d.textFade, nodeSize: d.nodeSize, linkThickness: d.linkThickness,
      centerForce: d.centerForce, repelForce: d.repelForce, linkForce: d.linkForce,
      linkDistance: d.linkDistance,
    });
  }
  return merged;
}

function applyPersisted(s: any, set: (p: any) => void): void {
  set({
    tabs: Array.isArray(s.tabs) ? s.tabs : [],
    activePath: typeof s.activePath === 'string' ? s.activePath : null,
    viewMode: ['live', 'source', 'reading'].includes(s.viewMode) ? s.viewMode : 'live',
    expanded: Array.isArray(s.expanded) ? s.expanded : [],
    treeSort: TREE_SORTS.includes(s.treeSort) ? s.treeSort : 'name-asc',
    autoReveal: s.autoReveal === true,
    splitPath: typeof s.splitPath === 'string' ? s.splitPath : null,
    splitDirection: s.splitDirection === 'down' ? 'down' : 'right',
    recent: Array.isArray(s.recent) ? s.recent : [],
    bookmarks: Array.isArray(s.bookmarks) ? s.bookmarks : [],
    leftPanel: ['files', 'search', 'tags', 'bookmarks'].includes(s.leftPanel) ? s.leftPanel : 'files',
    rightPanel: ['backlinks', 'outgoing', 'tags', 'outline'].includes(s.rightPanel) ? s.rightPanel : 'backlinks',
    leftOpen: s.leftOpen !== false,
    rightOpen: s.rightOpen !== false,
    graphSettings: migrateGraphSettings(s.graphSettings),
    graphMode: s.graphMode === 'graph' ? 'graph' : 'galaxy',
  });
}

/** When true, openFile/openGraph won't push a new history entry (we're replaying one). */
let navByHistory = false;

/** Push `path` onto the back/forward stack (truncating any forward entries). */
function pushHistory(s: { history: string[]; histIndex: number }, path: string): { history: string[]; histIndex: number } {
  if (navByHistory || s.history[s.histIndex] === path) {
    return { history: s.history, histIndex: s.histIndex };
  }
  let history = [...s.history.slice(0, s.histIndex + 1), path];
  if (history.length > 100) history = history.slice(history.length - 100);
  return { history, histIndex: history.length - 1 };
}

// ---- the active note: loading, switching, saving (no text ever lands in the wrong note) ----

/**
 * Incremented by every navigation that replaces the editor's note. A load that
 * finishes after a newer navigation started is dropped, so the last click wins and
 * `activePath` / `content` always change together.
 */
let navSeq = 0;
export const noteGeneration = () => navSeq;
let splitSeq = 0;
let wikiSeq = 0;
export function missingAnchor(target: NoteAnchor) {
  useStore.getState().notify(target.kind === 'block'
    ? t('Block not found: {block}', { block: '^' + target.text })
    : t('Heading not found: {heading}', { heading: target.text || '#' }));
}
/** Saves run one at a time: two PUTs from the same base version would conflict with each other. */
let saveChain: Promise<unknown> = Promise.resolve();
/** The toast the last failed save showed (cleared again once a save succeeds). */
let saveToast = '';

interface LoadedView {
  content: string;
  contentVersion: string | null;
}

/** What the editor shows for `path`. Throws when a text note cannot be read. */
async function readView(path: string, exactNote = false): Promise<LoadedView> {
  // Hub links name a text note, not a folder, attachment or virtual tab.
  if (exactNote && !TEXT_RE.test(path)) throw new ApiError('Expected a note path', 400);
  if (path === GRAPH_PATH) return { content: '', contentVersion: null };
  const isFolder = findNode(useStore.getState().tree, path)?.type === 'folder';
  if (isFolder) {
    if (exactNote) throw new ApiError('Not a note', 404);
    return { content: '', contentVersion: null };
  }
  if (!TEXT_RE.test(path)) return { content: '', contentVersion: null };
  const r = await api.read(path);
  if (path === changingEditorType) throw new Error(t('Finish the current move first.'));
  // Older servers can return another file with the same basename. Never install
  // that text or its version under the requested path, even for a moment.
  if (exactNote && (!r || typeof r !== 'object' || r.path !== path)) {
    throw new ApiError('Note not found at the requested path', 404);
  }
  return typeof r === 'string' ? { content: r, contentVersion: null } : { content: r.content, contentVersion: r.version };
}

/** The local draft of `path` worth offering: one whose text differs from the server's. */
function draftFor(path: string, content: string): Draft | null {
  if (!TEXT_RE.test(path)) return null;
  const draft = readDraft(path);
  if (!draft) return null;
  if (draft.content === content) {
    clearDraft(path);
    return null;
  }
  return draft;
}

/** The store fields that show `path` with its own text — always set together. */
function viewOf(path: string, v: LoadedView) {
  return {
    headingJump: null,
    activePath: path,
    contentPath: path,
    content: v.content,
    contentVersion: v.contentVersion,
    noteLoading: false,
    dirty: false,
    saveBlocked: null,
    draftOffer: draftFor(path, v.content),
  };
}

const EMPTY_VIEW = {
  headingJump: null,
  activePath: null,
  contentPath: null,
  content: '',
  contentVersion: null,
  noteLoading: false,
  dirty: false,
  saveBlocked: null,
  draftOffer: null,
};

/** Show the last remaining tab with its own text, dropping tabs that can no longer be read. */
async function showLastTab(seq: number): Promise<void> {
  for (;;) {
    if (seq !== navSeq) return;
    const next = useStore.getState().tabs.at(-1)?.path;
    if (!next) {
      useStore.setState(EMPTY_VIEW);
      return;
    }
    try {
      const loaded = await readView(next);
      if (seq === navSeq) useStore.setState(viewOf(next, loaded));
      return;
    } catch {
      if (seq !== navSeq) return;
      useStore.setState((s) => ({ tabs: s.tabs.filter((tab) => tab.path !== next) }));
    }
  }
}

const inTree = (path: string, root: string) => path === root || path.startsWith(root + '/');
let renaming = false;
let heldPaths: string[] = [];
let changingEditorType: string | null = null;

/** Keep source edits editable and journaled during the preview/PATCH, but never PUT
 * them to a path which the server may already have moved. Only one move dialog
 * owns this transaction; writes to unrelated notes continue normally. */
async function renamePath(from: string, to: string): Promise<boolean> {
  const get = useStore.getState;
  if (renaming) throw new Error(t('Finish the current move first.'));
  renaming = true;
  let moved = false;
  try {
    const offered = get().draftOffer;
    if (offered && (inTree(offered.path, from) || inTree(offered.path, to))) {
      throw new Error(t('Resolve the local draft in {path} before moving.', { path: offered.path }));
    }
    if (!(await get().prepareMove([from]))) return false;
    // An unresolved recovery draft (including one in a closed tab) must not be
    // orphaned by a directory move, or overwritten at its destination.
    const draft = listDrafts().find(d => inTree(d.path, from) || inTree(d.path, to));
    if (draft) throw new Error(t('Resolve the local draft in {path} before moving.', { path: draft.path }));
    const initial = get();
    if (initial.activePath && inTree(initial.activePath, from) && initial.dirty) {
      notifyKept(); return false;
    }
    // After a text -> attachment extension change there is no destination editor
    // in which to retain late typing. Require closing just that source first.
    if (TEXT_RE.test(from) && !TEXT_RE.test(to) && findNode(initial.tree, from)?.type !== 'folder') {
      if (initial.activePath === from) throw new Error(t('Close this note before changing it to a non-text file.'));
      changingEditorType = from;
    }
    heldPaths = [from, to];
    const result = await api.rename(from, to);
    moved = true;
    const updated = new Set(result.links?.updated ?? []);
    // Let any already-sent referring-note PUT settle before taking the snapshot.
    // A later autosave cannot change a visible version during its reconciliation.
    heldPaths.push(...updated);
    await saveChain;
    const remap = (p: string) => inTree(p, from) ? to + p.slice(from.length) : p;
    const before = get();
    const main = before.activePath, side = before.splitPath;
    const nextMain = main && remap(main), nextSide = side && remap(side);
    const refreshMain = !!(nextMain && (nextMain !== main || updated.has(nextMain)));
    const refreshSide = !!(nextSide && (nextSide !== side || updated.has(nextSide)));
    const mainIsText = !!nextMain && TEXT_RE.test(nextMain) && findNode(before.tree, main!)?.type !== 'folder';
    if (refreshMain) ++navSeq;
    if (refreshSide) ++splitSeq;
    // Move the editor itself, not just the file. No closeTab(gone), draft
    // deletion or late openFile that can steal focus from a different note.
    useStore.setState(s => ({
      tabs: s.tabs.map(tab => {
        const path = remap(tab.path);
        return path === tab.path ? tab : { path, title: path.split('/').pop()! };
      }),
      history: s.history.map(remap), recent: s.recent.map(remap),
      bookmarks: s.bookmarks.map(remap), expanded: s.expanded.map(remap),
      ...(nextMain !== main && { activePath: nextMain, contentPath: s.contentPath && remap(s.contentPath) }),
      ...(refreshMain && { noteLoading: false, headingJump: null }),
      // The original file's stat version is not a safe base at its new path,
      // even if a later failed navigation supersedes the verification read.
      ...(nextMain !== main && mainIsText && { saveBlocked: 'conflict' as const }),
      ...(nextSide !== side && { splitPath: nextSide }),
    }));
    if (main && nextMain && main !== nextMain) {
      journalDraft(); // persist the live draft at its new name before removing the old journal
      if (!get().dirty || readDraft(nextMain)?.content === get().content) clearDraft(main);
    }

    // Nothing caches inactive tab bodies. Re-read only visible affected text,
    // once if both panes show the same file. Never install a late response into
    // a different pane or overwrite typing that arrived during this exact GET.
    const reads = new Map<string, Promise<LoadedView>>();
    const read = (path: string) => {
      if (!reads.has(path)) reads.set(path, readView(path, true));
      return reads.get(path)!;
    };
    const generation = navSeq, sideGeneration = splitSeq;
    await Promise.all([
      refreshMain && nextMain && mainIsText
        ? (async () => {
          let latest: LoadedView | null = null;
          try { latest = await read(nextMain); } catch { /* fail closed with the editor intact */ }
          const s = get();
          if (generation !== navSeq || s.activePath !== nextMain || s.contentPath !== nextMain) return;
          if (!latest || !latest.contentVersion) {
            useStore.setState({ saveBlocked: 'conflict' });
            s.notify(t('Moved; could not verify the saved note. Reopen it before editing.'), 6000);
          } else if (!s.dirty) {
            useStore.setState(viewOf(nextMain, latest));
          } else if (main !== nextMain && initial.activePath === main && initial.contentPath === main &&
                     !initial.dirty && initial.content === latest.content) {
            // Same saved body at the new name: carry typing forward on its actual version.
            useStore.setState({ contentVersion: latest.contentVersion, saveBlocked: null });
          } else {
            // An updated backlink, self-link or other writer changed the underlying
            // body. Leave the draft on its old base and use the existing conflict UI.
            useStore.setState({ saveBlocked: 'conflict' });
          }
          journalDraft();
        })() : undefined,
      refreshSide && nextSide
        ? (async () => {
          try {
            const latest = await read(nextSide);
            if (sideGeneration === splitSeq && get().splitPath === nextSide) useStore.setState({ splitContent: latest.content });
          } catch {
            if (sideGeneration === splitSeq && get().splitPath === nextSide) {
              get().closeSplit();
              get().notify(t('Moved; the side preview could not be refreshed.'), 6000);
            }
          }
        })() : undefined,
    ]);
    return true;
  } finally {
    heldPaths = [];
    changingEditorType = null;
    renaming = false;
    const s = get(), path = s.activePath;
    // A debounce may already have fired while the path was held. Resume only
    // on a verified version, or keep the draft and let the user resolve it.
    if (path && inTree(path, moved ? to : from) && s.dirty && !s.saveBlocked && s.contentVersion) await s.save();
  }
}

function notifyKept(): void {
  useStore
    .getState()
    .notify(t('This note has unsaved changes that could not be saved, so it stays open. Your text is kept.'), 6000);
}

async function saveNow(): Promise<void> {
  const { activePath, contentPath, content, contentVersion, dirty } = useStore.getState();
  if (!activePath || !dirty || contentPath !== activePath || !TEXT_RE.test(activePath) ||
      heldPaths.some(root => inTree(activePath, root)) || useStore.getState().saveBlocked === 'conflict') return;
  try {
    const saved = await api.write(activePath, content, contentVersion ?? undefined);
    useStore.setState((state) => {
      if (state.contentPath !== activePath) return {};
      const clearToast = saveToast !== '' && state.toast === saveToast;
      return {
        contentVersion: saved.version,
        dirty: state.content !== content,
        saveBlocked: null,
        ...(clearToast ? { toast: '' } : {}),
      };
    });
    const now = useStore.getState();
    if (now.contentPath === activePath) {
      if (!now.dirty) clearDraft(activePath);
      else journalDraft(); // typed during the save: keep the newer text, on the new base version
    }
  } catch (error) {
    const conflict = error instanceof ApiError && error.status === 409;
    useStore.setState((state) =>
      state.contentPath === activePath ? { saveBlocked: conflict ? 'conflict' : 'error' } : {},
    );
    journalDraft();
    saveToast = conflict
      ? t('Save conflict: the file changed elsewhere. Your unsaved content was kept.')
      : error instanceof Error
        ? t('Save failed: {message}. Your unsaved content was kept.', { message: error.message })
        : t('Save failed. Your unsaved content was kept.');
    useStore.getState().notify(saveToast, 0);
  }
}

// ---- local draft journal (drafts.ts): unsaved text survives the tab or frame going away ----

const DRAFT_DEBOUNCE_MS = 250;
let draftTimer: number | undefined;

/** Copy the active note's unsaved text into the local draft journal now. */
export function journalDraft(): void {
  if (draftTimer !== undefined) window.clearTimeout(draftTimer);
  draftTimer = undefined;
  const s = useStore.getState();
  const path = s.contentPath;
  if (!s.dirty || !path || path !== s.activePath || !TEXT_RE.test(path)) return;
  if (s.draftOffer?.path === path) return; // an older draft is still on offer: never overwrite it unasked
  writeDraft({ path, content: s.content, baseVersion: s.contentVersion, savedAt: Date.now() });
}

/**
 * Write the journal at once whenever the page may go away: the frame removed by the
 * Hub, the tab closed, hidden or frozen by the phone. Returns the uninstall.
 */
export function installDraftGuards(): () => void {
  const onHide = () => journalDraft();
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') journalDraft();
  };
  window.addEventListener('pagehide', onHide);
  window.addEventListener('beforeunload', onHide);
  document.addEventListener('visibilitychange', onVisibility);
  document.addEventListener('freeze', onHide);
  return () => {
    window.removeEventListener('pagehide', onHide);
    window.removeEventListener('beforeunload', onHide);
    document.removeEventListener('visibilitychange', onVisibility);
    document.removeEventListener('freeze', onHide);
  };
}

/** A file name next to `path` for the local text of a save conflict, e.g. `Note (conflict copy 2026-12-01 153012).md`. */
function conflictCopyPath(path: string): string {
  const slash = path.lastIndexOf('/');
  const dir = slash >= 0 ? path.slice(0, slash + 1) : '';
  const name = path.slice(slash + 1);
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  const d = new Date();
  const p2 = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
  const base = `${stem} (${t('conflict copy')} ${stamp})`;
  return `${dir}${base}${ext}`;
}

/** The tree is only a naming hint. Exclusive POST/mkdir, not this snapshot,
 * decides which client owns the name; retry only a definite name collision. */
async function createNumbered(
  first: string, tree: TreeNode | null, create: (path: string) => Promise<unknown>, start = 1,
): Promise<string> {
  const slash = first.lastIndexOf('/');
  const dir = first.slice(0, slash + 1);
  const name = first.slice(slash + 1);
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  const parent = dir ? findNode(tree, dir.slice(0, -1)) : tree;
  const taken = new Set((parent?.children ?? []).map((c) => c.name.toLowerCase()));
  let conflicts = 0;
  for (let i = 0; ; i++) {
    const candidate = `${stem}${i ? ' ' + (i + start - 1) : ''}${ext}`;
    if (taken.has(candidate.toLowerCase())) continue;
    const path = dir + candidate;
    try { await create(path); return path; }
    catch (error) {
      if (!(error instanceof ApiError && error.status === 409) || ++conflicts >= 100) throw error;
    }
  }
}

async function newUntitled(dir: string | undefined, ext: string, body: string): Promise<void> {
  const state = useStore.getState();
  const base = (dir ?? '').replace(/\/+$/, '');
  try {
    const path = await createNumbered(`${base ? base + '/' : ''}Untitled.${ext}`, state.tree, (p) => api.create(p, body));
    await state.loadTree();
    await state.openFile(path);
    if (base) state.revealInTree(path);
  } catch (e) { state.notify(e instanceof Error ? e.message : t('Could not create note')); }
}

// Only start saving after the initial load; suppress while applying remote/initial state.
let canSave = false;
let suppressSave = false;
let saveTimer: number | undefined;
let lastSaved = '';

function scheduleSave(): void {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    const payload = pickPersisted(useStore.getState());
    const json = JSON.stringify(payload);
    if (json === lastSaved) return;
    lastSaved = json;
    api.putUiState(payload, CLIENT_ID).catch(() => {});
  }, 500);
}

export const useStore = create<AppState>()(
    (set, get) => ({
      authed: false,
      setAuthed: (v) => set({ authed: v }),
      mustChangePassword: false,
      setMustChangePassword: (v) => set({ mustChangePassword: v }),

      tree: null,
      loadTree: async () => {
        const tree = await api.tree();
        set({ tree });
      },

      tabs: [],
      activePath: null,
      history: [],
      histIndex: -1,
      goBack: () => {
        const { history, histIndex } = get();
        if (histIndex <= 0) return;
        const target = history[histIndex - 1];
        navByHistory = true;
        set({ histIndex: histIndex - 1 });
        Promise.resolve(get().openFile(target))
          .catch(() => {})
          .finally(() => {
            navByHistory = false;
          });
      },
      goForward: () => {
        const { history, histIndex } = get();
        if (histIndex >= history.length - 1) return;
        const target = history[histIndex + 1];
        navByHistory = true;
        set({ histIndex: histIndex + 1 });
        Promise.resolve(get().openFile(target))
          .catch(() => {})
          .finally(() => {
            navByHistory = false;
          });
      },
      content: '',
      contentVersion: null,
      contentPath: null,
      noteLoading: false,
      dirty: false,
      saveBlocked: null,
      draftOffer: null,
      restoreDraft: () => {
        const s = get();
        const draft = s.draftOffer;
        if (!draft || draft.path !== s.activePath || s.contentPath !== s.activePath) return;
        set({ content: draft.content, dirty: true, draftOffer: null });
        journalDraft();
      },
      discardDraft: () => {
        const draft = get().draftOffer;
        if (draft) clearDraft(draft.path);
        set({ draftOffer: null });
        journalDraft(); // edits made while the offer was showing are journaled from now on
      },
      saveConflictCopy: async () => {
        const s = get();
        const path = s.activePath;
        if (!path || s.contentPath !== path || !TEXT_RE.test(path)) return;
        let copyPath: string;
        try {
          copyPath = await createNumbered(conflictCopyPath(path), s.tree, (p) => api.create(p, s.content), 2);
        } catch (error) {
          get().notify(t('Could not save a copy: {message}', { message: error instanceof Error ? error.message : '' }), 0);
          return;
        }
        await get().reloadActive();
        void get().loadTree().catch(() => {});
        get().notify(t('Your version was saved as “{name}”. This note now shows the latest saved text.', { name: copyPath.split('/').pop()! }), 8000);
      },
      reloadActive: async () => {
        const path = get().activePath;
        if (!path) return;
        const seq = ++navSeq;
        set({ noteLoading: true });
        try {
          const loaded = await readView(path);
          if (seq !== navSeq) return;
          if (get().activePath !== path) return set({ noteLoading: false });
          clearDraft(path);
          set(viewOf(path, loaded));
        } catch (error) {
          if (seq !== navSeq) return;
          set({ noteLoading: false });
          if (get().activePath !== path) return;
          get().notify(error instanceof Error ? error.message : t('Could not load the note'), 0);
        }
      },
      viewMode: 'live',
      setViewMode: (m) => set({ viewMode: m }),

      expanded: [],
      toggleFolder: (path) =>
        set((s) => ({
          expanded: s.expanded.includes(path)
            ? s.expanded.filter((p) => p !== path)
            : [...s.expanded, path],
        })),
      setExpanded: (paths) => set({ expanded: paths }),
      treeSort: 'name-asc',
      setTreeSort: (treeSort) => set({ treeSort }),
      autoReveal: false,
      toggleAutoReveal: () => set((s) => ({ autoReveal: !s.autoReveal })),

      splitPath: null,
      splitContent: '',
      splitDirection: 'right',
      openToSide: async (path, direction) => {
        if (!TEXT_RE.test(path)) return;
        const seq = ++splitSeq;
        const r = await api.read(path);
        if (seq !== splitSeq) return;
        set((s) => ({
          splitPath: path,
          splitContent: typeof r === 'string' ? r : r.content,
          splitDirection: direction ?? s.splitDirection,
        }));
      },
      closeSplit: () => { ++splitSeq; set({ splitPath: null, splitContent: '' }); },

      recent: [],
      removeRecent: (path) => set((s) => ({ recent: s.recent.filter((p) => p !== path) })),
      movePath: null,
      setMovePath: (path) => set({ movePath: path }),

      selected: [],
      setSelected: (selected) => set({ selected }),
      selectAnchor: null,
      setSelectAnchor: (selectAnchor) => set({ selectAnchor }),
      clipboard: null,
      setClipboard: (c) => set({ clipboard: c }),
      bookmarks: [],
      toggleBookmark: (path) =>
        set((s) => ({
          bookmarks: s.bookmarks.includes(path)
            ? s.bookmarks.filter((p) => p !== path)
            : [...s.bookmarks, path],
        })),

      leftPanel: 'files',
      setLeftPanel: (p) => set({ leftPanel: p, leftOpen: true }),
      rightPanel: 'backlinks',
      setRightPanel: (p) => set({ rightPanel: p, rightOpen: true }),
      searchQuery: '',
      searchRequestId: 0,
      setSearchQuery: searchQuery => set({ searchQuery }),
      searchFor: (q) => set(s => ({
        searchQuery: q, searchRequestId: s.searchRequestId + 1, leftPanel: 'search', leftOpen: true,
        ...(usesDrawerLayout() ? { mobileDrawer: 'left' as const } : {}),
      })),
      leftOpen: true,
      rightOpen: true,
      toggleLeft: () => set((s) => ({ leftOpen: !s.leftOpen })),
      toggleRight: () => set((s) => ({ rightOpen: !s.rightOpen })),
      mobileDrawer: null,
      setMobileDrawer: (d) => set({ mobileDrawer: d }),

      paletteOpen: false,
      paletteMode: 'all',
      setPalette: (v, mode = 'all') => set({ paletteOpen: v, paletteMode: mode }),
      settingsOpen: false,
      setSettings: (v) => set({ settingsOpen: v }),
      trashOpen: false,
      setTrash: (v) => set({ trashOpen: v }),
      setGraph: (v) => {
        if (v) get().openGraph();
        else get().closeTab(GRAPH_PATH);
      },
      openGraph: async () => {
        if (get().dirty && !(await get().flush())) {
          notifyKept();
          return false;
        }
        ++navSeq;
        set((s) => ({
          tabs: s.tabs.some((t) => t.path === GRAPH_PATH)
            ? s.tabs
            : [...s.tabs, { path: GRAPH_PATH, title: 'Graph view' }],
          ...viewOf(GRAPH_PATH, { content: '', contentVersion: null }),
          ...pushHistory(s, GRAPH_PATH),
        }));
        return true;
      },
      graphSettings: DEFAULT_GRAPH_SETTINGS,
      graphMode: 'galaxy',
      setGraphMode: (graphMode) => set({ graphMode }),
      setGraphSettings: (patch) =>
        set((s) => ({ graphSettings: { ...s.graphSettings, ...patch } })),
      resetGraphSettings: () => set({ graphSettings: DEFAULT_GRAPH_SETTINGS }),

      contextMenu: null,
      openContextMenu: (m) => set({ contextMenu: m }),
      closeContextMenu: () => set({ contextMenu: null }),

      shares: [],
      loadShares: async () => {
        try {
          const { shares } = await api.listShares();
          set({ shares });
        } catch {
          /* not authed yet */
        }
      },
      shareDialogPath: null,
      setShareDialog: (path) => set({ shareDialogPath: path }),
      versionHistoryPath: null,
      setVersionHistory: (path) => set({ versionHistoryPath: path }),
      revealInTree: (path) => {
        // Expand every ancestor folder so the file's row is rendered, open the
        // Files panel, then let FileTree scroll the now-visible row into view.
        const segs = path.split('/');
        segs.pop();
        const ancestors: string[] = [];
        let acc = '';
        for (const s of segs) {
          acc = acc ? `${acc}/${s}` : s;
          ancestors.push(acc);
        }
        set((st) => ({
          expanded: Array.from(new Set([...st.expanded, ...ancestors])),
          leftPanel: 'files',
          leftOpen: true,
        }));
        window.setTimeout(() => {
          window.dispatchEvent(new CustomEvent('wo-reveal-file', { detail: { path } }));
        }, 60);
      },

      toast: '',
      notify: (msg, ms = 2500) => {
        set({ toast: msg });
        if (ms > 0) {
          window.setTimeout(() => set((s) => (s.toast === msg ? { toast: '' } : {})), ms);
        }
      },

      headingJump: null,
      openFile: async (path, opts = {}) => {
        const heading = opts.heading;
        if (heading && !/\.(md|markdown)$/i.test(path)) { missingAnchor(heading); return false; }
        if (path === GRAPH_PATH && !opts.exactNote) return get().openGraph();
        const current = get();
        if (heading && !opts.exactNote && current.activePath === path && current.contentPath === path) {
          // The current editor is authoritative, including unsaved headings.
          ++wikiSeq; // a pending slower wikilink must not steal this outline click
          if (!findAnchor(current.content, heading)) {
            set({ headingJump: null }); missingAnchor(heading); return false;
          }
          const generation = current.noteLoading ? ++navSeq : navSeq;
          set({ headingJump: { path, generation, target: heading }, noteLoading: false });
          return true;
        }
        const seq = ++navSeq;
        set({ noteLoading: true }); // the current note is read-only while the next one loads
        try {
          // Verify Hub and heading targets before flushing: a stale link must not consume the
          // active note's draft or create a tab. Reuse this exact read on success.
          const exact = opts.exactNote || heading ? await readView(path, true) : null;
          if (seq !== navSeq) return false;
          if (heading && (!exact || !findAnchor(exact.content, heading))) {
            missingAnchor(heading);
            return false; // keep the original draft, tab, history and mobile drawer
          }
          const before = get();
          if (before.dirty) {
            if (before.activePath === path && before.contentPath === path) {
              await get().save(); // never replace our own unsaved editor text
              return seq === navSeq && (!opts?.exactNote || !get().saveBlocked);
            }
            if (!(await get().flush())) {
              if (seq === navSeq) notifyKept();
              return false;
            }
          }
          if (seq !== navSeq) return false;
          const loaded = exact ?? await readView(path);
          if (seq !== navSeq) return false;
          const isFolder = findNode(get().tree, path)?.type === 'folder';
          const title = path.split('/').pop() ?? path;
          set((s) => {
            const tabs = s.tabs.find((t) => t.path === path) ? s.tabs : [...s.tabs, { path, title }];
            const recent = isFolder ? s.recent : [path, ...s.recent.filter((p) => p !== path)].slice(0, 20);
            return { tabs, recent, ...viewOf(path, loaded), ...pushHistory(s, path),
              headingJump: heading ? { path, generation: seq, target: heading } : null };
          });
          return true;
        } finally {
          if (seq === navSeq && get().noteLoading) set({ noteLoading: false });
        }
      },

      openWikilink: async (raw, sourcePath = get().activePath) => {
        const { note, anchor } = wikiTarget(raw);
        const intent = ++wikiSeq;
        const origin = navSeq;
        try {
          const path = note ? (await api.resolve(note)).path : sourcePath;
          if (intent !== wikiSeq || origin !== navSeq) return;
          if (anchor) {
            if (!path || !/\.(md|markdown)$/i.test(path)) {
              get().notify(t('Note not found for link: {target}', { target: raw }));
              return;
            }
            await get().openFile(path, { heading: anchor });
          } else if (path) {
            await get().openFile(path);
          } else if (note) {
            const hasExt = /\.[^./]+$/.test(note);
            await get().createNote(hasExt ? note : `${note}.md`, `# ${note.replace(/\.md$/, '')}\n`);
          }
        } catch (error) {
          if (intent === wikiSeq) get().notify(error instanceof Error ? error.message : t('Could not load the note'));
        }
      },

      closeTab: async (path, opts = {}) => {
        const gone = opts.gone === true;
        const hit = (p: string) => p === path || (gone && p.startsWith(`${path}/`));
        const s = get();
        if (gone && s.splitPath && hit(s.splitPath)) set({ splitPath: null, splitContent: '' });
        if (!s.activePath || !hit(s.activePath)) {
          set((st) => ({ tabs: st.tabs.filter((tab) => !hit(tab.path)) }));
          return true;
        }
        // Closing the note being edited: its text is saved first. A file that was
        // deleted or moved is not saved again (that would bring it back).
        if (!gone && get().dirty && !(await get().flush())) {
          notifyKept();
          return false;
        }
        const closing = get().activePath;
        if (gone && closing) clearDraft(closing);
        const seq = ++navSeq;
        set((st) => ({
          tabs: st.tabs.filter((tab) => !hit(tab.path)),
          noteLoading: true,
          dirty: false,
          saveBlocked: null,
          draftOffer: null,
        }));
        await showLastTab(seq);
        return true;
      },

      renamePath,
      prepareMove: async (paths) => {
        const s = get();
        const active = s.activePath;
        if (!active || !s.dirty) return true;
        if (!paths.some((p) => active === p || active.startsWith(`${p}/`))) return true;
        if (await get().flush()) return true;
        notifyKept();
        return false;
      },

      flush: async () => {
        journalDraft();
        for (let i = 0; i < 3 && get().dirty; i++) {
          await get().save();
          if (get().saveBlocked) break;
        }
        return !get().dirty;
      },

      // Edits only count while the editor shows the active note's own text.
      setContent: (c) =>
        set((s) =>
          s.activePath !== null && s.contentPath === s.activePath && !s.noteLoading ? { content: c, dirty: true } : {},
        ),

      save: () => {
        const run = saveChain.then(saveNow);
        saveChain = run.catch(() => {});
        return run;
      },

      createNote: async (path, body) => {
        try { await api.create(path, body ?? ''); }
        catch (e) {
          // A resolved wikilink can appear on another device while it is being opened.
          if (!(e instanceof ApiError && e.status === 409)) throw e;
        }
        await get().loadTree();
        await get().openFile(path);
      },

      newNote: (dir) => newUntitled(dir, 'md', ''),
      newCanvas: (dir) => newUntitled(dir, 'canvas', '{\n\t"nodes":[],\n\t"edges":[]\n}'),

      renamingPath: null,
      setRenamingPath: (path) => set({ renamingPath: path }),

      newFolder: async (dir) => {
        // Create an "Untitled" folder (unique name) and drop straight into inline
        // rename — same as Obsidian, no prompt.
        const base = (dir ?? '').replace(/\/+$/, '');
        let path: string;
        try {
          path = await createNumbered(`${base ? base + '/' : ''}Untitled`, get().tree, (p) => api.createFolder(p));
        } catch (e) { get().notify(e instanceof Error ? e.message : t('Could not create folder')); return; }
        await get().loadTree();
        // Make sure the new row is rendered (expand ancestors + open the Files panel)…
        if (base) {
          const segs = base.split('/');
          const ancestors: string[] = [];
          let acc = '';
          for (const s of segs) { acc = acc ? `${acc}/${s}` : s; ancestors.push(acc); }
          set((st) => ({ expanded: Array.from(new Set([...st.expanded, ...ancestors])) }));
        }
        set({ leftPanel: 'files', leftOpen: true, renamingPath: path });
      },

      openDailyNote: async () => {
        const d = new Date();
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate(),
        ).padStart(2, '0')}`;
        const path = `Daily/${iso}.md`;
        try {
          try {
            await get().openFile(path); // exact GET; includes the dirty-note navigation guard
            return;
          } catch (e) {
            if (!(e instanceof ApiError && e.status === 404)) throw e;
          }
          try { await api.create(path, `# ${iso}\n\n`); }
          catch (e) {
            if (!(e instanceof ApiError && e.status === 409)) throw e;
            // Another device just created today's note. Open its text; never PUT a template.
          }
          await get().loadTree();
          await get().openFile(path);
        } catch (e) { get().notify(e instanceof Error ? e.message : t('Could not load the note')); }
      },

      hydrate: async () => {
        // Active tab + split pane content aren't persisted (only the paths) —
        // re-read them from the vault after a reload. Drop tabs whose file is gone.
        // Only when the editor does not already hold the active note's own text.
        const { activePath, splitPath, contentPath } = get();
        if (!activePath && contentPath !== null) set(EMPTY_VIEW);
        if (activePath && contentPath !== activePath) {
          const seq = ++navSeq;
          let loaded: LoadedView | null = null;
          try {
            loaded = await readView(activePath);
          } catch {
            loaded = null;
          }
          if (seq === navSeq && get().activePath === activePath) {
            if (loaded) set(viewOf(activePath, loaded));
            else {
              // The restored note cannot be read: drop its tab, show the last remaining one.
              set((s) => ({ tabs: s.tabs.filter((t) => t.path !== activePath) }));
              await showLastTab(seq);
            }
          }
        }
        if (splitPath && TEXT_RE.test(splitPath)) {
          const seq = ++splitSeq;
          try {
            const r = await api.read(splitPath);
            if (seq === splitSeq && get().splitPath === splitPath) set({ splitContent: typeof r === 'string' ? r : r.content });
          } catch {
            if (seq === splitSeq && get().splitPath === splitPath) get().closeSplit();
          }
        }
      },

      loadUiState: async (landingPath) => {
        suppressSave = true;
        try {
          const s = await api.getUiState();
          // Apply the landing selection atomically so URL sync never visits the
          // restored note before the homepage. Keep all saved tabs available.
          const tabs: Tab[] = Array.isArray(s.tabs) ? [...s.tabs] : [];
          if (landingPath && !tabs.some((t) => t.path === landingPath)) {
            tabs.push({ path: landingPath, title: landingPath === GRAPH_PATH ? 'Graph view' : landingPath.split('/').pop()! });
          }
          applyPersisted({ ...s, tabs, ...(landingPath ? { activePath: landingPath } : {}) }, set);
          // The editor stays read-only until hydrate() below loads the active note's text.
          set({ content: '', contentVersion: null, contentPath: null, noteLoading: false, dirty: false, saveBlocked: null, draftOffer: null });
          lastSaved = JSON.stringify(pickPersisted(get()));
        } catch {
          /* first run / not authed */
          if (landingPath) await get().openFile(landingPath);
        } finally {
          suppressSave = false;
        }
        canSave = true;
        await get().hydrate();
        if (landingPath && get().activePath === landingPath) set((s) => pushHistory(s, landingPath));
      },

      applyRemoteState: async (state, originId) => {
        if (originId === CLIENT_ID) return; // ignore echo of our own change
        const prevActive = get().activePath;
        const prevSplit = get().splitPath;
        if (get().dirty && !(await get().flush())) return; // don't lose local edits when switching
        suppressSave = true;
        applyPersisted(state, set);
        lastSaved = JSON.stringify(pickPersisted(get()));
        suppressSave = false;
        if (get().activePath !== prevActive || get().splitPath !== prevSplit) {
          await get().hydrate();
        }
      },
    }),
);

// Journal unsaved note text locally (debounced); installDraftGuards() writes at once on page hide.
useStore.subscribe((state, prev) => {
  if (!state.dirty || state.content === prev.content) return;
  if (draftTimer !== undefined) window.clearTimeout(draftTimer);
  draftTimer = window.setTimeout(journalDraft, DRAFT_DEBOUNCE_MS);
});

// Save durable workspace state to the server (debounced) whenever it changes.
useStore.subscribe((state, prev) => {
  if (!canSave || suppressSave) return;
  if (JSON.stringify(pickPersisted(state)) !== JSON.stringify(pickPersisted(prev))) {
    scheduleSave();
  }
});
