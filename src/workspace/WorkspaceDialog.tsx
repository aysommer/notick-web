import { createUniqueId, onMount, type JSX } from 'solid-js';

export function WorkspaceDialog(props: {
  title: string;
  submitLabel: string;
  destructive?: boolean;
  onClose: () => void;
  onSubmit: (data: FormData) => boolean;
  children: JSX.Element;
}) {
  const titleId = createUniqueId();
  let dialog!: HTMLDialogElement;

  onMount(() => dialog.showModal());

  return (
    <dialog
      ref={(element) => {
        dialog = element;
      }}
      class="modal"
      aria-labelledby={titleId}
      onClose={props.onClose}
    >
      <form
        class="modal-box space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (props.onSubmit(new FormData(event.currentTarget))) dialog.close();
        }}
      >
        <h2 id={titleId} class="text-lg font-semibold">
          {props.title}
        </h2>
        {props.children}
        <div class="modal-action">
          <button type="button" class="btn btn-ghost" onClick={() => dialog.close()}>
            Cancel
          </button>
          <button
            type="submit"
            class="btn"
            classList={{ 'btn-error': props.destructive, 'btn-primary': !props.destructive }}
          >
            {props.submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
