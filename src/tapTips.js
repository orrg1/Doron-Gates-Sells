// Phones have no mouse hover, so the explanations kept in `title` never show there.
// On touch screens, tapping something that carries a title (and is not itself a button, link or field)
// shows the text in a small bubble under it; another tap anywhere closes it.
// Buttons keep working as buttons — their title stays a hover hint on the computer.
const INTERACTIVE = 'button, a, input, select, textarea, label, summary, [role="button"], [role="tab"], [role="menuitem"]';

export function installTapTips() {
  if (typeof window === 'undefined' || !window.matchMedia?.('(hover: none)').matches) return () => {};
  let bubble = null;
  const close = () => { if (bubble) { bubble.remove(); bubble = null; } };
  const onClick = (e) => {
    const hadBubble = !!bubble;
    close();
    const el = e.target.closest?.('[title]');
    if (!el || !el.getAttribute('title') || el.closest(INTERACTIVE)) return;
    const text = el.getAttribute('title').trim();
    if (!text || text.length < 3) return;
    if (hadBubble && el.dataset.tipOpen === '1') { el.dataset.tipOpen = ''; return; }
    document.querySelectorAll('[data-tip-open="1"]').forEach(x => { x.dataset.tipOpen = ''; });
    el.dataset.tipOpen = '1';
    const r = el.getBoundingClientRect();
    bubble = document.createElement('div');
    bubble.setAttribute('role', 'tooltip');
    bubble.dir = 'rtl';
    bubble.textContent = text;
    const dark = document.documentElement.dataset.theme === 'dark';
    Object.assign(bubble.style, {
      position: 'fixed', zIndex: '9999', maxWidth: 'min(320px, calc(100vw - 24px))', padding: '8px 10px', borderRadius: '10px',
      fontSize: '13px', lineHeight: '1.45', whiteSpace: 'pre-line', boxShadow: '0 8px 24px rgba(0,0,0,.18)',
      background: dark ? '#f1f5f9' : '#1e293b', color: dark ? '#0f172a' : '#fff', pointerEvents: 'none',
    });
    document.body.appendChild(bubble);
    const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
    let top = r.bottom + 6; if (top + bh > window.innerHeight - 8) top = Math.max(8, r.top - bh - 6);
    const left = Math.min(Math.max(8, r.left + r.width / 2 - bw / 2), window.innerWidth - bw - 8);
    bubble.style.top = `${top}px`; bubble.style.left = `${left}px`;
  };
  document.addEventListener('click', onClick, true);
  window.addEventListener('scroll', close, true);
  return () => { document.removeEventListener('click', onClick, true); window.removeEventListener('scroll', close, true); close(); };
}
