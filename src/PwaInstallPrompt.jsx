import React, { useState, useEffect } from 'react';
import { Download, X } from 'lucide-react';

function isRunningAsInstalledApp() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true ||
    document.referrer.includes('android-app://');
}

function hasSavedInstallState() {
  try {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('salesdoor_pwa_installed') === 'true';
  } catch (error) {
    console.warn('Could not read PWA installation state:', error);
    return false;
  }
}

/**
 * PwaInstallPrompt:
 * - Detects `beforeinstallprompt` event across Desktop (Chrome/Edge/Brave) & Mobile.
 * - Detects if already running in standalone/installed mode (window.matchMedia('(display-mode: standalone)').matches).
 * - Detects if user previously installed or dismissed.
 * - If already installed, completely hides the prompt.
 */
export default function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(() => isRunningAsInstalledApp() || hasSavedInstallState());
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);

    if (!window.isSecureContext || isLocalHost) return;

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      try {
        localStorage.setItem('salesdoor_pwa_installed', 'true');
      } catch (error) {
        console.warn('Could not save PWA installation state:', error);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) {
      const isAppleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      alert(isAppleMobile
        ? "To install: tap Share in your browser, then choose 'Add to Home Screen'."
        : "To install: open your browser menu and choose 'Install app' or 'Add to Home Screen'.");
      return;
    }

    const prompt = deferredPrompt;
    setDeferredPrompt(null);
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        try {
          localStorage.setItem('salesdoor_pwa_installed', 'true');
        } catch (error) {
          console.warn('Could not save PWA installation state:', error);
        }
      }
    } catch (error) {
      console.error('PWA installation prompt failed:', error);
      alert('The app could not be installed. Please use your browser menu to install it.');
    }
  };

  const isLocalHost = typeof window === 'undefined' ||
    ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
  if (isLocalHost || !window.isSecureContext || isInstalled || isDismissed) return null;

  return (
    <div
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}
      className="fixed right-4 z-[110] flex w-[calc(100%-2rem)] max-w-sm items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-[#14283F] p-3.5 text-white shadow-2xl animate-in slide-in-from-bottom-5 duration-300"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400 text-[#14283F]">
          <Download className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-xs font-bold">Install SalesDoor ERP</div>
          <div className="truncate text-[10px] text-emerald-200/80">Fast desktop and mobile app access</div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={handleInstallClick}
          className="rounded-xl bg-emerald-400 px-3 py-1.5 text-xs font-bold text-[#14283F] shadow-xs transition hover:bg-emerald-300"
        >
          Install
        </button>
        <button
          type="button"
          onClick={() => setIsDismissed(true)}
          className="rounded-lg p-1.5 text-white/60 transition hover:text-white"
          title="Dismiss"
          aria-label="Dismiss install prompt"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

