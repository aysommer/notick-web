import { DOCUMENT_VERSION, type Block, type NotickDocument, type Note } from '@/types';
import { parseBackup, downloadText } from './backup';
import { folderTrail, pageLocations } from './folders';
import { createId } from './ids';
import { orderedItems } from './workspaceItems';

const HEADER = /^<!-- notick-workspace:(\S+) -->(?:\n|$)/;
const NOTE = /^<!-- notick-note:(\S+) -->$/gm;

function marker(name: string, value: unknown) {
  return '<!-- notick-' + name + ':' + encodeURIComponent(JSON.stringify(value)) + ' -->';
}

function titleText(text: string) {
  return text.replace(/[\r\n]+/g, ' ').replace(/</g, '&lt;');
}

function renderBlock(block: Block) {
  const text = block.text.replace(/</g, '&lt;');
  if (block.type.startsWith('heading'))
    return '#'.repeat(Number(block.type.at(-1)) + 2) + ' ' + text;
  if (block.type === 'bulletedList' || block.type === 'toggleList') return '- ' + text;
  if (block.type === 'numberedList') return '1. ' + text;
  if (block.type === 'toDoList') return (block.checked ? '- [x] ' : '- [ ] ') + text;
  if (block.type === 'divider') return '---';
  if (block.type === 'callout') return '> ' + text.split('\n').join('\n> ');
  return text;
}

function renderNote(note: Note) {
  const byId = new Map(note.blocks.map((block) => [block.id, block]));
  const nested = new Set(note.blocks.flatMap((block) => block.children ?? []));
  const pending = note.blocks
    .filter(({ id }) => !nested.has(id))
    .reverse()
    .map(({ id }) => ({ id, depth: 0 }));
  const seen = new Set<string>();
  const output = ['## ' + titleText(note.title || 'Untitled')];
  while (pending.length) {
    const { id, depth } = pending.pop()!;
    const block = byId.get(id);
    if (!block || seen.has(id)) continue;
    seen.add(id);
    const indent = '  '.repeat(Math.min(depth, 10));
    output.push(
      renderBlock(block)
        .split('\n')
        .map((line) => indent + line)
        .join('\n'),
    );
    for (const child of [...(block.children ?? [])].reverse()) {
      if (byId.has(child)) pending.push({ id: child, depth: depth + 1 });
    }
  }
  return output.join('\n\n').trim();
}

function markdownWorkspace(doc: NotickDocument) {
  const notes = orderedItems(Object.values(doc.notes));
  const locations = pageLocations(doc.folders, doc.notes);
  const outline = orderedItems(Object.values(doc.folders)).map(
    (folder) =>
      '- ' +
      folderTrail(locations, folder.id)
        .map(({ name }) => titleText(name))
        .join(' / '),
  );
  for (const note of notes) {
    const trail = folderTrail(locations, note.folderId).map(({ name }) => titleText(name));
    outline.push('- ' + [...trail, titleText(note.title || 'Untitled')].join(' / '));
  }
  return (
    [
      marker('workspace', {
        version: doc.version,
        folders: doc.folders,
        trash: doc.trash,
        templates: doc.templates,
        tagColors: doc.tagColors,
        noteIds: notes.map(({ id }) => id),
      }),
      '# Notick workspace',
      '## Contents',
      outline.join('\n'),
      ...notes.flatMap((note) => [marker('note', note), renderNote(note)]),
    ].join('\n\n') + '\n'
  );
}

function parseNote(text: string, suggestedTitle: string, knownTitle?: string) {
  const lines = text.trim().split('\n');
  const heading = /^#{1,2}\s+(.+)$/.exec(lines[0]);
  const title = heading?.[1].replace(/&lt;/g, '<') ?? knownTitle ?? suggestedTitle;
  if (heading) lines.shift();
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let fence: string | undefined;

  function add(type: Block['type'], text: string, checked?: boolean) {
    blocks.push({ id: createId(), type, text, ...(checked === undefined ? {} : { checked }) });
  }

  function flush() {
    if (paragraph.length) add('paragraph', paragraph.join('\n'));
    paragraph = [];
  }

  for (const line of lines) {
    const code = /^ {0,3}(\x60{3,}|~{3,})/.exec(line)?.[1];
    if (fence || code) {
      if (!fence) flush();
      paragraph.push(line);
      if (fence && code?.startsWith(fence)) {
        fence = undefined;
        flush();
      } else if (!fence) fence = code;
      continue;
    }
    const task = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(line);
    const heading = /^\s*(#{1,6})\s+(.*)$/.exec(line);
    const bullet = /^\s*[-*+]\s+(.*)$/.exec(line);
    const number = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const quote = /^\s*>\s?(.*)$/.exec(line);
    if (!line.trim()) flush();
    else if (
      task ||
      heading ||
      bullet ||
      number ||
      quote ||
      /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)
    ) {
      flush();
      if (task) add('toDoList', task[2], task[1].toLowerCase() === 'x');
      else if (heading) {
        const offset = knownTitle === undefined ? 0 : 2;
        const level = Math.max(1, Math.min(heading[1].length - offset, 4));
        add(('heading' + level) as Block['type'], heading[2]);
      } else if (bullet) add('bulletedList', bullet[1]);
      else if (number) add('numberedList', number[1]);
      else if (quote) add('callout', quote[1]);
      else add('divider', '');
    } else {
      paragraph.push(line);
    }
  }
  flush();
  return { title, blocks };
}

export function parseMarkdown(
  text: string,
  filename: string,
): { doc: NotickDocument; append: boolean } {
  const content = text.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
  const header = HEADER.exec(content);
  if (!header) {
    if (content.startsWith('<!-- notick-workspace:'))
      throw new Error('Invalid Notick Markdown workspace.');
    const now = Date.now();
    const id = createId();
    const note = {
      id,
      folderId: null,
      ...parseNote(content, filename.replace(/\.(?:md|markdown)$/i, '')),
      createdAt: now,
      updatedAt: now,
    };
    return { doc: { version: DOCUMENT_VERSION, folders: {}, notes: { [id]: note } }, append: true };
  }

  let raw: unknown;
  const edited = new Map<string, string>();
  try {
    const root = JSON.parse(decodeURIComponent(header[1]));
    const markers = [...content.matchAll(NOTE)];
    const notes = new Map<string, unknown>();
    for (const [index, match] of markers.entries()) {
      const note = JSON.parse(decodeURIComponent(match[1]));
      if (typeof note?.id !== 'string' || notes.has(note.id)) throw new Error();
      notes.set(note.id, note);
      edited.set(
        note.id,
        content.slice(match.index + match[0].length, markers[index + 1]?.index).trim(),
      );
    }
    if (
      !Array.isArray(root?.noteIds) ||
      root.noteIds.length !== notes.size ||
      new Set(root.noteIds).size !== notes.size ||
      root.noteIds.some((id: unknown) => typeof id !== 'string' || !notes.has(id))
    ) {
      throw new Error();
    }
    raw = { ...root, notes: Object.fromEntries(notes) };
  } catch {
    throw new Error('Invalid Notick Markdown workspace.');
  }

  const doc = parseBackup(JSON.stringify(raw));
  for (const note of Object.values(doc.notes)) {
    const body = edited.get(note.id)!;
    if (body !== renderNote(note)) {
      Object.assign(note, parseNote(body, note.title, note.title), { updatedAt: Date.now() });
    }
  }
  return { doc, append: false };
}

export function downloadMarkdown(doc: NotickDocument) {
  downloadText(markdownWorkspace(doc), 'md', 'text/markdown;charset=utf-8');
}
