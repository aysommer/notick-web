import { FirebaseError } from 'firebase/app';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { createSignal, lazy, onCleanup, onMount, Show, Suspense } from 'solid-js';
import { t } from '@/i18n';
import { AccountAvatar } from '@/account/AccountAvatar';
import { auth } from '@/account/session';
const CloudSettings = lazy(() => import('./CloudSettings'));

export default function AccountSettings(props: { scrollIntoView?: boolean }) {
  let section!: HTMLElement;
  const [user, setUser] = createSignal<User | null>(auth?.currentUser ?? null);
  const [loading, setLoading] = createSignal(true);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');

  onMount(() => {
    if (props.scrollIntoView)
      requestAnimationFrame(() => {
        if (section.isConnected) section.scrollIntoView({ block: 'nearest' });
      });
    if (!auth) return;
    const unsubscribe = onAuthStateChanged(auth, (account) => {
      setUser(account);
      setLoading(false);
    });
    onCleanup(unsubscribe);
  });

  async function changeSession() {
    if (!auth || loading() || busy()) return;
    setError('');
    setBusy(true);
    try {
      if (user()) await signOut(auth);
      else await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (problem) {
      const code = problem instanceof FirebaseError ? problem.code : undefined;
      switch (code) {
        case 'auth/popup-closed-by-user':
        case 'auth/cancelled-popup-request':
          break;
        case 'auth/popup-blocked':
          setError('Allow pop-ups in your browser to sign in.');
          break;
        case 'auth/unauthorized-domain':
          setError('This domain is not authorized for Google sign-in in Firebase.');
          break;
        case 'auth/configuration-not-found':
        case 'auth/operation-not-allowed':
          setError('Google sign-in is disabled in Firebase Authentication.');
          break;
        default:
          setError(user() ? 'Could not sign out. Try again.' : 'Could not sign in. Try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      ref={(element) => {
        section = element;
      }}
      id="account"
      class="flex flex-col gap-3 p-4"
      aria-busy={loading() || busy()}
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <Show when={user()} keyed fallback={<h2 class="font-medium">{t('Account')}</h2>}>
          {(account) => (
            <div class="flex min-w-0 items-center gap-3">
              <AccountAvatar account={account} class="size-10" />
              <div class="min-w-0">
                <h2 class="font-medium">{account.displayName || t('Account')}</h2>
                <p class="break-all text-sm text-base-content/70">{account.email}</p>
              </div>
            </div>
          )}
        </Show>
        <button
          type="button"
          class="btn btn-ghost"
          disabled={loading() || busy()}
          onClick={changeSession}
        >
          {t(user() ? 'Sign out' : 'Sign in with Google')}
        </button>
      </div>
      <Show
        when={user()}
        fallback={
          <p class="text-sm text-base-content/70">{t('Pages are stored in this browser.')}</p>
        }
      >
        <Suspense>
          <CloudSettings />
        </Suspense>
      </Show>
      <Show when={error()}>
        {(message) => (
          <p class="text-sm" role="alert">
            {t(message())}
          </p>
        )}
      </Show>
    </section>
  );
}
