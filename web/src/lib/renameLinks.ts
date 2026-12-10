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
function choose(title: string, message: string, lines: string, buttons: [string, string][]): Promise<string> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'modal rename-links-dialog';
    dialog.setAttribute('aria-label', title);
    const heading = document.createElement('h3'); heading.textContent = title;
    const text = document.createElement('p'); text.textContent = message;
    const list = document.createElement('pre'); list.textContent = lines;
    const actions = document.createElement('div'); actions.className = 'rename-links-actions';
    for (const [label, value] of buttons) {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = t(label);
      button.onclick = () => dialog.close(value);
      actions.appendChild(button);
    }
    dialog.onclose = () => { const choice = dialog.returnValue; dialog.remove(); resolve(choice); };
    dialog.append(heading, text, list, actions);
    document.body.appendChild(dialog);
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
        decision = await dialog(t('Review incoming links'), `${from} → ${to}\n${t('Only unambiguous wikilinks in the body of visible Markdown notes can be updated. Review other link formats manually.')}`,
          noteList(preview.notes, preview.skipped), buttons);
      }
      if (decision !== 'only' && decision !== 'update') throw new Error(t('Rename cancelled'));
      body.renameLinksId = preview.id;
      body.updateLinks = decision === 'update';
    }
  }
  const result = await req<Result>('/api/files/rename', { method: 'PATCH', body: JSON.stringify(body) });
  if (body.updateLinks && result.links?.skipped.length) {
    await dialog(t('Renamed; review remaining links'), to, noteList([], result.links.skipped), [['Close', 'close']]);
  }
  return result;
}
