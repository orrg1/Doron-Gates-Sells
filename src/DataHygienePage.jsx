// "ניקיון נתונים" — what to fix in Priority so stock value, counts and recommendations stay right.
// Built from the same rows as the "מוצרים" page; every row opens the product card. Nothing is sent anywhere.
import React, { useMemo, useState } from 'react';
import { Download, AlertTriangle } from 'lucide-react';

const fmt = (n, d = 0) => n == null || !Number.isFinite(Number(n)) ? '—' : `\u200E${Number(n).toLocaleString('he-IL', { maximumFractionDigits: d })}`;
const ils = (n) => n == null || !Number.isFinite(Number(n)) ? '—' : `\u200E₪${Number(n).toLocaleString('he-IL', { maximumFractionDigits: Math.abs(Number(n)) < 100 ? 2 : 0 })}`;

// each list: what is wrong, why it matters, what to do in Priority
const LISTS = [
  { id: 'nocost', title: 'מלאי בלי מחיר', why: 'בלי מחיר אין להם שווי מלאי, ו"תמחיר לצובר" בפריוריטי מתריע "לא מוגדר מחיר תקן".', fix: 'לרשום עלות תקן בכרטיס הפריט (מחיר ליחידת המלאי).',
    test: r => !r.inactive && r.stock > 0 && !(r.cost > 0), cols: ['stock'] },
  { id: 'inactive', title: 'לא פעילים עם מלאי', why: 'לא נכנסים לטופס ספירת המלאי, אז המלאי שלהם לא מתעדכן בספירה.', fix: 'להפעיל מחדש אם הסחורה קיימת, או לאפס את המלאי בתנועה.',
    test: r => r.inactive && r.stock != null && r.stock !== 0, cols: ['stock', 'value'] },
  { id: 'negative', title: 'מלאי שלילי', why: 'מלאי מתחת לאפס אומר שנמכר משהו שלא נקלט — ההמלצות והשווי יוצאים לא נכונים.', fix: 'לבדוק קבלות וייצור שלא נרשמו, או לתקן בספירה.',
    test: r => !r.inactive && r.stock < 0, cols: ['stock', 'lastSale'] },
  { id: 'nounit', title: 'בלי יחידה', why: 'בלי יחידה לא ברור אם סופרים יחידות, מטרים או ק"ג.', fix: 'למלא יחידה בכרטיס הפריט.',
    test: r => !r.inactive && !String(r.unit || '').trim() && (r.stock || r.avg > 0), cols: ['stock'] },
  { id: 'below', title: 'נמכר מתחת לעלות', why: 'המחיר הממוצע ללקוחות ב-90 הימים האחרונים נמוך ממחיר הקנייה האחרון.', fix: 'לעדכן מחירון, או לבדוק שמחיר הקנייה נכון.',
    test: r => !r.inactive && r.belowCost, cols: ['price', 'costNow', 'q12'] },
];

export default function DataHygienePage({ rows = [], isDarkMode: dark, onOpen, loading = false }) {
  const [active, setActive] = useState('nocost');
  const card = dark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const strong = dark ? 'text-slate-100' : 'text-slate-800';
  const lists = useMemo(() => LISTS.map(l => ({ ...l, rows: rows.filter(l.test) })), [rows]);
  const cur = lists.find(l => l.id === active) || lists[0];
  const sorted = useMemo(() => {
    const r = cur.rows.slice();
    if (cur.id === 'below') return r.sort((a, b) => ((b.below?.q12 || 0) * ((b.below?.cost || 0) - (b.below?.price || 0))) - ((a.below?.q12 || 0) * ((a.below?.cost || 0) - (a.below?.price || 0))));
    if (cur.id === 'negative') return r.sort((a, b) => a.stock - b.stock);
    if (cur.id === 'inactive') return r.sort((a, b) => Math.abs((b.stock || 0) * (b.cost || 0)) - Math.abs((a.stock || 0) * (a.cost || 0)));
    return r.sort((a, b) => Math.abs(b.stock || 0) - Math.abs(a.stock || 0));
  }, [cur]);

  const exportList = async () => {
    const XLSX = await import('xlsx');
    const head = ['מק"ט', 'תיאור', 'מלאי', 'יחידה', 'עלות ליח׳', 'ספק', 'מכירה אחרונה', ...(cur.id === 'below' ? ['מחיר ממוצע ללקוח (90 יום)', 'מחיר קנייה אחרון', 'נמכר ב-12 חודשים'] : [])];
    const data = sorted.map(r => [r.sku, r.name, r.stock ?? '', r.unit || '', r.cost || '', r.supplier || '', r.lastSale || '',
      ...(cur.id === 'below' ? [r.below?.price ?? '', r.below?.cost ?? '', r.below?.q12 ?? ''] : [])]);
    const ws = XLSX.utils.aoa_to_sheet([head, ...data]); ws['!views'] = [{ RTL: true }];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, cur.title.slice(0, 30));
    XLSX.writeFile(wb, `ניקיון נתונים - ${cur.title}.xlsx`);
  };

  if (loading && !rows.length) return <p className={`text-center py-16 ${muted}`}>טוען…</p>;
  return (
    <div className="space-y-3 max-w-[1400px] mx-auto">
      <div className={`rounded-2xl border p-3 sm:p-4 ${card}`}>
        <p className={`text-sm ${muted}`}>דברים לתקן בפריוריטי כדי ששווי המלאי, הספירות וההמלצות יהיו נכונים. לחיצה על שורה פותחת את כרטיס המוצר. האתר לא משנה כלום בפריוריטי.</p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-3" role="tablist" aria-label="רשימות">
          {lists.map(l => (
            <button key={l.id} type="button" role="tab" aria-selected={active === l.id} onClick={() => setActive(l.id)}
              className={`rounded-xl border p-3 text-right transition ${active === l.id ? 'border-blue-500 ring-2 ring-blue-500/30' : dark ? 'border-slate-700 hover:border-slate-500' : 'border-slate-200 hover:border-slate-300'}`}>
              <p className={`text-2xl font-bold tabular-nums ${l.rows.length ? (dark ? 'text-amber-300' : 'text-amber-600') : (dark ? 'text-emerald-400' : 'text-emerald-600')}`}>{l.rows.length.toLocaleString()}</p>
              <p className={`text-xs font-semibold ${strong}`}>{l.title}</p>
            </button>
          ))}
        </div>
      </div>

      <div className={`rounded-2xl border overflow-hidden ${card}`}>
        <div className={`p-3 sm:p-4 flex flex-wrap items-start gap-3 border-b ${dark ? 'border-slate-700' : 'border-slate-100'}`}>
          <AlertTriangle className={`w-5 h-5 mt-0.5 shrink-0 ${dark ? 'text-amber-300' : 'text-amber-600'}`} />
          <div className="flex-1 min-w-[220px]">
            <p className={`font-bold ${strong}`}>{cur.title} <span className={`text-sm font-normal ${muted}`}>({cur.rows.length})</span></p>
            <p className={`text-xs ${muted}`}>{cur.why}</p>
            <p className={`text-xs mt-0.5 ${strong}`}><b>מה לעשות:</b> {cur.fix}</p>
          </div>
          {cur.rows.length > 0 && <button type="button" onClick={exportList} className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm font-semibold ${dark ? 'border-slate-600 text-slate-200' : 'border-slate-300 text-slate-700'}`}><Download className="w-4 h-4" />Excel</button>}
        </div>
        {!cur.rows.length ? <p className={`text-center py-12 ${dark ? 'text-emerald-400' : 'text-emerald-600'} font-semibold`}>✓ אין מה לתקן כאן</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-no-mcards>
              <thead className={dark ? 'bg-slate-900/60 text-slate-300' : 'bg-slate-50 text-slate-600'}>
                <tr className="text-right">
                  <th scope="col" className="px-3 py-2 font-semibold">מק"ט</th>
                  <th scope="col" className="px-3 py-2 font-semibold">תיאור</th>
                  {cur.id !== 'below' && <th scope="col" className="px-3 py-2 font-semibold text-left">מלאי</th>}
                  {cur.id === 'inactive' && <th scope="col" className="px-3 py-2 font-semibold text-left">שווי</th>}
                  {cur.id === 'negative' && <th scope="col" className="px-3 py-2 font-semibold">מכירה אחרונה</th>}
                  {cur.id === 'below' && <><th scope="col" className="px-3 py-2 font-semibold text-left">מחיר ללקוח (90 יום)</th><th scope="col" className="px-3 py-2 font-semibold text-left">מחיר קנייה אחרון</th><th scope="col" className="px-3 py-2 font-semibold text-left">נמכר ב-12 חודשים</th></>}
                  <th scope="col" className="px-3 py-2 font-semibold">ספק</th>
                </tr>
              </thead>
              <tbody className={dark ? 'divide-y divide-slate-700' : 'divide-y divide-slate-100'}>
                {sorted.slice(0, 500).map(r => (
                  <tr key={r.key} onClick={() => onOpen?.(r.sku || r.key)} className={`cursor-pointer ${dark ? 'hover:bg-slate-700/50' : 'hover:bg-blue-50/50'}`}>
                    <td className={`px-3 py-2 font-mono text-xs ${muted}`}>{r.sku}</td>
                    <td className={`px-3 py-2 ${strong}`}>{r.name}{r.unit ? <span className={`mr-1 text-[11px] ${muted}`}>· {r.unit}</span> : null}</td>
                    {cur.id !== 'below' && <td className={`px-3 py-2 text-left tabular-nums ${r.stock < 0 ? 'text-red-600 font-semibold' : strong}`}>{fmt(r.stock, 2)}</td>}
                    {cur.id === 'inactive' && <td className={`px-3 py-2 text-left tabular-nums ${muted}`}>{r.cost > 0 ? ils(r.stock * r.cost) : ''}</td>}
                    {cur.id === 'negative' && <td className={`px-3 py-2 text-xs ${muted}`}>{r.lastSale ? String(r.lastSale).slice(0, 10).split('-').reverse().join('/') : ''}</td>}
                    {cur.id === 'below' && <><td className="px-3 py-2 text-left tabular-nums text-red-600 font-semibold">{ils(r.below?.price)}</td><td className={`px-3 py-2 text-left tabular-nums ${strong}`}>{ils(r.below?.cost)}</td><td className={`px-3 py-2 text-left tabular-nums ${muted}`}>{r.below?.q12 ? fmt(r.below.q12) : ''}</td></>}
                    <td className={`px-3 py-2 text-xs ${muted} max-w-[220px] truncate`} title={r.supplier || ''}>{r.supplier || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {sorted.length > 500 && <p className={`text-center text-xs py-3 ${muted}`}>מוצגים 500 הראשונים — הרשימה המלאה ב-Excel</p>}
          </div>
        )}
      </div>
    </div>
  );
}
