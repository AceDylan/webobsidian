/**
 * Text analysis shared by the search index and the search query (FR-17.3).
 *
 * MiniSearch's default tokenizer splits on spaces and punctuation, so a Chinese
 * sentence became one giant term: "折叠屏" was only found when it began a sentence.
 * Here text is cut into word-like segments by `Intl.Segmenter` (locale zh), and every
 * run of CJK characters (Han, kana, Hangul) is indexed as overlapping character pairs
 * (bigrams) plus the run's last character — so any word inside a sentence matches,
 * however the dictionary segments it. A query for a CJK run requires all of its
 * bigrams (AND); a single CJK character is a prefix query (bigrams starting with it,
 * or the run-final character), which finds every occurrence of that character.
 *
 * Index and query use this same analysis. Changing it changes the index format:
 * bump TOKENIZER_ID so persisted indexes rebuild.
 */

export const TOKENIZER_ID = 'intl-segmenter-zh+cjk-bigram/1';

const CJK_CHAR = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const CJK_RUNS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}ー]+/gu;
const FALLBACK_SPLIT = /[\n\r\p{Z}\p{P}\p{S}]+/u;

const segmenter =
  typeof Intl !== 'undefined' && typeof (Intl as { Segmenter?: unknown }).Segmenter === 'function'
    ? new Intl.Segmenter('zh', { granularity: 'word' })
    : null;

export function hasCjk(text: string): boolean {
  return CJK_CHAR.test(text);
}

export interface Analysis {
  /** Non-CJK word-like segments, in order (case as written). */
  words: string[];
  /** Each run of CJK characters, as code points. */
  cjkRuns: string[][];
}

export function analyze(text: string): Analysis {
  const words: string[] = [];
  const pushWord = (w: string) => {
    if (!hasCjk(w)) {
      words.push(w);
      return;
    }
    // A segment mixing scripts ("iPhone手机"): keep its non-CJK parts as words.
    for (const part of w.replace(CJK_RUNS, ' ').split(/\s+/)) if (part) words.push(part);
  };
  if (segmenter) {
    for (const s of segmenter.segment(text)) if (s.isWordLike) pushWord(s.segment);
  } else {
    for (const w of text.split(FALLBACK_SPLIT)) if (w) pushWord(w);
  }
  const cjkRuns: string[][] = [];
  for (const m of text.matchAll(CJK_RUNS)) {
    const run = [...m[0]].filter((ch) => ch !== 'ー' || m[0].length > 1);
    if (run.length) cjkRuns.push(run);
  }
  return { words, cjkRuns };
}

/** Bigrams of a CJK run plus its last character (a lone character stays itself). */
export function cjkTerms(run: string[]): string[] {
  if (run.length <= 1) return run.slice();
  const out: string[] = [];
  for (let i = 0; i + 1 < run.length; i++) out.push(run[i] + run[i + 1]);
  out.push(run[run.length - 1]);
  return out;
}

/** Index-time tokenizer (MiniSearch `tokenize`); terms are lower-cased by `processTerm`. */
export function tokenize(text: string): string[] {
  const { words, cjkRuns } = analyze(text);
  const out = words;
  for (const run of cjkRuns) for (const term of cjkTerms(run)) out.push(term);
  return out;
}

export interface QueryNode {
  fields?: string[];
  combineWith?: 'AND' | 'OR';
  prefix?: boolean;
  fuzzy?: number | boolean;
  queries: Array<string | QueryNode>;
}

/**
 * The MiniSearch query tree for `text` (search with `tokenize: (t) => [t]` so leaves stay
 * single terms). Words keep the configured prefix/fuzzy matching and are OR-ed, as before;
 * each CJK run must match all of its bigrams. Null when there is nothing to search for.
 */
export function buildQuery(text: string, opts: { prefix: boolean; fuzzy: number | boolean }, combine: 'AND' | 'OR' = 'OR'): QueryNode | null {
  const { words, cjkRuns } = analyze(text);
  const queries: Array<string | QueryNode> = [];
  if (words.length) queries.push({ combineWith: combine, prefix: opts.prefix, fuzzy: opts.fuzzy, queries: words });
  for (const run of cjkRuns) {
    if (run.length === 1) {
      queries.push({ prefix: true, fuzzy: false, queries: run });
      continue;
    }
    const pairs = cjkTerms(run).slice(0, -1); // the bigrams; the trailing single character is implied
    queries.push({ combineWith: 'AND', prefix: false, fuzzy: false, queries: [...new Set(pairs)] });
  }
  return queries.length ? { combineWith: combine, queries } : null;
}
