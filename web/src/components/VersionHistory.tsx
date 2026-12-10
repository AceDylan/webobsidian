import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import { api, ApiError, type GitCommit } from '../lib/api';
import Icon from './Icon';
import { HistorySelection, restoredEditorPatch, sameCleanEditor, type Preview } from '../lib/historyRestore';
import { t } from '../lib/i18n';

/** Git-backed version history for a single note (PRD FR-4 / FR-7). Lists the
 *  commits that touched the file and lets you preview/restore an older version. */
export default function VersionHistory() {
  const path = useStore((s) => s.versionHistoryPath);
  return path ? <HistoryDialog key={path} path={path} /> : null;
}

function HistoryDialog({ path }: { path: string }) {
  const close = useStore((s) => s.setVersionHistory);
  const notify = useStore((s) => s.notify);
  const [commits, setCommits] = useState<GitCommit[]>([]);
  const [preview, setPreview] = useState<Preview>(null);
  const [session] = useState(() => {
    const s = useStore.getState();
    return new HistorySelection(path, s.activePath === path && s.contentPath === path ? s.contentVersion : null, setPreview);
  });
  const eligible = useStore((s) => sameCleanEditor(s, path, session.baseVersion));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);

  useEffect(() => {
    let live = true;
    api.gitLog(path).then((r) => {
      if (!live) return;
      setCommits(r.commits);
      if (r.commits.length) void session.select(r.commits[0].hash);
    }).catch((e) => {
      if (live) setError(e.message || t('Failed to load history'));
    }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; session.invalidate(); };
  }, [path, session]);

  const restore = async () => {
    if (conflict) return;
    try {
      const result = await session.restore(preview, () => {
        const s = useStore.getState();
        return s.versionHistoryPath === path && sameCleanEditor(s, path, session.baseVersion);
      }, () => confirm(t('Restore this version? The current content will be overwritten.')));
      if (!result) return;
      // Apply the acknowledged bytes only to the same unchanged editor. Never
      // invoke reloadActive(): it deliberately discards drafts and may now target another note.
      useStore.setState(s => restoredEditorPatch(s, session.baseVersion, result.saved));
      notify(t('Restored earlier version'));
      if (result.dialogStillOpen && useStore.getState().versionHistoryPath === path) close(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setConflict(true);
      else notify(e instanceof Error ? e.message : t('Restore failed'));
    }
  };

  const fmtDate = (iso: string) => {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? iso : d.toLocaleString();
  };

  return (
    <div className="modal-bg" onClick={() => close(null)}>
      <div className="modal version-history" onClick={(e) => e.stopPropagation()}>
        <div className="vh-head">
          <Icon name="clock" size={16} />
          <div className="vh-title">{t('Version history')}</div>
          <div className="vh-path">{path}</div>
          <button className="tool-btn" title={t('Close')} aria-label={t('Close')} onClick={() => close(null)}>
            <Icon name="x" size={16} />
          </button>
        </div>
        <div className="vh-body">
          <div className="vh-list">
            {loading && <div className="vh-empty">{t('Loading…')}</div>}
            {error && <div className="vh-empty">{error}</div>}
            {!loading && !error && commits.length === 0 && (
              <div className="vh-empty">{t('No history. Enable Git Sync to track versions.')}</div>
            )}
            {commits.map((c, i) => (
              <div
                key={c.hash}
                className={`vh-item ${preview?.hash === c.hash ? 'active' : ''}`}
                onClick={() => { void session.select(c.hash); }}
              >
                <div className="vh-item-msg">
                  {i === 0 ? t('Latest') : c.message || t('(no message)')}
                </div>
                <div className="vh-item-meta">
                  {fmtDate(c.date)} · {c.author}
                </div>
              </div>
            ))}
          </div>
          <div className="vh-preview">
            {preview?.kind === 'loading' && <div className="vh-empty">{t('Loading…')}</div>}
            {preview?.kind === 'error' && <div className="vh-empty">{t('(could not load this version)')}</div>}
            {(preview?.kind === 'ready' || preview?.kind === 'restoring') && <pre>{preview.content}</pre>}
          </div>
        </div>
        {(conflict || (!eligible && preview?.kind === 'ready')) && (
          <div role="status" className="vh-empty">{conflict
            ? t('The note changed elsewhere. Reopen the note to review its latest content before restoring.')
            : t('Restore paused. Review your current note and any draft, then reopen its history.')}</div>
        )}
        <div className="vh-foot">
          <button className="btn secondary" onClick={() => close(null)}>
            {t('Close')}
          </button>
          <button className="btn" onClick={restore} disabled={preview?.kind !== 'ready' || !eligible || conflict}>
            {t('Restore this version')}
          </button>
        </div>
      </div>
    </div>
  );
}
