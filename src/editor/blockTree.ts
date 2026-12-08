import type { Block } from '@/types';

export interface BlockRow {
  id: string;
  parentId: string | null;
  depth: number;
  number?: number;
}

/** Child IDs determine ownership and sibling order. Unclaimed blocks stay at the root. */
export function getBlockRows(
  blocks: Pick<Block, 'id' | 'type' | 'children'>[],
  collapsed: ReadonlySet<string> = new Set(),
): BlockRow[] {
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const claimed = new Set(blocks.flatMap((block) => block.children ?? []));
  const visited = new Set<string>();
  const rows: BlockRow[] = [];

  function visit(ids: string[], parentId: string | null, depth: number, hidden: boolean) {
    let number = 0;
    for (const id of ids) {
      const block = byId.get(id);
      if (!block || visited.has(id)) continue;
      visited.add(id);
      number = block.type === 'numberedList' ? number + 1 : 0;
      if (!hidden) rows.push({ id, parentId, depth, number: number || undefined });
      visit(block.children ?? [], id, depth + 1, hidden || collapsed.has(id));
    }
  }

  visit(
    blocks.filter((block) => !claimed.has(block.id)).map((block) => block.id),
    null,
    0,
    false,
  );
  // Keep records reachable even when legacy child references contain a cycle.
  visit(
    blocks.map((block) => block.id),
    null,
    0,
    false,
  );
  return rows;
}

export function changeBlock(blocks: Block[], id: string, change: Partial<Block>): Block[] {
  return blocks.map((block) => (block.id === id ? { ...block, ...change } : block));
}

export function insertAfter(blocks: Block[], row: BlockRow, block: Block): Block[] {
  const index = blocks.findIndex(({ id }) => id === row.id);
  const next = [...blocks.slice(0, index + 1), block, ...blocks.slice(index + 1)];
  if (row.parentId === null) return next;
  const siblings = blocks.find(({ id }) => id === row.parentId)?.children ?? [];
  const position = siblings.indexOf(row.id) + 1;
  return changeBlock(next, row.parentId, {
    children: [...siblings.slice(0, position), block.id, ...siblings.slice(position)],
  });
}

export function mergeBlocks(
  blocks: Block[],
  previous: Block,
  current: Block,
  row: BlockRow,
): Block[] {
  const remaining = blocks.filter(({ id }) => id !== current.id);
  const merged = changeBlock(remaining, previous.id, {
    text: previous.text + current.text,
    children: [...(previous.children ?? []), ...(current.children ?? [])],
  });
  return row.parentId === null ? merged : removeChild(merged, row.parentId, current.id);
}

export function removeChild(blocks: Block[], parentId: string, childId: string): Block[] {
  return blocks.map((block) =>
    block.id === parentId
      ? { ...block, children: block.children?.filter((id) => id !== childId) }
      : block,
  );
}

export function moveUnder(blocks: Block[], row: BlockRow, parent: Block): Block[] {
  const next = row.parentId === null ? blocks : removeChild(blocks, row.parentId, row.id);
  return changeBlock(next, parent.id, { children: [...(parent.children ?? []), row.id] });
}

export function moveOut(blocks: Block[], row: BlockRow, parent: BlockRow): Block[] {
  const block = blocks.find(({ id }) => id === row.id);
  if (!block) return blocks;
  const remaining = removeChild(
    blocks.filter(({ id }) => id !== row.id),
    parent.id,
    row.id,
  );
  return insertAfter(remaining, parent, block);
}

export function reorderBlock(
  blocks: Block[],
  source: BlockRow,
  target: BlockRow,
  after: boolean,
): Block[] {
  if (source.id === target.id || source.parentId !== target.parentId) return blocks;

  function reorder<T>(items: T[], id: (item: T) => string): T[] {
    const from = items.findIndex((item) => id(item) === source.id);
    const anchor = items.findIndex((item) => id(item) === target.id);
    if (from < 0 || anchor < 0) return items;
    const to = anchor + Number(after) - Number(from < anchor);
    if (from === to) return items;
    const reordered = items.slice();
    const [item] = reordered.splice(from, 1);
    reordered.splice(to, 0, item);
    return reordered;
  }

  if (source.parentId === null) return reorder(blocks, (block) => block.id);
  const children = blocks.find(({ id }) => id === source.parentId)?.children;
  if (!children) return blocks;
  const reordered = reorder(children, (id) => id);
  return reordered === children
    ? blocks
    : changeBlock(blocks, source.parentId, { children: reordered });
}
