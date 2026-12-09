import { createSignal, createUniqueId, For, onCleanup, onMount, Show } from 'solid-js';
import { Icon } from '@/controls/icon';

export interface DropdownOption {
  value: string;
  label: string;
}

export function Dropdown(props: {
  label: string;
  value?: string;
  options: DropdownOption[];
  onSelect: (value: string) => void;
  name?: string;
  class?: string;
  autofocus?: boolean;
  fitMenu?: boolean;
}) {
  const id = createUniqueId();
  const [open, setOpen] = createSignal(false);
  const [active, setActive] = createSignal(0);
  let trigger!: HTMLButtonElement;
  let list!: HTMLDivElement;
  let typed = '';
  let typedAt = 0;

  function position() {
    const rect = trigger.getBoundingClientRect();
    const viewport = window.visualViewport;
    const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight);
    const width = Math.min(
      window.innerWidth - 16,
      props.fitMenu ? Math.max(rect.width, 160) : rect.width,
    );
    list.style.width = width + 'px';
    list.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) + 'px';
    list.style.top = rect.bottom + 4 + 'px';
    list.style.maxHeight = Math.max(0, Math.min(256, bottom - rect.bottom - 12)) + 'px';
  }

  function focusOption(index: number) {
    setActive(index);
    list.children[index]?.scrollIntoView({ block: 'nearest' });
  }

  function pick(value: string) {
    list.hidePopover();
    trigger.focus({ preventScroll: true });
    props.onSelect(value);
  }

  function keydown(event: KeyboardEvent) {
    const options = props.options;
    if (!options.length) return;
    const last = options.length - 1;
    const index = active();
    if (event.key === 'Tab') {
      list.hidePopover();
      trigger.focus({ preventScroll: true });
      return;
    }
    if (event.key === 'Escape') {
      list.hidePopover();
      trigger.focus({ preventScroll: true });
    } else if (event.key === 'Enter' || event.key === ' ') {
      pick(options[index]?.value ?? options[0].value);
    } else if (event.key === 'ArrowDown') focusOption(Math.min(index + 1, last));
    else if (event.key === 'ArrowUp') focusOption(Math.max(index - 1, 0));
    else if (event.key === 'Home') focusOption(0);
    else if (event.key === 'End') focusOption(last);
    else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      typed = (now - typedAt > 600 ? '' : typed) + event.key.toLocaleLowerCase();
      typedAt = now;
      const match = options.findIndex(({ label }) => label.toLocaleLowerCase().startsWith(typed));
      if (match >= 0) focusOption(match);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }

  function refresh() {
    if (open()) position();
  }

  onMount(() => {
    window.addEventListener('scroll', refresh, true);
    window.addEventListener('resize', refresh);
    window.visualViewport?.addEventListener('resize', refresh);
  });
  onCleanup(() => {
    window.removeEventListener('scroll', refresh, true);
    window.removeEventListener('resize', refresh);
    window.visualViewport?.removeEventListener('resize', refresh);
  });

  return (
    <>
      <Show when={props.name}>
        <input type="hidden" name={props.name} value={props.value ?? ''} />
      </Show>
      <button
        ref={(element) => {
          trigger = element;
        }}
        type="button"
        class={props.class ?? 'select w-full text-left'}
        aria-label={props.label}
        aria-haspopup="listbox"
        aria-controls={id}
        aria-expanded={open()}
        popovertarget={id}
        disabled={!props.options.length}
        autofocus={props.autofocus}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          event.stopPropagation();
          if (!list.matches(':popover-open')) list.showPopover();
        }}
      >
        <span class="truncate">
          {props.options.find(({ value }) => value === props.value)?.label ?? props.label}
        </span>
      </button>
      <div
        ref={(element) => {
          list = element;
        }}
        id={id}
        popover="auto"
        role="listbox"
        aria-label={props.label}
        aria-activedescendant={id + '-' + active()}
        tabIndex={-1}
        class="fixed inset-auto m-0 overflow-y-auto overscroll-contain rounded-box border border-base-300 bg-base-100 p-1 text-sm text-base-content shadow-lg"
        on:beforetoggle={(event: ToggleEvent) => {
          if (event.newState !== 'open') return;
          if (window.innerHeight - trigger.getBoundingClientRect().bottom < 100) {
            trigger.scrollIntoView({ block: 'center', inline: 'nearest' });
          }
          position();
          setActive(
            Math.max(
              0,
              props.options.findIndex(({ value }) => value === props.value),
            ),
          );
          typed = '';
        }}
        on:toggle={(event: ToggleEvent) => {
          setOpen(event.newState === 'open');
          if (event.newState === 'open') {
            list.focus({ preventScroll: true });
            focusOption(active());
          }
        }}
        onKeyDown={keydown}
      >
        <For each={props.options}>
          {(option, index) => (
            <div
              id={id + '-' + index()}
              role="option"
              aria-selected={option.value === props.value}
              data-value={option.value}
              class="flex min-h-9 cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-(--notick-selection)"
              classList={{ 'bg-(--notick-panel)': index() === active() }}
              onPointerMove={() => setActive(index())}
              onClick={() => pick(option.value)}
            >
              <span class="grid size-4 shrink-0 place-items-center">
                <Show when={option.value === props.value}>
                  <Icon name="check" size={14} />
                </Show>
              </span>
              <span class="min-w-0 break-words">{option.label}</span>
            </div>
          )}
        </For>
      </div>
    </>
  );
}
