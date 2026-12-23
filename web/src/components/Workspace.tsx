import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore, GRAPH_PATH, type ContextMenuItem } from '../lib/store';
import { api } from '../lib/api';
import { captureUploadOrigin, insertPendingAttachment, uploadNoteImages, type PendingAttachment } from '../lib/noteAttachments';
import { rovingIndex } from '../lib/rovingFocus';
import Editor from './Editor';
import Preview from './Preview';
import GraphTab from './GraphTab';
import ChromeLabel from './ChromeLabel';
import CanvasView from './CanvasView';
import FolderView from './FolderView';
import { isFolderPath } from '../lib/tree';
import Icon from './Icon';
import StatusBar from './StatusBar';
import FormatToolbar from './FormatToolbar';
import { useIsCompact, useIsMobile } from '../lib/useIsMobile';
import { editorFind, getActiveEditor } from '../lib/activeEditor';
import { triggerAddProperty } from '../lib/livePreview';
import { pathToUrl } from '../lib/urlsync';
import { VIDEO_EXT_RE, AUDIO_EXT_RE } from '../lib/media';
import { EmptyWorkspace } from './EmptyWorkspace';
import NoteNotice from './NoteNotice';
import { t } from '../lib/i18n';

function EditorPane() {
  const activePath = useStore((s) => s.activePath);
  const viewMode = useStore((s) => s.viewMode);
  const isMd = activePath ? /\.(md|markdown)$/i.test(activePath) : false;
  const isImage = activePath ? /\.(png|jpe?g|gif|svg|webp)$/i.test(activePath) : false;
  const isCanvas = activePath ? /\.canvas$/i.test(activePath) : false;
  const isVideo = activePath ? VIDEO_EXT_RE.test(activePath) : false;
  const isAudio = activePath ? AUDIO_EXT_RE.test(activePath) : false;

  if (activePath && isCanvas) {
    return <CanvasView />;
  }
  if (activePath && isImage) {
    return (
      <div className="markdown-preview">
        <div className="preview-inner">
          <img src={api.rawUrl(activePath)} alt={activePath} />
        </div>
      </div>
    );
  }
  if (activePath && (isVideo || isAudio)) {
    return (
      <div className="markdown-preview">
        <div className="preview-inner">
          {isVideo ? (
            <video className="media-embed media-fileview" src={api.rawUrl(activePath)} controls preload="metadata" />
          ) : (
            <audio className="media-embed media-fileview" src={api.rawUrl(activePath)} controls preload="metadata" />
          )}
        </div>
      </div>
    );
  }
  // Reading mode = the same Live Preview editor in read-only (identical render).
  void isMd;
  void viewMode;
  return <Editor />;
}

export default function Workspace() {
  const tabs = useStore((s) => s.tabs);
  const activePath = useStore((s) => s.activePath);
  const openFile = useStore((s) => s.openFile);
  const closeTab = useStore((s) => s.closeTab);
  const dirty = useStore((s) => s.dirty);
  const viewMode = useStore((s) => s.viewMode);
  const setViewMode = useStore((s) => s.setViewMode);
  const bookmarks = useStore((s) => s.bookmarks);
  const toggleBookmark = useStore((s) => s.toggleBookmark);
  const openToSide = useStore((s) => s.openToSide);
  const splitPath = useStore((s) => s.splitPath);
  const splitContent = useStore((s) => s.splitContent);
  const closeSplit = useStore((s) => s.closeSplit);
  const [pending, setPending] = useState<PendingAttachment[]>([]);
  const [activePane, setActivePane] = useState<'main' | 'split'>('main');
  const [tabFocusPath, setTabFocusPath] = useState<string | null>(null);
  const editablePath = useStore(s => !s.noteLoading && s.activePath === s.contentPath && s.viewMode !== 'reading'
    && !s.draftOffer && !s.saveBlocked ? s.activePath : null);
  const notify = useStore((s) => s.notify);
  const toggleLeft = useStore((s) => s.toggleLeft);
  const toggleRight = useStore((s) => s.toggleRight);
  const setMobileDrawer = useStore((s) => s.setMobileDrawer);
  const isMobile = useIsMobile();
  const compact = useIsCompact();
  // Sidebars are overlay drawers on phones and in the 769–899px band (FR-17.4).
  const drawers = isMobile || compact;
  const mobileDrawer = useStore((s) => s.mobileDrawer);
  const toggleDrawer = (side: 'left' | 'right') => setMobileDrawer(mobileDrawer === side ? null : side);
  const newNote = useStore((s) => s.newNote);
  const goBack = useStore((s) => s.goBack);
  const goForward = useStore((s) => s.goForward);
  const openContextMenu = useStore((s) => s.openContextMenu);
  const setMovePath = useStore((s) => s.setMovePath);
  const setRightPanel = useStore((s) => s.setRightPanel);
  const setShareDialog = useStore((s) => s.setShareDialog);
  const setVersionHistory = useStore((s) => s.setVersionHistory);
  const revealInTree = useStore((s) => s.revealInTree);
  const loadTree = useStore((s) => s.loadTree);
  const splitDirection = useStore((s) => s.splitDirection);
  const tree = useStore((s) => s.tree);
  const activeIsFolder = isFolderPath(tree, activePath);
  const histIndex = useStore((s) => s.histIndex);
  const historyLen = useStore((s) => s.history.length);
  const canGoBack = histIndex > 0;
  const canGoForward = histIndex < historyLen - 1;

  const isMd = activePath ? /\.(md|markdown)$/i.test(activePath) : false;
  const isShareable = activePath ? /\.(md|markdown|canvas)$/i.test(activePath) : false;
  const canSplit = activePath ? /\.(md|markdown|txt|json|csv|canvas|css|js|ya?ml)$/i.test(activePath) : false;

  // Obsidian's "Add file property": focus a new property-key field in the
  // Properties widget with the key suggester open (NOT a text prompt). The
  // widget only renders in Live Preview, so switch out of source/reading first.
  const addFileProperty = () => {
    if (useStore.getState().viewMode !== 'live') setViewMode('live');
    // Let the editor swap modes / mount the Properties widget, then start the add.
    window.setTimeout(() => {
      const v = getActiveEditor();
      if (v) triggerAddProperty(v);
      else notify(t('Open the note to add a property'));
    }, 80);
  };

  // Export the rendered note via the browser's print dialog (→ Save as PDF).
  // Switch to Reading view first so the full rendered document is laid out,
  // then restore the previous mode after the dialog closes.
  const exportToPdf = () => {
    const prev = useStore.getState().viewMode;
    setViewMode('reading');
    window.setTimeout(() => {
      window.print();
      setViewMode(prev);
    }, 200);
  };

  // Per-pane "More options" (⋯) menu, like Obsidian's pane menu.
  const openMoreMenu = (e: React.MouseEvent) => {
    if (!activePath) return;
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const path = activePath;
    const baseName = path.split('/').pop() ?? path;
    const closeOthers = () => tabs.filter((t) => t.path !== path).forEach((t) => closeTab(t.path));
    const tabItems: ContextMenuItem[] = [
      { label: t('Close tab'), icon: 'x', onClick: () => closeTab(path) },
      { label: t('Close other tabs'), onClick: closeOthers },
    ];
    let items: ContextMenuItem[];
    if (path === GRAPH_PATH) {
      items = [
        // GalaxyView listens for this event and copies its canvas as a PNG.
        { label: t('Copy screenshot'), icon: 'camera', onClick: () => window.dispatchEvent(new CustomEvent('wo-graph-screenshot')) },
        { label: '', separator: true },
        ...tabItems,
      ];
    } else {
      const sep: ContextMenuItem = { label: '', separator: true };
      const renameItem: ContextMenuItem = {
        label: t('Rename…'),
        icon: 'pencil',
        onClick: async () => {
          const to = prompt('Rename / move to (vault-relative path):', path);
          if (to && to !== path) {
            try {
              if (await useStore.getState().renamePath(path, to)) await loadTree();
            } catch (error) { notify(error instanceof Error ? error.message : t('Rename failed')); }
          }
        },
      };
      const moveItem: ContextMenuItem = {
        label: t('Move file to…'),
        icon: 'folder',
        onClick: () => setMovePath(path),
      };
      const copyItem: ContextMenuItem = {
        label: t('Make a copy'),
        icon: 'file-plus',
        onClick: async () => {
          try {
            await api.copy(path, path, true);
            await loadTree();
            notify(t('Made a copy'));
          } catch (error) { notify(error instanceof Error ? error.message : t('Copy failed')); }
        },
      };
      items = [
        ...(isMd ? [{ label: t('Backlinks in document'), icon: 'link', onClick: () => setRightPanel('backlinks') }, sep] : []),
        ...(canSplit
          ? [
              { label: t('Split right'), icon: 'columns', onClick: () => openToSide(path, 'right') },
              { label: t('Split down'), icon: 'rows', onClick: () => openToSide(path, 'down') },
            ]
          : []),
        { label: t('Open in new window'), icon: 'arrow-up-right', onClick: () => window.open(pathToUrl(path), '_blank', 'noopener') },
        sep,
        renameItem,
        moveItem,
        copyItem,
        { label: bookmarks.includes(path) ? t('Remove bookmark') : t('Bookmark'), icon: 'bookmark', onClick: () => toggleBookmark(path) },
        ...(isMd ? [{ label: t('Add file property'), icon: 'plus', onClick: addFileProperty }] : []),
        ...(isMd ? [{ label: t('Export to PDF…'), icon: 'file-pdf', onClick: exportToPdf }] : []),
        ...(canSplit
          ? [
              sep,
              {
                label: t('Find…'),
                icon: 'search',
                onClick: () => {
                  if (!editorFind()) notify(t('Open the note to search inside it'));
                },
              },
            ]
          : []),
        sep,
        {
          label: t('Copy URL path'),
          onClick: () => {
            navigator.clipboard?.writeText(`${location.origin}${pathToUrl(path)}`).catch(() => {});
            notify(t('URL copied'));
          },
        },
        { label: t('Open version history'), icon: 'clock', onClick: () => setVersionHistory(path) },
        ...(isMd
          ? [
              {
                label: t('Open linked view'),
                icon: 'arrow-up-right',
                submenu: [
                  { label: t('Backlinks'), icon: 'link', onClick: () => setRightPanel('backlinks') },
                  { label: t('Outgoing links'), icon: 'arrow-up-right', onClick: () => setRightPanel('outgoing') },
                  { label: t('Outline'), icon: 'list', onClick: () => setRightPanel('outline') },
                ],
              },
            ]
          : []),
        sep,
        {
          label: t('Reveal file in navigation'),
          icon: 'folder',
          onClick: () => {
            revealInTree(path);
            if (drawers) setMobileDrawer('left');
          },
        },
        ...(isShareable ? [{ label: t('Share…'), icon: 'globe', onClick: () => setShareDialog(path) }] : []),
        sep,
        ...tabItems,
        sep,
        {
          label: t('Delete'),
          danger: true,
          icon: 'trash',
          onClick: async () => {
            if (confirm(`Delete "${baseName}"?`)) {
              const r = await api.remove(path);
              void closeTab(path, { gone: true });
              await loadTree();
              notify(r.deleted ? t('Deleted permanently') : t('Moved to trash'));
            }
          },
        },
      ];
    }
    openContextMenu({ x: Math.round(rect.right) - 220, y: Math.round(rect.bottom) + 6, items });
  };

  // Capture on the editable main pane, before CodeMirror can also interpret
  // the image as dropped text. Never intercept the canvas or the read-only split.
  const handleImages = (e: React.SyntheticEvent, files: FileList) => {
    if (!activePath || !isMd || activeIsFolder) return;
    const images = Array.from(files).filter(f => f.type.startsWith('image/'));
    if (!images.length) return;
    e.preventDefault();
    e.stopPropagation();
    const origin = captureUploadOrigin();
    if (!origin || origin.note !== activePath) { notify(t('Open an editable note to insert an image.')); return; }
    void uploadNoteImages(origin, images, (item, inserted) => {
      if (inserted) notify(t('Inserted {path}', { path: item.path }));
      else setPending(prev => [...prev, item]);
    }, err => notify(err instanceof Error ? err.message : t('Upload failed')));
  };

  const item = pending[0];
  const dismiss = () => setPending(prev => prev.filter(p => p !== item));

  useEffect(() => {
    if (!splitPath) setActivePane('main');
  }, [splitPath]);

  useEffect(() => {
    setTabFocusPath(activePath);
  }, [activePath]);

  const isSplit = Boolean(splitPath && activePath !== GRAPH_PATH);
  const tabStopPath =
    (tabFocusPath && tabs.some((tb) => tb.path === tabFocusPath) ? tabFocusPath : null) ??
    (activePath && tabs.some((tb) => tb.path === activePath) ? activePath : null) ??
    tabs[0]?.path ??
    null;

  const tabsRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = tabsRef.current, indicator = indicatorRef.current;
    if (!el || !indicator) return;
    const place = () => {
      const active = el.querySelector<HTMLElement>('.tab.active');
      indicator.hidden = !active;
      if (active) { indicator.style.width = active.offsetWidth + 'px'; indicator.style.transform = `translateX(${active.offsetLeft}px)`; }
    };
    place();
    const ro = new ResizeObserver(place); ro.observe(el);
    return () => ro.disconnect();
  }, [activePath, tabs.length]);

  const leftToggleLabel = isMobile ? t('Open menu') : t('Toggle left sidebar (⌘\\)');
  const newNoteLabel = t('New note (⌘N)');
  const rightToggleLabel = t('Toggle right sidebar');

  return (
    <div className="workspace">
      <div className="tab-bar">
        <button
          type="button"
          className="tab-new tab-ctl"
          aria-label={leftToggleLabel}
          aria-expanded={drawers ? mobileDrawer === 'left' : undefined}
          title={leftToggleLabel}
          onClick={() => (drawers ? toggleDrawer('left') : toggleLeft())}
        >
          <Icon name={isMobile ? 'menu' : 'panel-left'} size={isMobile ? 20 : 16} />
        </button>
        <div className="tab-scroll" ref={tabsRef} role="tablist" aria-label={t('Open tabs')}>
          <span className="halo-tab-indicator" ref={indicatorRef} aria-hidden="true" />
          {tabs.map((tab, idx) => (
            <div
              key={tab.path}
              role="tab"
              aria-selected={activePath === tab.path}
              tabIndex={tab.path === tabStopPath ? 0 : -1}
              className={`tab ${activePath === tab.path ? 'active' : ''}`}
              onClick={() => openFile(tab.path)}
              onFocus={() => setTabFocusPath(tab.path)}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return;
                const next = rovingIndex(tabs.length, idx, e.key, 'x');
                if (next !== null) {
                  e.preventDefault();
                  e.stopPropagation();
                  setTabFocusPath(tabs[next].path);
                  tabsRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
                  return;
                }
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  openFile(tab.path);
                }
              }}
              onAuxClick={(e) => e.button === 1 && closeTab(tab.path)}
              title={tab.path}
            >
              {tab.path === GRAPH_PATH && (
                <Icon name="graph" size={13} style={{ marginRight: 4, flexShrink: 0 }} />
              )}
              <span className="title">{tab.path === GRAPH_PATH ? <>{t('Graph view')}<ChromeLabel english="Galaxy" chinese="星图" /></> : tab.title.replace(/\.(md|markdown)$/, '')}</span>
              {dirty && activePath === tab.path ? (
                <span className="dot">●</span>
              ) : (
                <span
                  className="close"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.path);
                  }}
                >
                  <Icon name="x" size={14} />
                </span>
              )}
            </div>
          ))}
        </div>
        <button
          type="button"
          className="tab-new tab-ctl"
          aria-label={newNoteLabel}
          title={newNoteLabel}
          onClick={() => newNote()}
        >
          <Icon name="plus" size={16} />
        </button>
        <span className="grow" style={{ flex: 1 }} />
        <button
          type="button"
          className="tab-new tab-ctl"
          aria-label={rightToggleLabel}
          aria-expanded={drawers ? mobileDrawer === 'right' : undefined}
          title={rightToggleLabel}
          onClick={() => (drawers ? toggleDrawer('right') : toggleRight())}
        >
          <Icon name="panel-right" size={isMobile ? 20 : 16} />
        </button>
      </div>

      {activePath && (
        <div className="view-header">
          <button className="tool-btn" title={t('Back')} disabled={!canGoBack} onClick={goBack}>
            <Icon name="arrow-left" size={18} />
          </button>
          <button className="tool-btn" title={t('Forward')} disabled={!canGoForward} onClick={goForward}>
            <Icon name="arrow-right" size={18} />
          </button>
          <span className="grow" />
          <span className="crumbs" title={activePath === GRAPH_PATH ? t('Graph view') : activePath}>
            {activePath === GRAPH_PATH
              ? <>{t('Graph view')}<ChromeLabel english="Galaxy" chinese="星图" /></>
              : activePath.split('/').map((seg, i) => (
                  <span key={i}>
                    {i > 0 && <span className="sep">/</span>}
                    {seg.replace(/\.(md|markdown)$/, '')}
                  </span>
                ))}
          </span>
          <span className="grow" />
          {isMd && (
            <>
              <button className={`tool-btn ${bookmarks.includes(activePath) ? 'active' : ''}`} title={t('Bookmark')} onClick={() => toggleBookmark(activePath)}>
                <Icon name="bookmark" size={16} />
              </button>
              {!isMobile && (
                <button className="tool-btn" title={t('Open to the right')} onClick={() => openToSide(activePath)}>
                  <Icon name="columns" size={16} />
                </button>
              )}
              <div className="seg">
                <button className={viewMode === 'source' ? 'active' : ''} onClick={() => setViewMode('source')} title={t('Source')}>
                  {t('Source')}
                </button>
                <button className={viewMode === 'live' ? 'active' : ''} onClick={() => setViewMode('live')} title={t('Live preview')}>
                  {t('Live')}
                </button>
                <button className={viewMode === 'reading' ? 'active' : ''} onClick={() => setViewMode('reading')} title={t('Reading')}>
                  {t('Reading')}
                </button>
              </div>
            </>
          )}
          {!activeIsFolder && (
            <button className="tool-btn" title={t('More options')} onClick={openMoreMenu}>
              <Icon name="more-horizontal" size={18} />
            </button>
          )}
        </div>
      )}

      {!isMobile && activePath && activePath !== GRAPH_PATH && isMd && viewMode !== 'reading' && (
        <FormatToolbar />
      )}

      {activePath && activePath !== GRAPH_PATH && !activeIsFolder && <NoteNotice />}

      {item && (
        <div className="note-notice" role="status">
          <Icon name="paperclip" size={15} />
          <span className="note-notice-text">
            {t('Uploaded {path}. To insert it, return to {note} in edit mode.', { path: item.path, note: item.note })}
            {pending.length > 1 && ` (${pending.length})`}
          </span>
          <span className="note-notice-actions">
            {activePath !== item.note ? (
              <button className="btn" onClick={() => void openFile(item.note, { exactNote: true }).catch(err =>
                notify(err instanceof Error ? err.message : t('Could not load the note')))}>
                {t('Open {note}', { note: item.note })}
              </button>
            ) : viewMode === 'reading' ? (
              <button className="btn" onClick={() => setViewMode('live')}>{t('Edit note')}</button>
            ) : (
              <button className="btn" disabled={editablePath !== item.note} onClick={() => {
                if (insertPendingAttachment(item)) dismiss();
              }}>{t('Insert in {note}', { note: item.note })}</button>
            )}
            <button className="btn secondary" onClick={async () => {
              try { await navigator.clipboard.writeText(`![[${item.path}]]`); notify(t('Copied')); }
              catch { notify(`![[${item.path}]]`, 0); }
            }}>{t('Copy embed')}</button>
            <button className="btn secondary" onClick={dismiss}>{t('Dismiss')}</button>
          </span>
        </div>
      )}

      <div className={`editor-area ${splitDirection === 'down' ? 'split-down' : ''}`}>
        {!activePath && <EmptyWorkspace isMobile={isMobile} drawers={drawers} />}
        {activePath === GRAPH_PATH && (
          <div className="pane main-pane">
            <GraphTab />
          </div>
        )}
        {activePath && activePath !== GRAPH_PATH && activeIsFolder && (
          <div
            className={`pane main-pane${isSplit && activePane === 'main' ? ' is-active' : ''}`}
            onPointerDownCapture={() => setActivePane('main')}
            onFocusCapture={() => setActivePane('main')}
          >
            <FolderView path={activePath} />
          </div>
        )}
        {activePath && activePath !== GRAPH_PATH && !activeIsFolder && (
          <div
            className={`pane main-pane${isSplit && activePane === 'main' ? ' is-active' : ''}`}
            onPointerDownCapture={() => setActivePane('main')}
            onFocusCapture={() => setActivePane('main')}
            onPasteCapture={e => handleImages(e, e.clipboardData.files)}
            onDropCapture={e => handleImages(e, e.dataTransfer.files)}
            onDragOver={e => { if (isMd && e.dataTransfer.types.includes('Files')) e.preventDefault(); }}>
            <EditorPane />
          </div>
        )}
        {splitPath && activePath !== GRAPH_PATH && (
          <div
            className={`pane split-pane${isSplit && activePane === 'split' ? ' is-active' : ''}`}
            onPointerDownCapture={() => setActivePane('split')}
            onFocusCapture={() => setActivePane('split')}
          >
            <div className="split-head">
              <span className="crumbs" title={splitPath}>{splitPath}</span>
              <span className="grow" />
              <button className="tool-btn" onClick={closeSplit} title={t('Close split')}>
                <Icon name="x" size={16} />
              </button>
            </div>
            <Preview source={splitContent} sourcePath={splitPath} />
          </div>
        )}
      </div>
      {isMobile && activePath && activePath !== GRAPH_PATH && isMd && viewMode !== 'reading' && (
        <FormatToolbar mobile />
      )}
      <StatusBar />
    </div>
  );
}
