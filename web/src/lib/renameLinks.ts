import { t } from './i18n';

type NoteCount = { path: string; count: number };
type Skipped = NoteCount & { reason: 'ambiguous' | 'unsupported' | 'unreadable' | 'changed' };
interface Preview { id: string; notes: NoteCount[]; skipped: Skipped[] }
interface Result { ok: true; links?: { updated: string[]; skipped: Skipped[] } }
type Request = <T>(url: string, opts: RequestInit) => Promise<T>;

const reasons = {
  ambiguous: 'Ambiguous target',
  unsupported: 'Target cannot be resolved safely',
  unreadable: 'Not scanned or not safe to write',
  changed: 'Changed or could not be updated',
};

function noteList(items: NoteCount[], skipped: Skipped[]): string {
  return [
    ...items.map(n => `${n.path} (${n.count})`),
    ...skipped.map(n => `${n.path}: ${t(reasons[n.reason])}${n.count ? ` (${n.count})` : ''}`),
  ].join('\n');
}

// Native modal handles inert background, focus and Escape. Use textContent
// throughout: paths in this UI are user content, never markup.
function choose(title: string, path: string, message: string, lines: string, buttons: [string, string][]): Promise<string> {
  return new Promise((resolve) => {
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => {
      const node = document.createElement(tag);
      node.className = className; node.textContent = text;
      return node;
    };
    // The dialog is the usual .modal-bg, so the card inherits every theme's modal look.
    const dialog = el('dialog', 'modal-bg');
    dialog.setAttribute('aria-label', title);
    dialog.onclick = (e) => { if (e.target === dialog) dialog.close(''); };
    const card = el('div', 'modal rename-links');
    const head = el('div', 'vh-head');
    head.append(el('div', 'vh-title', title), el('div', 'vh-path', path));
    const body = el('div', 'vh-preview');
    if (message) body.append(el('p', 'rename-links-hint', message));
    body.append(el('pre', '', lines));
    const foot = el('div', 'vh-foot');
    for (const [i, [label, value]] of buttons.entries()) {
      const button = el('button', i === buttons.length - 1 ? 'btn' : 'btn secondary', t(label));
      button.type = 'button';
      button.onclick = () => dialog.close(value);
      foot.append(button);
    }
    dialog.onclose = () => { const choice = dialog.returnValue; dialog.remove(); resolve(choice); };
    card.append(head, body, foot);
    dialog.append(card);
    // The colour variables live on the theme element, not on <body>.
    (document.querySelector('.theme-light, .theme-dark') ?? document.body).append(dialog);
    dialog.showModal();
  });
}

export async function renameWithPreview(from: string, to: string, req: Request, dialog = choose): Promise<Result> {
  const body: { from: string; to: string; renameLinksId?: string; updateLinks?: boolean } = { from, to };
  if (/\.(?:md|markdown)$/i.test(from) && /\.(?:md|markdown)$/i.test(to)) {
    const { preview } = await req<{ preview: Preview | null }>('/api/files/rename-links/preview', {
      method: 'POST', body: JSON.stringify({ from, to }),
    });
    if (preview) {
      let decision = 'only';
      if (preview.notes.length || preview.skipped.length) {
        const buttons: [string, string][] = [['Cancel', 'cancel'], ['Rename only', 'only']];
        if (preview.notes.length) buttons.push(['Rename and update links', 'update']);
        decision = await dialog(t('Review incoming links'), `${from} → ${to}`, t('Only unambiguous wikilinks in the body of visible Markdown notes can be updated. Review other link formats manually.'),
          noteList(preview.notes, preview.skipped), buttons);
      }
      if (decision !== 'only' && decision !== 'update') throw new Error(t('Rename cancelled'));
      body.renameLinksId = preview.id;
      body.updateLinks = decision === 'update';
    }
  }
  const result = await req<Result>('/api/files/rename', { method: 'PATCH', body: JSON.stringify(body) });
  if (body.updateLinks && result.links?.skipped.length) {
    await dialog(t('Renamed; review remaining links'), to, '', noteList([], result.links.skipped), [['Close', 'close']]);
  }
  return result;
}
