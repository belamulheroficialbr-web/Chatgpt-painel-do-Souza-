import { useCallback, useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export function usePWAUpdate() {
  const [offlineReady, setOfflineReady] = useState(false);
  const [needRefresh, setNeedRefresh] = useState(false);
  const [updateFn, setUpdateFn] = useState<
    ((reloadPage?: boolean) => Promise<void>) | null
  >(null);
  const [checking, setChecking] = useState(false);
  const [lastCheckMsg, setLastCheckMsg] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true);
      },
      onOfflineReady() {
        setOfflineReady(true);
      },
    });
    setUpdateFn(() => updateSW);
  }, []);

  const applyUpdate = useCallback(async () => {
    if (updateFn) {
      await updateFn(true);
    }
  }, [updateFn]);

  const checkForUpdates = useCallback(async () => {
    if (!('serviceWorker' in navigator)) {
      setLastCheckMsg('Service Worker não suportado neste navegador.');
      return;
    }
    setChecking(true);
    setLastCheckMsg('');
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        setLastCheckMsg('Registro do aplicativo em preparação. Recarregue se necessário.');
      } else {
        await reg.update();
        setLastCheckMsg(
          reg.waiting
            ? 'Nova atualização pronta para aplicar.'
            : 'Você já está na versão mais recente da Bela Mulher.'
        );
        if (reg.waiting) setNeedRefresh(true);
      }
    } catch {
      setLastCheckMsg('Não foi possível verificar atualizações offline.');
    } finally {
      setChecking(false);
    }
  }, []);

  return {
    offlineReady,
    needRefresh,
    checking,
    lastCheckMsg,
    applyUpdate,
    checkForUpdates,
  };
}
