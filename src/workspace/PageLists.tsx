import { createMemo, For } from 'solid-js';
import { Link } from '@tanstack/solid-router';
import { Icon } from '@/controls/icon';
import { isMenuShortcut } from '@/controls/context-menu';
import { t } from '@/i18n';
import { getWorkspacePage, type WorkspacePage } from '@/services';
import { useNotesStore, useUiStore } from '@/store';
import type { WorkspaceTarget } from '@/types';
import { openWorkspaceContext } from './WorkspaceItemContext';

interface PageSummary extends WorkspaceTarget {
  title: string;
  icon?: string;
}

function summarize(page: WorkspacePage): PageSummary {
  return 'blocks' in page
    ? { kind: 'note', id: page.id, title: page.title, icon: page.icon }
    : { kind: 'folder', id: page.id, title: page.name };
}

function unchanged(previous: PageSummary[], next: PageSummary[]) {
  return (
    previous.length === next.length &&
    previous.every((page, index) => {
      const other = next[index];
      return (
        page.id === other.id &&
        page.kind === other.kind &&
        page.icon === other.icon &&
        page.title === other.title
      );
    })
  );
}

export function useFavoritePages() {
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  return createMemo(
    () =>
      [...Object.values(notes()), ...Object.values(folders())]
        .filter((page) => page.favorite)
        .map(summarize)
        .sort((a, b) => a.title.localeCompare(b.title)),
    [],
    { equals: unchanged },
  );
}

export function useRecentPages() {
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  const recent = useUiStore((state) => state.recent);
  return createMemo(
    () =>
      recent().flatMap((target) => {
        const page = getWorkspacePage(notes(), folders(), target);
        return page ? [summarize(page)] : [];
      }),
    [],
    { equals: unchanged },
  );
}

export function PageList(props: {
  pages: PageSummary[];
  class?: string;
  linkClass: string;
  onOpen?: () => void;
}) {
  return (
    <ul class={props.class}>
      <For each={props.pages}>
        {(page) => {
          const events = {
            onClick: () => props.onOpen?.(),
            onContextMenu: (event: MouseEvent) => openWorkspaceContext(event, page),
            onKeyDown: (event: KeyboardEvent) => {
              if (isMenuShortcut(event)) openWorkspaceContext(event, page);
            },
          };
          const label = () => (
            <>
              {page.icon ? (
                <span class="shrink-0" aria-hidden="true">
                  {page.icon}
                </span>
              ) : (
                <Icon name="file-text" class="shrink-0 text-base-content/65" size={16} />
              )}
              <span class="min-w-0 truncate">{page.title || t('Untitled')}</span>
            </>
          );
          return (
            <li class="min-w-0">
              {page.kind === 'note' ? (
                <Link
                  to="/note/$noteId"
                  params={{ noteId: page.id }}
                  class={props.linkClass}
                  {...events}
                >
                  {label()}
                </Link>
              ) : (
                <Link
                  to="/folder/$folderId"
                  params={{ folderId: page.id }}
                  class={props.linkClass}
                  {...events}
                >
                  {label()}
                </Link>
              )}
            </li>
          );
        }}
      </For>
    </ul>
  );
}
