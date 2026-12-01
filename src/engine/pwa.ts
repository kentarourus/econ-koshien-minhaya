export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PwaStateCallbacks {
  onOnlineChange: (online: boolean) => void;
  onOfflineReady: (ready: boolean) => void;
  onUpdating: (message: string) => void;
  onInstallAvailable: (promptEvent: BeforeInstallPromptEvent | null) => void;
}

const RELOAD_GUARD_KEY = 'econ_koshien_last_force_reload_v';

let activeRegistration: ServiceWorkerRegistration | null = null;
let reloadInProgress = false;

export function getAppVersion(): string {
  return typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
}

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

export function isIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  return /iPhone|iPad|iPod/i.test(ua) && /Safari/i.test(ua) && !/CriOS|FxiOS/i.test(ua);
}

function safeForceReload(targetVersion: string) {
  if (reloadInProgress || typeof window === 'undefined') return;
  try {
    const last = window.sessionStorage.getItem(RELOAD_GUARD_KEY);
    if (last === targetVersion) {
      // Prevent infinite reload loops on the same version
      return;
    }
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, targetVersion);
  } catch {
    // ignore sessionStorage errors
  }
  reloadInProgress = true;
  window.location.reload();
}

export async function checkRemoteVersion(): Promise<string | null> {
  if (typeof window === 'undefined' || !navigator.onLine) return null;
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { version?: string };
    return typeof data.version === 'string' ? data.version : null;
  } catch {
    return null;
  }
}

export async function forceUpdateNow(
  onStatus?: (message: string) => void
): Promise<'updated' | 'latest' | 'offline'> {
  if (typeof window === 'undefined') return 'offline';
  if (!navigator.onLine) {
    onStatus?.('オフライン中です。オンライン復帰後に最新版へ更新できます。');
    return 'offline';
  }

  onStatus?.('最新バージョンを確認しています…');

  try {
    if (activeRegistration) {
      await activeRegistration.update();
      if (activeRegistration.waiting) {
        activeRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    }

    const remoteVersion = await checkRemoteVersion();
    const currentVersion = getAppVersion();

    if (remoteVersion && currentVersion !== 'dev' && remoteVersion !== currentVersion) {
      onStatus?.(`最新版（v${remoteVersion}）を適用して再読み込みします…`);
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      safeForceReload(remoteVersion);
      return 'updated';
    }

    // Even when version matches, allow manual hard refresh when explicitly triggered
    return 'latest';
  } catch {
    return 'offline';
  }
}

export async function hardResetCachesAndReload(onStatus?: (message: string) => void): Promise<void> {
  if (typeof window === 'undefined') return;
  onStatus?.('キャッシュをクリアして最新版へ強制更新しています…');
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update()));
      for (const r of regs) {
        if (r.waiting) {
          r.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    }
    try {
      window.sessionStorage.removeItem(RELOAD_GUARD_KEY);
    } catch {
      // ignore
    }
  } finally {
    window.location.reload();
  }
}

export function initPwaForceUpdater(callbacks: PwaStateCallbacks): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleOnline = () => {
    callbacks.onOnlineChange(true);
    void runAutoUpdateCheck();
  };
  const handleOffline = () => {
    callbacks.onOnlineChange(false);
  };
  const handleBeforeInstall = (e: Event) => {
    e.preventDefault();
    callbacks.onInstallAvailable(e as BeforeInstallPromptEvent);
  };
  const handleAppInstalled = () => {
    callbacks.onInstallAvailable(null);
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  window.addEventListener('beforeinstallprompt', handleBeforeInstall);
  window.addEventListener('appinstalled', handleAppInstalled);

  const runAutoUpdateCheck = async () => {
    if (!navigator.onLine) return;
    try {
      if (activeRegistration) {
        await activeRegistration.update();
        if (activeRegistration.waiting) {
          callbacks.onUpdating('新しいバージョンを自動適用しています…');
          activeRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
      const remoteVersion = await checkRemoteVersion();
      const currentVersion = getAppVersion();
      if (remoteVersion && currentVersion !== 'dev' && remoteVersion !== currentVersion) {
        callbacks.onUpdating('新しいバージョンを検出しました。強制アップデートします…');
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        safeForceReload(remoteVersion);
      }
    } catch {
      // ignore offline/network errors
    }
  };

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      void runAutoUpdateCheck();
    }
  };
  document.addEventListener('visibilitychange', handleVisibility);

  let controllerChangeHandler: (() => void) | null = null;
  let intervalId: number | null = null;

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    const hadController = Boolean(navigator.serviceWorker.controller);

    controllerChangeHandler = () => {
      if (hadController) {
        callbacks.onUpdating('最新版へアップデートしました。再読み込みします…');
        safeForceReload(`sw_${Date.now()}`);
      } else {
        callbacks.onOfflineReady(true);
      }
    };
    navigator.serviceWorker.addEventListener('controllerchange', controllerChangeHandler);

    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        activeRegistration = reg;
        if (reg.active) {
          callbacks.onOfflineReady(true);
        }
        if (reg.waiting) {
          callbacks.onUpdating('新しいバージョンを適用しています…');
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed') {
              if (navigator.serviceWorker.controller) {
                callbacks.onUpdating('新しいバージョンを適用しています…');
                installing.postMessage({ type: 'SKIP_WAITING' });
              } else {
                callbacks.onOfflineReady(true);
              }
            }
          });
        });
        void runAutoUpdateCheck();
      })
      .catch(() => {
        // ignore registration errors on unsupported schemes
      });

    intervalId = window.setInterval(() => {
      void runAutoUpdateCheck();
    }, 60000);
  }

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    window.removeEventListener('appinstalled', handleAppInstalled);
    document.removeEventListener('visibilitychange', handleVisibility);
    if (controllerChangeHandler && 'serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('controllerchange', controllerChangeHandler);
    }
    if (intervalId !== null) {
      window.clearInterval(intervalId);
    }
  };
}
