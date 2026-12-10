import { unified } from 'unified';
import remarkParse from 'remark-parse';
import type { PhrasingContent, RootContent } from 'mdast';

const parser = unified().use(remarkParse);
export interface HeadingTarget { kind?: 'heading'; text: string; occurrence?: number }
export type NoteAnchor = HeadingTarget | { kind: 'block'; text: string };
export interface NoteHeading extends HeadingTarget { level: number; line: number; occurrence: number }

const key = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
function label(node: PhrasingContent): string {
  if (node.type === 'image' || node.type === 'imageReference') return node.alt ?? '';
  if ('children' in node) return node.children.map(label).join('');
  return 'value' in node ? node.value : '';
}

/** One index for the outline, wikilinks, and CodeMirror in all three modes.
 *  Keep line numbers (including CRLF/frontmatter), not DOM ids or virtualized rows. */
const withoutFrontmatter = (src: string) => src.replace(/^---[ \t]*\r?\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?=\r?\n|$)/, m => m.replace(/[^\r\n]/g, ' '));
export function outline(src: string): NoteHeading[] {
  const body = withoutFrontmatter(src);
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
/** Locate a block by its source line, not a heading with the same label. Only a
 *  trailing, literal marker in Markdown prose counts. A standalone paragraph
 *  containing just the ID belongs to the preceding block (e.g. a list/quote). */
export function findAnchor(src: string, target: NoteAnchor): { line: number } | undefined {
  if (target.kind !== 'block') return findHeading(src, target);
  if (!/^[a-z0-9-]+$/i.test(target.text)) return;
  const id = target.text.toLowerCase();
  const body = withoutFrontmatter(src);
  function visit(nodes: RootContent[]): { line: number } | undefined {
    for (const [i, node] of nodes.entries()) {
      if (node.type === 'paragraph' || node.type === 'heading') {
        const tail = node.children.at(-1);
        if (tail?.type !== 'text' || !tail.position || !node.position) continue;
        // Read the raw spelling, not the decoded AST value (e.g. an escaped caret).
        const raw = body.slice(node.position.start.offset, tail.position.end.offset);
        const marker = /(?:^|\s)\^([a-z0-9-]+)[ \t]*$/i.exec(raw);
        if (marker?.[1].toLowerCase() !== id) continue;
        const line = raw.trim() === '^' + marker[1]
          ? nodes[i - 1]?.position?.start.line : node.position.start.line;
        if (line !== undefined) return { line };
      } else if ('children' in node) {
        const nested = visit(node.children);
        if (nested) return nested;
      }
    }
  }
  return visit(parser.parse(body).children);
}

export function wikiTarget(raw: string): { note: string; anchor: NoteAnchor | null } {
  const inner = raw.split('|', 1)[0].trim();
  const hash = inner.indexOf('#');
  if (hash < 0) return { note: inner, anchor: null };
  const fragment = inner.slice(hash + 1).trim();
  return { note: inner.slice(0, hash).trim(), anchor: fragment.startsWith('^')
    ? { kind: 'block', text: fragment.slice(1) } : { text: fragment } };
}
