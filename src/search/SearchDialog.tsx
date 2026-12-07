import { isMenuShortcut } from '@/controls/context-menu';
import { openWorkspaceContext } from '@/workspace';
import { createMemo, createSignal, createUniqueId, For, onCleanup, onMount, Show } from 'solid-js';
import { Link } from '@tanstack/solid-router';
import { Icon } from '@/controls/icon';
import { t } from '@/i18n';
import { createNoteSearch, highlightMatches, searchExcerpt } from '@/services';
import { useNotesStore } from '@/store';

const PAGE_SIZE = 30;

function Highlight(props: { text: string; terms: ReadonlySet<string> }) {
  return (
    <For each={highlightMatches(props.text, props.terms)}>
      {(part) =>
        part.match ? (
          <mark class="rounded-sm bg-primary/30 text-base-content">{part.text}</mark>
        ) : (
          part.text
        )
      }
    </For>
  );
}

export function SearchDialog(props: { onClose: () => void }) {
  const titleId = createUniqueId();
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  const [query, setQuery] = createSignal('');
  const [revision, setRevision] = createSignal(0);
  const [limit, setLimit] = createSignal(PAGE_SIZE);
  const search = createNoteSearch(useNotesStore.getState().notes);
  let dialog!: HTMLDialogElement;
  let input!: HTMLInputElement;

  onCleanup(
    useNotesStore.subscribe((next, previous) => {
      if (next.notes !== previous.notes && search.update(previous.notes, next.notes)) {
        setRevision((value) => value + 1);
      }
    }),
  );

  const results = createMemo(() => {
    const value = query().trim();
    if (!value) return [];
    revision();
    const prefix = value.toLowerCase();
    return [
      ...Object.values(folders())
        .filter((folder) => folder.name.toLowerCase().startsWith(prefix))
        .map((item) => ({ kind: 'folder' as const, item })),
      ...search
        .search(value)
        .flatMap(({ id, terms }) =>
          Object.hasOwn(notes(), id)
            ? [{ kind: 'note' as const, item: notes()[id], terms: new Set(terms) }]
            : [],
        ),
    ];
  });

  function onKeyDown(event: KeyboardEvent) {
    if (event.isComposing || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey)
      return;
    if (
      event.key !== 'ArrowDown' &&
      event.key !== 'ArrowUp' &&
      !(event.key === 'Enter' && event.target === input)
    )
      return;
    const links = Array.from(dialog.querySelectorAll<HTMLAnchorElement>('[data-search-result]'));
    if (!links.length) return;
    const current = links.findIndex((link) => link === event.target);
    if (event.target !== input && current < 0) return;
    event.preventDefault();
    if (event.key === 'Enter') links[0].click();
    else if (event.key === 'ArrowUp') (current > 0 ? links[current - 1] : input).focus();
    else links[Math.min(current + 1, links.length - 1)].focus();
  }

  onMount(() => {
    dialog.showModal();
    input.focus();
  });

  const rowClass =
    'flex min-h-11 items-start gap-3 rounded-2xl px-3 py-2 hover:bg-base-200 focus-visible:bg-base-200';

  return (
    <dialog
      ref={(element) => {
        dialog = element;
      }}
      class="modal"
      aria-labelledby={titleId}
      onClose={props.onClose}
      onKeyDown={onKeyDown}
      onClick={(event) => {
        if (event.target === dialog) dialog.close();
      }}
    >
      <div class="modal-box flex max-h-[85dvh] w-[calc(100%-1rem)] max-w-2xl flex-col gap-2 rounded-[1.65rem] bg-base-100 p-2 shadow-2xl sm:p-3">
        <h2 id={titleId} class="sr-only">
          {t('Search')}
        </h2>
        <div class="flex shrink-0 items-center gap-1 rounded-full bg-base-200 px-2 focus-within:ring-2 focus-within:ring-primary/50 sm:px-3">
          <span class="grid size-10 shrink-0 place-items-center text-base-content/75">
            <Icon name="search" size={20} />
          </span>
          <input
            ref={(element) => {
              input = element;
            }}
            type="search"
            class="notick-search-field min-h-12 w-full min-w-0 border-0 bg-transparent text-base text-base-content outline-none placeholder:text-base-content/75"
            aria-label={t('Search notes and folders')}
            placeholder={t('Search notes and folders')}
            onInput={(event) => {
              setQuery(event.currentTarget.value);
              setLimit(PAGE_SIZE);
            }}
          />
          <button
            type="button"
            class="btn btn-ghost btn-square notick-touch-square rounded-full"
            aria-label={t('Close search')}
            onClick={() => dialog.close()}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div class="min-h-0 overflow-y-auto overscroll-contain px-1 pb-1">
          <Show
            when={results().length}
            fallback={
              <p role="status" class="px-3 py-4 text-sm text-base-content/75">
                {t(
                  query().trim()
                    ? 'No matching notes or folders.'
                    : 'Enter a title or text to search.',
                )}
              </p>
            }
          >
            <ul>
              <For each={results().slice(0, limit())}>
                {(result) => (
                  <li>
                    {result.kind === 'folder' ? (
                      <Link
                        data-search-result
                        to="/folder/$folderId"
                        params={{ folderId: result.item.id }}
                        onContextMenu={(event) =>
                          openWorkspaceContext(event, { kind: result.kind, id: result.item.id })
                        }
                        onKeyDown={(event) => {
                          if (isMenuShortcut(event))
                            openWorkspaceContext(event, { kind: result.kind, id: result.item.id });
                        }}
                        class={rowClass}
                        onClick={() => dialog.close()}
                      >
                        <Icon name="folder" class="mt-1 shrink-0" size={16} />
                        <span class="min-w-0 break-words">
                          <mark class="rounded-sm bg-primary/30 text-base-content">
                            {result.item.name.slice(0, query().trim().length)}
                          </mark>
                          {result.item.name.slice(query().trim().length)}
                        </span>
                      </Link>
                    ) : (
                      <Link
                        data-search-result
                        to="/note/$noteId"
                        params={{ noteId: result.item.id }}
                        onContextMenu={(event) =>
                          openWorkspaceContext(event, { kind: result.kind, id: result.item.id })
                        }
                        onKeyDown={(event) => {
                          if (isMenuShortcut(event))
                            openWorkspaceContext(event, { kind: result.kind, id: result.item.id });
                        }}
                        class={rowClass}
                        onClick={() => dialog.close()}
                      >
                        <Icon name="file-text" class="mt-1 shrink-0" size={16} />
                        <span class="min-w-0">
                          <span class="block break-words font-medium">
                            <Highlight
                              text={result.item.title || t('Untitled')}
                              terms={result.terms}
                            />
                          </span>
                          <Show when={result.item.blocks.some((block) => block.text.trim())}>
                            <span class="block break-words text-sm text-base-content/75">
                              <Highlight
                                text={searchExcerpt(
                                  result.item.blocks.map(({ text }) => text).join(' '),
                                  result.terms,
                                )}
                                terms={result.terms}
                              />
                            </span>
                          </Show>
                        </span>
                      </Link>
                    )}
                  </li>
                )}
              </For>
            </ul>
            <Show when={results().length > limit()}>
              <button
                type="button"
                class="btn btn-ghost w-full"
                onClick={() => setLimit((value) => value + PAGE_SIZE)}
              >
                {t('Show more')}
              </button>
            </Show>
          </Show>
        </div>
      </div>
    </dialog>
  );
}
