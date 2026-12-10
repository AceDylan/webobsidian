/** Route the same sanitized Markdown anchor in split/canvas previews and in
 *  CodeMirror's embed widgets, including nested transclusions. A snippet
 *  without a canonical origin must not borrow the current editor's note. */
export function followRenderedWikilink(
  anchor: Pick<Element, 'getAttribute'>,
  fallback: string | null,
  open: (target: string, sourcePath: string | null) => void,
) {
  const target = anchor.getAttribute('data-wikilink');
  if (!target) return;
  // Encoded so even filenames containing Markdown syntax stay inert when
  // inner HTML is processed as part of an outer transclusion.
  const raw = anchor.getAttribute('data-wiki-origin');
  if (!raw) { open(target, fallback); return; }
  let origin: string;
  try { origin = decodeURIComponent(raw); } catch { return; }
  open(target, origin);
}
