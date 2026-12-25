// ─── One look for the whole site: the pieces every screen is built from ───
// Page header, card + card header, key number, segmented switch, filter chips, empty note, sparkline.
// Colour only where it means something: red = urgent, orange = look at it, green = fine, blue = links / the selected thing.
import React from 'react';

export const tone = (dark) => ({
  strong: dark ? 'text-slate-100' : 'text-slate-800',
  muted: dark ? 'text-slate-400' : 'text-slate-500',
  faint: dark ? 'text-slate-500' : 'text-slate-400',
  card: `rounded-2xl border ${dark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200/80'}`,
  divide: dark ? 'divide-slate-700/60' : 'divide-slate-100',
  line: dark ? 'border-slate-700' : 'border-slate-100',
  hover: dark ? 'hover:bg-slate-700/40' : 'hover:bg-slate-50',
  link: `text-xs font-semibold ${dark ? 'text-blue-300 hover:text-blue-200' : 'text-blue-700 hover:text-blue-900'}`,
  th: `text-[11px] font-semibold ${dark ? 'bg-slate-900/60 text-slate-400' : 'bg-slate-50 text-slate-500'}`,
});

// Screen title + one-line hint (+ actions on the left)
export const PageHeader = ({ dark, title, hint, children }) => {
  const t = tone(dark);
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {(title || hint) && <div className="min-w-0">
        {title && <h1 className={`text-xl font-bold leading-tight ${t.strong}`}>{title}</h1>}
        {hint && <p className={`text-sm ${title ? 'mt-0.5' : 'max-sm:hidden'} ${t.muted}`}>{hint}</p>}
      </div>}
      {children && <div className="mr-auto max-sm:mr-0 max-sm:w-full flex flex-wrap items-center gap-2 min-w-0">{children}</div>}
    </header>
  );
};

export const Card = ({ dark, className = '', children, ...rest }) => <section className={`${tone(dark).card} ${className}`} {...rest}>{children}</section>;

export const CardHead = ({ dark, title, hint, action, icon: Icon }) => {
  const t = tone(dark);
  return (
    <div className="px-4 pt-3.5 pb-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
      {Icon && <Icon className={`w-4 h-4 self-center ${t.faint}`} />}
      <h2 className={`font-bold text-[15px] ${t.strong}`}>{title}</h2>
      {hint && <span className={`text-xs ${t.muted}`}>{hint}</span>}
      {action && <span className="mr-auto">{action}</span>}
    </div>
  );
};

export const Spark = ({ vals, color = '#2563eb', w = 72, h = 22 }) => {
  const v = (vals || []).filter(x => x != null && !Number.isNaN(x)); if (v.length < 3) return null;
  const max = Math.max(...v), min = Math.min(...v);
  const pts = v.map((x, i) => `${(w - (i / (v.length - 1)) * w).toFixed(1)},${(h - 2 - ((x - min) / (max - min || 1)) * (h - 4)).toFixed(1)}`).join(' ');
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0"><polyline points={pts} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" /></svg>;
};

// A change chip: ▲ 7% / ▼ 3% (green / red); `good` flips the meaning for costs
export const Delta = ({ pct, good = 'up' }) => {
  if (pct == null || Number.isNaN(pct) || !Number.isFinite(pct)) return null;
  const ok = good === 'up' ? pct >= 0 : pct <= 0;
  return <span className={`text-xs font-bold ${ok ? 'text-emerald-500' : 'text-red-500'}`} dir="ltr">{pct >= 0 ? '▲' : '▼'} {Math.abs(pct).toFixed(Math.abs(pct) < 10 ? 1 : 0)}%</span>;
};

// Key number: small title, big number, one line under it
export const Stat = ({ dark, title, value, sub, delta, good, spark, sparkColor, onClick, warn = false, icon: Icon }) => {
  const t = tone(dark);
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} className={`${t.card} px-4 py-3 text-right block w-full ${onClick ? `transition-colors ${t.hover}` : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={`text-xs flex items-center gap-1.5 ${t.muted}`}>{Icon && <Icon className="w-3.5 h-3.5" />}{title}</p>
          <p className={`text-2xl font-bold tabular-nums leading-tight mt-0.5 ${warn ? 'text-red-500' : t.strong}`}>{value}</p>
        </div>
        {spark && <span className="hidden sm:block pt-1"><Spark vals={spark} color={sparkColor} /></span>}
      </div>
      {(delta != null || sub) && <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] leading-snug"><Delta pct={delta} good={good} /><span className={t.muted}>{sub}</span></p>}
    </Tag>
  );
};

// Segmented switch (חודשי / שבועי)
export const Segmented = ({ dark, options, value, onChange, label, size = 'sm' }) => (
  <div role="tablist" aria-label={label} className={`inline-flex max-w-full overflow-x-auto [scrollbar-width:none] p-0.5 rounded-lg ${dark ? 'bg-slate-900' : 'bg-slate-100'}`}>
    {options.map(([k, l, n]) => (
      <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)}
        className={`${size === 'md' ? 'px-3.5 py-1.5 text-sm' : 'px-2.5 py-1 text-xs'} rounded-md font-semibold whitespace-nowrap transition-colors ${value === k ? (dark ? 'bg-slate-700 text-white' : 'bg-white text-slate-900 shadow-sm') : (dark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-800')}`}>
        {l}{n != null && n !== '' ? <span className="mr-1 opacity-60 tabular-nums">{n}</span> : null}
      </button>
    ))}
  </div>
);

// Filter chips (single choice; click again = off)
export const Chips = ({ dark, options, value, onChange, label }) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
    {options.map(([k, l, n]) => (
      <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(value === k ? '' : k)}
        className={`text-xs px-2.5 py-1 rounded-full border font-semibold ${value === k ? 'bg-slate-900 text-white border-slate-900' : (dark ? 'border-slate-600 text-slate-300 hover:bg-slate-700' : 'border-slate-200 text-slate-600 bg-white hover:bg-slate-50')}`}>
        {l}{n != null ? <span className="mr-1 opacity-70 tabular-nums">{n}</span> : null}
      </button>
    ))}
  </div>
);

export const Empty = ({ dark, children }) => <p className={`text-sm px-5 py-6 text-center ${tone(dark).muted}`}>{children}</p>;
