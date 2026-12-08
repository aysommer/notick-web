import { isMenuShortcut, openContextMenu } from '@/controls/context-menu';
import { createEffect, createMemo, createSignal, For, Show } from 'solid-js';
import { blockCommands } from '@/blocks';
import { Icon } from '@/controls/icon';
import { t } from '@/i18n';
import { PageTags, WorkspaceLinkPicker } from '@/workspace';
import { createId } from '@/services';
import { useNotesStore } from '@/store';
import type { Block, BlockType, WorkspaceTarget } from '@/types';
import { BlockInput } from './BlockInput';
import {
  changeBlock,
  getBlockRows,
  insertAfter,
  mergeBlocks,
  moveOut,
  moveUnder,
  reorderBlock,
} from './blockTree';
import { textareaSize } from './textareaSize';

interface Bookmark {
  id: string;
  start: number;
  end: number;
}

interface Snapshot {
  blocks: Block[];
  focus: Bookmark | null;
}

function makeBlock(type: BlockType = 'paragraph', text = ''): Block {
  return { id: createId(), type, text };
}

function getBookmark(id: string, element: HTMLElement): Bookmark {
  return element instanceof HTMLTextAreaElement
    ? { id, start: element.selectionStart, end: element.selectionEnd }
    : { id, start: 0, end: 0 };
}

export function BlockEditor(props: { noteId: string }) {
  const notes = useNotesStore((state) => state.notes);
  const rename = useNotesStore((state) => state.renameNote);
  const saveBlocks = useNotesStore((state) => state.updateNoteBlocks);
  const note = () => notes()[props.noteId];
  const initialBlock = makeBlock();
  const blocks = createMemo(() => (note()?.blocks.length ? note().blocks : [initialBlock]));
  const byId = createMemo(() => new Map(blocks().map((block) => [block.id, block])));
  const [collapsed, setCollapsed] = createSignal(new Set<string>());
  const rows = createMemo(() => getBlockRows(blocks(), collapsed()), undefined, {
    equals: (previous, next) =>
      previous.length === next.length &&
      previous.every((row, index) => {
        const current = next[index];
        return (
          row.id === current.id &&
          row.parentId === current.parentId &&
          row.depth === current.depth &&
          row.number === current.number
        );
      }),
  });
  const rowById = createMemo(() => new Map(rows().map((row) => [row.id, row])));
  const [active, setActive] = createSignal<string | null>(null);
  const [slashDismissed, setSlashDismissed] = createSignal(false);
  const [picker, setPicker] = createSignal<string>();
  const [option, setOption] = createSignal(0);
  const [linkRequest, setLinkRequest] = createSignal<{ before: Bookmark; replace: boolean }>();
  const [blockActions, setBlockActions] = createSignal<string>();
  const [dragged, setDragged] = createSignal<string>();
  const [dropTarget, setDropTarget] = createSignal<{ id: string; after: boolean }>();
  const history: Snapshot[] = [];
  const future: Snapshot[] = [];
  let typing: { id: string; at: number; end: number } | null = null;
  let inputBookmark: Bookmark | null = null;
  let editor: HTMLDivElement;

  const commands = createMemo(() => {
    const id = active();
    if (id !== null && picker() === id) return blockCommands;
    const block = id === null ? undefined : byId().get(id);
    if (!block || slashDismissed() || !/^\/[^\n]*$/.test(block.text)) return [];
    const query = block.text.slice(1).trim().toLowerCase();
    return blockCommands.filter(
      ({ label }) => label.toLowerCase().includes(query) || t(label).toLowerCase().includes(query),
    );
  });

  function expand(id: string) {
    if (!collapsed().has(id)) return;
    const next = new Set(collapsed());
    next.delete(id);
    setCollapsed(next);
  }

  function focus(bookmark: Bookmark) {
    if (!rowById().has(bookmark.id)) {
      const allRows = new Map(getBlockRows(blocks()).map((row) => [row.id, row]));
      let parent = allRows.get(bookmark.id)?.parentId ?? null;
      while (parent !== null) {
        expand(parent);
        parent = allRows.get(parent)?.parentId ?? null;
      }
    }
    queueMicrotask(() => {
      const row = editor.querySelector('[data-block-id="' + CSS.escape(bookmark.id) + '"]');
      const element = row?.querySelector<HTMLElement>('[data-block-input]');
      element?.focus();
      if (element instanceof HTMLTextAreaElement) {
        element.setSelectionRange(bookmark.start, bookmark.end);
      }
    });
  }

  function commit(next: Block[], before: Bookmark | null, after?: Bookmark, input?: Bookmark) {
    const now = Date.now();
    if (
      !input ||
      !typing ||
      now - typing.at > 750 ||
      typing.id !== input.id ||
      typing.end !== before?.start
    ) {
      history.push({ blocks: blocks(), focus: before });
      if (history.length > 100) history.shift();
    }
    typing = input ? { id: input.id, at: now, end: input.end } : null;
    future.length = 0;
    saveBlocks(props.noteId, next);
    if (after) focus(after);
  }

  function restore(source: Snapshot[], destination: Snapshot[], current: Bookmark) {
    typing = null;
    const snapshot = source.pop();
    if (!snapshot) return;
    destination.push({ blocks: blocks(), focus: current });
    saveBlocks(props.noteId, snapshot.blocks);
    setSlashDismissed(true);
    if (snapshot.focus) focus(snapshot.focus);
    else if (!byId().has(current.id))
      editor.querySelector<HTMLElement>('[data-block-input]')?.focus();
  }

  function chooseCommand(id: string, type: BlockType, before: Bookmark) {
    const block = byId().get(id);
    const row = rowById().get(id);
    if (!block || !row) return;
    const insert =
      picker() === id &&
      Boolean(block.text.trim() || block.type === 'divider' || block.type === 'link');
    setPicker(undefined);
    if (type === 'link') {
      setSlashDismissed(true);
      setLinkRequest({ before, replace: !insert });
      return;
    }
    const selected = makeBlock(type);
    if (type === 'toDoList') selected.checked = false;
    const next = insert
      ? insertAfter(blocks(), row, selected)
      : changeBlock(blocks(), id, { type, text: '', checked: selected.checked });
    const selectedId = insert ? selected.id : id;
    if (type === 'divider') {
      const paragraph = makeBlock();
      commit(insertAfter(next, { ...row, id: selectedId }, paragraph), before, {
        id: paragraph.id,
        start: 0,
        end: 0,
      });
    } else {
      commit(next, before, { id: selectedId, start: 0, end: 0 });
    }
  }

  function insertReference(
    before: Bookmark,
    target: WorkspaceTarget,
    label: string,
    replace: boolean,
  ) {
    const row = rowById().get(before.id);
    if (!row) return false;
    if (!replace) {
      const link = { ...makeBlock('link', label), target };
      commit(insertAfter(blocks(), row, link), before, { id: link.id, start: 0, end: 0 });
      return true;
    }
    const updated = changeBlock(blocks(), before.id, {
      type: 'link',
      text: label,
      target,
      checked: undefined,
    });
    const next = makeBlock();
    commit(insertAfter(updated, row, next), before, { id: next.id, start: 0, end: 0 });
    return true;
  }

  function onInput(id: string, element: HTMLTextAreaElement) {
    setPicker(undefined);
    const block = byId().get(id);
    const after = getBookmark(id, element);
    const before = inputBookmark?.id === id ? inputBookmark : after;
    inputBookmark = null;
    if (!block || block.text === element.value) return;
    commit(changeBlock(blocks(), id, { text: element.value }), before, undefined, after);
    setSlashDismissed(false);
    setOption(0);
  }

  function onKeyDown(id: string, event: KeyboardEvent, element: HTMLElement) {
    if (event.isComposing || event.key === 'Process') return;
    const block = byId().get(id);
    const row = rowById().get(id);
    if (!block || !row) return;
    const before = getBookmark(id, element);
    const key = event.key.toLowerCase();

    if ((event.ctrlKey || event.metaKey) && !event.altKey && (key === 'z' || key === 'y')) {
      event.preventDefault();
      if (key === 'y' || event.shiftKey) restore(future, history, before);
      else restore(history, future, before);
      return;
    }

    const choices = commands();
    if (choices.length && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setOption((value) => (value + choices.length + step) % choices.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Escape') {
        event.preventDefault();
        if (event.key === 'Enter') chooseCommand(id, choices[option()].type, before);
        else {
          setPicker(undefined);
          setSlashDismissed(true);
        }
        return;
      }
    }

    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const visible = rows();
    const index = visible.findIndex((entry) => entry.id === id);
    let previousIndex = index - 1;
    while (previousIndex >= 0 && visible[previousIndex].parentId !== row.parentId) previousIndex--;
    const sibling = visible[previousIndex];
    const previous = sibling === undefined ? undefined : byId().get(sibling.id);
    const atStart = before.start === 0 && before.end === 0;

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      const type =
        block.type === 'bulletedList' || block.type === 'numberedList' || block.type === 'toDoList'
          ? block.type
          : 'paragraph';
      const next = makeBlock(type, block.text.slice(before.end));
      commit(
        insertAfter(
          changeBlock(blocks(), id, { text: block.text.slice(0, before.start) }),
          row,
          next,
        ),
        before,
        {
          id: next.id,
          start: 0,
          end: 0,
        },
      );
    } else if (event.key === 'Backspace' && !event.shiftKey && atStart) {
      if (block.type === 'link') {
        event.preventDefault();
        commit(changeBlock(blocks(), id, { type: 'paragraph', target: undefined }), before, before);
      } else if (previous && previous.type !== 'divider' && previous.type !== 'link') {
        event.preventDefault();
        commit(mergeBlocks(blocks(), previous, block, row), before, {
          id: previous.id,
          start: previous.text.length,
          end: previous.text.length,
        });
      } else if (block.type === 'divider') {
        event.preventDefault();
        commit(changeBlock(blocks(), id, { type: 'paragraph' }), before, before);
      } else if ((previous?.type === 'divider' || previous?.type === 'link') && sibling) {
        event.preventDefault();
        const merged = mergeBlocks(blocks(), previous, block, row);
        commit(
          changeBlock(merged, previous.id, {
            type: block.type,
            checked: block.checked,
            target: undefined,
          }),
          before,
          {
            id: previous.id,
            start: 0,
            end: 0,
          },
        );
      }
    } else if (event.key === 'Tab') {
      if (event.shiftKey && row.parentId !== null) {
        const parent = rowById().get(row.parentId);
        if (!parent) return;
        event.preventDefault();
        commit(moveOut(blocks(), row, parent), before, before);
      } else if (!event.shiftKey && previous && previous.type !== 'divider') {
        event.preventDefault();
        expand(previous.id);
        commit(moveUnder(blocks(), row, previous), before, before);
      }
    } else if (
      !event.shiftKey &&
      before.start === before.end &&
      (event.key === 'ArrowUp' || event.key === 'ArrowDown')
    ) {
      const up = event.key === 'ArrowUp';
      const target = visible[index + (up ? -1 : 1)];
      if (!target) return;
      const targetText = byId().get(target.id)?.text ?? '';
      const offset = up ? targetText.length : 0;
      const move = () => focus({ id: target.id, start: offset, end: offset });
      const singleLine =
        element instanceof HTMLTextAreaElement &&
        element.scrollHeight <= Math.ceil(parseFloat(getComputedStyle(element).lineHeight));
      if (singleLine || (up ? atStart : before.end === block.text.length)) {
        event.preventDefault();
        move();
      } else {
        requestAnimationFrame(() => {
          if (document.activeElement === element && getBookmark(id, element).start === before.start)
            move();
        });
      }
    }
  }

  function handleDropTarget(id: string, event: DragEvent) {
    const sourceId = dragged();
    const source = sourceId === undefined ? undefined : rowById().get(sourceId);
    const target = rowById().get(id);
    if (!source || !target || source.id === id || source.parentId !== target.parentId) {
      setDropTarget(undefined);
      return;
    }
    if (!(event.currentTarget instanceof HTMLElement)) return;
    event.preventDefault();
    const { top, height } = event.currentTarget.getBoundingClientRect();
    const after = event.clientY > top + height / 2;
    if (event.type === 'dragover') {
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      setDropTarget({ id, after });
      return;
    }
    const next = reorderBlock(blocks(), source, target, after);
    if (next !== blocks()) commit(next, { id: source.id, start: 0, end: 0 });
    setDragged(undefined);
    setDropTarget(undefined);
  }

  function siblingOf(id: string, after: boolean) {
    const source = rowById().get(id);
    if (!source) return;
    const siblings = rows().filter(({ parentId }) => parentId === source.parentId);
    return siblings[siblings.findIndex((row) => row.id === id) + (after ? 1 : -1)];
  }

  function runBlockAction(id: string, action: 'up' | 'down' | 'indent' | 'outdent' | 'link') {
    const source = rowById().get(id);
    if (!source) return;
    const before = { id, start: 0, end: 0 };
    setBlockActions(undefined);
    if (action === 'link') {
      setLinkRequest({ before, replace: false });
      return;
    }
    if (action === 'outdent') {
      const parent = source.parentId === null ? undefined : rowById().get(source.parentId);
      if (parent) commit(moveOut(blocks(), source, parent), before, before);
      return;
    }
    const target = siblingOf(id, action === 'down');
    if (!target) return;
    if (action === 'indent') {
      const parent = byId().get(target.id);
      if (!parent || parent.type === 'divider') return;
      expand(parent.id);
      commit(moveUnder(blocks(), source, parent), before, before);
      return;
    }
    const next = reorderBlock(blocks(), source, target, action === 'down');
    if (next !== blocks()) commit(next, before);
  }

  function openPicker(id: string) {
    setPicker((current) => (current === id ? undefined : id));
    setBlockActions(undefined);
    setOption(0);
    focus({ id, start: 0, end: 0 });
  }

  function blockOperations(id: string) {
    const previous = siblingOf(id, false);
    return [
      {
        label: t('Move up'),
        icon: 'arrow-up',
        disabled: !previous,
        run: () => runBlockAction(id, 'up'),
      },
      {
        label: t('Move down'),
        icon: 'arrow-down',
        disabled: !siblingOf(id, true),
        run: () => runBlockAction(id, 'down'),
      },
      {
        label: t('Indent'),
        icon: 'indent',
        disabled: !previous || byId().get(previous.id)?.type === 'divider',
        run: () => runBlockAction(id, 'indent'),
      },
      {
        label: t('Outdent'),
        icon: 'outdent',
        disabled: rowById().get(id)?.parentId === null,
        run: () => runBlockAction(id, 'outdent'),
      },
      {
        label: t('Insert link'),
        icon: 'link',
        disabled: false,
        run: () => runBlockAction(id, 'link'),
      },
    ];
  }

  function openBlockContext(event: MouseEvent | KeyboardEvent, id: string) {
    const actions = blockOperations(id);
    actions.push({
      label: t('Add block'),
      icon: 'plus',
      disabled: false,
      run: () => openPicker(id),
    });
    setBlockActions(undefined);
    openContextMenu(event, t('Block actions'), actions);
  }

  function moveWithKeyboard(id: string, event: KeyboardEvent) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    runBlockAction(id, event.key === 'ArrowDown' ? 'down' : 'up');
    const handle = event.currentTarget;
    if (handle instanceof HTMLElement) queueMicrotask(() => handle.focus());
  }

  return (
    <div
      ref={(element) => {
        editor = element;
      }}
      class="space-y-1"
    >
      <textarea
        ref={(element) => {
          const fit = textareaSize(element);
          createEffect(() => {
            const title = note()?.title ?? '';
            if (element.value !== title) element.value = title;
            fit();
          });
        }}
        rows={1}
        aria-label={t('Page title')}
        placeholder={t('Untitled')}
        class="notick-block-input notick-note-title mb-2 w-full rounded bg-transparent text-3xl font-semibold outline-none sm:text-4xl"
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.isComposing) event.preventDefault();
        }}
        onInput={(event) => {
          const field = event.currentTarget;
          const title = field.value.replace(/\n/g, ' ');
          if (field.value !== title) {
            const { selectionStart, selectionEnd } = field;
            field.value = title;
            field.setSelectionRange(selectionStart, selectionEnd);
          }
          rename(props.noteId, title);
        }}
      />
      <PageTags target={{ kind: 'note', id: props.noteId }} class="mb-5" />
      <For each={rows().map(({ id }) => id)}>
        {(id) => {
          const block = createMemo(() => byId().get(id)!);
          const row = () => rowById().get(id)!;
          return (
            <div
              data-block-id={id}
              data-block-type={block().type}
              class="notick-block-row relative"
              style={{ 'padding-inline-start': `min(${row().depth * 24}px, 40%)` }}
              onContextMenu={(event) => openBlockContext(event, id)}
              onKeyDown={(event) => {
                if (isMenuShortcut(event)) openBlockContext(event, id);
              }}
              onDragOver={(event) => handleDropTarget(id, event)}
              onDrop={(event) => handleDropTarget(id, event)}
              onDragLeave={(event) => {
                if (
                  dropTarget()?.id === id &&
                  !event.currentTarget.contains(event.relatedTarget as Node | null)
                ) {
                  setDropTarget(undefined);
                }
              }}
            >
              <Show when={dropTarget()?.id === id && dropTarget()}>
                {(target) => (
                  <span
                    aria-hidden="true"
                    class="pointer-events-none absolute end-0 h-0.5 rounded bg-primary"
                    style={{ 'inset-inline-start': `min(${row().depth * 24}px, 40%)` }}
                    classList={{ 'bottom-0': target().after, 'top-0': !target().after }}
                  />
                )}
              </Show>
              <div class="relative flex items-start">
                <div class="notick-block-gutter absolute end-full top-0 flex items-start gap-1 pe-1">
                  <button
                    type="button"
                    class="btn btn-ghost btn-xs btn-square notick-touch-square notick-block-control text-base-content/70"
                    aria-label={t('Add block')}
                    aria-expanded={picker() === id}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => openPicker(id)}
                  >
                    <Icon name="plus" size={16} />
                  </button>
                  <button
                    type="button"
                    draggable={true}
                    class="btn btn-ghost btn-xs btn-square notick-touch-square notick-block-control notick-block-handle cursor-grab"
                    aria-label={t('Block actions')}
                    aria-expanded={blockActions() === id}
                    onClick={() => setBlockActions((current) => (current === id ? undefined : id))}
                    title={t('Drag or use the up and down arrow keys')}
                    onDragStart={(event) => {
                      if (!event.dataTransfer) return;
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('application/x-notick-block', id);
                      setBlockActions(undefined);
                      setDragged(id);
                    }}
                    onDragEnd={() => {
                      setDragged(undefined);
                      setDropTarget(undefined);
                    }}
                    onKeyDown={(event) => moveWithKeyboard(id, event)}
                  >
                    <Icon name="grip" size={14} />
                  </button>
                </div>
                <BlockInput
                  block={block()}
                  number={row().number}
                  expanded={!collapsed().has(id)}
                  onFocus={() => {
                    setBlockActions(undefined);
                    setActive(id);
                    setSlashDismissed(false);
                    setOption(0);
                  }}
                  onBlur={() => {
                    if (active() === id) setActive(null);
                    if (picker() === id) setPicker(undefined);
                    typing = null;
                    inputBookmark = null;
                  }}
                  onBeforeInput={(element) => {
                    inputBookmark = getBookmark(id, element);
                  }}
                  onInput={(element) => onInput(id, element)}
                  onKeyDown={(event, element) => onKeyDown(id, event, element)}
                  onCheck={(checked) =>
                    commit(changeBlock(blocks(), id, { checked }), { id, start: 0, end: 0 })
                  }
                  onToggle={() => {
                    if (collapsed().has(id)) expand(id);
                    else setCollapsed(new Set([...collapsed(), id]));
                  }}
                />
              </div>
              <Show when={blockActions() === id}>
                <div
                  class="absolute left-0 z-20 mt-1 flex w-52 max-w-full flex-col rounded-box bg-[var(--notick-panel)] p-1 shadow-lg"
                  aria-label={t('Block actions')}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      event.stopPropagation();
                      const handle =
                        event.currentTarget.parentElement?.querySelector<HTMLElement>(
                          '.notick-block-handle',
                        );
                      setBlockActions(undefined);
                      handle?.focus();
                    }
                  }}
                >
                  <For each={blockOperations(id)}>
                    {(action) => (
                      <button
                        type="button"
                        class="btn btn-ghost btn-sm justify-start"
                        disabled={action.disabled}
                        onClick={action.run}
                      >
                        {action.label}
                      </button>
                    )}
                  </For>
                </div>
              </Show>
              <Show when={active() === id && commands().length}>
                <div
                  role="group"
                  aria-label={t('Insert block')}
                  class="absolute left-0 z-10 mt-1 max-h-56 w-52 max-w-[calc(100%-2rem)] overflow-y-auto rounded-box bg-[var(--notick-panel)] p-1 shadow-lg"
                >
                  <For each={commands()}>
                    {(command, index) => (
                      <button
                        type="button"
                        class="btn btn-ghost btn-sm w-full justify-start gap-2 text-start"
                        classList={{ 'btn-active': index() === option() }}
                        ref={(element) =>
                          createEffect(() => {
                            if (index() === option())
                              queueMicrotask(() => element.scrollIntoView({ block: 'nearest' }));
                          })
                        }
                        onPointerDown={(event) => event.preventDefault()}
                        onClick={() => {
                          const element = document.activeElement;
                          if (element instanceof HTMLElement)
                            chooseCommand(id, command.type, getBookmark(id, element));
                        }}
                      >
                        <Icon name={command.icon} size={16} class="shrink-0 opacity-75" />
                        {t(command.label)}
                      </button>
                    )}
                  </For>
                </div>
              </Show>
            </div>
          );
        }}
      </For>
      <Show when={linkRequest()} keyed>
        {(request) => (
          <WorkspaceLinkPicker
            onClose={() => {
              setLinkRequest(undefined);
              setSlashDismissed(true);
            }}
            onPick={(target, label) =>
              insertReference(request.before, target, label, request.replace)
            }
          />
        )}
      </Show>
    </div>
  );
}
