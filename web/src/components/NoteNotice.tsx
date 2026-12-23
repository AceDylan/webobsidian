import { useStore } from '../lib/store';
import Icon from './Icon';
import { t } from '../lib/i18n';

/**
 * A quiet bar above the note for the two states where unsaved text needs a decision
 * (PRD 2.5): a local draft that differs from the saved note (restore / discard — never
 * applied unasked), and a save that failed or conflicted (the text stays here; save it
 * as a copy, discard it, or retry).
 */
export default function NoteNotice() {
  const activePath = useStore((s) => s.activePath);
  const offer = useStore((s) => s.draftOffer);
  const blocked = useStore((s) => s.saveBlocked);
  const contentVersion = useStore((s) => s.contentVersion);
  const restoreDraft = useStore((s) => s.restoreDraft);
  const discardDraft = useStore((s) => s.discardDraft);
  const saveConflictCopy = useStore((s) => s.saveConflictCopy);
  const reloadActive = useStore((s) => s.reloadActive);
  const save = useStore((s) => s.save);

  if (offer && offer.path === activePath) {
    const stale = offer.baseVersion !== null && offer.baseVersion !== contentVersion;
    return (
      <div className="note-notice" role="status" data-kind="draft">
        <Icon name="clock" size={15} />
        <span className="note-notice-text">
          {t('Unsaved draft from {time} found on this device.', { time: new Date(offer.savedAt).toLocaleString() })}
          {stale ? ` ${t('The note has changed since; restoring replaces the saved text.')}` : ''}
        </span>
        <span className="note-notice-actions">
          <button className="btn" onClick={restoreDraft}>{t('Restore draft')}</button>
          <button className="btn secondary" onClick={discardDraft}>{t('Discard draft')}</button>
        </span>
      </div>
    );
  }

  if (blocked === 'conflict') {
    return (
      <div className="note-notice warn" role="alert" data-kind="conflict">
        <Icon name="alert-circle" size={15} />
        <span className="note-notice-text">
          {t('This note changed elsewhere. Your edits are kept here but are not saved.')}
        </span>
        <span className="note-notice-actions">
          <button className="btn" onClick={() => void saveConflictCopy()}>{t('Save mine as a copy')}</button>
          <button
            className="btn secondary"
            onClick={() => {
              if (confirm(t('Discard your unsaved edits and load the saved version?'))) void reloadActive();
            }}
          >
            {t('Discard my edits')}
          </button>
        </span>
      </div>
    );
  }

  if (blocked === 'error') {
    return (
      <div className="note-notice warn" role="alert" data-kind="error">
        <Icon name="alert-circle" size={15} />
        <span className="note-notice-text">{t('Saving failed. Your edits are kept on this device.')}</span>
        <span className="note-notice-actions">
          <button className="btn" onClick={() => void save()}>{t('Retry')}</button>
        </span>
      </div>
    );
  }

  return null;
}
