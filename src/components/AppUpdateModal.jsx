import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

/* global __APP_VERSION__ */
const CURRENT_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';

export default function AppUpdateModal() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (CURRENT_VERSION === 'dev') return;

    const checkVersion = async () => {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (data?.version && data.version !== CURRENT_VERSION) {
          setUpdateAvailable(true);
        }
      } catch {
        // Ignore network errors while offline
      }
    };

    checkVersion();
    const interval = setInterval(checkVersion, 60000);
    window.addEventListener('focus', checkVersion);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', checkVersion);
    };
  }, []);

  const handleUpdateNow = async () => {
    setUpdating(true);
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister()));
      }
    } catch {
      // Proceed to reload even if cache clear partially fails
    }
    window.location.href = `${window.location.pathname}?v=${Date.now()}`;
  };

  if (!updateAvailable) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-2xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-sm rounded-2xl border border-slate-200 shadow-2xl p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#14283F] text-white flex items-center justify-center mx-auto">
          <RefreshCw className={`w-6 h-6 ${updating ? 'animate-spin' : ''}`} />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-bold text-slate-900">New Update Available</h3>
          <p className="text-xs text-slate-600">
            A newer version of Stark Steel is ready. Tap Update Now to clear old cache and load the latest data.
          </p>
        </div>
        <button
          type="button"
          disabled={updating}
          onClick={handleUpdateNow}
          className="w-full py-2.5 px-4 rounded-xl bg-[#14283F] text-white text-xs font-bold hover:bg-[#1D3854] disabled:opacity-50"
        >
          {updating ? 'Updating...' : 'Update Now'}
        </button>
      </div>
    </div>
  );
}
