import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { api } from '../lib/api';
import { isFramed, isHubSession } from '../lib/hub';
import Icon from './Icon';
import { t, tSlots } from '../lib/i18n';

type Section = 'vault' | 'git' | 'api' | 'sharing' | 'plugins' | 'appearance' | 'account' | 'about';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function Settings() {
  const open = useStore((s) => s.settingsOpen);
  const setOpen = useStore((s) => s.setSettings);
  const [section, setSection] = useState<Section>('vault');
  const [settings, setSettings] = useState<any>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const reqIdRef = useRef(0);

  // Initial load when opening Settings (or retrying after an initial load failure).
  const loadSettings = useCallback(() => {
    const id = ++reqIdRef.current;
    setLoadState('loading');
    setLoadError('');
    setRefreshError(null);
    return api
      .getSettings()
      .then((s) => {
        if (id !== reqIdRef.current) return;
        setSettings(s);
        setLoadState('ready');
      })
      .catch((e) => {
        if (id !== reqIdRef.current) return;
        setLoadError(e instanceof Error ? e.message : '');
        setLoadState('error');
      });
  }, []);

  // Post-save refresh keeps the active tab mounted so success notices and git logs are never lost.
  // `saved` is the PUT response: applied first, so a failed refresh can't bring the old values back.
  const refreshSettings = useCallback((saved?: any) => {
    const id = ++reqIdRef.current;
    if (saved) setSettings(saved);
    setRefreshing(true);
    return api
      .getSettings()
      .then((s) => {
        if (id !== reqIdRef.current) return;
        setSettings(s);
        setLoadState('ready');
        setRefreshError(null);
      })
      .catch((e) => {
        if (id !== reqIdRef.current) return;
        setRefreshError(e instanceof Error ? e.message : '');
      })
      .finally(() => {
        if (id === reqIdRef.current) setRefreshing(false);
      });
  }, []);

  useEffect(() => {
    if (!open) {
      reqIdRef.current++;
      setSettings(null);
      setLoadState('loading');
      setLoadError('');
      setRefreshError(null);
      setRefreshing(false);
      return;
    }
    void loadSettings();
  }, [open, loadSettings]);

  // Move focus into the dialog when opened and return it to the trigger when closed.
  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => {
      const prev = prevFocusRef.current;
      prevFocusRef.current = null;
      if (prev && prev.isConnected) prev.focus();
    };
  }, [open]);

  // Capture-phase Escape & modal focus trap: yield to IME composition and stacked CommandPalette,
  // stop Escape propagation so a single Escape never closes a mobile drawer underneath,
  // and wrap Tab / Shift+Tab between the dialog's first and last focusable controls.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (useStore.getState().paletteOpen) return;
      if (e.key === 'Escape') {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        return;
      }
      if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      // Don't hijack focus if another modal overlay is stacked on top of Settings.
      if (active && !dialog.contains(active) && active.closest('.modal-bg')) return;
      const focusables = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
        (el) => el.offsetParent !== null || el.getClientRects().length > 0,
      );
      if (focusables.length === 0) {
        e.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (!active || active === dialog || active === first || !dialog.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (!active || active === dialog || active === last || !dialog.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, setOpen]);

  if (!open) return null;

  const needsSettings = section === 'vault' || section === 'git' || section === 'appearance' || section === 'account';
  const showInitialError = needsSettings && !settings && loadState === 'error';
  const showInitialLoading = needsSettings && !settings && loadState === 'loading';

  return (
    <div className="modal-bg" onClick={() => setOpen(false)}>
      <div
        ref={dialogRef}
        className="modal settings-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('Settings')}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-layout">
          <div className="settings-nav">
            {(['vault', 'git', 'api', 'sharing', 'plugins', 'appearance', 'account', 'about'] as Section[]).map((s) => (
              <button type="button" key={s} className={section === s ? 'active' : ''} onClick={() => setSection(s)}>
                {t(labels[s])}
              </button>
            ))}
          </div>
          <div className="settings-main">
            <div className="settings-bar">
              <button
                type="button"
                className="tool-btn settings-close"
                title={t('Close')}
                aria-label={t('Close')}
                onClick={() => setOpen(false)}
              >
                <Icon name="x" size={18} />
              </button>
            </div>
            <div className="settings-content">
              {showInitialError ? (
                <div className="status-msg is-error" role="alert">
                  <Icon name="alert-circle" size={16} />
                  <span style={{ flex: 1 }}>
                    {loadError ? t('Failed to load settings: {message}', { message: loadError }) : t('Failed to load settings.')}
                  </span>
                  <button type="button" className="btn secondary" onClick={() => void loadSettings()}>{t('Retry')}</button>
                </div>
              ) : showInitialLoading ? (
                <div style={{ color: 'var(--text-faint)' }}>{t('Loading…')}</div>
              ) : (
                <>
                  {needsSettings && refreshError !== null && (
                    <div className="status-msg is-error" role="alert">
                      <Icon name="alert-circle" size={16} />
                      <span style={{ flex: 1 }}>
                        {refreshError
                          ? t('Failed to refresh settings: {message}', { message: refreshError })
                          : t('Failed to refresh settings.')}
                      </span>
                      <button
                        type="button"
                        className="btn secondary"
                        disabled={refreshing}
                        onClick={() => void refreshSettings()}
                      >
                        {t('Retry')}
                      </button>
                    </div>
                  )}
                  {settings && section === 'vault' && <VaultSettings s={settings} reload={refreshSettings} />}
                  {settings && section === 'git' && <GitSettings s={settings} reload={refreshSettings} />}
                  {section === 'api' && <ApiKeys />}
                  {section === 'sharing' && <Shares />}
                  {section === 'plugins' && <Plugins />}
                  {settings && section === 'appearance' && <Appearance s={settings} />}
                  {settings && section === 'account' && <AccountSettings s={settings} reload={refreshSettings} />}
                  {section === 'about' && <About />}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const labels: Record<Section, string> = {
  vault: 'Vault & Files',
  git: 'GitHub Sync',
  api: 'API Keys',
  sharing: 'Sharing',
  plugins: 'Community Plugins',
  appearance: 'Appearance',
  account: 'Account',
  about: 'About',
};

function Row({ name, desc, children }: { name: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className="setting-row">
      <div className="info">
        <div className="name">{name}</div>
        {desc && <div className="desc">{desc}</div>}
      </div>
      <div className="control">{children}</div>
    </div>
  );
}

function VaultSettings({ s, reload }: { s: any; reload: (saved?: any) => void }) {
  const [path, setPath] = useState(s.vault.path);
  const [deleteMode, setDeleteMode] = useState(s.vault.deleteMode ?? 'trash');
  const [browser, setBrowser] = useState<any>(null);
  const save = async () => {
    await reload(await api.putSettings({ vault: { path } }));
    alert(t('Vault path saved. Reindex from the command palette if needed.'));
  };
  const saveDeleteMode = async (mode: string) => {
    setDeleteMode(mode);
    await reload(await api.putSettings({ vault: { deleteMode: mode } }));
  };
  const browse = async (dir?: string) => setBrowser(await api.browse(dir).catch((e) => ({ error: e.message })));
  return (
    <div>
      <h2>{t('Vault & Files')}</h2>
      <Row name={t('Vault path')} desc={t('Absolute path on the server to your notes folder')}>
        <input className="text-input" style={{ width: 260 }} value={path} onChange={(e) => setPath(e.target.value)} />
      </Row>
      <div style={{ display: 'flex', gap: 8, margin: '8px 0' }}>
        <button className="btn secondary" onClick={() => browse()}>{t('Browse…')}</button>
        <button className="btn" onClick={save}>{t('Save vault path')}</button>
      </div>
      {browser && !browser.error && (
        <div style={{ border: '1px solid var(--bg-modifier-border)', borderRadius: 6, padding: 8, marginTop: 8 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>{browser.dir}</div>
          <div className="result" onClick={() => browse(browser.parent)} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Icon name="folder" size={15} /> ..
          </div>
          {browser.folders.map((f: any) => (
            <div className="result" key={f.path} onClick={() => browse(f.path)} onDoubleClick={() => setPath(f.path)} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Icon name="folder" size={15} /> {f.name}
              <button className="btn secondary" style={{ float: 'right', padding: '2px 8px' }} onClick={(e) => { e.stopPropagation(); setPath(f.path); }}>
                {t('Select')}
              </button>
            </div>
          ))}
        </div>
      )}
      {browser?.error && (
        <div className="status-msg is-error" role="alert">
          <Icon name="alert-circle" size={15} />
          <span>{browser.error}</span>
        </div>
      )}
      <Row
        name={t('When deleting a file')}
        desc={t('Move to .trash keeps a recoverable copy (Open trash to restore). Permanently delete removes it immediately.')}
      >
        <select
          className="text-input"
          style={{ width: 220 }}
          value={deleteMode}
          onChange={(e) => saveDeleteMode(e.target.value)}
        >
          <option value="trash">{t('Move to .trash (recoverable)')}</option>
          <option value="permanent">{t('Permanently delete')}</option>
        </select>
      </Row>
    </div>
  );
}

function GitSettings({ s, reload }: { s: any; reload: (saved?: any) => void }) {
  const [g, setG] = useState({ ...s.git });
  const [log, setLog] = useState<string[]>([]);
  const logRef = useRef<HTMLTextAreaElement>(null);
  const [repoStatus, setRepoStatus] = useState<{ isRepo: boolean; checkedOutBranch: string | null } | null>(null);
  const refreshBranch = () => api.gitStatus().then(setRepoStatus).catch(() => setRepoStatus(null));
  useEffect(() => { void refreshBranch(); }, []);
  const set = (k: string, v: any) => setG((p: any) => ({ ...p, [k]: v }));
  // Append timestamped lines to the running log instead of replacing it, so the
  // textarea keeps a history of every git action across clicks.
  const append = (lines: string[]) => {
    const ts = new Date().toLocaleTimeString();
    setLog((prev) => [...prev, ...lines.map((l, i) => (i === 0 ? `[${ts}] ${l}` : `         ${l}`))]);
  };
  // Auto-scroll to the newest line whenever the log grows.
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [log]);
  const save = async () => { await reload(await api.putSettings({ git: g })); append([t('Saved git settings')]); };
  const run = async (fn: () => Promise<any>, label: string) => {
    append([`${label}…`]);
    try {
      const r = await fn();
      // sync returns { ok, log: string[] }; others return { message }. Split any
      // embedded newlines so multi-line git output renders one line per row.
      const lines: string[] = Array.isArray(r?.log)
        ? [t(r.ok ? '{action} ok' : '{action} NOT ok', { action: label }), ...r.log]
        : [String(r?.message ?? JSON.stringify(r))];
      append(lines.flatMap((l) => String(l).split('\n')));
    } catch (e: any) { append([t('Error: {message}', { message: e.message })]); }
    finally { void refreshBranch(); }
  };
  return (
    <div>
      <h2>{t('GitHub Sync')}</h2>
      <Row name={t('Enable git sync')}><input type="checkbox" checked={g.enabled} onChange={(e) => set('enabled', e.target.checked)} /></Row>
      <Row name={t('Remote URL')} desc="https://github.com/owner/repo.git">
        <input className="text-input" style={{ width: 260 }} value={g.remote} onChange={(e) => set('remote', e.target.value)} />
      </Row>
      <Row name={t('Branch')} desc={repoStatus?.isRepo
        ? t('Checked out: {branch}. Saving this setting does not switch branches.', { branch: repoStatus.checkedOutBranch ?? t('detached HEAD') })
        : t('Sync uses this branch; it does not switch an existing working tree.')}><input className="text-input" style={{ width: 120 }} value={g.branch} onChange={(e) => set('branch', e.target.value)} /></Row>
      <Row name={t('Access token (PAT)')} desc={t('Stored server-side; leave masked to keep current')}>
        <input className="text-input" type="password" style={{ width: 260 }} value={g.token} onChange={(e) => set('token', e.target.value)} />
      </Row>
      <Row name={t('Author name')}><input className="text-input" value={g.authorName} onChange={(e) => set('authorName', e.target.value)} /></Row>
      <Row name={t('Author email')}><input className="text-input" value={g.authorEmail} onChange={(e) => set('authorEmail', e.target.value)} /></Row>
      <Row name={t('Auto-sync')} desc={t('Periodic pull+commit+push on the interval below')}><input type="checkbox" checked={g.autoSync} onChange={(e) => set('autoSync', e.target.checked)} /></Row>
      <Row name={t('Auto-commit on save')} desc={t('Commit (+push) ~5s after each edit')}><input type="checkbox" checked={g.autoCommitOnSave} onChange={(e) => set('autoCommitOnSave', e.target.checked)} /></Row>
      <Row name={t('Interval (sec)')}><input className="text-input" type="number" style={{ width: 90 }} value={g.intervalSec} onChange={(e) => set('intervalSec', Number(e.target.value))} /></Row>
      <Row name={t('Git LFS patterns')} desc={t('Space-separated globs tracked via LFS')}>
        <input className="text-input" style={{ width: 260 }} value={(g.lfsPatterns || []).join(' ')} onChange={(e) => set('lfsPatterns', e.target.value.split(/\s+/).filter(Boolean))} />
      </Row>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
        <button className="btn" onClick={save}>{t('Save')}</button>
        <button className="btn secondary" onClick={() => run(api.gitInit, t('Init'))}>{t('Init repo')}</button>
        <button className="btn secondary" onClick={() => run(api.gitClone, t('Clone'))}>{t('Clone')}</button>
        <button className="btn secondary" onClick={() => run(api.gitPull, t('Pull'))}>{t('Pull')}</button>
        <button className="btn secondary" onClick={() => run(() => api.gitCommit(), t('Commit'))}>{t('Commit')}</button>
        <button className="btn secondary" onClick={() => run(api.gitPush, t('Push'))}>{t('Push')}</button>
        <button className="btn" onClick={() => run(() => api.gitSync(), t('Sync'))}>{t('Sync now')}</button>
      </div>
      <div style={{ marginTop: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('Sync log')}</span>
          {log.length > 0 && (
            <button className="btn secondary" style={{ padding: '2px 8px' }} onClick={() => setLog([])}>{t('Clear')}</button>
          )}
        </div>
        <textarea
          ref={logRef}
          readOnly
          value={log.length ? log.join('\n') : t('No git activity yet. Click an action above (Sync now, Pull, Push…) to see logs here.')}
          style={{
            width: '100%', height: 200, boxSizing: 'border-box', resize: 'vertical',
            background: 'var(--bg-primary)', color: 'var(--text-normal)',
            border: '1px solid var(--bg-modifier-border)', borderRadius: 6, padding: 10,
            fontFamily: 'var(--font-monospace, monospace)', fontSize: 12, lineHeight: 1.5, whiteSpace: 'pre',
          }}
        />
      </div>
    </div>
  );
}

function ApiKeys() {
  const [keys, setKeys] = useState<any[]>([]);
  const [name, setName] = useState('my-agent');
  const [scopes, setScopes] = useState<string[]>(['read', 'search']);
  const [created, setCreated] = useState('');
  const load = () => api.listKeys().then((r) => setKeys(r.keys)).catch(() => {});
  useEffect(() => { load(); }, []);
  const toggle = (sc: string) => setScopes((p) => (p.includes(sc) ? p.filter((x) => x !== sc) : [...p, sc]));
  const create = async () => {
    const r = await api.createKey(name, scopes);
    setCreated(r.key);
    await load();
  };
  return (
    <div>
      <h2>{t('API Keys')}</h2>
      <p style={{ color: 'var(--text-muted)' }}>
        {tSlots('Keys let AI agents call {path}. The raw key is shown once.', { path: <code key="path">/api/v1</code> })}
      </p>
      <Row name={t('Name')}><input className="text-input" value={name} onChange={(e) => setName(e.target.value)} /></Row>
      <Row name={t('Scopes')}>
        <span>
          {['read', 'write', 'search'].map((sc) => (
            <label key={sc} style={{ marginRight: 10 }}>
              <input type="checkbox" checked={scopes.includes(sc)} onChange={() => toggle(sc)} /> {sc}
            </label>
          ))}
        </span>
      </Row>
      <button className="btn" onClick={create}>{t('Create key')}</button>
      {created && (
        <pre style={{ background: 'var(--bg-primary)', padding: 10, borderRadius: 6, marginTop: 10, wordBreak: 'break-all', whiteSpace: 'pre-wrap' }}>
          {created}
          {'\n'}{t('⚠ Copy now — it will not be shown again.')}
        </pre>
      )}
      <div style={{ marginTop: 16 }}>
        {keys.map((k) => (
          <div className="setting-row" key={k.id}>
            <div className="info">
              <div className="name">{k.name} <span style={{ color: 'var(--text-faint)' }}>{k.prefix}…</span></div>
              <div className="desc">{t('scopes: {scopes} · used: {used}', { scopes: k.scopes.join(', '), used: k.lastUsed ?? t('never') })}</div>
            </div>
            <button className="btn danger" onClick={async () => { await api.revokeKey(k.id); load(); }}>{t('Revoke')}</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Shares() {
  const notify = useStore((s) => s.notify);
  const openFile = useStore((s) => s.openFile);
  const setOpen = useStore((s) => s.setSettings);
  // Shared with the store so the file tree's globe badges refresh on changes.
  const shares = useStore((s) => s.shares);
  const load = useStore((s) => s.loadShares);
  const [query, setQuery] = useState('');
  useEffect(() => { load(); }, [load]);

  const url = (id: string) => `${location.origin}/share/${id}`;
  const copy = (id: string) => {
    navigator.clipboard?.writeText(url(id)).catch(() => {});
    notify(t('Public link copied'));
  };
  const toggle = async (s: any) => {
    await api.setShareEnabled(s.id, !s.enabled);
    load();
  };
  const remove = async (s: any) => {
    if (!confirm(t('Delete the public link for "{path}"? The URL stops working permanently.', { path: s.path }))) return;
    await api.deleteShare(s.id);
    load();
  };
  const setPassword = async (s: any) => {
    const pw = prompt(
      s.hasPassword
        ? t('New password for this link (leave empty to REMOVE the password):')
        : t('Password for this link:'),
    );
    if (pw === null) return;
    await api.setSharePassword(s.id, pw || null);
    notify(pw ? t('Password set') : t('Password removed'));
    load();
  };

  const q = query.trim().toLowerCase();
  const filtered = q ? shares.filter((s) => s.path.toLowerCase().includes(q)) : shares;

  return (
    <div>
      <h2>{t('Sharing')}</h2>
      <p style={{ color: 'var(--text-muted)' }}>
        {tSlots(
          'Notes shared via a public link are readable by {anyone}, without login. Create a link from a note\'s context menu ("Share…"). Disable keeps the URL for re-enabling later; delete revokes it permanently.',
          { anyone: <b key="anyone">{t('anyone with the URL')}</b> },
        )}
      </p>
      <input
        className="text-input"
        style={{ width: '100%', margin: '6px 0 12px' }}
        placeholder={t('Search shared notes…')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {filtered.length === 0 && (
        <div style={{ color: 'var(--text-faint)' }}>
          {shares.length === 0 ? t('No notes are shared publicly.') : t('No shared note matches the search.')}
        </div>
      )}
      {filtered.map((s) => (
        <div className="setting-row" key={s.id}>
          <div className="info" style={{ minWidth: 0 }}>
            <div
              className="name"
              style={{ cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', opacity: s.enabled ? 1 : 0.55 }}
              title={t('Open {path}', { path: s.path })}
              onClick={() => { openFile(s.path); setOpen(false); }}
            >
              {s.path}
            </div>
            <div className="desc">
              {s.enabled ? t('active') : t('disabled')}
              {s.hasPassword ? ` · ${t('password-protected')}` : ''} · {t('created {date}', { date: new Date(s.createdAt).toLocaleDateString() })}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
            <button className="btn secondary" disabled={!s.enabled} onClick={() => copy(s.id)} title={url(s.id)}>
              <Icon name="link" size={14} /> {t('Copy link')}
            </button>
            <button className="btn secondary" onClick={() => setPassword(s)} title={s.hasPassword ? t('Change or remove password') : t('Require a password to open the link')}>
              {s.hasPassword ? t('Password ✓') : t('Password…')}
            </button>
            <button className={`btn ${s.enabled ? 'secondary' : ''}`} onClick={() => toggle(s)}>
              {s.enabled ? t('Disable') : t('Enable')}
            </button>
            <button className="btn danger" onClick={() => remove(s)}>{t('Delete')}</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function Plugins() {
  const [plugins, setPlugins] = useState<any[]>([]);
  const [repo, setRepo] = useState('');
  const [msg, setMsg] = useState<{ kind: 'info' | 'success' | 'error'; text: string } | null>(null);
  const load = () => api.listPlugins().then((r) => setPlugins(r.plugins)).catch(() => {});
  useEffect(() => { load(); }, []);
  const install = async () => {
    setMsg({ kind: 'info', text: t('Installing…') });
    try {
      await api.installPlugin(repo);
      setMsg({ kind: 'success', text: t('Installed ✓') });
      setRepo('');
      await load();
    } catch (e: any) {
      setMsg({ kind: 'error', text: t('Error: {message}', { message: e.message }) });
    }
  };
  return (
    <div>
      <h2>{t('Community Plugins')}</h2>
      <Row name={t('Install from GitHub')} desc={t('owner/repo — pulls manifest.json + main.js from latest release')}>
        <span style={{ display: 'flex', gap: 8 }}>
          <input className="text-input" placeholder="blacksmithgu/obsidian-dataview" value={repo} onChange={(e) => setRepo(e.target.value)} />
          <button className="btn" onClick={install}>{t('Install')}</button>
        </span>
      </Row>
      {msg && (
        <div
          className={`status-msg${msg.kind === 'error' ? ' is-error' : msg.kind === 'success' ? ' is-success' : ''}`}
          role={msg.kind === 'error' ? 'alert' : 'status'}
        >
          {msg.kind === 'error' && <Icon name="alert-circle" size={15} />}
          {msg.kind === 'success' && <Icon name="check" size={15} />}
          <span>{msg.text}</span>
        </div>
      )}
      <div style={{ marginTop: 12 }}>
        {plugins.length === 0 && <div style={{ color: 'var(--text-faint)' }}>{t('No plugins installed in .obsidian/plugins')}</div>}
        {plugins.map((p) => (
          <div className="setting-row" key={p.id}>
            <div className="info">
              <div className="name">{p.name} <span style={{ color: 'var(--text-faint)' }}>v{p.version}</span></div>
              <div className="desc">{p.description}</div>
            </div>
            <label>
              <input type="checkbox" checked={p.enabled} onChange={async (e) => { await api.setPluginEnabled(p.id, e.target.checked); load(); }} /> {t('enabled')}
            </label>
          </div>
        ))}
      </div>
      <p style={{ color: 'var(--text-faint)', fontSize: 12, marginTop: 14 }}>
        {t('Note: WebObsidian supports a subset of the Obsidian plugin API. Most metadata/markdown plugins work; plugins relying on Electron/Node internals may not.')}
      </p>
    </div>
  );
}

function Appearance({ s }: { s: any }) {
  const [theme, setTheme] = useState(s.ui.theme);
  const [effects, setEffects] = useState(s.ui.effects ?? 'cinematic');
  const save = async (next: string) => { setTheme(next); await api.putSettings({ ui: { theme: next } }); location.reload(); };
  const saveEffects = async (next: string) => { setEffects(next); await api.putSettings({ ui: { effects: next } }); location.reload(); };
  return (
    <div>
      <h2>{t('Appearance')}</h2>
      <Row name={t('Theme')} desc={isFramed() ? t('Inside Bookmark Hub, “Follow system” and Neural follow the Hub: Neural under its dark Starcore, Halo light when the Hub is light.') : undefined}>
        <select className="text-input" value={theme} onChange={(e) => save(e.target.value)}>
          <option value="neural">Neural · 黑金 / Black & gold</option>
          <option value="system">{t('Follow system')}</option>
          <option value="halo-system">Halo · {t('Follow system')}</option>
          <option value="halo-dark">Halo Dark</option>
          <option value="halo-light">Halo Light</option>
          <option value="obsidian-dark">{t('Obsidian Dark')}</option>
          <option value="obsidian-light">{t('Obsidian Light')}</option>
        </select>
      </Row>
      <Row name={t('Cinematic effects')} desc={t('Boot title card, subtle transitions, empty-state star orbit and galaxy warp. Disabled with reduced motion or Obsidian themes.')}>
        <select className="text-input" value={effects} onChange={(e) => saveEffects(e.target.value)}>
          <option value="cinematic">{t('Cinematic')}</option>
          <option value="calm">{t('Calm')}</option>
        </select>
      </Row>
    </div>
  );
}

function AccountSettings({ s, reload }: { s: any; reload: (saved?: any) => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const usingDefault = !s?.auth?.hasCustomPassword;

  const save = async () => {
    setErr('');
    setMsg('');
    if (next.length < 6) {
      setErr(t('New password must be at least 6 characters'));
      return;
    }
    if (next !== confirm) {
      setErr(t('The new passwords do not match'));
      return;
    }
    setBusy(true);
    try {
      await api.changePassword(current, next);
      setMsg(t('Password changed ✓'));
      setCurrent('');
      setNext('');
      setConfirm('');
      await reload();
    } catch (e: any) {
      setErr(e?.message ?? t('Failed to change password'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h2>{t('Account')}</h2>
      <p style={{ color: 'var(--text-muted)' }}>
        {t('The password for signing in to WebObsidian.')}
        {usingDefault && (
          <>
            {' '}
            {tSlots('You are using the {default} — change it to keep your vault safe.', {
              default: <b key="default">{t('default password')} <code>123456</code></b>,
            })}
          </>
        )}
      </p>
      <Row name={t('Current password')} desc={usingDefault ? t('The default is 123456') : undefined}>
        <input className="text-input" type="password" style={{ width: 240 }} value={current}
          onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
      </Row>
      <Row name={t('New password')} desc={t('At least 6 characters')}>
        <input className="text-input" type="password" style={{ width: 240 }} value={next}
          onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
      </Row>
      <Row name={t('Confirm new password')}>
        <input className="text-input" type="password" style={{ width: 240 }} value={confirm}
          onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
      </Row>
      {err && (
        <div className="status-msg is-error" role="alert">
          <Icon name="alert-circle" size={15} />
          <span>{err}</span>
        </div>
      )}
      {msg && (
        <div className="status-msg is-success" role="status">
          <Icon name="check" size={15} />
          <span>{msg}</span>
        </div>
      )}
      <button className="btn" onClick={save} disabled={busy || !current || !next}>
        {busy ? t('Saving…') : t('Change password')}
      </button>
      <p style={{ color: 'var(--text-faint)', fontSize: 12, marginTop: 16 }}>
        {tSlots(
          'Forgot the password? Set {hash} in {file} or the {env} environment variable as a recovery (override) password, then sign in again and set a new one.',
          {
            hash: <code key="hash">auth.passwordHash</code>,
            file: <code key="file">data/settings.json</code>,
            env: <code key="env">WEBOBSIDIAN_PASSWORD</code>,
          },
        )}
      </p>
    </div>
  );
}

function About() {
  const logout = async () => { await api.logout(); location.reload(); };
  // Inside the Bookmark Hub's frame the Hub's lock is the sign-out: logging out here
  // alone would only have the Hub sign this frame straight back in.
  const viaHub = isHubSession() && isFramed();
  return (
    <div>
      <h2>{t('About WebObsidian')}</h2>
      <p style={{ color: 'var(--text-muted)' }}>
        {t('A self-hosted, Obsidian-compatible web app. Vault, QMD search, GitHub sync (with LFS), agent API and community plugins.')}
      </p>
      {viaHub ? (
        <p style={{ color: 'var(--text-muted)' }}>
          {t('Signed in through Bookmark Hub. Lock Bookmark Hub to sign out here as well.')}
        </p>
      ) : (
        <button className="btn danger" onClick={logout}>{t('Log out')}</button>
      )}
    </div>
  );
}
