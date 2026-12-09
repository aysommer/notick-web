import { Link } from '@tanstack/solid-router';
import { createUniqueId, onCleanup, onMount, Show } from 'solid-js';
import { Icon } from '@/controls/icon';
import { t } from '@/i18n';
import { useOpenSettings } from '@/routes/settingsLocation';

export function WorkspaceMenu(props: { onNavigate: () => void; showSettings: boolean }) {
  const openSettings = useOpenSettings();
  const id = createUniqueId();
  let trigger!: HTMLButtonElement;
  let popup!: HTMLDivElement;

  function position() {
    const rect = trigger.getBoundingClientRect();
    popup.style.right = `${Math.max(8, window.innerWidth - rect.right)}px`;
    popup.style.bottom = `${window.innerHeight - rect.top + 4}px`;
  }

  function reposition() {
    if (popup.matches(':popover-open')) position();
  }

  onMount(() => window.addEventListener('resize', reposition));
  onCleanup(() => window.removeEventListener('resize', reposition));

  return (
    <>
      <button
        ref={(element) => {
          trigger = element;
        }}
        type="button"
        class="btn btn-ghost btn-sm btn-square notick-touch-square ml-auto shrink-0"
        aria-label={t('Workspace menu')}
        title={t('Workspace menu')}
        popovertarget={id}
      >
        <Icon name="more-horizontal" size={18} />
      </button>
      <div
        ref={(element) => {
          popup = element;
        }}
        id={id}
        popover="auto"
        class="fixed inset-auto m-0 min-w-36 rounded-box border border-base-300 bg-base-100 p-1 text-base-content shadow-lg"
        on:beforetoggle={(event: ToggleEvent) => {
          if (event.newState === 'open') position();
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          event.stopPropagation();
          event.preventDefault();
          popup.hidePopover();
          trigger.focus({ preventScroll: true });
        }}
      >
        <Show when={props.showSettings}>
          <button
            type="button"
            class="btn btn-ghost btn-sm w-full justify-start gap-2"
            aria-haspopup="dialog"
            autofocus
            onClick={() => {
              popup.hidePopover();
              props.onNavigate();
              openSettings();
            }}
          >
            <Icon name="settings" size={16} />
            {t('Settings')}
          </button>
        </Show>
        <Link
          to="/trash"
          class="btn btn-ghost btn-sm w-full justify-start gap-2"
          autofocus={!props.showSettings}
          onClick={() => {
            popup.hidePopover();
            props.onNavigate();
          }}
        >
          <Icon name="trash" size={16} />
          {t('Trash')}
        </Link>
      </div>
    </>
  );
}
