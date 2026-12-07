import { createSignal, createUniqueId, onMount, type JSX } from 'solid-js';
import { t } from '@/i18n';

export function WorkspaceDialog(props: {
  title: string;
  submitLabel: string;
  destructive?: boolean;
  submitDisabled?: boolean;
  onClose: () => void;
  onSubmit: (data: FormData) => boolean | Promise<boolean>;
  children: JSX.Element;
}) {
  const titleId = createUniqueId();
  const [busy, setBusy] = createSignal(false);
  let dialog!: HTMLDialogElement;
  let pressedBackdrop = false;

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
        if (pressedBackdrop && event.target === dialog && !busy()) dialog.close();
        pressedBackdrop = false;
      }}
      onCancel={(event) => {
        if (busy()) event.preventDefault();
      }}
    >
      <form
        class="modal-box space-y-4 max-sm:px-4"
        aria-busy={busy()}
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy() || props.submitDisabled) return;
          const result = props.onSubmit(new FormData(event.currentTarget));
          if (typeof result === 'boolean') {
            if (result) dialog.close();
            return;
          }
          setBusy(true);
          try {
            if (await result) dialog.close();
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2 id={titleId} class="text-lg font-semibold">
          {props.title}
        </h2>
        {props.children}
        <div class="modal-action">
          <button
            type="button"
            class="btn btn-ghost"
            disabled={busy()}
            onClick={() => dialog.close()}
          >
            {t('Cancel')}
          </button>
          <button
            type="submit"
            disabled={busy() || props.submitDisabled}
            class="btn"
            classList={{
              'btn-error notick-destructive': props.destructive,
              'btn-primary': !props.destructive,
            }}
          >
            {props.submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
