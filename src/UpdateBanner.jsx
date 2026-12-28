// "A new version of the site is ready — refresh": shown on every screen (also the counters' screen) when we ship
// an update. The page compares its own build stamp with version.json on the server (every 15 minutes and whenever
// the site comes back to the screen). Nothing reloads by itself, so a count being typed is never cut off; entries
// already saved — or waiting to be sent — stay on the phone across the refresh.
import React, { useEffect, useState } from 'react';

const MINE = typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : '';
const URL_ = `${import.meta.env.BASE_URL || '/'}version.json`;

export default function UpdateBanner() {
  const [need, setNeed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!MINE || import.meta.env.DEV) return;
    let stop = false;
    const check = async () => {
      if (stop || !navigator.onLine) return;
      try {
        const r = await fetch(`${URL_}?t=${Date.now()}`, { cache: 'no-store' });
        if (!r.ok) return;
        const { v } = await r.json();
        if (v && v > MINE) setNeed(true);
      } catch { /* offline or blocked — try later */ }
    };
    const t = setInterval(check, 15 * 60 * 1000);
    const first = setTimeout(check, 20 * 1000);
    const vis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', vis);
    // a screen part that fails to load after an update (its old file is gone) — the same banner
    const onErr = (e) => { const m = String(e?.reason?.message || e?.message || ''); if (/dynamically imported module|Importing a module script failed|Loading chunk/i.test(m)) setNeed(true); };
    window.addEventListener('unhandledrejection', onErr); window.addEventListener('error', onErr);
    return () => { stop = true; clearInterval(t); clearTimeout(first); document.removeEventListener('visibilitychange', vis); window.removeEventListener('unhandledrejection', onErr); window.removeEventListener('error', onErr); };
  }, []);
  if (!need) return null;
  const refresh = async () => {
    setBusy(true);
    // let the offline copy pick up the new files first, so the refresh opens the new version
    try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) { await reg.update(); await new Promise(r => setTimeout(r, 1200)); } } catch { /* reload anyway */ }
    window.location.reload();
  };
  return (
    <div dir="rtl" role="status" className="fixed z-[100] left-1/2 -translate-x-1/2 bottom-20 md:bottom-6 w-[min(94vw,460px)] rounded-2xl shadow-2xl bg-slate-900 text-white px-4 py-3 flex items-center gap-3">
      <div className="flex-1 text-sm leading-snug"><b>יש גרסה חדשה של האתר</b><span className="block text-xs text-slate-300">כדאי לרענן. רישומים שכבר נשמרו לא ייפגעו.</span></div>
      <button type="button" onClick={refresh} disabled={busy} className="px-4 py-2 rounded-xl bg-blue-500 hover:bg-blue-400 font-semibold text-sm disabled:opacity-60">{busy ? 'מרענן…' : 'רענן עכשיו'}</button>
      <button type="button" onClick={() => setNeed(false)} className="text-slate-400 hover:text-white text-xs">אחר כך</button>
    </div>
  );
}
