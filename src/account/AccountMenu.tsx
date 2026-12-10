import { Link } from '@tanstack/solid-router';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { Icon } from '@/controls/icon';
import { useOpenSettings } from '@/routes/settingsLocation';
import { t } from '@/i18n';
import { AccountAvatar } from './AccountAvatar';
import { auth } from './session';

export default function AccountMenu(props: { onNavigate: () => void }) {
  const openSettings = useOpenSettings();
  const [account, setAccount] = createSignal<User | null>(auth?.currentUser ?? null);
  const [error, setError] = createSignal(false);
  const [busy, setBusy] = createSignal(false);

  onMount(() => {
    if (auth) onCleanup(onAuthStateChanged(auth, setAccount));
  });

  async function logOut() {
    if (!auth || busy()) return;
    setError(false);
    setBusy(true);
    try {
      await signOut(auth);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Show when={account()} keyed>
      {(user) => (
        <details
          class="dropdown dropdown-top flex min-w-0 flex-1"
          onFocusOut={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              event.currentTarget.open = false;
            }
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !event.currentTarget.open) return;
            event.stopPropagation();
            event.currentTarget.open = false;
            event.currentTarget.querySelector('summary')?.focus();
          }}
        >
          <summary class="btn btn-ghost w-full max-w-full min-w-0 justify-start gap-2 rounded-lg px-2">
            <AccountAvatar account={user} />
            <span class="min-w-0 flex-1 truncate text-left">
              {user.displayName || user.email || t('Account')}
            </span>
            <Icon name="chevron-right" class="shrink-0 -rotate-90" size={14} />
          </summary>
          <div class="dropdown-content z-30 mb-2 w-52 max-w-[70vw] space-y-2 rounded-box bg-[var(--notick-panel)] p-2 shadow-lg">
            <div class="px-2 pt-1">
              <p class="truncate text-sm font-medium">{user.displayName || t('Account')}</p>
              <p class="break-all text-xs text-base-content/70">{user.email}</p>
            </div>
            <button
              type="button"
              aria-haspopup="dialog"
              class="btn btn-ghost btn-sm w-full justify-start"
              onClick={(event) => {
                event.currentTarget.closest('details')?.removeAttribute('open');
                props.onNavigate();
                openSettings();
              }}
            >
              <Icon name="settings" size={16} />
              {t('Settings')}
            </button>
            <Link
              to="/trash"
              class="btn btn-ghost btn-sm w-full justify-start"
              onClick={(event) => {
                event.currentTarget.closest('details')?.removeAttribute('open');
                props.onNavigate();
              }}
            >
              <Icon name="trash" size={16} />
              {t('Trash')}
            </Link>
            <button
              type="button"
              class="btn btn-ghost btn-sm w-full justify-start"
              disabled={busy()}
              onClick={logOut}
            >
              <Icon name="log-out" size={16} />
              {t('Sign out')}
            </button>
            <Show when={error()}>
              <p role="alert" class="px-2 text-sm">
                {t('Could not sign out. Try again.')}
              </p>
            </Show>
          </div>
        </details>
      )}
    </Show>
  );
}
