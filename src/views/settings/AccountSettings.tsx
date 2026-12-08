import { FirebaseError, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { t } from '@/i18n';
import { firebaseConfig } from './firebaseConfig';

const auth = firebaseConfig ? getAuth(initializeApp(firebaseConfig)) : undefined;

export default function AccountSettings() {
  const [user, setUser] = createSignal<User | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');

  onMount(() => {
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
    <section class="flex flex-col gap-3 p-4" aria-busy={loading() || busy()}>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <h2 class="font-medium">{t('Account')}</h2>
          <Show when={user()}>
            {(account) => <p class="break-all text-sm">{account().email}</p>}
          </Show>
        </div>
        <button
          type="button"
          class="btn btn-ghost"
          disabled={loading() || busy()}
          onClick={changeSession}
        >
          {t(user() ? 'Sign out' : 'Sign in with Google')}
        </button>
      </div>
      <p class="text-sm text-base-content/70">{t('Pages are stored in this browser.')}</p>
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
