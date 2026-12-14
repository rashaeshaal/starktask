import { useEffect, useState } from 'react';

function modulePath(html: string): string | null {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const src = parsed.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src');
  return src ? new URL(src, window.location.origin).pathname : null;
}

export default function PwaUpdateNotice() {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!('serviceWorker' in navigator) || ['localhost', '127.0.0.1'].includes(location.hostname)) return;
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
      ('standalone' in window.navigator && Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)) ||
      document.referrer.includes('android-app://');
    if (!isStandalone) return;
    const current = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src');
    const currentPath = current ? new URL(current, location.origin).pathname : null;
    let active = true;
    async function check() {
      if (!navigator.onLine || !currentPath) return;
      try {
        const response = await fetch('/index.html', { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } });
        if (!response.ok) return;
        const latest = modulePath(await response.text());
        if (active && latest && latest !== currentPath) setAvailable(true);
        const registration = await navigator.serviceWorker.getRegistration();
        await registration?.update();
      } catch { /* Try again when the app is visible or online. */ }
    }
    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
    const timer = window.setInterval(check, 5 * 60 * 1000);
    window.addEventListener('online', check); document.addEventListener('visibilitychange', onVisible);
    void check();
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('online', check); document.removeEventListener('visibilitychange', onVisible); };
  }, []);
  if (!available) return null;
  return (
    <div
      role="status"
      style={{
        bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)',
        left: 'max(1rem, env(safe-area-inset-left, 0px))',
        right: 'max(1rem, env(safe-area-inset-right, 0px))'
      }}
      className="fixed z-[100] mx-auto flex max-w-lg flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-white p-4 text-sm text-slate-800 shadow-lg"
    >
      <span>A new PWA version is available. Save your work, then update.</span>
      <button type="button" className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white" onClick={() => window.location.reload()}>
        Update PWA
      </button>
    </div>
  );
}
