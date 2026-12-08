import { isMenuShortcut } from '@/controls/context-menu';
import { createEffect, createMemo, createSignal, lazy, on, Show, Suspense } from 'solid-js';
import { Portal } from 'solid-js/web';
import { Link, useParams } from '@tanstack/solid-router';
import { Icon } from '@/controls/icon';
import { firebaseConfig } from '@/account/firebaseConfig';
import { language, t } from '@/i18n';
import {
  canCreateFolder,
  canMoveFolder,
  folderHeight,
  folderTrail,
  pageLocations,
  type ItemDrop,
} from '@/services';
import { useNotesStore, useUiStore } from '@/store';
import {
  NewNoteButton,
  openWorkspaceContext,
  PageList,
  TemplatesButton,
  useFavoritePages,
} from '@/workspace';
import { SidebarList } from './SidebarList';
import type { WorkspaceTarget } from '@/types';
import { sidebarTree, type SidebarRow, type SidebarNote } from './sidebarRows';

const AccountMenu = lazy(() => import('@/account/AccountMenu'));

const rowClass = 'flex h-full min-w-0 flex-1 items-center gap-2 rounded-lg px-1 text-left text-sm';

export function Sidebar() {
  const hydrated = useNotesStore((state) => state.hydrated);
  const favorites = useFavoritePages();
  const params = useParams({ strict: false });
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen);
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  const [dragged, setDragged] = createSignal<WorkspaceTarget>();
  const [highlight, setHighlight] = createSignal<{
    id: string;
    kind: string;
    edge: 'before' | 'after' | 'inside';
  }>();
  const [pageDetails, setPageDetails] = createSignal<{
    target: WorkspaceTarget;
    anchor: HTMLElement;
  }>();
  const detailPage = () => {
    const target = pageDetails()?.target;
    if (target) return (target.kind === 'note' ? notes() : folders())[target.id];
  };
  const detailDate = () => {
    const page = detailPage();
    if (!page) return;
    const date = new Date(page.updatedAt ?? page.createdAt);
    return Number.isNaN(date.getTime()) ? undefined : date;
  };
  function detailEvents(target: WorkspaceTarget) {
    const show = (event: Event) => {
      if (!dragged() && event.currentTarget instanceof HTMLElement) {
        setPageDetails({ target, anchor: event.currentTarget });
      }
    };
    return {
      onPointerEnter: (event: PointerEvent) => {
        if (event.pointerType === 'mouse') show(event);
      },
      onPointerLeave: () => setPageDetails(undefined),
      onFocus: (event: FocusEvent) => {
        if (
          event.currentTarget instanceof HTMLElement &&
          event.currentTarget.matches(':focus-visible')
        )
          show(event);
      },
      onBlur: () => setPageDetails(undefined),
    };
  }
  const [expanded, setExpanded] = createSignal(new Set<string>());
  const closeOnMobile = () => {
    if (window.matchMedia('(max-width: 639px)').matches) setSidebarOpen(false);
  };
  const activePage = () => params().noteId ?? params().folderId;

  const sidebarNotes = createMemo<SidebarNote[]>(
    () =>
      Object.values(notes()).map(({ id, folderId, title, icon, order }) => ({
        id,
        folderId,
        title,
        icon,
        order,
      })),
    [],
    {
      equals: (previous, next) =>
        previous.length === next.length &&
        previous.every((item, index) => {
          const current = next[index];
          return (
            item.id === current.id &&
            item.folderId === current.folderId &&
            item.title === current.title &&
            item.icon === current.icon &&
            item.order === current.order
          );
        }),
    },
  );
  const locations = createMemo(() =>
    pageLocations(folders(), Object.fromEntries(sidebarNotes().map((page) => [page.id, page]))),
  );
  const height = createMemo(() => {
    const source = dragged();
    return source ? folderHeight(locations(), source.id) : 0;
  });
  const expandTrail = (id: string | null) => {
    const trail = folderTrail(locations(), id);
    if (trail.length) setExpanded((current) => new Set([...current, ...trail.map(({ id }) => id)]));
  };
  createEffect(
    on(activePage, (id) => {
      if (id && Object.hasOwn(locations(), id)) expandTrail(locations()[id].parentId);
    }),
  );
  const rows = createMemo(() =>
    hydrated() ? sidebarTree(folders(), sidebarNotes(), expanded()) : [],
  );

  function toggleFolder(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function clearDrag() {
    setDragged(undefined);
    setHighlight(undefined);
  }

  function startDrag(row: SidebarRow, event: DragEvent) {
    if (!event.dataTransfer) return;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-notick-item', row.item.id);
    setDragged({ kind: row.kind, id: row.item.id });
  }

  function destination(row: SidebarRow | null, element: HTMLElement, clientY: number) {
    const source = dragged();
    if (!source || (row?.item.id === source.id && row.kind === source.kind)) return;
    const rect = element.getBoundingClientRect();
    const relative = (clientY - rect.top) / rect.height;
    const edge =
      !row ||
      (row.kind === 'folder' && source.kind === 'note') ||
      (relative > 0.25 && relative < 0.75)
        ? 'inside'
        : relative < 0.5
          ? 'before'
          : 'after';
    const parentId = !row
      ? null
      : edge === 'inside'
        ? row.item.id
        : row.kind === 'folder'
          ? row.item.parentId
          : row.item.folderId;
    if (!canMoveFolder(locations(), source.id, parentId, height())) return;
    const target: ItemDrop = { parentId };
    if (row && edge !== 'inside' && row.kind === source.kind) {
      target.anchorId = row.item.id;
      target.after = edge === 'after';
    }
    return { target, edge, id: row?.item.id ?? '', kind: row?.kind ?? 'root' } as const;
  }

  function applyDrop(drop: ItemDrop) {
    const source = dragged();
    if (!source) return;
    if (useNotesStore.getState().dropItem(source, drop) && drop.parentId !== null) {
      expandTrail(drop.parentId);
    }
    clearDrag();
  }

  function dragTarget(row: SidebarRow | null, event: DragEvent) {
    if (!dragged() || !(event.currentTarget instanceof HTMLElement)) return;
    const drop = destination(row, event.currentTarget, event.clientY);
    if (!drop) {
      setHighlight(undefined);
      return;
    }
    event.preventDefault();
    if (event.type === 'drop') applyDrop(drop.target);
    else {
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      setHighlight(drop);
    }
  }

  function touchDrag(row: SidebarRow, event: PointerEvent) {
    if (event.pointerType !== 'touch' || !(event.currentTarget instanceof HTMLElement)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragged({ kind: row.kind, id: row.item.id });
  }

  function touchTarget(event: PointerEvent, drop = false) {
    if (event.pointerType !== 'touch' || !dragged()) return;
    const element = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-item-drop]');
    const row =
      element?.dataset.itemDrop === 'root'
        ? null
        : rows().find(
            (row) =>
              row.kind === element?.dataset.itemDrop && row.item.id === element?.dataset.itemId,
          );
    const target =
      element && row !== undefined ? destination(row, element, event.clientY) : undefined;
    if (drop) {
      if (target) applyDrop(target.target);
      clearDrag();
    } else {
      setHighlight(target);
      const list = element?.closest('nav');
      const rect = list?.getBoundingClientRect();
      if (list && rect && event.clientY < rect.top + 38) list.scrollTop -= 14;
      else if (list && rect && event.clientY > rect.bottom - 38) list.scrollTop += 14;
    }
  }

  return (
    <Show when={sidebarOpen()}>
      <button
        type="button"
        class="absolute inset-0 z-10 bg-black/45 sm:hidden"
        aria-label={t('Close page list')}
        tabIndex={-1}
        onClick={() => {
          setSidebarOpen(false);
          document.querySelector<HTMLElement>('[data-sidebar-toggle]')?.focus();
        }}
      />
      <aside
        id="workspace-sidebar"
        class="absolute inset-y-0 left-0 z-20 flex h-full w-72 max-w-[85vw] shrink-0 flex-col bg-[var(--notick-shell)] shadow-lg sm:static sm:w-60 sm:shadow-none"
      >
        <div class="flex items-center justify-between px-3 pt-2">
          <span class="text-sm font-medium">{t('Workspace')}</span>
          <div class="flex items-center gap-1">
            <Show when={hydrated()}>
              <TemplatesButton onCreated={closeOnMobile} />
            </Show>
            <NewNoteButton
              folderId={null}
              disabled={!hydrated()}
              iconOnly
              onCreated={closeOnMobile}
            />
          </div>
        </div>
        <Show when={hydrated() && favorites().length}>
          <nav aria-label={t('Favorites')} class="mt-3 max-h-[30%] shrink-0 overflow-y-auto px-2">
            <h2 class="px-2 py-1 text-xs font-medium text-base-content/65">{t('Favorites')}</h2>
            <PageList
              pages={favorites()}
              class="space-y-0.5"
              linkClass="flex min-h-9 min-w-0 items-center gap-2 rounded-lg px-2 text-sm hover:bg-(--notick-panel) aria-[current=page]:bg-(--notick-selection) max-sm:min-h-11"
              onOpen={closeOnMobile}
            />
          </nav>
        </Show>
        <SidebarList
          rows={rows()}
          emptyMessage={hydrated() ? t('No pages yet.') : undefined}
          onScroll={() => setPageDetails(undefined)}
        >
          {(row) => {
            const edge = () =>
              highlight()?.id === row.item.id && highlight()?.kind === row.kind
                ? highlight()?.edge
                : undefined;
            return (
              <div
                data-item-drop={row.kind}
                data-item-id={row.item.id}
                class="notick-page-row group relative flex h-full min-w-0 flex-1 items-center gap-0.5 rounded-lg px-1"
                classList={{
                  'bg-primary/20': edge() === 'inside',
                  'shadow-[inset_0_2px_var(--color-primary)]': edge() === 'before',
                  'shadow-[inset_0_-2px_var(--color-primary)]': edge() === 'after',
                }}
                onDragOver={(event) => dragTarget(row, event)}
                onDrop={(event) => dragTarget(row, event)}
              >
                <Show when={row.hasChildren}>
                  <button
                    type="button"
                    class="notick-page-chevron btn btn-ghost btn-xs btn-square notick-touch-square rounded-md"
                    aria-label={t('Toggle {name}', {
                      name: locations()[row.item.id]?.name || t('Untitled'),
                    })}
                    aria-expanded={expanded().has(row.item.id)}
                    onClick={() => toggleFolder(row.item.id)}
                  >
                    <Icon
                      name="chevron-right"
                      size={14}
                      class={expanded().has(row.item.id) ? 'rotate-90' : ''}
                    />
                  </button>
                </Show>
                {row.kind === 'folder' ? (
                  <Link
                    to="/folder/$folderId"
                    params={{ folderId: row.item.id }}
                    class={rowClass}
                    onClick={() => {
                      setPageDetails(undefined);
                      closeOnMobile();
                    }}
                    {...detailEvents({ kind: row.kind, id: row.item.id })}
                    aria-describedby={
                      pageDetails()?.target.id === row.item.id &&
                      pageDetails()?.target.kind === row.kind
                        ? 'sidebar-page-details'
                        : undefined
                    }
                    draggable={true}
                    onDragStart={(event) => {
                      setPageDetails(undefined);
                      startDrag(row, event);
                    }}
                    onDragEnd={clearDrag}
                    onContextMenu={(event) =>
                      openWorkspaceContext(event, { kind: row.kind, id: row.item.id })
                    }
                    onKeyDown={(event) => {
                      if (isMenuShortcut(event))
                        openWorkspaceContext(event, { kind: row.kind, id: row.item.id });
                    }}
                    data-row-link
                  >
                    <Icon name="file-text" class="shrink-0" size={14} />
                    <span class="truncate">{row.item.name}</span>
                  </Link>
                ) : (
                  <Link
                    to="/note/$noteId"
                    params={{ noteId: row.item.id }}
                    class={rowClass}
                    onClick={() => {
                      setPageDetails(undefined);
                      closeOnMobile();
                    }}
                    {...detailEvents({ kind: row.kind, id: row.item.id })}
                    aria-describedby={
                      pageDetails()?.target.id === row.item.id &&
                      pageDetails()?.target.kind === row.kind
                        ? 'sidebar-page-details'
                        : undefined
                    }
                    draggable={true}
                    onDragStart={(event) => {
                      setPageDetails(undefined);
                      startDrag(row, event);
                    }}
                    onDragEnd={clearDrag}
                    onContextMenu={(event) =>
                      openWorkspaceContext(event, { kind: row.kind, id: row.item.id })
                    }
                    onKeyDown={(event) => {
                      if (isMenuShortcut(event))
                        openWorkspaceContext(event, { kind: row.kind, id: row.item.id });
                    }}
                    data-row-link
                  >
                    <span class="shrink-0" aria-hidden="true">
                      {row.item.icon ?? '📄'}
                    </span>
                    <span class="truncate">{row.item.title || t('Untitled')}</span>
                  </Link>
                )}
                <div class="notick-page-actions flex shrink-0 items-center">
                  <NewNoteButton
                    folderId={row.item.id}
                    iconOnly
                    disabled={!canCreateFolder(locations(), row.item.id)}
                    class="btn btn-ghost btn-xs btn-square notick-touch-square rounded-md"
                    onCreated={() => {
                      expandTrail(row.item.id);
                      closeOnMobile();
                    }}
                  />
                  <button
                    type="button"
                    aria-label={t('More page actions')}
                    class="btn btn-ghost btn-xs btn-square notick-touch-square rounded-md"
                    onClick={(event) => {
                      setPageDetails(undefined);
                      openWorkspaceContext(event, { kind: row.kind, id: row.item.id });
                    }}
                  >
                    <Icon name="more-horizontal" size={14} />
                  </button>
                </div>
                <span
                  aria-hidden="true"
                  class="notick-sidebar-grip hidden size-11 shrink-0 touch-none items-center justify-center text-base-content/65"
                  onPointerDown={(event) => touchDrag(row, event)}
                  onPointerMove={(event) => touchTarget(event)}
                  onPointerUp={(event) => touchTarget(event, true)}
                  onPointerCancel={clearDrag}
                >
                  <Icon name="grip" size={16} />
                </span>
              </div>
            );
          }}
        </SidebarList>
        <Show
          when={
            hydrated() &&
            sidebarOpen() &&
            !dragged() &&
            pageDetails()?.anchor.isConnected &&
            detailDate()
          }
        >
          {(date) => {
            const rect = () => pageDetails()!.anchor.getBoundingClientRect();
            const content = () =>
              new Intl.DateTimeFormat(language(), {
                dateStyle: 'medium',
                timeStyle: 'short',
              }).format(date());
            return (
              <Portal>
                <div
                  id="sidebar-page-details"
                  role="tooltip"
                  class="pointer-events-none fixed z-50 w-max max-w-[calc(100vw-1rem)] rounded-box bg-[var(--notick-panel)] px-3 py-2 text-sm text-base-content shadow-lg"
                  style={{
                    left: `${Math.max(8, Math.min(rect().right + 8, window.innerWidth - 200))}px`,
                    top: `${Math.max(8, Math.min(rect().top, window.innerHeight - 80))}px`,
                  }}
                >
                  <div class="text-xs text-base-content/70">
                    {t(detailPage()?.updatedAt === undefined ? 'Created' : 'Last edited')}
                  </div>
                  <time dateTime={date().toISOString()}>{content()}</time>
                </div>
              </Portal>
            );
          }}
        </Show>
        <Show when={hydrated() && dragged()}>
          <div
            data-item-drop="root"
            class="mx-3 mb-2 rounded border border-dashed border-base-content/40 p-2 text-center text-sm"
            classList={{ 'bg-primary/20': highlight()?.kind === 'root' }}
            onDragOver={(event) => dragTarget(null, event)}
            onDrop={(event) => dragTarget(null, event)}
          >
            {t('Move to workspace root')}
          </div>
        </Show>
        <div class="flex h-[60px] shrink-0 items-center gap-1 px-3">
          <div class="flex min-w-0 flex-1 items-center">
            <Show when={firebaseConfig}>
              <Suspense>
                <AccountMenu onSettings={closeOnMobile} />
              </Suspense>
            </Show>
          </div>
          <Link
            to="/trash"
            class="btn btn-ghost btn-sm btn-square notick-touch-square shrink-0"
            aria-label={t('Trash')}
            title={t('Trash')}
            onClick={closeOnMobile}
          >
            <Icon name="trash" size={17} />
          </Link>
        </div>
      </aside>
    </Show>
  );
}
