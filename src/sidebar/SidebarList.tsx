import {
  createEffect,
  createMemo,
  createSignal,
  For,
  on,
  onCleanup,
  onMount,
  Show,
  type JSX,
} from 'solid-js';
import { createVirtualizer, defaultRangeExtractor } from '@tanstack/solid-virtual';
import type { SidebarRow } from './sidebarRows';

const ROW_HEIGHT = 32;
const VIRTUALIZE_AT = 100;
const rowKey = (row: SidebarRow) => row.kind + ':' + row.item.id;

export function SidebarList(props: {
  rows: SidebarRow[];
  emptyMessage: string;
  filter: string;
  children: (row: SidebarRow) => JSX.Element;
}) {
  let navigation!: HTMLElement;
  const [viewport, setViewport] = createSignal<HTMLElement>();
  const [focused, setFocused] = createSignal<string>();
  const keys = createMemo(() => props.rows.map(rowKey));
  const virtual = createVirtualizer({
    get count() {
      return props.rows.length > VIRTUALIZE_AT ? props.rows.length : 0;
    },
    get getScrollElement() {
      const element = viewport();
      return () => element ?? null;
    },
    get getItemKey() {
      const current = keys();
      return (index: number) => current[index] ?? index;
    },
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
    rangeExtractor: (range) => {
      const indexes = defaultRangeExtractor(range);
      const key = focused();
      if (key === undefined) return indexes;
      const index = props.rows.findIndex((row) => rowKey(row) === key);
      if (index >= 0 && !indexes.includes(index)) indexes.push(index);
      return indexes.sort((a, b) => a - b);
    },
  });

  onMount(() => {
    // Measure after the routed shell and its scroll container enter the layout.
    const frame = requestAnimationFrame(() => setViewport(navigation));
    onCleanup(() => cancelAnimationFrame(frame));
  });

  createEffect(
    on(
      () => props.filter,
      () => {
        navigation.scrollTop = 0;
      },
      { defer: true },
    ),
  );

  function onKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.matches('[data-row-link]')) return;
    const key = target.closest<HTMLElement>('[data-sidebar-row]')?.dataset.sidebarRow;
    const current = props.rows.findIndex((row) => rowKey(row) === key);
    if (current < 0) return;
    const commands: Record<string, number> = {
      ArrowUp: current - 1,
      ArrowDown: current + 1,
      Home: 0,
      End: props.rows.length - 1,
    };
    if (!Object.hasOwn(commands, event.key)) return;
    event.preventDefault();
    const index = Math.max(0, Math.min(props.rows.length - 1, commands[event.key]));
    const next = rowKey(props.rows[index]);
    if (props.rows.length > VIRTUALIZE_AT) virtual.scrollToIndex(index, { align: 'auto' });
    requestAnimationFrame(() => {
      viewport()
        ?.querySelector<HTMLElement>(
          '[data-sidebar-row="' + CSS.escape(next) + '"] [data-row-link]',
        )
        ?.focus();
    });
  }

  function renderRow(row: SidebarRow, top?: () => number) {
    return (
      <div
        data-sidebar-row={rowKey(row)}
        class="flex items-center"
        style={{
          height: `${ROW_HEIGHT}px`,
          'padding-inline-start': `min(${row.depth * 14}px, 50%)`,
          position: top === undefined ? undefined : 'absolute',
          width: '100%',
          transform: top === undefined ? undefined : `translateY(${top()}px)`,
        }}
        onFocusIn={() => setFocused(rowKey(row))}
        onFocusOut={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            setFocused(undefined);
        }}
      >
        {props.children(row)}
      </div>
    );
  }

  return (
    <nav
      ref={(element) => {
        navigation = element;
      }}
      class="mt-3 min-h-0 flex-1 overflow-y-auto px-2"
      aria-label="Workspace"
      onKeyDown={onKeyDown}
    >
      <Show
        when={props.rows.length}
        fallback={<p class="px-2 py-2 text-sm text-base-content/60">{props.emptyMessage}</p>}
      >
        <Show
          when={props.rows.length > VIRTUALIZE_AT}
          fallback={<For each={props.rows}>{(row) => renderRow(row)}</For>}
        >
          <div class="relative" style={{ height: `${virtual.getTotalSize()}px` }}>
            <For each={virtual.getVirtualItems()}>
              {(entry) => (
                <Show when={props.rows[entry.index]} keyed>
                  {(row) => renderRow(row, () => entry.start)}
                </Show>
              )}
            </For>
          </div>
        </Show>
      </Show>
    </nav>
  );
}
