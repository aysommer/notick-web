import { createUniqueId, onMount, Show, type JSX } from 'solid-js';
import { Icon } from '@/controls/icon';
import { t } from '@/i18n';

export function Modal(props: {
  title: string;
  class?: string;
  closeButton?: boolean;
  busy?: boolean;
  onClose: () => void;
  children: (close: () => void) => JSX.Element;
}) {
  const titleId = createUniqueId();
  let dialog!: HTMLDialogElement;
  let pressedBackdrop = false;
  const close = () => {
    if (!props.busy) dialog.close();
  };

  onMount(() => dialog.showModal());

  return (
    <dialog
      ref={(element) => {
        dialog = element;
      }}
      class="modal"
      aria-labelledby={titleId}
      onClose={props.onClose}
      onPointerDown={(event) => {
        pressedBackdrop = event.target === dialog;
      }}
      onClick={(event) => {
        if (pressedBackdrop && event.target === dialog) close();
        pressedBackdrop = false;
      }}
      onCancel={(event) => {
        if (props.busy) event.preventDefault();
      }}
    >
      <div class={`modal-box space-y-4 max-sm:px-4 ${props.class ?? ''}`}>
        <div class="flex items-center justify-between gap-3">
          <h2 id={titleId} class="min-w-0 text-lg font-semibold">
            {props.title}
          </h2>
          <Show when={props.closeButton}>
            <button
              type="button"
              class="btn btn-ghost btn-sm btn-square notick-touch-square"
              aria-label={t('Close')}
              onClick={close}
              autofocus
            >
              <Icon name="close" size={18} />
            </button>
          </Show>
        </div>
        {props.children(close)}
      </div>
    </dialog>
  );
}
