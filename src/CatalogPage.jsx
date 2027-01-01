// "מוצרים" — every item the site knows, like a list of item cards: search, filter, open the product card.
// The rows come from the procurement model (one source of truth); the card is the same product card as in procurement.
import React, { useMemo, useState, useDeferredValue } from 'react';
import { Search, Package, X, ArrowUpDown } from 'lucide-react';

const CHIPS = [
  ['all', 'הכל'], ['stock', 'במלאי'], ['incoming', 'בדרך'], ['new', 'חדשים'], ['nosales', 'לא נמכרו'], ['inactive', 'לא פעילים'],
];
const fmt = (n, d = 0) => n == null || !Number.isFinite(Number(n)) ? '—' : `\u200E${Number(n).toLocaleString('he-IL', { maximumFractionDigits: d })}`;
const fmtDate = (iso) => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : '—'; };

export default function CatalogPage({ rows = [], isDarkMode: dark, onOpen, loading = false }) {
  const [q, setQ] = useState('');
  const dq = useDeferredValue(q);
  const [chip, setChip] = useState('all');
  const [fam, setFam] = useState('');
  const [sup, setSup] = useState('');
  const [sort, setSort] = useState({ k: 'name', dir: 1 });
  const [limit, setLimit] = useState(150);

  const card = dark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const strong = dark ? 'text-slate-100' : 'text-slate-800';
  const input = `rounded-xl border px-3 py-2 text-sm ${dark ? 'bg-slate-900 border-slate-600 text-slate-100' : 'bg-white border-slate-300'}`;

  const families = useMemo(() => [...new Set(rows.map(r => r.family).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he')), [rows]);
  const suppliers = useMemo(() => [...new Set(rows.map(r => r.supplier).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he')), [rows]);
  const counts = useMemo(() => ({
    all: rows.filter(r => !r.inactive).length, stock: rows.filter(r => r.stock > 0).length, incoming: rows.filter(r => r.incoming > 0).length,
    new: rows.filter(r => r.isNew && r.noSales).length, nosales: rows.filter(r => r.noSales && !r.inactive).length, inactive: rows.filter(r => r.inactive).length,
  }), [rows]);

  const list = useMemo(() => {
    const words = dq.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let out = rows.filter(r => {
      if (chip === 'all' && r.inactive && !words.length) return false; // inactive items only when searched for or asked
      if (chip === 'stock' && !(r.stock > 0)) return false;
      if (chip === 'incoming' && !(r.incoming > 0)) return false;
      if (chip === 'new' && !(r.isNew && r.noSales)) return false;
      if (chip === 'nosales' && !(r.noSales && !r.inactive)) return false;
      if (chip === 'inactive' && !r.inactive) return false;
      if (fam && r.family !== fam) return false;
      if (sup && r.supplier !== sup) return false;
      if (!words.length) return true;
      const hay = `${r.sku} ${r.name} ${r.barcode || ''} ${r.supCodes || ''} ${r.supplier || ''} ${r.family || ''}`.toLowerCase();
      return words.every(w => hay.includes(w));
    });
    const t = dq.trim().toLowerCase();
    const val = (r) => sort.k === 'name' ? r.name || '' : sort.k === 'sku' ? r.sku || '' : r[sort.k] ?? -Infinity;
    out = out.slice().sort((a, b) => {
      if (t) { const ea = String(a.sku).toLowerCase() === t ? 0 : 1, eb = String(b.sku).toLowerCase() === t ? 0 : 1; if (ea !== eb) return ea - eb; } // exact SKU first
      const x = val(a), y = val(b);
      return (typeof x === 'string' ? x.localeCompare(y, 'he') : x - y) * sort.dir;
    });
    return out;
  }, [rows, dq, chip, fam, sup, sort]);

  const th = (k, label, cls = '') => (
    <th scope="col" className={`px-3 py-2 font-semibold ${cls}`}>
      <button type="button" onClick={() => setSort(s => ({ k, dir: s.k === k ? -s.dir : (k === 'name' || k === 'sku' ? 1 : -1) }))} className="inline-flex items-center gap-1">
        {label}<ArrowUpDown className={`w-3 h-3 ${sort.k === k ? 'text-blue-500' : 'opacity-40'}`} />
      </button>
    </th>
  );

  return (
    <div className="space-y-3 max-w-[1400px] mx-auto">
      <div className={`rounded-2xl border p-3 sm:p-4 space-y-3 ${card}`}>
        <div className="relative">
          <Search className={`w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 ${muted}`} />
          <input autoFocus={typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover)').matches} value={q} onChange={e => { setQ(e.target.value); setLimit(150); }} type="search" aria-label="חיפוש מוצר"
            placeholder='חיפוש לפי מק"ט, שם, ברקוד, מק"ט ספק או ספק'
            className={`w-full rounded-xl border pr-10 pl-10 py-3 text-base ${dark ? 'bg-slate-900 border-slate-600 text-slate-100' : 'bg-slate-50 border-slate-300'}`} />
          {q && <button type="button" onClick={() => setQ('')} aria-label="נקה חיפוש" className={`absolute left-3 top-1/2 -translate-y-1/2 ${muted}`}><X className="w-4 h-4" /></button>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {CHIPS.map(([k, t]) => (
            <button key={k} type="button" aria-pressed={chip === k} onClick={() => { setChip(k); setLimit(150); }}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${chip === k ? 'bg-slate-900 text-white border-slate-900' : dark ? 'border-slate-600 text-slate-300 hover:bg-slate-700' : 'border-slate-200 text-slate-600 bg-white hover:bg-slate-50'}`}>
              {t} <span className="opacity-70">{counts[k].toLocaleString()}</span>
            </button>
          ))}
          <select value={fam} onChange={e => setFam(e.target.value)} aria-label="משפחה" className={`${input} py-1.5 text-xs`}>
            <option value="">כל המשפחות</option>{families.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
          <select value={sup} onChange={e => setSup(e.target.value)} aria-label="ספק" className={`${input} py-1.5 text-xs max-w-[220px]`}>
            <option value="">כל הספקים</option>{suppliers.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
          <span className={`text-xs ms-auto ${muted}`}>{list.length.toLocaleString()} מוצרים</span>
        </div>
      </div>

      {loading && !rows.length ? <p className={`text-center py-16 ${muted}`}>טוען מוצרים…</p>
        : !list.length ? <p className={`text-center py-16 ${muted}`}>לא נמצאו מוצרים{q ? ` עבור "${q}"` : ''}.</p> : (<>
        {/* computer: table */}
        <div className={`hidden md:block rounded-2xl border overflow-hidden ${card}`}>
          <table className="w-full text-sm" data-no-mcards>
            <thead className={dark ? 'bg-slate-900/60 text-slate-300' : 'bg-slate-50 text-slate-600'}>
              <tr className="text-right">
                {th('sku', 'מק"ט')}{th('name', 'תיאור')}{th('stock', 'מלאי', 'text-left')}{th('incoming', 'בדרך', 'text-left')}
                {th('avg', 'ממוצע לחודש', 'text-left')}{th('lastSale', 'מכירה אחרונה')}{th('supplier', 'ספק')}{th('cost', 'עלות ליח׳', 'text-left')}
              </tr>
            </thead>
            <tbody className={dark ? 'divide-y divide-slate-700' : 'divide-y divide-slate-100'}>
              {list.slice(0, limit).map(r => (
                <tr key={r.key} onClick={() => onOpen?.(r.sku || r.key)} className={`cursor-pointer ${dark ? 'hover:bg-slate-700/50' : 'hover:bg-blue-50/50'}`}>
                  <td className={`px-3 py-2 font-mono text-xs ${muted}`}>{r.sku}</td>
                  <td className={`px-3 py-2 ${strong}`}>
                    <span className="font-medium">{r.name}</span>
                    {r.inactive ? <span className="mr-2 text-[11px] rounded px-1.5 py-0.5 bg-slate-200 text-slate-600">לא פעיל</span>
                      : r.noSales ? <span className={`mr-2 text-[11px] rounded px-1.5 py-0.5 ${r.isNew ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'}`}>{r.isNew ? 'חדש — עוד לא נמכר' : 'לא נמכר'}</span> : null}
                    {r.family && <span className={`block text-[11px] ${muted}`}>{r.family}</span>}
                  </td>
                  <td className={`px-3 py-2 text-left tabular-nums ${r.stock < 0 ? 'text-red-600' : strong}`}>{fmt(r.stock)}</td>
                  <td className={`px-3 py-2 text-left tabular-nums ${muted}`}>{r.incoming > 0 ? fmt(r.incoming) : ''}</td>
                  <td className={`px-3 py-2 text-left tabular-nums ${muted}`}>{r.avg > 0 ? fmt(r.avg, 1) : ''}</td>
                  <td className={`px-3 py-2 text-xs ${muted}`}>{fmtDate(r.lastSale)}</td>
                  <td className={`px-3 py-2 text-xs ${muted} max-w-[200px] truncate`} title={r.supplier || ''}>{r.supplier || ''}</td>
                  <td className={`px-3 py-2 text-left tabular-nums ${muted}`}>{r.cost > 0 ? `₪${fmt(r.cost, 2).slice(1)}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* phone: cards */}
        <ul className="md:hidden space-y-2">
          {list.slice(0, limit).map(r => (
            <li key={r.key}>
              <button type="button" onClick={() => onOpen?.(r.sku || r.key)} className={`w-full text-right rounded-xl border p-3 ${card}`}>
                <div className="flex items-start gap-2">
                  <Package className={`w-4 h-4 mt-0.5 shrink-0 ${muted}`} />
                  <div className="min-w-0 flex-1">
                    <p className={`font-semibold text-sm ${strong}`}>{r.name}</p>
                    <p className={`text-xs font-mono ${muted}`}>{r.sku}{r.inactive ? ' · לא פעיל' : r.noSales ? (r.isNew ? ' · חדש' : ' · לא נמכר') : ''}</p>
                  </div>
                  <div className="text-left shrink-0">
                    <p className={`text-sm font-bold tabular-nums ${r.stock < 0 ? 'text-red-600' : strong}`}>{fmt(r.stock)}</p>
                    <p className={`text-[11px] ${muted}`}>במלאי{r.incoming > 0 ? ` · ${fmt(r.incoming)} בדרך` : ''}</p>
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
        {list.length > limit && (
          <div className="text-center"><button type="button" onClick={() => setLimit(l => l + 300)} className={`px-4 py-2 rounded-xl text-sm font-semibold border ${card} ${strong}`}>הצג עוד ({(list.length - limit).toLocaleString()})</button></div>
        )}
      </>)}
    </div>
  );
}
