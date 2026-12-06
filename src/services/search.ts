import MiniSearch from 'minisearch';
import type { Note } from '@/types';

function searchableNote(note: Note) {
  return { id: note.id, title: note.title, body: note.blocks.map(({ text }) => text).join('\n') };
}

export function createNoteSearch(initial: Record<string, Note>) {
  const index = new MiniSearch<ReturnType<typeof searchableNote>>({
    fields: ['title', 'body'],
    searchOptions: { boost: { title: 3, body: 1 }, fuzzy: 0.2, prefix: true, combineWith: 'AND' },
  });

  index.addAll(Object.values(initial).map(searchableNote));

  return {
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
    search(query: string): string[] {
      return index.search(query).map(({ id }) => String(id));
    },
  };
}
