import { createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import { Icon } from '@/controls/icon';

export interface ContextAction {
  label: string;
  icon?: string;
  disabled?: boolean;
  destructive?: boolean;
  run: () => void;
}

interface Menu {
  title: string;
  actions: ContextAction[];
  x: number;
  y: number;
  trigger: HTMLElement | null;
  mount?: HTMLElement;
}

const [menu, setMenu] = createSignal<Menu>();

export function isMenuShortcut(event: KeyboardEvent) {
  return event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10');
}

export function openContextMenu(
  event: MouseEvent | KeyboardEvent,
  title: string,
  actions: ContextAction[],
) {
  if (!actions.length) return;
  event.preventDefault();
  event.stopPropagation();
  const target = event.target instanceof Element ? event.target : null;
  const current = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
  const interactive = 'a, button, input, textarea, [tabindex]';
  const trigger =
    target?.closest<HTMLElement>(interactive) ??
    (current?.matches(interactive) ? current : current?.querySelector<HTMLElement>(interactive)) ??
    null;
  const rect = (trigger ?? current)?.getBoundingClientRect();
  const pointer = event instanceof MouseEvent && (event.clientX !== 0 || event.clientY !== 0);
  setMenu({
    title,
    actions,
    x: pointer ? event.clientX : (rect?.left ?? 0),
    y: pointer ? event.clientY : (rect?.bottom ?? 0),
    trigger,
    mount: current?.closest<HTMLElement>('dialog[open]') ?? undefined,
  });
}

function ContextPopup(props: { menu: Menu; onClose: () => void }) {
  let popup!: HTMLDivElement;
  const [position, setPosition] = createSignal({ x: props.menu.x, y: props.menu.y });

  const items = () => [
    ...popup.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'),
  ];
  function close(restoreFocus: boolean) {
    props.onClose();
    if (restoreFocus && props.menu.trigger?.isConnected)
      props.menu.trigger.focus({ preventScroll: true });
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    const choices = items();
    if (!choices.length) return;
    const index = choices.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === 'ArrowDown'
        ? (index + 1) % choices.length
        : event.key === 'ArrowUp'
          ? index <= 0
            ? choices.length - 1
            : index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? choices.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    event.stopPropagation();
    choices[next].focus();
  }

  onMount(() => {
    const rect = popup.getBoundingClientRect();
    const margin = 8;
    setPosition({
      x: Math.max(margin, Math.min(props.menu.x, window.innerWidth - rect.width - margin)),
      y: Math.max(margin, Math.min(props.menu.y, window.innerHeight - rect.height - margin)),
    });
    (items()[0] ?? popup).focus({ preventScroll: true });

    const pointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !popup.contains(event.target)) close(false);
    };
    const scroll = (event: Event) => {
      if (!(event.target instanceof Node) || !popup.contains(event.target)) close(false);
    };
    const resize = () => close(true);
    document.addEventListener('pointerdown', pointerDown, true);
    document.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', resize);
    onCleanup(() => {
      document.removeEventListener('pointerdown', pointerDown, true);
      document.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', resize);
    });
  });

  return (
    <Portal mount={props.menu.mount}>
      <div
        ref={(element) => {
          popup = element;
        }}
        role="menu"
        aria-label={props.menu.title}
        tabIndex={-1}
        class="fixed z-[100] max-h-[calc(100dvh-1rem)] min-w-44 max-w-[calc(100vw-1rem)] overflow-auto rounded-box border border-base-300 bg-base-100 p-1 text-base-content shadow-xl"
        style={{ left: position().x + 'px', top: position().y + 'px' }}
        onKeyDown={onKeyDown}
        onContextMenu={(event) => event.preventDefault()}
      >
        <For each={props.menu.actions}>
          {(action) => (
            <button
              type="button"
              role="menuitem"
              disabled={action.disabled}
              class="flex min-h-9 w-full items-center gap-2 rounded-field px-3 text-left text-sm hover:bg-base-200 focus-visible:bg-base-200 focus-visible:outline-none disabled:opacity-40"
              classList={{ 'text-error': action.destructive }}
              onClick={() => {
                close(true);
                action.run();
              }}
            >
              <Show when={action.icon}>
                {(icon) => <Icon name={icon()} size={16} class="shrink-0" />}
              </Show>
              {action.label}
            </button>
          )}
        </For>
      </div>
    </Portal>
  );
}

export function ContextMenuHost() {
  return (
    <Show when={menu()} keyed>
      {(current) => <ContextPopup menu={current} onClose={() => setMenu(undefined)} />}
    </Show>
  );
}
