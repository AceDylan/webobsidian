import { useEffect, useState } from 'react';
import { api, type HubStatus } from '../lib/api';
import { useStore } from '../lib/store';
import { hubEntryUrl } from '../lib/hub';
import Icon from './Icon';

export default function Login({ onAuthed }: { onAuthed: () => void }) {
  const setMustChangePassword = useStore((s) => s.setMustChangePassword);
  const [needSetup, setNeedSetup] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [hub, setHub] = useState<HubStatus | null>(null);

  useEffect(() => {
    api
      .authStatus()
      .then((s) => {
        setNeedSetup(!s.passwordSet);
        setHub(s.hub?.sso ? s.hub : null);
      })
      .catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (needSetup && password !== confirm) {
      setErr('Passwords do not match');
      return;
    }
    setBusy(true);
    try {
      if (needSetup) {
        await api.setup(password);
        setMustChangePassword(false); // a freshly-set password is already custom
      } else {
        const r = await api.login(password);
        setMustChangePassword(Boolean(r.mustChangePassword));
      }
      onAuthed();
    } catch (e: any) {
      setErr(e.message ?? 'Failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-screen">
      <form className="login-card" onSubmit={submit}>
        <div className="logo">
          <Icon name="gem" size={40} />
        </div>
        <h1>WebObsidian</h1>
        <p>{needSetup ? 'Set a master password to secure your vault' : 'Enter your password to unlock'}</p>
        <div className="err" role={err ? 'alert' : undefined}>
          {err && (
            <>
              <Icon name="alert-circle" size={14} />
              <span>{err}</span>
            </>
          )}
        </div>
        <input
          className="text-input"
          type="password"
          placeholder="Password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {needSetup && (
          <input
            className="text-input"
            type="password"
            placeholder="Confirm password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        )}
        <button className="btn" type="submit" disabled={busy}>
          {needSetup ? 'Create & Unlock' : 'Unlock'}
        </button>
        {hub && !needSetup && (
          // Same door the Hub's "笔记" tab uses: the Hub signs its unlocked administrator in.
          <button className="btn" type="button" onClick={() => location.assign(hubEntryUrl(hub.url))}>
            Sign in with Bookmark Hub
          </button>
        )}
      </form>
    </div>
  );
}
