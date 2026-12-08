import MiniSearch from 'minisearch';
import type { Note } from '@/types';

const tokenPattern = /[\p{L}\p{M}\p{N}]+/gu;

export function searchTerms(text: string): string[] {
  return text.toLowerCase().match(tokenPattern) ?? [];
}

export function highlightMatches(text: string, terms: ReadonlySet<string>) {
  const parts: { text: string; match: boolean }[] = [];
  let start = 0;
  for (const token of text.matchAll(tokenPattern)) {
    if (!terms.has(token[0].toLowerCase())) continue;
    if (token.index > start) parts.push({ text: text.slice(start, token.index), match: false });
    parts.push({ text: token[0], match: true });
    start = token.index + token[0].length;
  }
  if (start < text.length) parts.push({ text: text.slice(start), match: false });
  return parts;
}

export function searchExcerpt(text: string, terms: ReadonlySet<string>): string {
  if (text.length <= 145) return text;
  let offset = 0;
  for (const token of text.matchAll(tokenPattern)) {
    if (terms.has(token[0].toLowerCase())) {
      offset = token.index;
      break;
    }
  }
  const start = Math.max(0, offset - 30);
  const end = start + 145;
  return (start > 0 ? '…' : '') + text.slice(start, end).trim() + (end < text.length ? '…' : '');
}

function searchableNote(note: Note) {
  return { id: note.id, title: note.title, body: note.blocks.map(({ text }) => text).join('\n') };
}

function createNoteSearch() {
  const index = new MiniSearch<ReturnType<typeof searchableNote>>({
    fields: ['title', 'body'],
    tokenize: searchTerms,
    searchOptions: { boost: { title: 3, body: 1 }, fuzzy: 0.2, prefix: true, combineWith: 'AND' },
  });

  return {
    async seed(initial: Record<string, Note>) {
      await index.addAllAsync(Object.values(initial).map(searchableNote), { chunkSize: 24 });
    },
    update(previous: Record<string, Note>, next: Record<string, Note>): boolean {
      let changed = false;
      for (const id of Object.keys(previous)) {
        if (Object.hasOwn(next, id)) continue;
        index.discard(id);
        changed = true;
      }
      for (const note of Object.values(next)) {
        const old = Object.hasOwn(previous, note.id) ? previous[note.id] : undefined;
        if (!old) index.add(searchableNote(note));
        else if (old.title !== note.title || old.blocks !== note.blocks)
          index.replace(searchableNote(note));
        else continue;
        changed = true;
      }
      return changed;
    },
    search(query: string): { id: string; terms: string[] }[] {
      return index.search(query).map(({ id, terms }) => ({ id: String(id), terms }));
    },
  };
}

let cachedSearch: Promise<ReturnType<typeof createNoteSearch>> | undefined;
let indexedPages: Record<string, Note> | undefined;

export async function searchWorkspaceNotes(
  pages: Record<string, Note>,
  query: string,
  signal?: AbortSignal,
) {
  if (!cachedSearch) {
    const search = createNoteSearch();
    cachedSearch = search
      .seed(pages)
      .then(() => {
        indexedPages = pages;
        return search;
      })
      .catch((error: unknown) => {
        cachedSearch = undefined;
        throw error;
      });
  }
  const search = await cachedSearch;
  if (signal?.aborted) return [];
  if (indexedPages && pages !== indexedPages) {
    search.update(indexedPages, pages);
    indexedPages = pages;
  }
  return search.search(query);
}
