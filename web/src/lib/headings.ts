import { unified } from 'unified';
import remarkParse from 'remark-parse';
import type { PhrasingContent, RootContent } from 'mdast';

const parser = unified().use(remarkParse);
export interface HeadingTarget { text: string; occurrence?: number }
export interface NoteHeading extends HeadingTarget { level: number; line: number; occurrence: number }

const key = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
function label(node: PhrasingContent): string {
  if (node.type === 'image' || node.type === 'imageReference') return node.alt ?? '';
  if ('children' in node) return node.children.map(label).join('');
  return 'value' in node ? node.value : '';
}

/** One index for the outline, wikilinks, and CodeMirror in all three modes.
 *  Keep line numbers (including CRLF/frontmatter), not DOM ids or virtualized rows. */
export function outline(src: string): NoteHeading[] {
  const body = src.replace(/^---[ \t]*\r?\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?=\r?\n|$)/, m => m.replace(/[^\r\n]/g, ' '));
  const result: NoteHeading[] = [];
  const seen = new Map<string, number>();
  function visit(nodes: RootContent[]) {
    for (const node of nodes) {
      if (node.type === 'heading') {
        const text = node.children.map(label).join('').trim();
        const k = key(text);
        if (!k || !node.position) continue;
        const occurrence = seen.get(k) ?? 0;
        seen.set(k, occurrence + 1);
        result.push({ level: node.depth, text, line: node.position.start.line, occurrence });
      } else if ('children' in node) visit(node.children);
    }
  }
  visit(parser.parse(body).children);
  return result;
}
export function findHeading(src: string, target: HeadingTarget): NoteHeading | undefined {
  const k = key(target.text);
  return outline(src).find(h => key(h.text) === k && h.occurrence === (target.occurrence ?? 0));
}
export function wikiTarget(raw: string) {
  const inner = raw.split('|', 1)[0].trim();
  const hash = inner.indexOf('#');
  return hash < 0 ? { note: inner, heading: null } : {
    note: inner.slice(0, hash).trim(), heading: { text: inner.slice(hash + 1).trim() },
  };
}
