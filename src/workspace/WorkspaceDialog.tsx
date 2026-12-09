import { createSignal, type JSX } from 'solid-js';
import { t } from '@/i18n';
import { Modal } from './Modal';

export function WorkspaceDialog(props: {
  title: string;
  submitLabel: string;
  destructive?: boolean;
  submitDisabled?: boolean;
  onClose: () => void;
  onSubmit: (data: FormData) => boolean | Promise<boolean>;
  children: JSX.Element;
}) {
  const [busy, setBusy] = createSignal(false);
  return (
    <Modal title={props.title} busy={busy()} onClose={props.onClose}>
      {(close) => (
        <form
          class="space-y-4"
          aria-busy={busy()}
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy() || props.submitDisabled) return;
            const result = props.onSubmit(new FormData(event.currentTarget));
            if (typeof result === 'boolean') {
              if (result) close();
              return;
            }
            setBusy(true);
            let submitted: boolean;
            try {
              submitted = await result;
            } finally {
              setBusy(false);
            }
            if (submitted) close();
          }}
        >
          {props.children}
          <div class="modal-action">
            <button type="button" class="btn btn-ghost" disabled={busy()} onClick={() => close()}>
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
      )}
    </Modal>
  );
}
