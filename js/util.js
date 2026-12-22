/* Ortak yardımcılar */
(function (g) {
  'use strict';
  const MT = (g.MT = g.MT || {}), doc = g.document;
  MT.INAPP = !!(g.location && /[?&]app=1(&|$)/.test(g.location.search)); // Android uygulamasının içinde
  // Telefon ve tablet: dışarıdan gelen ağır saha görüntüsü ekranı kilitliyor, bu yüzden kendiliğinden açılmaz
  MT.LITE = MT.INAPP || !!(g.matchMedia && g.matchMedia('(pointer: coarse)').matches);
  const TZ = 'Europe/Istanbul';

  // Arka plandaki sekmede de çalışan zamanlayıcı (tarayıcı normal sayaçları yavaşlatır, Worker'ı yavaşlatmaz)
  let W = null, wid = 0; const jobs = new Map();
  function worker() {
    if (W !== null) return W; W = false;
    try {
      const src = 'const t={};onmessage=e=>{const[i,m]=e.data;if(m){t[i]=setInterval(()=>postMessage(i),m)}else{clearInterval(t[i]);delete t[i]}}';
      const u = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); W = new Worker(u);
      W.onmessage = (e) => { const f = jobs.get(e.data); if (f) f(); };
      W.onerror = () => { const all = Array.from(jobs.entries()); W = false; all.forEach(([i, f]) => { f.t = setInterval(f, f.ms); }); };
    } catch (e) { W = false; }
    return W;
  }
  function every(fn, ms) {
    const id = ++wid, f = () => fn(); f.ms = ms; jobs.set(id, f); const w = worker();
    if (w) w.postMessage([id, ms]); else f.t = setInterval(f, ms);
    return () => { jobs.delete(id); if (f.t) clearInterval(f.t); else if (W) W.postMessage([id, 0]); };
  }

  // Uygulama ekranı kapanınca sayfanın sayaçlarını durdur; arka planı ayrı izleyici yürütür
  let slept = false; function sleep(on) { if (slept === on) return; slept = on; jobs.forEach((f, id) => { if (W) W.postMessage([id, on ? 0 : f.ms]); else if (on) clearInterval(f.t); else f.t = setInterval(f, f.ms); }); }

  // İstanbul saati
  const fD = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  const fT = new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
  // Tarih biçimlemek yavaş ve her çizimde yüzlerce kez istenir: aynı çeyrek saatin günü, aynı dakikanın saati bir kez hesaplanır
  const once = (f, s) => { const c = new Map(); return (sec) => { const k = Math.floor(sec / s); let v = c.get(k); if (v === undefined) { if (c.size > 4000) c.clear(); v = f.format(new Date(sec * 1000)); c.set(k, v); } return v; }; };
  const day = once(fD, 900); // "2026-12-22"
  const hm = once(fT, 60); // "20:30"
  const today = () => day(Date.now() / 1000);
  const shift = (d, n) => { const p = d.split('-').map(Number), t = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n, 12)); return t.toISOString().slice(0, 10); };
  const G = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'], Gk = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const wd = (d) => { const p = d.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2], 12)).getUTCDay(); };
  function dayName(d, long) { const t = today(); if (d === t) return 'Bugün'; if (d === shift(t, 1)) return 'Yarın'; if (d === shift(t, -1)) return 'Dün'; return long ? +d.slice(8) + ' ' + AY[+d.slice(5, 7) - 1] + ' ' + G[wd(d)] : Gk[wd(d)]; }
  const dayNum = (d) => +d.slice(8) + ' ' + AY[+d.slice(5, 7) - 1];

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  const odd = (x) => (x > 1.001 ? (x >= 100 ? Math.round(x) : x.toFixed(2)) + '' : '–');
  const pct = (p) => '%' + (p <= 0 ? 0 : p >= 1 ? 100 : Math.max(1, Math.min(99, Math.round(p * 100)))); // kesin olmayan şeye %0 ya da %100 deme
  const lower = (s) => String(s || '').toLocaleLowerCase('tr-TR');
  // Aramada "besiktas" yazınca "Beşiktaş" da çıksın
  const plain = (s) => lower(s).replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const mem = {};
  const store = {
    get(k, d) { try { const v = localStorage.getItem('mt3.' + k); return v == null ? (k in mem ? mem[k] : d) : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : d; } },
    set(k, v) { mem[k] = v; try { localStorage.setItem('mt3.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  };

  // DOM'u yeniden kurmadan güncelle: değişmeyen parçalar (odak, kaydırma, açık saha görüntüsü) yerinde kalır
  function morph(el, html) { if (!el || el._h === html) return; el._h = html; const t = doc.createElement('template'); t.innerHTML = html; kids(el, t.content); }
  const kk = (n) => (n.nodeType === 1 ? n.getAttribute('data-k') : null);
  function kids(a, b) {
    const want = Array.from(b.childNodes), keyed = new Map();
    for (const n of Array.from(a.childNodes)) { const k = kk(n); if (k) keyed.set(k, n); }
    let cur = a.firstChild;
    for (const nb of want) {
      const k = kk(nb); let na = null;
      if (k) { na = keyed.get(k) || null; if (na) keyed.delete(k); } else { while (cur && kk(cur) && keyed.has(kk(cur))) { const nx = cur.nextSibling; if (!want.some((x) => kk(x) === kk(cur))) { keyed.delete(kk(cur)); a.removeChild(cur); } else break; cur = nx; } if (cur && !kk(cur) && cur.nodeType === nb.nodeType && cur.nodeName === nb.nodeName) na = cur; }
      if (!na || na.nodeName !== nb.nodeName) { a.insertBefore(nb, cur); continue; }
      if (na !== cur) a.insertBefore(na, cur); else cur = cur.nextSibling;
      node(na, nb);
    }
    while (cur) { const nx = cur.nextSibling; a.removeChild(cur); cur = nx; }
  }
  function node(a, b) {
    if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    for (const at of Array.from(a.attributes)) if (!b.hasAttribute(at.name) && at.name !== 'data-live') a.removeAttribute(at.name);
    for (const at of Array.from(b.attributes)) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
    if (a.hasAttribute('data-keep')) return; delete a._h;
    const t = a.nodeName;
    if (t === 'INPUT' || t === 'TEXTAREA') { if (doc.activeElement !== a) { const v = b.getAttribute('value') || ''; if (a.value !== v) a.value = v; if (a.type === 'checkbox') a.checked = b.hasAttribute('checked'); } return; }
    kids(a, b);
    if (t === 'SELECT' && doc.activeElement !== a) { const v = b.getAttribute('data-v'); if (v !== null && a.value !== v) a.value = v; }
  }

  // Ekrandan uzak satırlar: yaklaşana kadar yeniden hesaplanmaz. lazy(f): böyle bir satır yaklaşınca f çağrılır
  let io = null, near = null;
  function lazy(f) { if (typeof IntersectionObserver !== 'function') return false; near = f; io = new IntersectionObserver((L) => { let old = false; L.forEach((e) => { e.target._far = !e.isIntersecting; if (e.isIntersecting && e.target._old) old = true; }); if (old) near(); }, { rootMargin: '1200px 0px' }); return true; }

  // Uzun listeler: yalnızca değişen satırı güncelle. items: [[anahtar, html ya da html üreten işlev], …]
  const tpl = doc ? doc.createElement('template') : null, make = (h) => { tpl.innerHTML = h; return tpl.content.firstElementChild; };
  function paint(el, items) {
    if (!el) return; const have = el._m || (el._m = new Map()), seen = new Set(); let cur = el.firstElementChild;
    for (const [k, h] of items) {
      if (seen.has(k)) continue; seen.add(k); let n = have.get(k); const fn = typeof h === 'function';
      if (!n) { const s = fn ? h() : h; n = make(s); n._s = s; have.set(k, n); el.insertBefore(n, cur); if (fn && io) io.observe(n); continue; }
      if (fn && n._far) n._old = true; else { const s = fn ? h() : h; n._old = false; if (n._s !== s) { const b = make(s); if (b.nodeName === n.nodeName) node(n, b); else { if (io) { io.unobserve(n); if (fn) io.observe(b); } el.replaceChild(b, n); if (cur === n) cur = b; n = b; have.set(k, n); } n._s = s; } }
      if (n === cur) cur = cur.nextElementSibling; else el.insertBefore(n, cur);
    }
    have.forEach((n, k) => { if (!seen.has(k)) { if (io) io.unobserve(n); n.remove(); have.delete(k); } });
  }

  MT.util = { lazy, paint, every, sleep, day, hm, today, shift, dayName, dayNum, wd, esc, odd, pct, lower, plain, store, morph };
})(typeof window !== 'undefined' ? window : globalThis);
