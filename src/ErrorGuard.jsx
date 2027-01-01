// Keeps a screen error from turning the whole site white.
// After an update, a page that was already open asks for a screen part whose old file is gone: that is not a bug —
// the guard refreshes once by itself (the new version loads). Any other error shows a short message with
// "רענן" and "נסה שוב" instead of a blank page. Saved work is on the server / phone, so a refresh loses nothing saved.
import React from 'react';

const isChunkError = (e) => /dynamically imported module|Importing a module script failed|Loading chunk|Failed to fetch dynamically/i.test(String(e?.message || e || ''));
const RELOAD_KEY = 'errorGuardReloadAt';

export default class ErrorGuard extends React.Component {
  constructor(p) { super(p); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) {
    if (isChunkError(error)) {
      // refresh once (not in a loop): if we already refreshed in the last minute, show the message instead
      let last = 0; try { last = Number(sessionStorage.getItem(RELOAD_KEY) || 0); } catch { /* none */ }
      if (Date.now() - last > 60000) { try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())); } catch { /* none */ } window.location.reload(); }
    }
    console.error('screen error', error);
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const chunk = isChunkError(error);
    return (
      <div dir="rtl" className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <p className="text-lg font-bold text-slate-800">{chunk ? 'האתר עודכן' : 'משהו השתבש במסך הזה'}</p>
          <p className="text-sm text-slate-500 mt-1">{chunk ? 'צריך לרענן כדי לטעון את הגרסה החדשה.' : 'שום נתון שנשמר לא נפגע. רענון בדרך כלל פותר את זה.'}</p>
          {!chunk && <p className="text-[11px] text-slate-400 mt-2 font-mono break-all">{String(error?.message || error).slice(0, 160)}</p>}
          <div className="flex gap-2 justify-center mt-4">
            <button type="button" onClick={() => window.location.reload()} className="px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold text-sm">רענן</button>
            {!chunk && <button type="button" onClick={() => this.setState({ error: null })} className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm">נסה שוב</button>}
          </div>
        </div>
      </div>
    );
  }
}
