// ─── The site for someone who only counts (area "yearcount"): just the counting screen ───
// Loads without the rest of the site (charts, procurement, sales…), so it opens fast on a phone.
import React, { Suspense, useState } from 'react';
import { Loader2, Moon, Sun } from 'lucide-react';
const YearCountPage = React.lazy(() => import('./YearCountPage.jsx'));

export default function CountOnly() {
  const [dark, setDark] = useState(() => localStorage.getItem('darkMode') === 'true');
  return (
    <div dir="rtl" className={`min-h-screen ${dark ? 'bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-800'}`}>
      <header className={`sticky top-0 z-30 flex items-center gap-2 px-4 py-3 border-b ${dark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'}`}>
        <h1 className="font-bold text-lg flex-1">ספירה שנתית</h1>
        <button type="button" aria-label="מצב כהה" onClick={() => { const v = !dark; setDark(v); try { localStorage.setItem('darkMode', String(v)); } catch { /* ok */ } }}
          className={`p-2 rounded-lg ${dark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>{dark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}</button>
      </header>
      <main className="p-3 max-w-3xl mx-auto pb-24">
        <Suspense fallback={<div className="py-20 text-center"><Loader2 className="w-7 h-7 animate-spin inline" /></div>}>
          <YearCountPage isDarkMode={dark} full={false} idbGet={null} />
        </Suspense>
      </main>
    </div>
  );
}
