import { createSignal, Show } from 'solid-js';
import type { User } from 'firebase/auth';

export function AccountAvatar(props: { account: User; class?: string }) {
  const [unavailable, setUnavailable] = createSignal(false);
  return (
    <span
      aria-hidden="true"
      class={`grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-base-300 font-medium ${props.class ?? ''}`}
    >
      <Show
        when={!unavailable() && props.account.photoURL}
        fallback={(props.account.displayName || props.account.email || '?')
          .trim()
          .slice(0, 1)
          .toUpperCase()}
      >
        {(url) => (
          <img
            src={url()}
            class="size-full object-cover"
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setUnavailable(true)}
          />
        )}
      </Show>
    </span>
  );
}
