import { isMenuShortcut } from '@/controls/context-menu';
import { openWorkspaceContext, useWorkspaceTags } from '@/workspace';
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { Link } from '@tanstack/solid-router';
import { Icon } from '@/controls/icon';
import { t } from '@/i18n';
import {
  highlightMatches,
  materializePages,
  searchExcerpt,
  searchWorkspaceNotes,
  tagKey,
} from '@/services';
import { useNotesStore } from '@/store';
import type { Note } from '@/types';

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

export function SearchDialog(props: { initialTag?: string; onClose: () => void }) {
  const titleId = createUniqueId();
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  const [query, setQuery] = createSignal('');
  const [selectedTags, setSelectedTags] = createSignal(props.initialTag ? [props.initialTag] : []);
  const [limit, setLimit] = createSignal(PAGE_SIZE);
  const tags = useWorkspaceTags();
  const remainingTags = () => {
    const keys = new Set(selectedTags().map(tagKey));
    return tags().filter((tag) => !keys.has(tagKey(tag)));
  };
  let dialog!: HTMLDialogElement;
  let input!: HTMLInputElement;

  const [textMatches, setTextMatches] = createSignal<
    Awaited<ReturnType<typeof searchWorkspaceNotes>>
  >([]);
  const [loadedNotes, setLoadedNotes] = createSignal<Record<string, Note>>({});
  const [indexing, setIndexing] = createSignal(false);
  const [searchFailed, setSearchFailed] = createSignal(false);
  createEffect(() => {
    const value = query().trim();
    setTextMatches([]);
    setIndexing(Boolean(value));
    setSearchFailed(false);
    if (!value) return;

    const request = new AbortController();
    onCleanup(() => request.abort());
    void materializePages(notes())
      .then(async (pages) => {
        if (request.signal.aborted) return [];
        setLoadedNotes(pages);
        return searchWorkspaceNotes(pages, value, request.signal);
      })
      .then((matches) => {
        if (!request.signal.aborted) setTextMatches(matches);
      })
      .catch(() => {
        if (!request.signal.aborted) setSearchFailed(true);
      })
      .finally(() => {
        if (!request.signal.aborted) setIndexing(false);
      });
  });

  const results = createMemo(() => {
    const value = query().trim();
    const required = selectedTags().map(tagKey);
    if (!value && !required.length) return [];

    const matchesTags = (tags: string[] | undefined) => {
      if (!required.length) return true;
      const keys = new Set(tags?.map(tagKey));
      return required.every((key) => keys.has(key));
    };
    const prefix = value.toLowerCase();
    const currentNotes = notes();
    const candidates = value
      ? textMatches()
      : Object.keys(currentNotes).map((id) => ({ id, terms: [] as string[] }));
    return [
      ...Object.values(folders())
        .filter(
          (folder) => folder.name.toLowerCase().startsWith(prefix) && matchesTags(folder.tags),
        )
        .map((item) => ({ kind: 'folder' as const, item })),
      ...candidates.flatMap(({ id, terms }) => {
        if (!Object.hasOwn(currentNotes, id) || !matchesTags(currentNotes[id].tags)) return [];
        return [
          {
            kind: 'note' as const,
            item: value ? (loadedNotes()[id] ?? currentNotes[id]) : currentNotes[id],
            terms: new Set(terms),
          },
        ];
      }),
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
            aria-label={t('Search pages')}
            placeholder={t('Search pages')}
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
        <Show when={tags().length || selectedTags().length}>
          <div class="flex shrink-0 flex-wrap items-center gap-2 px-2">
            <Show when={remainingTags().length}>
              <select
                class="select select-sm max-w-full"
                aria-label={t('Filter by tag')}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (!value) return;
                  setSelectedTags((current) => [...current, value]);
                  setLimit(PAGE_SIZE);
                  event.currentTarget.value = '';
                }}
              >
                <option value="">{t('Filter by tag')}</option>
                <For each={remainingTags()}>{(tag) => <option value={tag}>{tag}</option>}</For>
              </select>
            </Show>
            <For each={selectedTags()}>
              {(tag) => (
                <button
                  type="button"
                  class="btn btn-ghost btn-sm max-w-full gap-1 rounded-full bg-(--notick-panel)"
                  aria-label={t('Remove tag filter {tag}', { tag })}
                  onClick={() => {
                    setSelectedTags((current) => current.filter((name) => name !== tag));
                    setLimit(PAGE_SIZE);
                  }}
                >
                  <span class="truncate">{tag}</span>
                  <Icon name="close" class="shrink-0" size={12} />
                </button>
              )}
            </For>
          </div>
        </Show>
        <div class="min-h-0 overflow-y-auto overscroll-contain px-1 pb-1">
          <Show
            when={results().length}
            fallback={
              <p role="status" class="px-3 py-4 text-sm text-base-content/75">
                {t(
                  searchFailed()
                    ? 'Search is unavailable. Try again.'
                    : indexing()
                      ? 'Searching pages…'
                      : query().trim() || selectedTags().length
                        ? 'No matching pages.'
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
