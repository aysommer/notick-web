import { createId } from './ids';
import { DOCUMENT_VERSION, type Block, type BlockType, type NotickDocument } from '@/types';

function block(type: BlockType, text: string, extra: Partial<Block> = {}): Block {
  return { id: createId(), type, text, ...extra };
}

/**
 * Demo content for the first run in development. Production starts from an
 * empty document; the seed is gated behind import.meta.env.DEV in App.tsx.
 */
export function createSeedDocument(): NotickDocument {
  const now = Date.now();
  const folderId = createId();
  const noteId = createId();

  const note = {
    id: noteId,
    folderId,
    title: 'Welcome to notick',
    blocks: [
      block('heading1', 'Welcome to notick'),
      block('paragraph', 'Pages are made of blocks. Press Enter for a new one.'),
      block('toDoList', 'Read this page', { checked: true }),
      block('toDoList', 'Create your first page'),
      block('bulletedList', 'Everything is stored locally in your browser'),
      block('divider', ''),
    ],
    createdAt: now,
    updatedAt: now,
  };

  return {
    version: DOCUMENT_VERSION,
    notes: { [noteId]: note },
    folders: {
      [folderId]: { id: folderId, name: 'Getting started', parentId: null, createdAt: now },
    },
  };
}
