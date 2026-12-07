import { BLOCK_TYPES, type BlockType } from '@/types';

const definitions: Record<BlockType, { label: string; class: string }> = {
  paragraph: { label: 'Text', class: 'text-base' },
  heading1: { label: 'Heading 1', class: 'text-3xl font-semibold' },
  heading2: { label: 'Heading 2', class: 'text-2xl font-semibold' },
  heading3: { label: 'Heading 3', class: 'text-xl font-semibold' },
  heading4: { label: 'Heading 4', class: 'text-lg font-semibold' },
  bulletedList: { label: 'Bulleted list', class: 'text-base' },
  numberedList: { label: 'Numbered list', class: 'text-base' },
  toDoList: { label: 'To-do list', class: 'text-base' },
  toggleList: { label: 'Toggle list', class: 'text-base' },
  callout: { label: 'Callout', class: 'text-base' },
  divider: { label: 'Divider', class: '' },
  link: { label: 'Link', class: '' },
};

export const blockRegistry = definitions;
export const blockCommands = BLOCK_TYPES.map((type) => ({ type, ...definitions[type] }));
