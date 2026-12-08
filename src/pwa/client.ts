import { createSignal } from 'solid-js';
import { flushStorage, useNotesStore } from '@/store';

interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const [installPrompt, setInstallPrompt] = createSignal<InstallPrompt>();
const [offlineReady, setOfflineReady] = createSignal(false);
const [waitingWorker, setWaitingWorker] = createSignal<ServiceWorker>();
const [installed, setInstalled] = createSignal(false);
const [updateStatus, setUpdateStatus] = createSignal<'applying' | 'tabs' | 'save' | 'failed'>();

export { installed, offlineReady, updateStatus };
export const updateAvailable = () => waitingWorker() !== undefined;

function askWorker(worker: ServiceWorker): Promise<boolean> {
  const channel = new MessageChannel();
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      channel.port1.close();
      reject(new Error('Update request timed out'));
    }, 5000);
    channel.port1.onmessage = (event: MessageEvent<boolean>) => {
      window.clearTimeout(timeout);
      channel.port1.close();
      resolve(event.data);
    };
    worker.postMessage({ type: 'apply-update' }, [channel.port2]);
  });
}

let reloadOnUpdate = false;

export async function applyUpdate() {
  const worker = waitingWorker();
  if (!worker || updateStatus() === 'applying') return;
  setUpdateStatus('applying');
  try {
    await flushStorage(true);
    if (useNotesStore.getState().saveError) {
      setUpdateStatus('save');
      return;
    }
    reloadOnUpdate = true;
    if (!(await askWorker(worker))) {
      reloadOnUpdate = false;
      setUpdateStatus('tabs');
    }
  } catch {
    reloadOnUpdate = false;
    setUpdateStatus('failed');
  }
}

export async function installApp() {
  const prompt = installPrompt();
  if (!prompt) return false;
  setInstallPrompt(undefined);
  try {
    if ((await prompt.prompt()).outcome === 'accepted') setInstalled(true);
    return true;
  } catch {
    return false;
  }
}

export function startPwa() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  const mode = window.matchMedia('(display-mode: standalone)');
  const updateMode = () =>
    setInstalled(mode.matches || ('standalone' in navigator && navigator.standalone === true));
  updateMode();
  mode.addEventListener('change', updateMode);
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    setInstallPrompt(event as InstallPrompt);
  });
  window.addEventListener('appinstalled', () => {
    setInstalled(true);
    setInstallPrompt(undefined);
  });

  const workers = navigator.serviceWorker;
  workers.addEventListener('controllerchange', () => {
    if (reloadOnUpdate) {
      window.location.reload();
    } else {
      setOfflineReady(Boolean(workers.controller));
    }
  });
  setOfflineReady(Boolean(workers.controller));

  void workers
    .register('/sw.js', { updateViaCache: 'none' })
    .then((registration) => {
      const reportWaiting = () => {
        const waiting = registration.waiting;
        if (waiting && workers.controller) {
          setWaitingWorker(waiting);
          waiting.addEventListener('statechange', () => {
            if (waiting.state === 'redundant' && waitingWorker() === waiting)
              setWaitingWorker(undefined);
          });
        }
      };
      const watchInstall = () => {
        registration.installing?.addEventListener('statechange', reportWaiting);
      };
      registration.addEventListener('updatefound', watchInstall);
      watchInstall();
      reportWaiting();
      const check = () => {
        if (navigator.onLine && !registration.waiting && !registration.installing)
          void registration.update().catch(() => undefined);
      };
      window.addEventListener('focus', check);
      window.addEventListener('online', check);
    })
    .catch((error: unknown) => console.warn('notick: offline installation unavailable', error));
}
