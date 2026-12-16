// v3.0.0: WCAG AA text-contrast audit run inside the page. Returns failures for visible text in the current view.
// Background = alpha-composite of ancestor background colours; gradient backgrounds are checked against each stop.
window.__contrastAudit = function (root) {
  const parse = s => {
    let m = s.match(/rgba?\(([^)]+)\)/);
    if (m) { const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
    m = s.match(/color\(srgb ([^)]+)\)/);
    if (m) { const p = m[1].split(/[ \/]+/).filter(Boolean).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1]; }
    return null;
  };
  const over = (top, bot) => { const a = top[3] + bot[3] * (1 - top[3]); if (!a) return [0, 0, 0, 0]; return [0, 1, 2].map(i => (top[i] * top[3] + bot[i] * bot[3] * (1 - top[3])) / a).concat(a); };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const stopsOf = bi => (bi.match(/(rgba?\([^)]+\)|color\(srgb [^)]+\))/g) || []).map(parse).filter(Boolean);
  const pageBg = parse(getComputedStyle(document.body).backgroundColor) || [0, 0, 0, 1];
  const htmlBg = parse(getComputedStyle(document.documentElement).backgroundColor);
  const base = htmlBg && htmlBg[3] > 0 ? over(pageBg, htmlBg) : (pageBg[3] ? pageBg : [9, 9, 11, 1]);
  function bgsFor(el) { // list of candidate solid backgrounds behind el
    const chain = []; for (let e = el; e && e.nodeType === 1; e = e.parentElement) chain.push(e);
    let layers = [[...base.slice(0, 3), 1]];
    for (let i = chain.length - 1; i >= 0; i--) {
      const cs = getComputedStyle(chain[i]); const bc = parse(cs.backgroundColor); const bi = cs.backgroundImage;
      if (bi && bi !== 'none' && /gradient/.test(bi)) { const st = stopsOf(bi).filter(s => s[3] > 0.05); if (st.length) { const opaque = st.some(s => s[3] > 0.6); const nl = []; for (const L of layers) for (const s of st) nl.push(over(s, L)); layers = opaque ? nl : layers.concat(nl); } }
      if (bc && bc[3] > 0) layers = layers.map(L => over(bc, L));
      if (layers.length > 12) layers = layers.slice(0, 12);
    }
    return layers;
  }
  const out = [], seen = new Set();
  const walker = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT);
  let n; while ((n = walker.nextNode())) {
    if (!n.nodeValue.trim()) continue; const el = n.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
    if (el.closest('svg,[aria-hidden="true"],.hidden,[disabled],[inert],.sw,.img-ph,noscript,script,style')) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity; if (op < 0.99) continue;
    if (cs.webkitTextFillColor && /rgba?\(0, 0, 0, 0\)|transparent/.test(cs.webkitTextFillColor)) continue; // gradient-clipped headline text
    const top = el.elementFromPoint ? null : null;
    const fg = parse(cs.color); if (!fg) continue;
    const size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700, large = size >= 24 || (bold && size >= 18.66);
    const need = large ? 3 : 4.5;
    let worst = 99, wb = null;
    for (const bg of bgsFor(el)) { const c = ratio(over(fg, bg), bg); if (c < worst) { worst = c; wb = bg; } }
    if (worst < need) out.push({ text: n.nodeValue.trim().slice(0, 40), sel: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''), ratio: Math.round(worst * 100) / 100, need, fg: cs.color, bg: wb && wb.map(Math.round).join(',') });
  }
  return out;
};
