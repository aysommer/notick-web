import { BLOCK_TYPES, type BlockType } from '@/types';

const definitions: Record<BlockType, { label: string; class: string; icon: string }> = {
  paragraph: { icon: 'type', label: 'Text', class: 'text-base' },
  heading1: { icon: 'heading-1', label: 'Heading 1', class: 'text-3xl font-semibold' },
  heading2: { icon: 'heading-2', label: 'Heading 2', class: 'text-2xl font-semibold' },
  heading3: { icon: 'heading-3', label: 'Heading 3', class: 'text-xl font-semibold' },
  heading4: { icon: 'heading-4', label: 'Heading 4', class: 'text-lg font-semibold' },
  bulletedList: { icon: 'list-bullets', label: 'Bulleted list', class: 'text-base' },
  numberedList: { icon: 'list-numbers', label: 'Numbered list', class: 'text-base' },
  toDoList: { icon: 'list-check', label: 'To-do list', class: 'text-base' },
  toggleList: { icon: 'list-toggle', label: 'Toggle list', class: 'text-base' },
  callout: { icon: 'message', label: 'Callout', class: 'text-base' },
  divider: { icon: 'horizontal-rule', label: 'Divider', class: '' },
  link: { icon: 'link', label: 'Link', class: '' },
};

export const blockRegistry = definitions;
export const blockCommands = BLOCK_TYPES.map((type) => ({ type, ...definitions[type] }));
