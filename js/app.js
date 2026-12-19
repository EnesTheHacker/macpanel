/* MaçPanel arayüzü: skor ve oran listesi, canlı saha panelleri, istatistik kartları,
   kupon, kayıtlı kuponlar ve hedef takibi. Veriler 365Scores'tan gerçek maçlar (live.js) ya da,
   dış veriye ulaşılamayan yerlerde, saatle senkron simülasyondur (sim.js). */
(function () {
  'use strict';
  const MP = window.MP;
  let SIM = MP && MP.sim;
  if (!SIM) return;
  let LIVE = false;
  let MODE = { mode: 'sim', why: '' };
  const doc = document;
  const $ = (s, r) => (r || doc).querySelector(s);
  const $$ = (s, r) => Array.from((r || doc).querySelectorAll(s));
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mq = (q) => (window.matchMedia ? window.matchMedia(q) : { matches: false });
  const RM = mq('(prefers-reduced-motion: reduce)');
  const WIDE = mq('(min-width: 1200px)');
  const norm = (s) => String(s || '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const mmss = (sec) => {
    sec = Math.max(0, Math.floor(sec));
    return Math.floor(sec / 60) + ':' + pad(sec % 60);
  };
  const hhmm = (t) => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const fmtTL = (v) => v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺';
  const fmtOdd = (o) => o.toFixed(2);

  /* ---------- simgeler ---------- */
  const ic = (d) => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const I = {
    close: ic('<path d="M6 6l12 12M18 6L6 18"/>'),
    swap: ic('<path d="M7 7h12l-3-3M17 17H5l3 3"/>'),
    expand: ic('<path d="M4 10V4h6M20 14v6h-6M4 4l6 6M20 20l-6-6"/>'),
    plus: ic('<path d="M12 5v14M5 12h14"/>'),
    trash: ic('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
    check: ic('<path d="M5 12.5l4.5 4.5L19 7"/>'),
    x: ic('<path d="M7 7l10 10M17 7L7 17"/>'),
    lock: ic('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    snd: ic('<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'),
    mute: ic('<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/>'),
    grid: ic('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
    replay: ic('<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5"/>'),
    ball: ic('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5l3.6 2.6-1.4 4.2H9.8L8.4 10.1z"/>'),
    star: ic('<path d="M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z"/>'),
    bell: ic('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
    bellOff: ic('<path d="M6 16V11a6 6 0 0 1 9.6-4.8M18 11v5l1.5 2H8"/><path d="M10 20.5a2 2 0 0 0 4 0M4 4l16 16"/>'),
    sun: ic('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>'),
    moon: ic('<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>'),
    red: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="7" y="4" width="10" height="16" rx="2" fill="#e5213a"/></svg>',
    whistle: ic('<circle cx="9" cy="14" r="5"/><path d="M12 10l9-4v4l-6 2"/>')
  };

  /* ---------- arma ve bayrak sprite'ı ---------- */
  const SHIELD = 'M10 1.2 18.6 4.2V11.4C18.6 17 14.9 20.8 10 22.9 5.1 20.8 1.4 17 1.4 11.4V4.2Z';
  function star(cx, cy, R, r) {
    const p = [];
    for (let i = 0; i < 10; i++) {
      const a = Math.PI + (i * Math.PI) / 5;
      const d = i % 2 ? r : R;
      p.push((cx + d * Math.cos(a)).toFixed(2) + ',' + (cy + d * Math.sin(a)).toFixed(2));
    }
    return p.join(' ');
  }
  function buildSprite() {
    const d = [];
    if (!LIVE) for (const L of MP.LEAGUES)
      for (const t of L.teams) {
        const id = 'tb-' + t.lg + t.ti;
        const v = t.ti % 4;
        const band =
          v === 0 ? '<rect x="7.4" width="5.2" height="24" fill="' + t.c2 + '"/>'
          : v === 1 ? '<rect x="10" width="10" height="24" fill="' + t.c2 + '"/>'
          : v === 2 ? '<rect y="8.6" width="20" height="5" fill="' + t.c2 + '"/>'
          : '<path d="M0 2.5 3.5 0 20 16.5V24Z" fill="' + t.c2 + '"/>';
        d.push('<symbol id="' + id + '" viewBox="0 0 20 24"><clipPath id="' + id + 'c"><path d="' + SHIELD + '"/></clipPath><g clip-path="url(#' + id + 'c)"><rect width="20" height="24" fill="' + t.c1 + '"/>' + band + '</g><path d="' + SHIELD + '" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="1"/></symbol>');
      }
    d.push('<symbol id="fl-tr" viewBox="0 0 30 20"><rect width="30" height="20" fill="#e30a17"/><circle cx="11.2" cy="10" r="5" fill="#fff"/><circle cx="12.45" cy="10" r="4" fill="#e30a17"/><polygon points="' + star(17.1, 10, 2.4, 0.95) + '" fill="#fff"/></symbol>');
    d.push('<symbol id="fl-en" viewBox="0 0 30 20"><rect width="30" height="20" fill="#fff"/><rect x="12.5" width="5" height="20" fill="#ce1124"/><rect y="7.5" width="30" height="5" fill="#ce1124"/></symbol>');
    d.push('<symbol id="fl-es" viewBox="0 0 30 20"><rect width="30" height="20" fill="#aa151b"/><rect y="5" width="30" height="10" fill="#f1bf00"/></symbol>');
    d.push('<symbol id="fl-de" viewBox="0 0 30 20"><rect width="30" height="7" fill="#111"/><rect y="6.67" width="30" height="7" fill="#dd0000"/><rect y="13.33" width="30" height="6.67" fill="#ffce00"/></symbol>');
    d.push('<symbol id="fl-it" viewBox="0 0 30 20"><rect width="10" height="20" fill="#009246"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ce2b37"/></symbol>');
    d.push('<symbol id="fl-fr" viewBox="0 0 30 20"><rect width="10" height="20" fill="#0055a4"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ef4135"/></symbol>');
    d.push('<symbol id="fl-nl" viewBox="0 0 30 20"><rect width="30" height="7" fill="#ae1c28"/><rect y="6.67" width="30" height="7" fill="#fff"/><rect y="13.33" width="30" height="6.67" fill="#21468b"/></symbol>');
    d.push('<symbol id="fl-pt" viewBox="0 0 30 20"><rect width="30" height="20" fill="#da291c"/><rect width="12" height="20" fill="#046a38"/><circle cx="12" cy="10" r="3.6" fill="#ffe900"/><circle cx="12" cy="10" r="2.2" fill="#da291c"/></symbol>');
    d.push('<symbol id="fl-be" viewBox="0 0 30 20"><rect width="10" height="20" fill="#111"/><rect x="10" width="10" height="20" fill="#fdda24"/><rect x="20" width="10" height="20" fill="#ef3340"/></symbol>');
    d.push('<symbol id="fl-sco" viewBox="0 0 30 20"><rect width="30" height="20" fill="#005eb8"/><path d="M0 0L30 20M30 0L0 20" stroke="#fff" stroke-width="3.4"/></symbol>');
    let eu = '';
    for (let i = 0; i < 12; i++) eu += '<circle cx="' + (15 + 6 * Math.sin((i * Math.PI) / 6)).toFixed(2) + '" cy="' + (10 - 6 * Math.cos((i * Math.PI) / 6)).toFixed(2) + '" r=".95" fill="#ffcc00"/>';
    d.push('<symbol id="fl-eu" viewBox="0 0 30 20"><rect width="30" height="20" fill="#003399"/>' + eu + '</symbol>');
    doc.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' + d.join('') + '</defs></svg>');
  }
  // gerçek veride armalar 365Scores'tan gelir; yüklenemezse takım renkli kalkan çizilir
  const BADF = new Set();
  const shield = (t) => '<svg class="bd" viewBox="0 0 20 24" aria-hidden="true"><path d="' + SHIELD + '" fill="' + t.c1 + '"/><path d="M10 1.2 18.6 4.2V11.4C18.6 17 14.9 20.8 10 22.9Z" fill="' + t.c2 + '" opacity=".9"/><path d="' + SHIELD + '" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="1"/></svg>';
  const badge = (t) => {
    if (!LIVE) return '<svg class="bd" viewBox="0 0 20 24" aria-hidden="true"><use href="#tb-' + t.lg + t.ti + '"/></svg>';
    return t.logo && !BADF.has(t.logo) ? '<img class="bd" src="' + esc(t.logo) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">' : shield(t);
  };
  const flag = (f) => '<svg class="fl" viewBox="0 0 30 20" aria-hidden="true"><use href="#fl-' + f + '"/></svg>';

  /* ---------- renkler ---------- */
  function lum(h) {
    const n = parseInt(h.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function cdist(a, b) {
    const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
    return Math.hypot((A >> 16) - (B >> 16), ((A >> 8) & 255) - ((B >> 8) & 255), (A & 255) - (B & 255));
  }
  // zeminde okunacak takım rengi (açık temada çok açık, koyu temada çok koyu renkler elenir)
  function ui(m) {
    const th = THEME.v;
    if (m.ui && m.uiT === th) return m.ui;
    const okC = th === 'dark' ? (c) => lum(c) > 0.05 : (c) => lum(c) < 0.62;
    const pick = (t) => (okC(t.c1) ? t.c1 : okC(t.c2) ? t.c2 : th === 'dark' ? '#d9dde3' : '#4b5565');
    const a = pick(m.home);
    let b = pick(m.away);
    if (cdist(a, b) < 110) b = b === m.away.c1 && okC(m.away.c2) && cdist(a, m.away.c2) > 110 ? m.away.c2 : th === 'dark' ? (lum(a) > 0.4 ? '#7f9cff' : '#eef0f4') : cdist(a, '#2563eb') > 110 ? '#2563eb' : '#e8590c';
    m.ui = [a, b];
    m.uiT = th;
    return m.ui;
  }

  /* ---------- DOM yaması (odak, hover ve animasyonları koruyarak günceller) ---------- */
  function morph(el, html) {
    if (!el) return;
    const t = doc.createElement('template');
    t.innerHTML = html;
    kids(el, t.content);
  }
  function same(a, b) {
    return a.nodeType === b.nodeType && a.nodeName === b.nodeName && (a.nodeType !== 1 || a.getAttribute('data-k') === b.getAttribute('data-k'));
  }
  function kids(a, b) {
    const bk = Array.from(b.childNodes);
    for (let i = 0; i < bk.length; i++) {
      const nb = bk[i], na = a.childNodes[i];
      if (!na) {
        a.appendChild(nb);
        continue;
      }
      if (!same(na, nb)) {
        a.replaceChild(nb, na);
        continue;
      }
      if (na.nodeType !== 1) {
        if (na.nodeValue !== nb.nodeValue) na.nodeValue = nb.nodeValue;
        continue;
      }
      attrs(na, nb);
      if (na.hasAttribute('data-keep')) continue;
      const tag = na.nodeName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (doc.activeElement !== na) {
          const v = nb.getAttribute('value') || '';
          if (na.value !== v) na.value = v;
        }
        continue;
      }
      kids(na, nb);
      if (tag === 'SELECT' && doc.activeElement !== na) {
        const v = nb.getAttribute('data-v');
        if (v !== null && na.value !== v) na.value = v;
      }
    }
    while (a.childNodes.length > bk.length) a.removeChild(a.lastChild);
  }
  function attrs(a, b) {
    for (const at of Array.from(a.attributes)) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
    for (const at of Array.from(b.attributes)) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  }
  const setText = (el, v) => {
    if (el && el.textContent !== v) el.textContent = v;
  };

  /* ---------- durum ---------- */
  const DEF = {
    view: 'panel', layout: 4, panels: [], hold: [], filter: 'all', market: '1x2', q: '', side: 'stats', per: 0,
    slip: [], stake: 100, targets: [], extra: [], sound: false, seeded: false, exSlip: false, cfilter: 'all', fav: [], ntf: false,
    tf: { stat: 'sot', side: 0, line: 0, pick: 'Üst' }
  };
  const S = JSON.parse(JSON.stringify(DEF));
  const UI = { pick: -1, xpick: false, opener: null };
  let D = null;
  let NOW = Date.now();
  let MS = [];
  const ST = (m) => SIM.stateAt(m, NOW);
  const isLive = (st) => st.ph === '1H' || st.ph === '2H' || st.ph === 'HT';
  const ftAt = (m) => SIM.ftAt(m);

  let UIKEY = 'macpanel.ui.v1', CKEY = 'macpanel.coupons.v1';
  // claude.ai önizlemesi: dış veri yok, tema sayfayı açanınkini izler
  const HOSTED = !!window.claude || /(^|\.)(claude\.ai|claudeusercontent\.com|anthropic\.com)$/i.test(location.hostname);
  const TKEY = 'macpanel.theme';
  const THEME = { v: 'light', user: '' };
  const DARKQ = mq('(prefers-color-scheme: dark)');
  let BOOTED = false;
  const LS_OK = (() => {
    try {
      localStorage.setItem('__mp', '1');
      localStorage.removeItem('__mp');
      return true;
    } catch (e) {
      return false;
    }
  })();
  function lsGet(k) {
    if (!LS_OK) return null;
    try {
      const v = localStorage.getItem(k);
      return v ? JSON.parse(v) : null;
    } catch (e) {
      return null;
    }
  }
  function lsDel(k) {
    if (!LS_OK) return;
    try {
      localStorage.removeItem(k);
    } catch (e) {}
  }
  function lsSet(k, v) {
    if (!LS_OK) return false;
    try {
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch (e) {
      return false;
    }
  }
  // tema: seçilmediyse cihazınki (claude.ai içinde sayfayı açanınki); ?tema=koyu ile de seçilir (OBS için)
  function sysTheme() {
    const h = doc.documentElement.getAttribute('data-theme');
    if (h === 'dark' || h === 'light') return h;
    return DARKQ.matches ? 'dark' : 'light';
  }
  function applyTheme(v) {
    THEME.v = v === 'dark' ? 'dark' : 'light';
    doc.documentElement.dataset.ui = THEME.v;
    const mc = $('meta[name="theme-color"]');
    if (mc) mc.setAttribute('content', THEME.v === 'dark' ? '#16191e' : '#2353e6');
  }
  (function () {
    let v = HOSTED ? '' : lsGet(TKEY);
    try {
      const q = new URLSearchParams(location.search).get('tema');
      if (q === 'koyu' || q === 'dark') v = 'dark';
      else if (q === 'acik' || q === 'açık' || q === 'light') v = 'light';
    } catch (e) {}
    THEME.user = v === 'dark' || v === 'light' ? v : '';
    applyTheme(THEME.user || sysTheme());
    const follow = () => {
      if (THEME.user || sysTheme() === THEME.v) return;
      applyTheme(sysTheme());
      if (BOOTED) renderAll();
    };
    if (DARKQ.addEventListener) DARKQ.addEventListener('change', follow);
    if (window.MutationObserver) new MutationObserver(follow).observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  })();
  let saveT = 0;
  function saveSoon() {
    clearTimeout(saveT);
    saveT = setTimeout(() => lsSet(UIKEY, S), 400);
  }
  function restore(o) {
    if (!o || typeof o !== 'object') return;
    if ([1, 2, 4, 6].indexOf(o.layout) >= 0) S.layout = o.layout;
    if (Array.isArray(o.panels)) S.panels = o.panels.slice(0, 6).map((x) => (typeof x === 'string' && SIM.getMatch(x) ? x : null));
    if (Array.isArray(o.hold)) S.hold = o.hold.slice(0, 6).map(Boolean);
    if (['all', 'live', 'pre', 'ft', 'fav'].indexOf(o.filter) >= 0) S.filter = o.filter;
    if (['1x2', 'ou25', 'btts', 'dc'].indexOf(o.market) >= 0) S.market = o.market;
    if (typeof o.q === 'string') S.q = o.q.slice(0, 60);
    if (['stats', 'slip', 'mine'].indexOf(o.side) >= 0) S.side = o.side;
    if (['panel', 'scores', 'side'].indexOf(o.view) >= 0) S.view = o.view;
    if ([0, 1, 2].indexOf(o.per) >= 0) S.per = LIVE ? 0 : o.per;
    if (Array.isArray(o.slip)) S.slip = o.slip.filter((x) => x && SIM.parseKey(x.k)).slice(0, 20).map((x) => {
      const r = { k: String(x.k), odd: Number(x.odd) || 0 };
      if (LIVE && Number(x.man) >= 1.01 && Number(x.man) <= 1000) r.man = Number(x.man);
      return r;
    });
    if (Number.isFinite(o.stake)) S.stake = clamp(o.stake, 0, 1e6);
    // eski sürümün kendiliğinden eklediği "örnek" hedefler artık yüklenmez
    if (Array.isArray(o.targets)) S.targets = o.targets.filter((x) => x && !x.ex && SIM.parseKey(x.k)).slice(0, 40).map((x) => ({ k: String(x.k), ex: 0 }));
    if (Array.isArray(o.fav)) S.fav = o.fav.filter((x) => typeof x === 'string' && SIM.isValidId(x)).slice(0, 40);
    if (typeof o.ntf === 'boolean') S.ntf = o.ntf;
    if (Array.isArray(o.extra)) S.extra = o.extra.filter((x) => typeof x === 'string' && SIM.getMatch(x)).slice(0, 12);
    if (typeof o.sound === 'boolean') S.sound = o.sound;
    if (typeof o.seeded === 'boolean') S.seeded = o.seeded;
    if (typeof o.exSlip === 'boolean') S.exSlip = o.exSlip;
    if (['all', 'open', 'won', 'lost'].indexOf(o.cfilter) >= 0) S.cfilter = o.cfilter;
    if (o.tf && typeof o.tf === 'object') {
      if (SIM.STAT[o.tf.stat]) S.tf.stat = o.tf.stat;
      if ([0, 1, 2].indexOf(o.tf.side) >= 0) S.tf.side = o.tf.side;
      if (Number.isFinite(o.tf.line)) S.tf.line = o.tf.line;
      if (o.tf.pick === 'Alt' || o.tf.pick === 'Üst') S.tf.pick = o.tf.pick;
    }
  }

  /* ---------- kupon deposu: hesaba (db), olmazsa tarayıcıya ---------- */
  const CS = { mode: LS_OK ? 'local' : 'mem', list: [], col: null, unsub: null, note: '', wait: false, pend: new Map(), gone: new Set() };
  function cleanCoupon(id, d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.sels) || !d.sels.length || d.sels.length > 30) return null;
    const sels = [];
    for (const x of d.sels) {
      const s = x && SIM.parseKey(x.k);
      if (!s) return null;
      const odd = Number(x.odd);
      s.k = String(x.k);
      s.odd = Number.isFinite(odd) && odd >= 1 ? odd : 1;
      s.hn = String(x.hn || '').slice(0, 40);
      s.an = String(x.an || '').slice(0, 40);
      s.ko = Number(x.ko) || 0;
      sels.push(s);
    }
    const stake = Number(d.stake);
    return { id: String(id).slice(0, 80), at: Number(d.at) || 0, stake: Number.isFinite(stake) && stake >= 0 ? stake : 0, sels };
  }
  const couponDoc = (cp) => ({ v: 1, at: cp.at, stake: cp.stake, sels: cp.sels.map((s) => ({ k: s.k, odd: s.odd, hn: s.hn, an: s.an, ko: s.ko })) });
  function persistLocal() {
    if (CS.mode === 'local') lsSet(CKEY, CS.list.map((cp) => Object.assign({ id: cp.id }, couponDoc(cp))));
  }
  function toLocal(msg) {
    if (CS.unsub) {
      try {
        CS.unsub();
      } catch (e) {}
    }
    CS.unsub = null;
    CS.col = null;
    CS.wait = false;
    CS.pend.clear();
    CS.gone.clear();
    CS.mode = LS_OK ? 'local' : 'mem';
    CS.note = msg + (LS_OK ? ' Kuponlar bu tarayıcıda saklanıyor.' : ' Kuponlar yalnızca bu oturumda duruyor.');
  }
  async function initStore() {
    const arr = lsGet(CKEY);
    if (Array.isArray(arr)) CS.list = arr.map((d) => d && cleanCoupon(d.id, d)).filter(Boolean);
    renderSide();
    const c = window.claude;
    if (!c || typeof c.use !== 'function') return;
    let db = null, user = null;
    try {
      const r = await Promise.all([c.use('db'), c.use('user')]);
      db = r[0];
      user = r[1];
    } catch (e) {
      db = null;
    }
    if (!db || !user || typeof user.id !== 'function') return;
    let uid = null;
    try {
      uid = await user.id();
    } catch (e) {
      uid = null;
    }
    if (!uid) return;
    let col;
    try {
      col = db.collection('data/users/' + uid);
    } catch (e) {
      return;
    }
    const localList = CS.list;
    let moved = false;
    CS.col = col;
    CS.wait = true;
    const timer = setTimeout(() => {
      if (CS.wait) {
        CS.note = 'Kayıtlı kuponlara şu an ulaşılamıyor; bağlantı gelince burada görünecekler.';
        renderSide();
      }
    }, 10000);
    try {
      CS.unsub = col.onSnapshot(
        (snap) => {
          if (!CS.col) return;
          const fresh = !snap.metadata || !snap.metadata.fromCache;
          if (fresh) {
            clearTimeout(timer);
            CS.wait = false;
            CS.note = '';
          }
          CS.mode = 'db';
          if (fresh && !moved) {
            // bu tarayıcıda daha önce saklanan kuponlar bir kez hesaba taşınır
            moved = true;
            const have = new Set(snap.docs.map((d) => d.id));
            const old = localList.filter((cp) => !have.has(cp.id));
            if (old.length) moveToDb(old);
            else lsDel(CKEY);
          }
          CS.list = fromSnap(snap);
          renderSide();
          renderHeader();
        },
        () => {
          clearTimeout(timer);
          toLocal('Hesaba kayıt şu an kullanılamıyor.');
          persistLocal();
          renderSide();
        }
      );
    } catch (e) {
      clearTimeout(timer);
      toLocal('Hesaba kayıt şu an kullanılamıyor.');
    }
  }
  function fromSnap(snap) {
    const list = snap.docs.map((d) => cleanCoupon(d.id, d.data())).filter((cp) => cp && !CS.gone.has(cp.id));
    const have = new Set(list.map((x) => x.id));
    for (const cp of CS.pend.values()) if (!have.has(cp.id)) list.push(cp);
    return list;
  }
  async function moveToDb(list) {
    for (const cp of list) CS.pend.set(cp.id, cp);
    for (const cp of list) {
      try {
        await CS.col.doc(cp.id).set(couponDoc(cp));
        CS.pend.delete(cp.id);
      } catch (e) {
        return;
      }
    }
    lsDel(CKEY);
  }
  async function saveCoupon(cp) {
    if (!CS.list.some((x) => x.id === cp.id)) CS.list.push(cp);
    CS.gone.delete(cp.id);
    renderSide();
    renderHeader();
    if (!CS.col) {
      persistLocal();
      return;
    }
    CS.pend.set(cp.id, cp);
    const write = () => CS.col.doc(cp.id).set(couponDoc(cp));
    try {
      await write();
      CS.pend.delete(cp.id);
    } catch (e) {
      const code = e && e.code;
      if (code === 'unavailable') {
        try {
          await new Promise((r) => setTimeout(r, 700 + Math.random() * 900));
          await write();
          CS.pend.delete(cp.id);
          return;
        } catch (e2) {}
      }
      CS.pend.delete(cp.id);
      if (code === 'quota_exceeded') {
        CS.list = CS.list.filter((x) => x.id !== cp.id);
        toast('Kayıt alanı dolu. Eski kuponlardan birkaçını silip yeniden dene.');
        renderSide();
        return;
      }
      toLocal('Hesaba kayıt yapılamadı.');
      if (!CS.list.some((x) => x.id === cp.id)) CS.list.push(cp);
      persistLocal();
      renderSide();
    }
  }
  async function delCoupon(id) {
    const cp = CS.list.find((x) => x.id === id);
    if (!cp) return;
    CS.list = CS.list.filter((x) => x !== cp);
    renderSide();
    renderHeader();
    toast('Kupon silindi', { act: 'Geri al', fn: () => saveCoupon(cp) });
    if (CS.col) {
      CS.gone.add(id);
      CS.pend.delete(id);
      try {
        await CS.col.doc(id).delete();
      } catch (e) {
        if (!CS.gone.has(id)) return;
        CS.gone.delete(id);
        if (!CS.list.some((x) => x.id === id)) CS.list.push(cp);
        toast('Kupon silinemedi, yeniden dene.');
        renderSide();
        return;
      }
      CS.gone.delete(id);
    } else persistLocal();
  }

  /* ---------- maç listesi ---------- */
  function refreshMatches() {
    MS = SIM.list(NOW);
  }
  const PHO = { '1H': 0, '2H': 0, HT: 0, pre: 1, FT: 2 };
  function order(a, b) {
    const sa = ST(a), sb = ST(b);
    const d = PHO[sa.ph] - PHO[sb.ph];
    if (d) return d;
    return sa.ph === 'FT' ? b.ko - a.ko : a.ko - b.ko;
  }
  function phCls(st) {
    return st.ph === '1H' || st.ph === '2H' ? 'live' : st.ph === 'HT' ? 'ht' : st.ph === 'FT' ? 'ft' : 'pre';
  }
  // başlama saati bugün değilse gün adı da yazılır
  function dayLbl(t) {
    const d = new Date(t), n = new Date(NOW);
    const k = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
    return k === 0 ? '' : k === 1 ? 'Yarın' : k === -1 ? 'Dün' : d.toLocaleDateString('tr-TR', { weekday: 'short' });
  }
  const koTxt = (m) => {
    const d = dayLbl(m.ko);
    return (d ? d + ' ' : '') + hhmm(m.ko);
  };
  function minTxt(m, st) {
    if (st.live) return st.ph === 'pre' ? koTxt(m) : st.disp || '';
    if (st.ph === 'pre') return hhmm(m.ko);
    if (st.ph === 'HT') return 'DA';
    if (st.ph === 'FT') return 'MS';
    const mn = Math.floor(st.clk / 60) + 1;
    if (st.ph === '1H') return mn > 45 ? '45+' + (mn - 45) + "'" : mn + "'";
    return mn > 90 ? '90+' + (mn - 90) + "'" : mn + "'";
  }
  function clkTxt(m, st) {
    if (st.live) return st.sec != null && (st.ph === '1H' || st.ph === '2H') ? mmss(st.sec) : minTxt(m, st);
    if (st.ph === 'pre') return hhmm(m.ko);
    if (st.ph === 'HT') return 'DA';
    if (st.ph === 'FT') return 'MS';
    return mmss(st.clk);
  }
  function evMin(e) {
    if (e.dm) return e.dm;
    const mn = Math.floor(e.c / 60) + 1;
    if (e.p === 1) return mn > 45 ? '45+' + (mn - 45) + "'" : mn + "'";
    return mn > 90 ? '90+' + (mn - 90) + "'" : mn + "'";
  }
  const lastGoalW = (st) => {
    for (let i = st.keys.length - 1; i >= 0; i--) if (st.keys[i].t === 'goal') return st.keys[i].w;
    return -1e9;
  };
  const scoreTxt = (st) => (st.ph === 'pre' ? '–' : st.sc[0] + '-' + st.sc[1]);
  const reds = (n) => (n > 0 ? '<i class="rcard" title="Kırmızı kart">' + (n > 1 ? n : '') + '</i>' : '');

  /* ---------- oran düğmeleri ---------- */
  const MOV = new Map();
  function moveOf(k, o) {
    const r = MOV.get(k);
    if (!r) {
      if (MOV.size > 4000) MOV.clear();
      MOV.set(k, { o, dir: '', until: 0 });
      return '';
    }
    if (o > 0 && r.o > 0 && o !== r.o) {
      r.dir = o > r.o ? 'up' : 'dn';
      r.until = NOW + 6000;
    }
    if (o > 0) r.o = o;
    return NOW < r.until ? r.dir : '';
  }
  const inSlip = (k) => S.slip.some((x) => x.k === k);
  function oddBtn(m, st, s, label) {
    s.mid = m.id;
    const k = SIM.selKey(s);
    const o = SIM.oddOf(m, st, s);
    const mv = moveOf(k, o);
    const al = m.home.name + ' - ' + m.away.name + ', ' + SIM.selLabel(m, s).join(' ');
    if (o <= 0) return '<button class="odd lock" type="button" disabled data-k="' + esc(k) + '" aria-label="' + esc(al) + (o < 0 ? ', askıda' : ', kapalı') + '"><span>' + esc(label) + '</span><b>' + (o < 0 ? I.lock : '–') + '</b></button>';
    const on = inSlip(k);
    const mdl = LIVE && !SIM.real(m, st, s);
    return '<button class="odd' + (on ? ' on' : '') + (mv ? ' ' + mv : '') + (mdl ? ' mdl' : '') + '" type="button" data-act="odd" data-sel="' + esc(k) + '" data-k="' + esc(k) + '" aria-pressed="' + on + '" aria-label="' + esc(al) + ', oran ' + fmtOdd(o) + (mdl ? ', model oranı' : '') + '"><span>' + esc(label) + '</span><b>' + fmtOdd(o) + '</b></button>';
  }
  const MKT = {
    '1x2': [['1', '1'], ['X', 'X'], ['2', '2']],
    dc: [['1X', '1X'], ['12', '12'], ['X2', 'X2']],
    btts: [['Var', 'KG var'], ['Yok', 'KG yok']],
    ou25: [['Alt', 'Alt'], ['Üst', 'Üst']]
  };
  // gerçek veride listedeki alt/üst, bahis şirketinin o maç için açtığı ana çizgidir
  function mainLine(m, st) {
    if (!LIVE) return 2.5;
    return (SIM.mainLine && SIM.mainLine(m, st)) || suggestLine(m, st, 'goals', 2);
  }
  function listOdds(m, st) {
    const mk = S.market;
    const ln = mk === 'ou25' ? mainLine(m, st) : 0;
    return MKT[mk].map(([p, lab]) => oddBtn(m, st, mk === 'ou25' ? { mk: 'ou', stat: 'goals', side: 2, per: 0, line: ln, pick: p } : { mk, pick: p }, LIVE && mk === 'ou25' ? lab + ' ' + ln : lab)).join('');
  }

  /* ---------- favoriler ---------- */
  const isFav = (id) => S.fav.indexOf(id) >= 0;
  function favBtn(m, cls) {
    const on = isFav(m.id);
    return '<button class="fav' + (cls ? ' ' + cls : '') + '" type="button" data-act="fav" data-id="' + m.id + '" aria-pressed="' + on + '" aria-label="' + esc(m.home.name + ' - ' + m.away.name) + (on ? ', favorilerden çıkar' : ', favorilere ekle') + '" title="' + (on ? 'Favorilerden çıkar' : 'Favorilere ekle: gol ve maç sonu bildirimi') + '">' + I.star + '</button>';
  }
  function favMatches() {
    return S.fav.map((id) => SIM.getMatch(id)).filter(Boolean);
  }

  /* ---------- skor listesi ---------- */
  function filterOk(st) {
    const f = S.filter;
    if (f === 'all' || f === 'fav') return true;
    if (f === 'live') return isLive(st);
    if (f === 'pre') return st.ph === 'pre';
    return st.ph === 'FT';
  }
  function searchOk(m) {
    const q = norm(S.q.trim());
    if (!q) return true;
    return [m.L.name, m.home.name, m.away.name, m.home.code, m.away.code, m.home.raw, m.away.raw].some((x) => x && norm(x).indexOf(q) >= 0);
  }
  function rowHTML(m) {
    const st = ST(m);
    const pc = phCls(st);
    const hot = isLive(st) && st.x - lastGoalW(st) < 60;
    const sc = st.ph === 'pre' ? '' : '<b>' + st.sc[0] + '</b><b>' + st.sc[1] + '</b>';
    return '<div class="row ' + pc + (hot ? ' hot' : '') + (isFav(m.id) ? ' isfav' : '') + '" data-k="' + m.id + '">' + favBtn(m) +
      '<button class="rm" type="button" data-act="open" data-id="' + m.id + '" aria-label="' + esc(m.home.name + ' - ' + m.away.name) + ' detay">' +
      '<span class="st">' + (st.live && st.ph === 'pre' && dayLbl(m.ko) ? esc(hhmm(m.ko)) + '<small>' + esc(dayLbl(m.ko)) + '</small>' : esc(minTxt(m, st))) + '</span>' +
      '<span class="tms"><span class="tn">' + badge(m.home) + '<span class="nm">' + esc(m.home.name) + '</span>' + reds(st.red[0]) + '</span>' +
      '<span class="tn">' + badge(m.away) + '<span class="nm">' + esc(m.away.name) + '</span>' + reds(st.red[1]) + '</span></span>' +
      '<span class="scs">' + sc + '</span></button>' +
      '<div class="ods n' + MKT[S.market].length + '">' + listOdds(m, st) + '</div></div>';
  }
  function renderScores() {
    const n = { all: 0, live: 0, pre: 0, ft: 0 };
    const groups = [];
    // favori maçlar en üstte kendi grubunda; lig gruplarında tekrar edilmez
    const fv = favMatches().filter((m) => searchOk(m));
    const fset = new Set(fv.map((m) => m.id));
    const favVis = fv.filter((m) => S.filter === 'fav' || filterOk(ST(m))).sort(order);
    if (S.filter !== 'fav')
      for (const L of SIM.LEAGUES) {
        const ms = MS.filter((m) => m.L === L && searchOk(m));
        ms.forEach((m) => {
          const st = ST(m);
          n.all++;
          if (isLive(st)) n.live++;
          else if (st.ph === 'pre') n.pre++;
          else n.ft++;
        });
        const vis = ms.filter((m) => !fset.has(m.id) && filterOk(ST(m))).sort(order);
        if (vis.length) groups.push([L, vis, ms.filter((m) => isLive(ST(m))).length]);
      }
    else MS.forEach((m) => {
      if (!searchOk(m)) return;
      const st = ST(m);
      n.all++;
      if (isLive(st)) n.live++;
      else if (st.ph === 'pre') n.pre++;
      else n.ft++;
    });
    setText($('#nAll'), String(n.all));
    setText($('#nLive'), String(n.live));
    setText($('#nPre'), String(n.pre));
    setText($('#nFt'), String(n.ft));
    setText($('#nFav'), S.fav.length ? String(S.fav.length) : '');
    $$('#chips [data-v]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === S.filter)));
    $$('#mkts [data-v]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === S.market)));
    const favHTML = favVis.length ? '<section class="lg fv" data-k="lg-fav"><h3 class="lgh">' + I.star + '<span>Favorilerim</span>' + (S.ntf ? '<small class="bl" title="Bildirimler açık">' + I.bell + '</small>' : '') + '</h3>' +
      favVis.map((m) => rowHTML(m).replace('<span class="tms">', '<span class="tms"><span class="lgn">' + flag(m.L.flag) + esc(m.L.name) + '</span>')).join('') + '</section>' : '';
    const html = favHTML + groups.map(([L, ms, lv]) =>
      '<section class="lg" data-k="lg-' + L.id + '"><h3 class="lgh">' + flag(L.flag) + '<span>' + esc(L.name) + '</span>' + (lv ? '<small>' + lv + ' canlı</small>' : '') + '</h3>' + ms.map(rowHTML).join('') + '</section>'
    ).join('');
    const q = S.q.trim();
    const none = S.filter === 'fav'
      ? '<div class="empty big" data-k="empty">' + I.star + '<p>Henüz favori maç yok.</p><p class="note">Bir maçın yanındaki yıldıza dokun; gol, kırmızı kart, devre arası ve maç sonunda bildirim gelsin.</p></div>'
      : '<p class="empty" data-k="empty">' + (q ? '“' + esc(q) + '” için maç bulunamadı.' : 'Bu filtrede şu an maç yok.') + '</p>';
    morph($('#list'), html || none);
  }

  /* ---------- paneller ---------- */
  function interest(m) {
    const st = ST(m);
    return (st.ph === '1H' || st.ph === '2H' ? 100 : st.ph === 'HT' ? 40 : 0) + (st.sc[0] + st.sc[1]) * 6 - Math.abs(st.clk / 60 - 50) * 0.3;
  }
  function ensurePanels() {
    while (S.panels.length < 6) S.panels.push(null);
    while (S.hold.length < 6) S.hold.push(false);
    const used = new Set(S.panels.slice(0, S.layout).filter(Boolean));
    const cands = MS.filter((m) => isLive(ST(m))).sort((a, b) => interest(b) - interest(a));
    const later = MS.filter((m) => ST(m).ph === 'pre').sort((a, b) => a.ko - b.ko);
    let ch = false;
    for (let i = 0; i < S.layout; i++) {
      const id = S.panels[i];
      let stale = !id;
      if (id) {
        const m = SIM.getMatch(id);
        stale = !m || (ST(m).ph === 'FT' && NOW - ftAt(m) > 20 * 60e3);
      }
      if (!stale || (S.hold[i] && !id)) continue;
      const c = cands.find((m) => !used.has(m.id)) || later.find((m) => !used.has(m.id));
      S.panels[i] = c ? c.id : null;
      if (c) used.add(c.id);
      ch = true;
    }
    if (ch) saveSoon();
  }
  const FLASH = new Map();
  function pickerHTML(i) {
    const used = new Set(S.panels.slice(0, S.layout).filter(Boolean));
    const ms = MS.filter((m) => ST(m).ph !== 'FT' && !used.has(m.id)).sort(order);
    return '<div class="pick" data-k="pick' + i + '" role="menu" aria-label="Panel için maç seç"><p>Panele maç seç</p>' +
      (ms.length ? ms.map((m) => {
        const st = ST(m);
        return '<button type="button" role="menuitem" data-act="pickm" data-i="' + i + '" data-id="' + m.id + '" data-k="pk' + m.id + '"><span class="st ' + phCls(st) + '">' + esc(minTxt(m, st)) + '</span>' + flag(m.L.flag) + '<span class="pn">' + esc(m.home.name) + ' <b>' + esc(scoreTxt(st)) + '</b> ' + esc(m.away.name) + '</span></button>';
      }).join('') : '<p>Seçilebilecek maç yok.</p>') + '</div>';
  }
  function panelHTML(m, i) {
    const st = ST(m);
    const C = st.cnt[0];
    const pos = SIM.poss(st, 0);
    const pt = pos[0] + pos[1];
    const p0 = pt ? Math.round((pos[0] / pt) * 100) : 50;
    const hot = isLive(st) && st.x - lastGoalW(st) < 60;
    const fl = (FLASH.get(m.id) || 0) > NOW;
    const tm = (t, k) => '<span class="tm' + (k ? ' a' : '') + '">' + (k ? badge(t) + reds(st.red[1]) : '') + '<span class="nm"><span class="fn">' + esc(t.name) + '</span><span class="cd">' + esc(t.code) + '</span></span>' + (k ? '' : reds(st.red[0]) + badge(t)) + '</span>';
    const cell = (l, v) => '<span><small>' + l + '</small><b>' + v + '</b></span>';
    return '<article class="pnl' + (fl ? ' flash' : '') + '" data-k="p' + i + '-' + m.id + '" aria-label="' + esc(m.home.name + ' - ' + m.away.name) + '">' +
      '<header class="ph"><button class="pt" type="button" data-act="open" data-id="' + m.id + '" aria-label="' + esc(m.home.name + ' ' + scoreTxt(st) + ' ' + m.away.name) + ', maç detayı">' + tm(m.home, 0) +
      '<span class="sc' + (hot ? ' hot' : '') + '">' + (st.ph === 'pre' ? '<i>v</i>' : st.sc[0] + '<i>-</i>' + st.sc[1]) + '</span>' + tm(m.away, 1) + '</button></header>' +
      '<div class="pw"><div class="pitch" data-keep data-pid="' + m.id + '" data-k="pp' + m.id + '"></div>' +
      '<div class="pa">' + favBtn(m, 'ib') +
      '<button class="ib" type="button" data-act="swap" data-i="' + i + '" aria-label="Maçı değiştir" aria-expanded="' + (UI.pick === i) + '">' + I.swap + '</button>' +
      (S.layout > 1 ? '<button class="ib" type="button" data-act="focus" data-i="' + i + '" aria-label="Paneli büyüt">' + I.expand + '</button>' : '') +
      '<button class="ib" type="button" data-act="pclose" data-i="' + i + '" aria-label="Paneli boşalt">' + I.close + '</button></div></div>' +
      '<footer class="pf">' + cell('Şut', C.shots[0] + '-' + C.shots[1]) + cell('İsabetli', C.sot[0] + '-' + C.sot[1]) + cell('Korner', C.cor[0] + '-' + C.cor[1]) +
      cell('Top', st.ph === 'pre' || !pt ? '–' : '%' + p0 + '-' + (100 - p0)) + '</footer>' +
      (UI.pick === i ? pickerHTML(i) : '') + '</article>';
  }
  function emptyHTML(i) {
    return '<article class="pnl empty" data-k="pe' + i + '"><div class="pe">' + I.grid + '<p>Bu panel boş</p><button class="btn" type="button" data-act="swap" data-i="' + i + '">Maç seç</button></div>' + (UI.pick === i ? pickerHTML(i) : '') + '</article>';
  }
  function renderPanels() {
    ensurePanels();
    const g = $('#panels');
    g.dataset.n = String(S.layout);
    $$('#lay [data-n]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.n === S.layout)));
    const html = S.panels.slice(0, S.layout).map((id, i) => {
      const m = id && SIM.getMatch(id);
      return m ? panelHTML(m, i) : emptyHTML(i);
    }).join('');
    morph(g, html);
  }
  function pinMatch(id) {
    const n = S.layout;
    let i = S.panels.slice(0, n).indexOf(id);
    if (i >= 0) {
      toast('Bu maç zaten panelde');
      return;
    }
    i = S.panels.slice(0, n).findIndex((x) => !x);
    if (i < 0) {
      if (n < 6) {
        S.layout = n === 1 ? 2 : n === 2 ? 4 : 6;
        i = n;
      } else i = n - 1;
    }
    S.panels[i] = id;
    S.hold[i] = false;
    toast('Panele eklendi');
  }

  /* ---------- saha çizimi ve animasyon ---------- */
  const FORM = [
    [[4, 34], [18, 9], [16, 25], [16, 43], [18, 59], [34, 12], [32, 27], [32, 41], [34, 56], [46, 27], [46, 41]],
    [[4, 34], [18, 9], [16, 25], [16, 43], [18, 59], [31, 20], [29, 34], [31, 48], [45, 12], [48, 34], [45, 56]],
    [[4, 34], [18, 9], [16, 25], [16, 43], [18, 59], [28, 26], [28, 42], [40, 12], [40, 34], [40, 56], [49, 34]]
  ];
  const EVL = {
    ko: 'Başlama vuruşu', safe: 'Top kontrolünde', att: 'Atak', dang: 'Tehlikeli atak', shot: 'Şut · dışarı', blk: 'Şut · blok', sot: 'İsabetli şut · kurtarış',
    goal: 'GOL', cor: 'Korner', foul: 'Faul', fk: 'Serbest vuruş', pen: 'Penaltı', yc: 'Sarı kart', rc: 'Kırmızı kart', off: 'Ofsayt', thr: 'Taç',
    gk: 'Kale vuruşu', ht: 'Devre arası', ft: 'Maç sonu', sub: 'Oyuncu değişikliği', post: 'Direkten döndü', pmiss: 'Penaltı kaçtı'
  };
  function evLabel(e) {
    if (e.k === 'pen' && e.t === 'sot') return 'Penaltı · kaleci kurtardı';
    if (e.k === 'pen' && e.t === 'shot') return 'Penaltı · dışarı';
    if (e.t === 'rc' && e.y2) return 'İkinci sarıdan kırmızı';
    if (e.t === 'goal' && e.k === 'pen' && LIVE) return 'GOL · penaltı';
    return EVL[e.t] || e.t;
  }
  const LINES =
    '<g fill="none" stroke="rgba(255,255,255,.75)" stroke-width=".35"><rect x="0" y="0" width="105" height="68"/><line x1="52.5" y1="0" x2="52.5" y2="68"/>' +
    '<circle cx="52.5" cy="34" r="9.15"/><rect x="0" y="13.84" width="16.5" height="40.32"/><rect x="88.5" y="13.84" width="16.5" height="40.32"/>' +
    '<rect x="0" y="24.84" width="5.5" height="18.32"/><rect x="99.5" y="24.84" width="5.5" height="18.32"/>' +
    '<path d="M16.5 26.69A9.15 9.15 0 0 1 16.5 41.31M88.5 26.69A9.15 9.15 0 0 0 88.5 41.31M0 1A1 1 0 0 0 1 0M104 0A1 1 0 0 0 105 1M0 67A1 1 0 0 1 1 68M104 68A1 1 0 0 1 105 67"/></g>' +
    '<g fill="rgba(255,255,255,.8)"><circle cx="52.5" cy="34" r=".5"/><circle cx="11" cy="34" r=".4"/><circle cx="94" cy="34" r=".4"/></g>' +
    '<g fill="rgba(255,255,255,.18)" stroke="rgba(255,255,255,.8)" stroke-width=".3"><rect x="-1.8" y="30.34" width="1.8" height="7.32"/><rect x="105" y="30.34" width="1.8" height="7.32"/></g>';
  const PITCH = new Map();
  let pid = 0;
  function gkColor(k0, k1) {
    for (const c of ['#ff9f1c', '#b14aed', '#22d3ee', '#f4f4f4']) if (cdist(c, k0) > 140 && cdist(c, k1) > 140) return c;
    return '#ff9f1c';
  }
  function buildPitch(el, m) {
    const id = ++pid;
    let stripes = '';
    for (let i = 0; i < 12; i++) stripes += '<rect x="' + (-2 + i * 9.083).toFixed(3) + '" y="-1" width="9.1" height="70" fill="' + (i % 2 ? '#2f8441' : '#2a7a3b') + '"/>';
    const k = m.kit;
    const strk = (c) => (lum(c) > 0.35 ? 'rgba(0,0,0,.55)' : 'rgba(255,255,255,.85)');
    const g0 = gkColor(k[0], k[1]);
    const g1 = gkColor(k[1], g0);
    el.innerHTML =
      '<svg viewBox="-2 -1 109 70" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs>' +
      '<linearGradient id="zg' + id + '" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-opacity="0"/><stop offset="1" stop-opacity=".6"/></linearGradient>' +
      '<linearGradient id="lt' + id + '" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>' +
      stripes + '<rect x="-2" y="-1" width="109" height="70" fill="url(#lt' + id + ')"/>' + LINES +
      '<rect class="zn" x="0" y="0" width="0" height="68" fill="url(#zg' + id + ')"/>' +
      '<path class="p0" fill="' + k[0] + '" stroke="' + strk(k[0]) + '" stroke-width=".3"/><path class="g0" fill="' + g0 + '" stroke="rgba(0,0,0,.5)" stroke-width=".3"/>' +
      '<path class="p1" fill="' + k[1] + '" stroke="' + strk(k[1]) + '" stroke-width=".3"/><path class="g1" fill="' + g1 + '" stroke="rgba(0,0,0,.5)" stroke-width=".3"/>' +
      '<circle class="bs" r="1.05" fill="rgba(0,0,0,.35)" cx="52.9" cy="34.5"/><circle class="bl" r=".95" fill="#fff" stroke="#111" stroke-width=".25" cx="52.5" cy="34"/></svg>' +
      '<div class="evl"><b></b><span></span></div><div class="pcl"></div><div class="gol" hidden><b>GOL</b><span></span></div>';
    const P = {
      m, el, id,
      zn: el.querySelector('.zn'), stop: el.querySelectorAll('#zg' + id + ' stop'), grad: el.querySelector('#zg' + id),
      pa: [el.querySelector('.p0'), el.querySelector('.p1')], ga: [el.querySelector('.g0'), el.querySelector('.g1')],
      bl: el.querySelector('.bl'), bs: el.querySelector('.bs'), evl: el.querySelector('.evl'), evb: el.querySelector('.evl b'), evs: el.querySelector('.evl span'),
      pcl: el.querySelector('.pcl'), gol: el.querySelector('.gol'), golS: el.querySelector('.gol span'),
      pl: [0, 1].map(() => FORM[0].map(() => [52.5, 34])), tg: [0, 1].map(() => FORM[0].map(() => [0, 0])),
      ball: [52.5, 34], k: -1, ev: null, init: false, lx: -1, ly: -1, lt: 0
    };
    return P;
  }
  function syncPitches() {
    const els = $$('.pitch[data-pid]');
    const set = new Set(els);
    for (const el of Array.from(PITCH.keys())) if (!set.has(el) || !el.isConnected) PITCH.delete(el);
    for (const el of els) {
      if (PITCH.has(el)) continue;
      const m = SIM.getMatch(el.dataset.pid);
      if (m) {
        const P = LIVE ? buildLive(el, m) : buildPitch(el, m);
        PITCH.set(el, P);
        draw(P, Date.now(), 1, true);
      }
    }
  }
  function lastIdx(E, x) {
    let lo = 0, hi = E.length - 1, r = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (E[mid].w <= x) {
        r = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return r;
  }
  function modeOf(e, ph) {
    if (!e || ph === 'pre' || ph === 'HT' || ph === 'FT' || e.t === 'ko' || e.t === 'goal' || e.t === 'ht' || e.t === 'ft') return { ko: true, pt: -1, lvl: 0 };
    const s = e.s;
    const lv = (T) => {
      const rx = T === 0 ? e.x : 105 - e.x;
      return rx < 50 ? 0 : rx < 76 ? 1 : 2;
    };
    switch (e.t) {
      case 'safe':
      case 'gk':
        return { pt: s, lvl: 0 };
      case 'att':
        return { pt: s, lvl: 1 };
      case 'dang':
      case 'shot':
      case 'sot':
      case 'blk':
      case 'cor':
      case 'pen':
        return { pt: s, lvl: 2 };
      case 'fk':
      case 'thr':
        return { pt: s, lvl: lv(s) };
      case 'off':
        return { pt: 1 - s, lvl: 0 };
      default:
        return { pt: 1 - s, lvl: lv(1 - s) };
    }
  }
  function ballAt(E, k, x, live) {
    let kc = k;
    while (kc >= 0 && E[kc].t === 'sub') kc--;
    const e = kc >= 0 ? E[kc] : null;
    if (!e || !live) return [52.5, 34, e];
    let kn = k + 1;
    while (kn < E.length && E[kn].t === 'sub') kn++;
    const nx = E[kn];
    if (!nx || nx.t === 'ht' || nx.t === 'ft' || nx.w <= e.w) return [e.x, e.y, e];
    const f = clamp((x - e.w) / (nx.w - e.w), 0, 1);
    const g = clamp((f - 0.35) / 0.65, 0, 1);
    const s = g * g * (3 - 2 * g);
    return [e.x + (nx.x - e.x) * s, e.y + (nx.y - e.y) * s, e];
  }
  const ZONE = { post: [78, 105, 0.85], safe: [0, 52.5, 0.45], att: [52.5, 78, 0.6], dang: [78, 105, 0.85], shot: [78, 105, 0.85], sot: [78, 105, 0.9], blk: [78, 105, 0.85], cor: [78, 105, 0.8], pen: [78, 105, 0.95], goal: [78, 105, 1] };
  function setZone(P, e) {
    const z = e && e.s >= 0 ? ZONE[e.t] : null;
    if (!z) {
      P.zn.setAttribute('width', '0');
      return;
    }
    const T = e.s;
    const col = P.m.kit[T];
    P.stop.forEach((s) => s.setAttribute('stop-color', col));
    P.grad.setAttribute('x1', T === 0 ? '0' : '1');
    P.grad.setAttribute('x2', T === 0 ? '1' : '0');
    P.zn.setAttribute('x', String(T === 0 ? z[0] : 105 - z[1]));
    P.zn.setAttribute('width', String(z[1] - z[0]));
    P.zn.setAttribute('opacity', String(z[2]));
  }
  const circ = (x, y, r) => 'M' + (x - r).toFixed(2) + ' ' + y.toFixed(2) + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0';
  function drawPitch(P, now, dt, snap) {
    const m = P.m, E = m.ev;
    const x = (now - m.ko) / 1000;
    const ph = x < 0 ? 'pre' : x < m.htW ? '1H' : x < m.h2W ? 'HT' : x < m.ftW ? '2H' : 'FT';
    const live = ph === '1H' || ph === '2H';
    let k = P.k;
    if (k < 0 || k >= E.length || E[k].w > x || (k + 1 < E.length && E[k + 1].w <= x && E[k + 1].w < x - 5)) k = lastIdx(E, x);
    else while (k + 1 < E.length && E[k + 1].w <= x) k++;
    P.k = k;
    const b = ballAt(E, k, x, live);
    const e = b[2];
    const t = now / 1000;
    // olay etiketi ve bölge
    if (e !== P.ev || !P.init) {
      P.ev = e;
      P.init = true;
      setZone(P, live ? e : null);
      if (!live) {
        P.evb.textContent = '';
        P.evs.textContent = ph === 'pre' ? 'Başlama ' + hhmm(m.ko) : ph === 'HT' ? 'Devre arası' : 'Maç sonu';
      } else if (e) {
        P.evb.textContent = e.s >= 0 ? m.t[e.s].code : '';
        P.evs.textContent = evLabel(e);
      }
      P.evl.className = 'evl' + (e && live ? ' t-' + e.t : '') + (live ? '' : ' still') + (P.dn ? ' dn' : '');
    }
    const showGoal = e && e.t === 'goal' && x - e.w < 10 && x >= e.w;
    if (showGoal === P.gol.hidden) {
      P.gol.hidden = !showGoal;
      if (showGoal) {
        P.golS.textContent = m.t[e.s].name;
        P.gol.style.background = 'linear-gradient(90deg, transparent, ' + ui(m)[e.s] + 'cc 30%, ' + ui(m)[e.s] + 'cc 70%, transparent)';
      }
    }
    // saat etiketi (saniyede bir)
    if (snap || now - P.lt > 900) {
      P.lt = now;
      const st = SIM.stateAt(m, now);
      setText(P.pcl, ph === '1H' ? '1Y ' + mmss(st.clk) : ph === '2H' ? '2Y ' + mmss(st.clk) : ph === 'HT' ? 'DA ' + st.sc.join('-') : ph === 'FT' ? 'MS ' + st.sc.join('-') : 'Başlama ' + hhmm(m.ko));
    }
    // oyuncular
    const md = modeOf(live ? e : null, ph);
    const bx = b[0], by = b[1];
    for (let T = 0; T < 2; T++) {
      const F = FORM[m.t[T].form];
      const rel = T === 0 ? bx : 105 - bx, relY = T === 0 ? by : 68 - by;
      const att = md.pt === T;
      const C = clamp(rel * 0.6 + (att ? 12 : -6) + (att ? md.lvl * 3 : -md.lvl * 2), 22, 75);
      for (let i = 0; i < 11; i++) {
        const f = F[i];
        let px, py;
        if (md.ko) {
          px = Math.min(f[0], 49.2);
          py = f[1];
        } else if (i === 0) {
          px = 3 + clamp((rel - 20) * 0.05, 0, 4);
          py = 34 + (relY - 34) * 0.18;
        } else {
          px = C + (f[0] - 30) * (att ? 1 : 0.7);
          py = 34 + (f[1] - 34) * (att ? 1.1 : 0.78) + (relY - 34) * 0.3;
        }
        if (!RM.matches) {
          px += Math.sin(t * 0.6 + i * 2.1 + T * 5) * 0.6;
          py += Math.cos(t * 0.5 + i * 1.3 + T * 3) * 0.6;
        }
        px = clamp(px, 1.5, 103.5);
        py = clamp(py, 1.5, 66.5);
        P.tg[T][i][0] = T === 0 ? px : 105 - px;
        P.tg[T][i][1] = T === 0 ? py : 68 - py;
      }
    }
    if (!md.ko && md.pt >= 0) {
      const A = md.pt, Dd = 1 - A;
      const near = (T) => {
        let bi = 1, bd = 1e9;
        for (let i = 1; i < 11; i++) {
          const d = Math.hypot(P.tg[T][i][0] - bx, P.tg[T][i][1] - by);
          if (d < bd) {
            bd = d;
            bi = i;
          }
        }
        return bi;
      };
      const ia = near(A), id = near(Dd);
      P.tg[A][ia][0] = bx + (A === 0 ? -1.2 : 1.2);
      P.tg[A][ia][1] = by + 0.6;
      P.tg[Dd][id][0] = bx + (A === 0 ? 2.4 : -2.4);
      P.tg[Dd][id][1] = by - 0.8;
    }
    const kp = snap || RM.matches ? 1 : 1 - Math.exp(-dt * 2.4);
    const kb = snap || RM.matches ? 1 : 1 - Math.exp(-dt * 7);
    for (let T = 0; T < 2; T++) {
      let d = '';
      for (let i = 0; i < 11; i++) {
        const p = P.pl[T][i], q = P.tg[T][i];
        p[0] += (q[0] - p[0]) * kp;
        p[1] += (q[1] - p[1]) * kp;
        if (i === 0) P.ga[T].setAttribute('d', circ(p[0], p[1], 1.25));
        else d += circ(p[0], p[1], 1.25);
      }
      P.pa[T].setAttribute('d', d);
    }
    P.ball[0] += (bx - P.ball[0]) * kb;
    P.ball[1] += (by - P.ball[1]) * kb;
    P.bl.setAttribute('cx', P.ball[0].toFixed(2));
    P.bl.setAttribute('cy', P.ball[1].toFixed(2));
    P.bs.setAttribute('cx', (P.ball[0] + 0.4).toFixed(2));
    P.bs.setAttribute('cy', (P.ball[1] + 0.5).toFixed(2));
    // etiket topu izler
    const ry = ((P.ball[1] + 1) / 70) * 100;
    const dn = live && ry < 40;
    const lx = clamp(((P.ball[0] + 2) / 109) * 100, 14, 86), ly = dn ? clamp(ry, 12, 40) : clamp(ry, 24, 96);
    const fx = live ? lx : 50, fy = live ? ly : 56;
    if (dn !== !!P.dn) {
      P.dn = dn;
      P.evl.classList.toggle('dn', dn);
    }
    if (Math.abs(fx - P.lx) > 0.15 || Math.abs(fy - P.ly) > 0.15) {
      P.lx = fx;
      P.ly = fy;
      P.evl.style.left = fx.toFixed(2) + '%';
      P.evl.style.top = fy.toFixed(2) + '%';
    }
  }
  let lastTs = 0, lastRM = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (doc.hidden || !PITCH.size) return;
    const dt = Math.min(0.12, (ts - lastTs) / 1000);
    if (dt < 0.03) return;
    if (RM.matches) {
      if (ts - lastRM < 1000) return;
      lastRM = ts;
    }
    lastTs = ts;
    const now = Date.now();
    for (const P of PITCH.values()) if (P.el.offsetParent !== null) draw(P, now, dt, false);
  }
  const draw = (P, now, dt, snap) => (P.live ? drawLive(P, now, dt, snap) : drawPitch(P, now, dt, snap));

  /* ---------- gerçek veri sahası ----------
     Oyuncu konumu verisi yok: top, son olayın sahadaki yerinde durur, etiket olayı ve dakikasını söyler.
     Şutların yeri 365Scores'un şut haritasından gelir ve gerçektir; korner, faul, taç gibi olayların yeri yaklaşıktır. */
  function buildLive(el, m) {
    const id = ++pid;
    let stripes = '';
    for (let i = 0; i < 12; i++) stripes += '<rect x="' + (-2 + i * 9.083).toFixed(3) + '" y="-1" width="9.1" height="70" fill="' + (i % 2 ? '#2f8441' : '#2a7a3b') + '"/>';
    const k = m.kit;
    el.innerHTML =
      '<svg viewBox="-2 -1 109 70" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs>' +
      '<linearGradient id="zg' + id + '" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-opacity="0"/><stop offset="1" stop-opacity=".6"/></linearGradient>' +
      '<linearGradient id="lt' + id + '" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>' +
      stripes + '<rect x="-2" y="-1" width="109" height="70" fill="url(#lt' + id + ')"/>' + LINES +
      '<rect class="zn" x="0" y="0" width="0" height="68" fill="url(#zg' + id + ')"/>' +
      '<circle class="rg" r="2.6" fill="none" stroke="#fff" stroke-width=".45" cx="52.5" cy="34"/>' +
      '<circle class="bs" r="1.05" fill="rgba(0,0,0,.35)" cx="52.9" cy="34.5"/><circle class="bl" r=".95" fill="#fff" stroke="#111" stroke-width=".25" cx="52.5" cy="34"/></svg>' +
      '<div class="evl"><b></b><span></span></div><div class="pcl"></div>' +
      '<div class="pdir"><span><i style="background:' + k[0] + '"></i>' + esc(m.home.code) + ' →</span><span>← ' + esc(m.away.code) + '<i style="background:' + k[1] + '"></i></span></div>' +
      '<div class="gol" hidden><b>GOL</b><span></span></div>';
    return {
      m, el, id, live: true,
      zn: el.querySelector('.zn'), stop: el.querySelectorAll('#zg' + id + ' stop'), grad: el.querySelector('#zg' + id), rg: el.querySelector('.rg'),
      bl: el.querySelector('.bl'), bs: el.querySelector('.bs'), evl: el.querySelector('.evl'), evb: el.querySelector('.evl b'), evs: el.querySelector('.evl span'),
      pcl: el.querySelector('.pcl'), gol: el.querySelector('.gol'), golS: el.querySelector('.gol span'),
      ball: [52.5, 34], ev: null, ph: '', init: false, lx: -1, ly: -1, lt: 0, dn: false
    };
  }
  function drawLive(P, now, dt, snap) {
    const m = P.m, E = m.ev;
    const st = SIM.stateAt(m, now);
    const ph = st.ph, live = ph === '1H' || ph === '2H';
    let i = E.length - 1;
    while (i >= 0 && E[i].at > now) i--;
    const e = i >= 0 ? E[i] : null;
    let pe = null;
    for (let j = i; j >= 0 && j > i - 40; j--)
      if (E[j].x != null) {
        pe = E[j];
        break;
      }
    if (e !== P.ev || !P.init || P.ph !== ph) {
      const fresh = P.init && e && e !== P.ev && e.at > 0;
      P.ev = e;
      P.init = true;
      P.ph = ph;
      setZone(P, live && e && e.x != null ? e : null);
      if (!live) {
        P.evb.textContent = '';
        P.evs.textContent = ph === 'pre' ? 'Başlama ' + koTxt(m) : ph === 'HT' ? (st.et ? 'Uzatma arası' : 'Devre arası') : st.void ? (st.disp === 'Ert.' ? 'Maç ertelendi' : 'Maç iptal') : 'Maç sonu';
      } else if (e) {
        P.evb.textContent = e.s >= 0 ? m.t[e.s].code : '';
        P.evs.textContent = evLabel(e) + (e.dm ? ' · ' + e.dm : '');
      } else {
        P.evb.textContent = '';
        P.evs.textContent = 'Maç sürüyor';
      }
      P.evl.className = 'evl' + (e && live ? ' t-' + e.t : '') + (live ? '' : ' still') + (P.dn ? ' dn' : '');
      P.mt = 0;
      if (fresh && pe === e && !RM.matches) {
        P.rg.setAttribute('cx', e.x.toFixed(2));
        P.rg.setAttribute('cy', e.y.toFixed(2));
        P.rg.classList.remove('on');
        void P.rg.getBoundingClientRect();
        P.rg.classList.add('on');
      }
    }
    const showGoal = !!(e && e.t === 'goal' && e.at > 0 && now - e.at < 10000 && e.s >= 0);
    if (showGoal === P.gol.hidden) {
      P.gol.hidden = !showGoal;
      if (showGoal) {
        P.golS.textContent = m.t[e.s].name;
        P.gol.style.background = 'linear-gradient(90deg, transparent, ' + ui(m)[e.s] + 'cc 30%, ' + ui(m)[e.s] + 'cc 70%, transparent)';
      }
    }
    if (snap || now - P.lt > 900) {
      P.lt = now;
      setText(P.pcl, ph === '1H' ? '1Y ' + st.disp : ph === '2H' ? (st.et ? 'UZ ' : '2Y ') + st.disp : ph === 'HT' ? (st.et ? 'Ara ' : 'DA ') + st.sc.join('-') : ph === 'FT' ? (st.void ? st.disp : (st.disp || 'MS') + ' ' + st.sc.join('-')) : 'Başlama ' + koTxt(m));
    }
    const tx = live && pe ? pe.x : 52.5, ty = live && pe ? pe.y : 34;
    const kb = snap || RM.matches ? 1 : 1 - Math.exp(-dt * 3.2);
    P.ball[0] += (tx - P.ball[0]) * kb;
    P.ball[1] += (ty - P.ball[1]) * kb;
    P.bl.setAttribute('cx', P.ball[0].toFixed(2));
    P.bl.setAttribute('cy', P.ball[1].toFixed(2));
    P.bs.setAttribute('cx', (P.ball[0] + 0.4).toFixed(2));
    P.bs.setAttribute('cy', (P.ball[1] + 0.5).toFixed(2));
    // etiket sahanın dışına taşmasın: genişliği olay değişince ve ara ara ölçülür
    if (!P.mt || now - P.mt > 2500) {
      P.mt = now;
      P.ew = P.evl.offsetWidth;
      P.pw = P.el.clientWidth || 1;
    }
    const hw = Math.min(50, ((P.ew / 2 + 6) / P.pw) * 100);
    const ry = ((P.ball[1] + 1) / 70) * 100;
    const dn = live && ry < 40;
    const lx = clamp(((P.ball[0] + 2) / 109) * 100, hw, 100 - hw), ly = dn ? clamp(ry, 12, 40) : clamp(ry, 24, 90);
    const fx = live ? lx : 50, fy = live ? ly : 52;
    if (dn !== !!P.dn) {
      P.dn = dn;
      P.evl.classList.toggle('dn', dn);
    }
    if (Math.abs(fx - P.lx) > 0.15 || Math.abs(fy - P.ly) > 0.15) {
      P.lx = fx;
      P.ly = fy;
      P.evl.style.left = fx.toFixed(2) + '%';
      P.evl.style.top = fy.toFixed(2) + '%';
    }
  }

  /* ---------- izlenen maçlar ve hedefler ---------- */
  function relevant(id) {
    const m = SIM.getMatch(id);
    if (!m) return false;
    const st = ST(m);
    return st.ph !== 'FT' || NOW - ftAt(m) < 45 * 60e3;
  }
  function trackedIds() {
    const ids = [];
    const add = (id) => {
      if (id && ids.indexOf(id) < 0 && relevant(id)) ids.push(id);
    };
    S.panels.slice(0, S.layout).forEach(add);
    S.fav.forEach(add);
    S.extra.forEach(add);
    S.targets.forEach((t) => add(t.k.split('|')[0]));
    S.slip.forEach((x) => add(x.k.split('|')[0]));
    CS.list.forEach((cp) => cp.sels.forEach((s) => add(s.mid)));
    return ids.slice(0, 18);
  }
  function stLabel(r) {
    return r === 'won' ? 'Tuttu' : r === 'lost' ? 'Yattı' : r === 'void' ? 'İptal' : 'Sürüyor';
  }
  function progress(m, st, s, ev) {
    if (s.mk === 'ou') {
      const v = ev.v;
      if (s.pick === 'Üst') return [v + '/' + ev.need, Math.min(1, v / ev.need)];
      const lim = Math.floor(s.line);
      return [v + '/' + lim, lim ? Math.min(1, v / lim) : v ? 1 : 0];
    }
    if (st.ph === 'pre') return ['Başlamadı', 0];
    const sc = s.mk === 'ht' ? st.cnt[1].goals : st.sc;
    return [sc[0] + '-' + sc[1], ev.st === 'open' ? (st.ph === 'FT' ? 1 : clamp(st.clk / 5400, 0, 1)) : 1];
  }
  function trackRow(m, st, s, extra) {
    const ev = SIM.evalSel(m, st, s);
    const lb = SIM.selLabel(m, s);
    const pr = progress(m, st, s, ev);
    return '<div class="tg ' + ev.st + '" data-k="' + esc(extra.key) + '"><span class="tl">' + esc(lb[0] + ' ' + lb[1]) + (extra.tag ? ' <em>' + esc(extra.tag) + '</em>' : '') + '</span>' +
      '<span class="tv">' + esc(pr[0]) + '</span><span class="ts">' + stLabel(ev.st) + '</span>' + (extra.del ? '<button class="ib sm" type="button" data-act="tdel" data-key="' + esc(extra.del) + '" aria-label="Hedefi kaldır">' + I.x + '</button>' : '<span></span>') +
      '<span class="tp"><i style="width:' + Math.round(pr[1] * 100) + '%"></i></span></div>';
  }
  function couponNo() {
    const ord = CS.list.slice().sort((a, b) => a.at - b.at);
    const map = new Map();
    ord.forEach((c, i) => map.set(c.id, i + 1));
    return map;
  }
  function bar(label, h, a, cols, fmt) {
    const t = h + a;
    const ph = t > 0 ? (h / t) * 100 : 0, pa = t > 0 ? (a / t) * 100 : 0;
    const f = fmt || String;
    return '<div class="br"><b>' + f(h) + '</b><span class="bt l"><i style="width:' + ph.toFixed(1) + '%;background:' + cols[0] + '"></i></span><em>' + esc(label) + '</em><span class="bt r"><i style="width:' + pa.toFixed(1) + '%;background:' + cols[1] + '"></i></span><b>' + f(a) + '</b></div>';
  }
  function cardHTML(m, nos) {
    const st = ST(m);
    const C = st.cnt[S.per];
    const cols = ui(m);
    const rows = [];
    S.targets.forEach((t) => {
      const s = SIM.parseKey(t.k);
      if (s && s.mid === m.id) rows.push(trackRow(m, st, s, { key: 't-' + t.k, del: t.k, tag: '' }));
    });
    CS.list.forEach((cp) => cp.sels.forEach((s) => {
      if (s.mid === m.id) rows.push(trackRow(m, st, s, { key: 'c-' + cp.id + s.k, tag: 'Kupon #' + (nos.get(cp.id) || '') }));
    }));
    const isExtra = S.extra.indexOf(m.id) >= 0;
    return '<article class="card" data-k="c-' + m.id + '"><div class="chd"><button type="button" class="chb" data-act="open" data-id="' + m.id + '" aria-label="' + esc(m.home.name + ' - ' + m.away.name) + ' detay">' +
      '<span class="tnm">' + esc(m.home.name) + '</span>' + badge(m.home) + '<b class="csc">' + esc(scoreTxt(st)) + '</b>' + badge(m.away) + '<span class="tnm">' + esc(m.away.name) + '</span></button>' +
      '<span class="clk ' + phCls(st) + '">' + esc(clkTxt(m, st)) + '</span>' +
      (isExtra ? '<button class="ib sm" type="button" data-act="xdel" data-id="' + m.id + '" aria-label="İstatistikten çıkar">' + I.x + '</button>' : '') + '</div>' +
      '<div class="bars">' + bar('Şut', C.shots[0], C.shots[1], cols) + bar('İsabetli', C.sot[0], C.sot[1], cols) + bar('Korner', C.cor[0], C.cor[1], cols) + bar('Kart', C.yc[0] + C.rc[0], C.yc[1] + C.rc[1], cols) + '</div>' +
      rows.join('') + '</article>';
  }

  /* ---------- yan sütun: istatistik, kupon, kuponlarım ---------- */
  function statsView() {
    const ids = trackedIds();
    const nos = couponNo();
    const per = ['Maç', '1. yarı', '2. yarı'];
    const used = new Set(ids);
    const addable = MS.filter((m) => !used.has(m.id) && ST(m).ph !== 'FT').sort(order);
    return '<div class="shd" data-k="shd">' + (LIVE ? '<span class="shl">Takip edilen maçlar</span>' : '<div class="seg sm" role="group" aria-label="Dönem">' + per.map((p, i) => '<button type="button" data-act="per" data-v="' + i + '" aria-pressed="' + (S.per === i) + '">' + p + '</button>').join('') + '</div>') +
      '<button class="btn sm" type="button" data-act="xadd" aria-expanded="' + UI.xpick + '">' + I.plus + 'Maç ekle</button></div>' +
      (UI.xpick ? '<div class="xpick" data-k="xpick">' + (addable.length ? addable.map((m) => {
        const st = ST(m);
        return '<button type="button" data-act="xpick" data-id="' + m.id + '" data-k="x' + m.id + '"><span class="st ' + phCls(st) + '">' + esc(minTxt(m, st)) + '</span><span class="pn">' + esc(m.home.name) + ' <b>' + esc(scoreTxt(st)) + '</b> ' + esc(m.away.name) + '</span></button>';
      }).join('') : '<p>Eklenebilecek maç yok.</p>') + '</div>' : '') +

      (ids.length ? ids.map((id) => cardHTML(SIM.getMatch(id), nos)).join('') : '<p class="empty" data-k="se">Takip edilen maç yok. Panele bir maç ekle ya da “Maç ekle” ile listeden seç.</p>');
  }
  function slipItems() {
    return S.slip.map((x) => {
      const s = SIM.parseKey(x.k);
      const m = s && SIM.getMatch(s.mid);
      if (!m) return null;
      const st = ST(m);
      const o = SIM.oddOf(m, st, s);
      // kendi bahis sitendeki oranı yazdıysan o kullanılır (bahis açık olduğu sürece)
      return { x, s, m, st, o: o > 0 && x.man ? x.man : o, live: o };
    }).filter(Boolean);
  }
  function slipView() {
    const it = slipItems();
    if (!it.length) return '<div class="empty big" data-k="sle">' + I.ball + '<p>Kuponun boş.</p><p class="note">Skorlar listesinde ya da maç detayındaki “Oranlar” sekmesinde bir orana dokunarak seçim ekle.</p></div>';
    let tot = 1;
    let bad = 0;
    const rows = it.map(({ x, s, m, st, o }) => {
      const lb = SIM.selLabel(m, s);
      const cur = o > 0 ? o : x.odd;
      tot *= cur;
      if (o <= 0) bad++;
      const ch = o > 0 && !x.man && x.odd && Math.abs(o - x.odd) > 0.001 ? (o > x.odd ? 'up' : 'dn') : '';
      const mdl = LIVE && o > 0 && !x.man && !SIM.real(m, st, s);
      let so;
      if (LIVE && x.man && o > 0) so = '<div class="so man"><input class="oin" type="text" inputmode="decimal" autocomplete="off" data-key="' + esc(x.k) + '" value="' + esc(String(x.man)) + '" aria-label="Kendi oranın: ' + esc(lb[0] + ' ' + lb[1]) + '"><button type="button" class="lnk" data-act="oreset" data-key="' + esc(x.k) + '">Canlı oran</button></div>';
      else if (LIVE && o > 0) so = '<button type="button" class="so ' + ch + (mdl ? ' mdl' : '') + '" data-act="oedit" data-key="' + esc(x.k) + '" title="Kendi bahis sitendeki oranı yazmak için dokun" aria-label="Oran ' + fmtOdd(o) + (mdl ? ', model oranı' : '') + '. Kendi oranını yazmak için dokun.">' + '<b>' + fmtOdd(o) + '</b>' + (ch ? '<small>' + fmtOdd(x.odd) + '</small>' : '') + '<em>Düzenle</em></button>';
      else so = '<div class="so ' + ch + '">' + (o > 0 ? fmtOdd(o) : o < 0 ? 'Askıda' : 'Kapandı') + (ch ? '<small>' + fmtOdd(x.odd) + '</small>' : '') + '</div>';
      return '<div class="sl' + (o <= 0 ? ' off' : '') + '" data-k="sl-' + esc(x.k) + '"><div class="sm"><span class="clk ' + phCls(st) + '">' + esc(minTxt(m, st)) + '</span>' + esc(m.home.code + ' ' + scoreTxt(st) + ' ' + m.away.code) + '</div>' +
        '<div class="sk">' + esc(lb[0]) + ' · <b>' + esc(lb[1]) + '</b></div>' + so +
        '<button class="ib" type="button" data-act="slip-rm" data-key="' + esc(x.k) + '" aria-label="Seçimi kaldır">' + I.trash + '</button></div>';
    }).join('');
    const stake = S.stake;
    const win = stake * tot;
    return (S.exSlip ? '<p class="note" data-k="exs">Örnek seçimlerle açıldı; istediğin gibi değiştir ya da temizle.</p>' : '') + rows +
      '<div class="sum" data-k="sum"><div class="kv"><span>' + it.length + ' seçim · toplam oran</span><b>' + fmtOdd(tot) + '</b></div>' +
      '<label class="lbl" for="stake">Kupon bedeli</label><div class="stake"><input id="stake" type="text" inputmode="decimal" autocomplete="off" value="' + esc(String(stake)) + '" aria-label="Kupon bedeli, lira"><span>₺</span></div>' +
      '<div class="qs">' + [50, 100, 250, 500].map((v) => '<button type="button" data-act="stake" data-v="' + v + '" aria-pressed="' + (stake === v) + '">' + v + ' ₺</button>').join('') + '</div>' +
      '<div class="kv big"><span>Olası kazanç</span><b>' + esc(fmtTL(win)) + '</b></div>' +
      (bad ? '<div class="warnbox" data-k="badw"><p class="warn">' + bad + ' seçim şu an oynanamıyor (askıda ya da kapandı). Kaldırınca kaydedebilirsin.</p><button class="btn sm" type="button" data-act="slip-prune">' + I.trash + 'Oynanamayanları kaldır</button></div>' : '') +
      '<div class="acts"><button class="btn" type="button" data-act="slip-clear">Temizle</button><button class="btn pri" type="button" data-act="save"' + (bad || !(stake > 0) ? ' disabled' : '') + '>Kuponu kaydet</button></div>' +
      '<p class="note">' + (LIVE ? 'Sanal kupon: para yatırılmaz. İşaretsiz oranlar Bet365\'in (365Scores üzerinden) gerçek oranlarıdır; ≈ işaretliler bu oranlardan modelle hesaplanır. Kendi sitendeki oranı yazmak için orana dokun.' : 'Sanal kupon: para yatırılmaz, oranlar simülasyondan hesaplanır.') + '</p></div>';
  }
  function couponState(cp) {
    let won = 0, lost = 0;
    const res = cp.sels.map((s) => {
      const m = SIM.getMatch(s.mid);
      if (!m) return { s, m: null, st: null, ev: { st: 'open' } };
      const st = ST(m);
      const ev = SIM.evalSel(m, st, s);
      if (ev.st === 'won' || ev.st === 'void') won++;
      if (ev.st === 'lost') lost++;
      return { s, m, st, ev };
    });
    // ertelenen ya da iptal edilen maçın seçimi 1.00 sayılır
    const tot = cp.sels.reduce((a, s, i) => a * (res[i].ev.st === 'void' ? 1 : s.odd), 1);
    const status = lost ? 'lost' : won === cp.sels.length ? 'won' : 'open';
    return { res, tot, status, won, lost };
  }
  function mineView() {
    const nos = couponNo();
    const all = CS.list.map((cp) => ({ cp, cs: couponState(cp) })).sort((a, b) => b.cp.at - a.cp.at);
    let stake = 0, ret = 0;
    const cnt = { open: 0, won: 0, lost: 0 };
    all.forEach(({ cp, cs }) => {
      cnt[cs.status]++;
      if (cs.status !== 'open') {
        stake += cp.stake;
        if (cs.status === 'won') ret += cp.stake * cs.tot;
      }
    });
    const net = ret - stake;
    const store = CS.mode === 'db' ? 'Kuponlar hesabına kaydediliyor; başka cihazdan da görürsün.' : CS.mode === 'local' ? 'Kuponlar bu tarayıcıda saklanıyor.' : 'Kuponlar yalnızca bu oturumda duruyor.';
    const vis = all.filter(({ cs }) => S.cfilter === 'all' || cs.status === S.cfilter);
    const fl = [['all', 'Tümü', all.length], ['open', 'Sürüyor', cnt.open], ['won', 'Kazandı', cnt.won], ['lost', 'Kaybetti', cnt.lost]];
    return '<div class="msum" data-k="msum"><div><span>Kazanan</span><b class="w">' + cnt.won + '</b></div><div><span>Kaybeden</span><b class="l">' + cnt.lost + '</b></div><div><span>Sürüyor</span><b>' + cnt.open + '</b></div><div><span>Net</span><b class="' + (net > 0 ? 'w' : net < 0 ? 'l' : '') + '">' + (net > 0 ? '+' : '') + esc(fmtTL(net)) + '</b></div></div>' +
      '<div class="chips" data-k="cfl" role="group" aria-label="Kupon filtresi">' + fl.map(([v, l, n]) => '<button class="chip" type="button" data-act="cfilter" data-v="' + v + '" aria-pressed="' + (S.cfilter === v) + '">' + l + ' <small>' + n + '</small></button>').join('') + '</div>' +
      (CS.note ? '<p class="warn" data-k="cnote">' + esc(CS.note) + '</p>' : '') +
      (vis.length ? '<div id="cpl" class="cpl-wrap" data-k="cpl">' + vis.map(({ cp, cs }) => {
        const no = nos.get(cp.id) || '';
        return '<article class="cpn ' + cs.status + '" data-k="cp-' + esc(cp.id) + '"><header class="cph"><b>Kupon #' + no + '</b><span class="note">' + esc(new Date(cp.at).toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })) + '</span>' +
          '<span class="badge ' + cs.status + '">' + (cs.status === 'won' ? 'Kazandı' : cs.status === 'lost' ? 'Kaybetti' : 'Sürüyor') + '</span><span class="sp"></span>' +
          '<button class="ib sm" type="button" data-act="creplay" data-id="' + esc(cp.id) + '" aria-label="Kuponu tekrar oyna">' + I.replay + '</button>' +
          '<button class="ib sm" type="button" data-act="cdel" data-id="' + esc(cp.id) + '" aria-label="Kuponu sil">' + I.trash + '</button></header><ul class="cpl">' +
          cs.res.map(({ s, m, st, ev }) => {
            const lb = SIM.selLabel(m, s);
            const pr = m ? progress(m, st, s, ev) : ['', 0];
            const mt = m ? m.home.code + ' ' + scoreTxt(st) + ' ' + m.away.code + ' · ' + minTxt(m, st) : s.hn + ' - ' + s.an;
            return '<li class="' + ev.st + '"><span class="ico">' + (ev.st === 'won' ? I.check : ev.st === 'lost' ? I.x : ev.st === 'void' ? '–' : '<i class="dot"></i>') + '</span>' +
              '<span><span class="cm">' + esc(mt) + '</span><span class="cs">' + esc(lb[0]) + ' · <b>' + esc(lb[1]) + '</b>' + (ev.st === 'open' && pr[0] ? ' <em>' + esc(pr[0]) + '</em>' : '') + '</span></span><b class="co">' + fmtOdd(s.odd) + '</b></li>';
          }).join('') + '</ul><footer class="cpf"><span>Oran <b>' + fmtOdd(cs.tot) + '</b></span><span>Bedel <b>' + esc(fmtTL(cp.stake)) + '</b></span><span>' + (cs.status === 'lost' ? 'Kazanç' : cs.status === 'won' ? 'Kazandı' : 'Olası') + ' <b>' + esc(fmtTL(cs.status === 'lost' ? 0 : cp.stake * cs.tot)) + '</b></span></footer></article>';
      }).join('') + '</div>' : '<div class="empty big" data-k="cpe">' + I.ball + '<p>' + (all.length ? 'Bu filtrede kupon yok.' : 'Henüz kayıtlı kupon yok.') + '</p>' + (all.length ? '' : '<p class="note">Kupon sekmesinde seçimlerini yapıp “Kuponu kaydet”e dokun.</p>') + '</div>') +
      '<p class="note" data-k="store">' + esc(store) + (CS.wait ? ' Yükleniyor…' : '') + '</p>';
  }
  function renderSide() {
    const tabs = $$('#stabs [data-v]');
    tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === S.side)));
    setText($('#nSlip'), S.slip.length ? String(S.slip.length) : '');
    const open = CS.list.filter((cp) => couponState(cp).status === 'open').length;
    setText($('#nMine'), open ? String(open) : '');
    if (!WIDE.matches && S.view !== 'side') return;
    const box = $('#side');
    box.dataset.tab = S.side;
    morph(box, S.side === 'slip' ? slipView() : S.side === 'mine' ? mineView() : statsView());
  }

  /* ---------- kupon işlemleri ---------- */
  function toggleSel(k) {
    const s = SIM.parseKey(k);
    if (!s) return;
    const i = S.slip.findIndex((x) => x.k === k);
    S.exSlip = false;
    if (i >= 0) S.slip.splice(i, 1);
    else {
      const m = SIM.getMatch(s.mid);
      if (!m) return;
      const o = SIM.oddOf(m, ST(m), s);
      if (o <= 0) {
        toast(o < 0 ? 'Oranlar kısa süreliğine askıda' : 'Bu bahis kapandı');
        return;
      }
      const g = SIM.grpKey(s);
      const j = S.slip.findIndex((x) => {
        const p = SIM.parseKey(x.k);
        return p && SIM.grpKey(p) === g;
      });
      if (j >= 0) S.slip.splice(j, 1, { k, odd: o });
      else {
        if (S.slip.length >= 20) {
          toast('Bir kupona en fazla 20 seçim eklenebilir');
          return;
        }
        S.slip.push({ k, odd: o });
      }
      if (WIDE.matches && S.side !== 'slip') S.side = 'slip';
    }
    renderAll();
  }
  function saveSlip() {
    const it = slipItems();
    if (!it.length) return;
    if (it.some((x) => x.o <= 0)) {
      toast('Askıda ya da kapanmış seçimleri kaldırıp yeniden dene');
      return;
    }
    if (!(S.stake > 0)) {
      toast('Kupon bedeli gir');
      return;
    }
    const cp = {
      id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      at: Date.now(),
      stake: Math.round(S.stake * 100) / 100,
      sels: it.map(({ x, s, m, o }) => Object.assign({}, s, { k: x.k, odd: Math.round(o * 100) / 100, hn: m.home.name, an: m.away.name, ko: m.ko }))
    };
    saveCoupon(cp);
    const prev = S.slip.slice();
    S.slip = [];
    S.exSlip = false;
    S.side = 'mine';
    toast('Kupon kaydedildi · oran ' + fmtOdd(cp.sels.reduce((a, s) => a * s.odd, 1)), { kind: 'ok', act: 'Kupona dön', fn: () => { S.side = 'slip'; if (!S.slip.length) S.slip = prev; renderAll(); } });
    renderAll();
  }
  function replay(id) {
    const cp = CS.list.find((x) => x.id === id);
    if (!cp) return;
    let n = 0;
    S.slip = [];
    cp.sels.forEach((s) => {
      const m = SIM.getMatch(s.mid);
      if (!m) return;
      const o = SIM.oddOf(m, ST(m), s);
      if (o > 0) {
        S.slip.push({ k: s.k, odd: o });
        n++;
      }
    });
    S.exSlip = false;
    S.side = 'slip';
    if (!WIDE.matches) S.view = 'side';
    toast(n ? n + ' seçim kupona eklendi' + (n < cp.sels.length ? '; ' + (cp.sels.length - n) + ' tanesi artık oynanamıyor' : '') : 'Bu kupondaki bahislerin hepsi kapandı');
    applyView();
    renderAll();
  }

  /* ---------- hedef ---------- */
  function expected(m, st, stat, side) {
    const pr = SIM.probs(m, st);
    if (stat === 'goals') return side === 2 ? pr.mu[0] + pr.mu[1] : pr.mu[side];
    const r = (T) => m.rate[T][stat] * pr.r;
    return side === 2 ? r(0) + r(1) : r(side);
  }
  function suggestLine(m, st, stat, side) {
    const cur = SIM.count(st, stat, side, 0);
    return Math.floor(cur + expected(m, st, stat, side)) + 0.5;
  }
  function addTarget(m, s, toSlip) {
    s.mid = m.id;
    const k = SIM.selKey(s);
    if (toSlip) {
      if (!inSlip(k)) toggleSel(k);
      else toast('Bu seçim zaten kuponda');
      return;
    }
    if (S.targets.some((t) => t.k === k)) {
      toast('Bu hedef zaten takipte');
      return;
    }
    S.targets.push({ k, ex: 0 });
    if (S.extra.indexOf(m.id) < 0 && S.panels.slice(0, S.layout).indexOf(m.id) < 0) S.extra.push(m.id);
    toast('Hedef takibe alındı');
    renderAll();
  }

  /* ---------- maç detayı ---------- */
  function openDrawer(id, tab) {
    const m = SIM.getMatch(id);
    if (!m) return;
    if (!D) UI.opener = doc.activeElement;
    D = { id, tab: tab || (D && D.tab) || 'stats' };
    const dw = $('#dw');
    dw.hidden = false;
    renderDrawer();
    syncPitches();
    const p = $('.dwp', dw);
    if (p && !dw.contains(doc.activeElement)) p.focus({ preventScroll: true });
  }
  function closeDrawer() {
    D = null;
    $('#dw').hidden = true;
    morph($('#dwPitch'), '');
    syncPitches();
    if (UI.opener && UI.opener.isConnected) UI.opener.focus({ preventScroll: true });
    UI.opener = null;
  }
  function statRowsLive(m, st) {
    const cols = ui(m);
    const f1 = (v) => v.toFixed(1);
    if (st.ph === 'pre') {
      const pr = SIM.probs(m, st);
      const r = m.rate;
      return '<p class="note">Maç başlamadı. Aşağıdakiler ' + (m.lamSrc === 'pre' ? 'bahis oranlarından' : 'lig ortalamalarından') + ' hesaplanan beklentiler; beraberlik olasılığı %' + Math.round(pr.px * 100) + '.</p>' +
        bar('Kazanma olasılığı', Math.round(pr.p1 * 100), Math.round(pr.p2 * 100), cols, (v) => '%' + v) + bar('Beklenen gol', m.lam[0], m.lam[1], cols, (v) => v.toFixed(2)) +
        bar('Şut', r[0].shots, r[1].shots, cols, f1) + bar('Korner', r[0].cor, r[1].cor, cols, f1) + bar('Kart', r[0].cards, r[1].cards, cols, f1);
    }
    const C = st.cnt[0];
    const has = (k) => C[k][0] + C[k][1] > 0;
    const L = [];
    if (st.pos) {
      const p0 = Math.round((st.pos[0] / (st.pos[0] + st.pos[1])) * 100);
      L.push(['Topla oynama', p0, 100 - p0, (v) => '%' + v]);
    }
    if (has('xg')) L.push(['Gol beklentisi (xG)', C.xg[0], C.xg[1], (v) => v.toFixed(2)]);
    L.push(['Toplam şut', C.shots[0], C.shots[1]], ['İsabetli şut', C.sot[0], C.sot[1]], ['İsabetsiz şut', C.offt[0], C.offt[1]]);
    if (has('blk')) L.push(['Engellenen şut', C.blk[0], C.blk[1]]);
    if (has('sib')) L.push(['Ceza sahası içinden şut', C.sib[0], C.sib[1]]);
    if (has('bigc')) L.push(['Net gol fırsatı', C.bigc[0], C.bigc[1]]);
    if (has('post')) L.push(['Direkten dönen', C.post[0], C.post[1]]);
    L.push(['Korner', C.cor[0], C.cor[1]]);
    if (m.sumAt) L.push(['Kaleci kurtarışı', C.saves[0], C.saves[1]]);
    L.push(['Faul', C.fouls[0], C.fouls[1]], ['Sarı kart', C.yc[0], C.yc[1]], ['Kırmızı kart', C.rc[0], C.rc[1]]);
    if (m.sumAt) L.push(['Ofsayt', C.offs[0], C.offs[1]]);
    if (has('att')) L.push(['Atak', C.att[0], C.att[1]]);
    if (has('dang')) L.push(['Tehlikeli atak', C.dang[0], C.dang[1]]);
    if (has('kp')) L.push(['Kilit pas', C.kp[0], C.kp[1]]);
    if (has('fk')) L.push(['Serbest vuruş', C.fk[0], C.fk[1]]);
    if (has('thr')) L.push(['Taç', C.thr[0], C.thr[1]]);
    if (has('gk')) L.push(['Kale vuruşu', C.gk[0], C.gk[1]]);
    if (has('pas')) L.push(['Pas', C.pas[0], C.pas[1]], ['Pas isabeti', m.pacc[0], m.pacc[1], (v) => '%' + v]);
    if (has('crs')) L.push(['Orta', C.crs[0], C.crs[1]]);
    if (has('tk')) L.push(['Müdahale', C.tk[0], C.tk[1]]);
    if (has('int')) L.push(['Top kesme', C.int[0], C.int[1]]);
    if (has('clr')) L.push(['Uzaklaştırma', C.clr[0], C.clr[1]]);
    if (has('subs')) L.push(['Oyuncu değişikliği', C.subs[0], C.subs[1]]);
    const none = !st.pos && !has('shots') && !has('cor') && !has('fouls');
    return (none ? '<p class="note">365Scores bu maç için henüz istatistik yayınlamadı.</p>' : !m.sumAt ? '<p class="note">Ayrıntılı istatistikler yükleniyor…</p>' : '') + L.map((r) => bar(r[0], r[1], r[2], cols, r[3])).join('');
  }
  function statRows(m, st) {
    if (LIVE) return statRowsLive(m, st);
    const per = S.per;
    const C = st.cnt[per];
    const cols = ui(m);
    if (st.ph === 'pre') {
      const r = m.rate;
      const f1 = (v) => v.toFixed(1);
      return '<p class="note">Maç başlamadı. Aşağıdakiler maç öncesi beklentiler.</p>' +
        bar('Beklenen gol', m.lam[0], m.lam[1], cols, (v) => v.toFixed(2)) + bar('Topla oynama', Math.round(m.q[0] * 100), Math.round(m.q[1] * 100), cols, (v) => '%' + v) +
        bar('Şut', r[0].shots, r[1].shots, cols, f1) + bar('Korner', r[0].cor, r[1].cor, cols, f1) + bar('Kart', r[0].cards, r[1].cards, cols, f1);
    }
    const pos = SIM.poss(st, per);
    const pt = pos[0] + pos[1];
    const p0 = pt ? Math.round((pos[0] / pt) * 100) : 50;
    const pas = [0, 1].map((T) => Math.round(pos[T] / 6.2));
    const L = [
      ['Topla oynama', p0, 100 - p0, (v) => '%' + v],
      ['Beklenen gol (xG)', C.xg[0], C.xg[1], (v) => v.toFixed(2)],
      ['Toplam şut', C.shots[0], C.shots[1]],
      ['İsabetli şut', C.sot[0], C.sot[1]],
      ['İsabetsiz şut', C.offt[0], C.offt[1]],
      ['Engellenen şut', C.blk[0], C.blk[1]],
      ['Korner', C.cor[0], C.cor[1]],
      ['Atak', C.att[0], C.att[1]],
      ['Tehlikeli atak', C.dang[0], C.dang[1]],
      ['Kaleci kurtarışı', C.saves[0], C.saves[1]],
      ['Faul', C.fouls[0], C.fouls[1]],
      ['Sarı kart', C.yc[0], C.yc[1]],
      ['Kırmızı kart', C.rc[0], C.rc[1]],
      ['Ofsayt', C.offs[0], C.offs[1]],
      ['Serbest vuruş', C.fk[0], C.fk[1]],
      ['Taç', C.thr[0], C.thr[1]],
      ['Kale vuruşu', C.gk[0], C.gk[1]],
      ['Pas', pas[0], pas[1]],
      ['Pas isabeti', m.pacc[0], m.pacc[1], (v) => '%' + v],
      ['Penaltı', C.pens[0], C.pens[1]],
      ['Oyuncu değişikliği', C.subs[0], C.subs[1]]
    ];
    return L.map((r) => bar(r[0], r[1], r[2], cols, r[3])).join('');
  }
  function momentum(m, st) {
    if (st.ph === 'pre' || (LIVE && !st.momOk)) return '';
    const cols = ui(m);
    const cur = st.ph === '1H' ? Math.min(49, (st.clk / 60) | 0) : st.ph === 'HT' ? 49 : st.ph === '2H' ? 50 + Math.min(49, ((st.clk - 2700) / 60) | 0) : 99;
    let mx = 8;
    for (let i = 0; i <= cur; i++) mx = Math.max(mx, Math.abs(st.mom[i]));
    let r = '';
    for (let i = 0; i <= cur; i++) {
      const v = st.mom[i];
      if (!v) continue;
      const h = (Math.abs(v) / mx) * 19;
      const x = i < 50 ? i * 0.99 : 50.5 + (i - 50) * 0.99;
      r += '<rect x="' + x.toFixed(2) + '" y="' + (v > 0 ? 20 - h : 20).toFixed(2) + '" width=".78" height="' + h.toFixed(2) + '" fill="' + (v > 0 ? cols[0] : cols[1]) + '"/>';
    }
    const goals = st.keys.filter((k) => k.t === 'goal').map((k) => {
      const i = k.p === 1 ? Math.min(49, (k.c / 60) | 0) : 50 + Math.min(49, ((k.c - 2700) / 60) | 0);
      const x = i < 50 ? i * 0.99 : 50.5 + (i - 50) * 0.99;
      return '<i class="gm ' + (k.s === 0 ? 'h' : 'a') + '" style="left:' + x.toFixed(1) + '%;background:' + cols[k.s] + '" title="' + esc(m.t[k.s].name + ' ' + evMin(k)) + '"></i>';
    }).join('');
    return '<section class="mom" data-k="mom"><h4>Baskı grafiği</h4><div class="mw"><svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="20" x2="100" y2="20" stroke="rgba(255,255,255,.18)" stroke-width=".3"/><line x1="49.9" y1="0" x2="49.9" y2="40" stroke="rgba(255,255,255,.12)" stroke-width=".3"/>' + r + '</svg>' + goals + '</div>' +
      '<div class="mx"><span>1\'</span><span>45\'</span><span>90\'</span></div><p class="note">Üst yarı ' + esc(m.home.name) + ', alt yarı ' + esc(m.away.name) + ' baskısı' + (LIVE ? ' (şut ve kornerlerden)' : '') + '; noktalar gol dakikaları.</p></section>';
  }
  function eventsTab(m, st) {
    const keys = st.keys.slice().reverse();
    const kt = {
      goal: (k) => (k.pen ? 'Penaltıdan gol' : k.og ? 'Kendi kalesine gol' : 'Gol') + (k.sc ? ' · ' + k.sc[0] + '-' + k.sc[1] : ''),
      yc: () => 'Sarı kart', rc: (k) => (k.y2 ? 'İkinci sarıdan kırmızı' : 'Kırmızı kart'), pen: () => 'Penaltı kazandı',
      penmiss: (k) => (k.saved ? 'Penaltı kurtarıldı' : 'Penaltı kaçtı'), sub: () => 'Oyuncu değişikliği',
      ht: (k) => 'Devre arası · ' + k.sc[0] + '-' + k.sc[1], ft: (k) => 'Maç sonu · ' + k.sc[0] + '-' + k.sc[1]
    };
    // oyuncu adları gerçek veride gelir (değişiklikte: giren ve çıkan)
    const who = (k) => {
      if (!k.pl && !k.as) return '';
      if (k.t === 'sub') return '<small class="pl">' + (k.pl ? '<i class="in" aria-label="Giren">▲</i>' + esc(k.pl) : '') + (k.as ? ' <i class="out" aria-label="Çıkan">▼</i>' + esc(k.as) : '') + '</small>';
      return '<small class="pl">' + esc(k.pl || '') + (k.t === 'goal' && k.as ? ' <span>· asist ' + esc(k.as) + '</span>' : '') + '</small>';
    };
    const key = keys.length ? '<ol class="tl">' + keys.map((k, i) => '<li class="' + (k.s === 0 ? 'h' : k.s === 1 ? 'a' : 'n') + ' t-' + k.t + '" data-k="k' + (keys.length - i) + '"><span class="mn">' + esc(evMin(k)) + '</span><span class="ki"></span><span class="kt">' + esc(kt[k.t] ? kt[k.t](k) : k.t) + (k.s >= 0 ? ' <em>' + esc(m.t[k.s].name) + '</em>' : '') + who(k) + '</span></li>').join('') + '</ol>' : '<p class="empty">Henüz önemli olay yok.</p>';
    const feed = [];
    for (let i = st.i - 1; i >= 0 && feed.length < 14; i--) {
      const e = m.ev[i];
      if (e.t === 'safe' || e.t === 'sub') continue;
      feed.push('<li data-k="f' + i + '"><span class="mn">' + esc(evMin(e)) + '</span><span>' + (e.s >= 0 ? '<b>' + esc(m.t[e.s].code) + '</b> ' : '') + esc(evLabel(e)) + (e.pl ? ' · ' + esc(e.pl) : '') + (e.xg ? ' <em>xG ' + e.xg.toFixed(2) + '</em>' : '') + '</span></li>');
    }
    const ln = LIVE ? '<p class="note">' + (m.pbp ? 'Şutlar 365Scores\'un şut haritasından gelir, sahadaki yerleri gerçektir. Korner, faul, taç ve ofsayt istatistik değişimlerinden çıkarılır, yerleri yaklaşıktır.' : 'Bu maç için şut haritası yok; akış istatistik değişimlerinden çıkarılır, sahadaki konumlar yaklaşıktır.') + '</p>' : '';
    return '<h4>Önemli anlar</h4>' + key + '<h4>Canlı akış</h4>' + ln + (feed.length ? '<ol class="feed">' + feed.join('') + '</ol>' : '<p class="empty">Maç başlayınca olaylar burada akacak.</p>');
  }
  function linesAround(cur, mu, n) {
    const c = Math.floor(cur + mu) + 0.5;
    const out = [];
    for (let l = Math.max(Math.floor(cur) + 0.5, c - Math.floor(n / 2)); out.length < n; l++) out.push(l);
    return out;
  }
  function oddsTab(m, st) {
    const sec = (t, body) => '<section class="mk" data-k="mk-' + esc(t) + '"><h4>' + esc(t) + '</h4>' + body + '</section>';
    const row = (mk, picks) => '<div class="ob n' + picks.length + '">' + picks.map(([p, l]) => oddBtn(m, st, { mk, pick: p }, l)).join('') + '</div>';
    const ou = (stat, side, per, lines) => '<div class="ou">' + lines.map((L) => '<div class="our"><span>' + L + '</span>' + oddBtn(m, st, { mk: 'ou', stat, side, per, line: L, pick: 'Alt' }, 'Alt') + oddBtn(m, st, { mk: 'ou', stat, side, per, line: L, pick: 'Üst' }, 'Üst') + '</div>').join('') + '</div>';
    const lines = (stat, side, n) => linesAround(SIM.count(st, stat, side, 0), expected(m, st, stat, side), n);
    const h1 = st.ph === 'pre' || st.ph === '1H';
    const src = LIVE ? SIM.srcOf(m, st) : '';
    const nt = !LIVE ? 'Oranlar maçın gidişine göre canlı değişir. Seçmek için dokun.' : src ? 'İşaretsiz oranlar ' + src + '\'in (365Scores üzerinden) gerçek oranlarıdır; ≈ işaretli oranlar bu oranlara uydurulan modelden hesaplanır.' : 'Bu maç için şu an piyasa oranı yok; ≈ işaretli oranlar skor ve süreye göre modelden hesaplanır.';
    return (st.ph === 'FT' || st.et ? '<p class="note">' + (st.et ? 'Uzatmalar oynanıyor; bahisler 90 dakikaya göre kapandı.' : 'Maç bitti; tüm bahisler kapandı.') + '</p>' : '<p class="note">' + nt + '</p>') +
      sec('Maç sonucu', row('1x2', [['1', '1 · ' + m.home.code], ['X', 'X'], ['2', '2 · ' + m.away.code]])) +
      sec('Çifte şans', row('dc', [['1X', '1X'], ['12', '12'], ['X2', 'X2']])) +
      sec('Toplam gol alt/üst', ou('goals', 2, 0, lines('goals', 2, 5))) +
      sec('Karşılıklı gol', row('btts', [['Var', 'Var'], ['Yok', 'Yok']])) +
      (h1 ? sec('İlk yarı sonucu', row('ht', [['1', '1'], ['X', 'X'], ['2', '2']])) + sec('İlk yarı gol alt/üst', ou('goals', 2, 1, [0.5, 1.5, 2.5].filter((l) => l > SIM.count(st, 'goals', 2, 1)))) : '') +
      sec(m.home.name + ' gol alt/üst', ou('goals', 0, 0, lines('goals', 0, 3))) +
      sec(m.away.name + ' gol alt/üst', ou('goals', 1, 0, lines('goals', 1, 3))) +
      sec('Toplam korner alt/üst', ou('cor', 2, 0, lines('cor', 2, 5))) +
      sec('Toplam isabetli şut alt/üst', ou('sot', 2, 0, lines('sot', 2, 4))) +
      sec('Toplam kart alt/üst', ou('cards', 2, 0, lines('cards', 2, 4)));
  }
  function targetTab(m, st) {
    const tf = S.tf;
    const side = tf.side;
    const cur = SIM.count(st, tf.stat, side, 0);
    if (!(tf.line > cur) || tf.mid !== m.id) {
      tf.line = suggestLine(m, st, tf.stat, side);
      tf.mid = m.id;
    }
    const s = { mid: m.id, mk: 'ou', stat: tf.stat, side, per: 0, line: tf.line, pick: tf.pick };
    const o = SIM.oddOf(m, st, s);
    const exp = cur + expected(m, st, tf.stat, side);
    const lb = SIM.selLabel(m, s);
    const opts = MS.filter((x) => ST(x).ph !== 'FT').sort(order);
    if (opts.indexOf(m) < 0) opts.unshift(m);
    return '<form class="tform" id="tform" data-k="tform" novalidate>' +
      '<label class="lbl" for="tMatch">Maç</label><select id="tMatch" data-v="' + m.id + '">' + opts.map((x) => '<option value="' + x.id + '"' + (x === m ? ' selected' : '') + '>' + esc(x.home.name + ' - ' + x.away.name + ' (' + minTxt(x, ST(x)) + ')') + '</option>').join('') + '</select>' +
      '<label class="lbl" for="tStat">İstatistik</label><select id="tStat" data-v="' + tf.stat + '">' + Object.keys(SIM.STAT).map((k) => '<option value="' + k + '"' + (k === tf.stat ? ' selected' : '') + '>' + esc(SIM.STAT[k]) + '</option>').join('') + '</select>' +
      '<span class="lbl">Takım</span><div class="seg" role="group" aria-label="Takım">' + [[2, 'Toplam'], [0, m.home.name], [1, m.away.name]].map(([v, l]) => '<button type="button" data-act="tside" data-v="' + v + '" aria-pressed="' + (side === v) + '">' + esc(l) + '</button>').join('') + '</div>' +
      '<label class="lbl" for="tLine">Çizgi</label><div class="step"><button type="button" class="btn" data-act="tline" data-d="-1" aria-label="Çizgiyi azalt">−</button><input id="tLine" type="text" inputmode="decimal" autocomplete="off" value="' + tf.line + '"><button type="button" class="btn" data-act="tline" data-d="1" aria-label="Çizgiyi artır">+</button></div>' +
      '<span class="lbl">Yön</span><div class="seg" role="group" aria-label="Yön">' + ['Üst', 'Alt'].map((p) => '<button type="button" data-act="tpick" data-v="' + p + '" aria-pressed="' + (tf.pick === p) + '">' + p + '</button>').join('') + '</div>' +
      '<div class="tprev"><div><span>Hedef</span><b>' + esc(lb[0] + ' ' + lb[1]) + '</b></div><div><span>Şu an</span><b>' + cur + '</b></div><div><span>Maç sonu beklenti</span><b>' + exp.toFixed(1) + '</b></div><div><span>Oran</span><b class="o">' + (o > 0 ? fmtOdd(o) : o < 0 ? 'Askıda' : 'Kapalı') + '</b></div></div>' +
      '<div class="acts"><button class="btn" type="button" data-act="tadd" data-mode="track">Takibe al</button><button class="btn pri" type="button" data-act="tadd" data-mode="slip"' + (o > 0 ? '' : ' disabled') + '>Kupona ekle' + (o > 0 ? ' · ' + fmtOdd(o) : '') + '</button></div>' +
      '<p class="note">Takibe aldığın hedef, İstatistikler sekmesindeki maç kartında ilerleme çubuğuyla görünür.</p></form>';
  }
  function renderDrawer() {
    if (!D) return;
    const m = SIM.getMatch(D.id);
    if (!m) return closeDrawer();
    const st = ST(m);
    const inPanel = S.panels.slice(0, S.layout).indexOf(m.id) >= 0;
    const inStats = trackedIds().indexOf(m.id) >= 0;
    morph($('#dwLg'), flag(m.L.flag) + '<span>' + esc(m.L.name) + ' · ' + esc(LIVE ? koTxt(m) : hhmm(m.ko)) + '</span>');
    morph($('#dwFav'), favBtn(m, 'ib'));
    morph($('#dwTitle'), '<span class="dtm">' + badge(m.home) + '<span>' + esc(m.home.name) + '</span>' + reds(st.red[0]) + '</span><span class="dsc">' + (st.ph === 'pre' ? 'v' : st.sc[0] + ' - ' + st.sc[1]) + '<span class="clk ' + phCls(st) + '">' + esc(clkTxt(m, st)) + '</span></span><span class="dtm a">' + reds(st.red[1]) + '<span>' + esc(m.away.name) + '</span>' + badge(m.away) + '</span>');
    morph($('#dwPitch'), '<div class="pitch big" data-keep data-pid="' + m.id + '" data-k="dp' + m.id + '"></div>');
    morph($('#dwAct'), '<button class="btn sm" type="button" data-act="pin" data-id="' + m.id + '"' + (inPanel ? ' disabled' : '') + '>' + I.grid + (inPanel ? 'Panelde' : 'Panele ekle') + '</button>' +
      '<button class="btn sm" type="button" data-act="xpick" data-id="' + m.id + '"' + (inStats ? ' disabled' : '') + '>' + I.plus + (inStats ? 'İstatistikte' : 'İstatistiğe ekle') + '</button>');
    $$('#dtabs [data-v]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.v === D.tab)));
    let body;
    if (D.tab === 'odds') body = oddsTab(m, st);
    else if (D.tab === 'events') body = eventsTab(m, st);
    else if (D.tab === 'target') body = targetTab(m, st);
    else body = (LIVE ? '' : '<div class="seg sm" role="group" aria-label="Dönem" data-k="dper">' + ['Maç', '1. yarı', '2. yarı'].map((p, i) => '<button type="button" data-act="per" data-v="' + i + '" aria-pressed="' + (S.per === i) + '">' + p + '</button>').join('') + '</div>') + '<div class="bars big" data-k="dbars">' + statRows(m, st) + '</div>' + momentum(m, st);
    const c = $('#dwC');
    c.dataset.tab = D.tab;
    morph(c, body);
  }

  /* ---------- kayan skor bandı ---------- */
  let tkW = 0;
  function renderTicker() {
    const parts = SIM.LEAGUES.map((L) => {
      const ms = MS.filter((m) => m.L === L && (isLive(ST(m)) || (ST(m).ph === 'FT' && NOW - ftAt(m) < 40 * 60e3))).sort(order);
      if (!ms.length) return '';
      return '<span class="tk" data-k="tk' + L.id + '"><b>' + esc(L.name) + '</b>' + ms.map((m) => {
        const st = ST(m);
        return '<span>' + esc(m.home.name) + ' <em>' + st.sc[0] + ' - ' + st.sc[1] + '</em> ' + esc(m.away.name) + ' <i>' + esc(minTxt(m, st)) + '</i></span>';
      }).join('<span class="sep">•</span>') + '</span>';
    }).join('');
    const html = parts || '<span class="tk">Şu an canlı maç yok</span>';
    morph($('#tkA'), html);
    morph($('#tkB'), html);
    const w = $('#tkA').scrollWidth;
    if (Math.abs(w - tkW) > tkW * 0.05) {
      tkW = w;
      $('#tkt').style.animationDuration = Math.max(25, w / 55).toFixed(0) + 's';
    }
  }

  /* ---------- üst çubuk ---------- */
  function renderMode() {
    const el = $('#mode');
    if (!el || !LIVE) return;
    const s = SIM.status();
    const ok = s.age < 75000;
    const t = ok ? 'Canlı veri' : 'Bağlantı bekleniyor';
    el.classList.toggle('live', ok);
    el.classList.toggle('warn', !ok);
    if (el.dataset.t !== t) {
      el.dataset.t = t;
      el.innerHTML = '<i class="dot"></i>' + t;
    }
    el.title = 'Kaynak: 365Scores (webws.365scores.com), oranlar Bet365. ' + (s.ok ? 'Son güncelleme ' + Math.max(0, Math.round(s.age / 1000)) + ' sn önce.' : 'Henüz veri alınamadı.') + (!ok && s.lastErr ? ' Son hata: ' + s.lastErr + '.' : '');
  }
  function renderHeader() {
    renderMode();
    setText($('#clock'), new Date(NOW).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    const n = S.slip.length;
    setText($('#tabCnt'), n ? String(n) : '');
    const snd = $('#snd');
    snd.setAttribute('aria-pressed', String(S.sound));
    snd.innerHTML = S.sound ? I.snd : I.mute;
    snd.setAttribute('aria-label', S.sound ? 'Gol sesini kapat' : 'Gol sesini aç');
    const nb = $('#ntf');
    if (nb) nb.hidden = inHost();
    if (nb && !nb.hidden) {
      const on = ntfOn();
      if (nb.dataset.on !== String(on)) {
        nb.dataset.on = String(on);
        nb.innerHTML = on ? I.bell : I.bellOff;
      }
      nb.setAttribute('aria-pressed', String(on));
      nb.title = on ? 'Favori maç bildirimleri açık' : 'Favori maç bildirimlerini aç';
    }
    const tb = $('#thm');
    if (tb) tb.hidden = HOSTED;
    if (tb && tb.dataset.v !== THEME.v) {
      tb.dataset.v = THEME.v;
      tb.innerHTML = THEME.v === 'dark' ? I.sun : I.moon;
      tb.setAttribute('aria-pressed', String(THEME.v === 'dark'));
      tb.title = THEME.v === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç';
    }
    $$('#tabs [data-v]').forEach((b) => {
      const v = b.dataset.v;
      const cur = S.view === 'side' ? (S.side === 'stats' ? 'stats' : 'slip') : S.view;
      b.setAttribute('aria-current', String(v === cur));
    });
    const bar = $('#slipbar');
    const show = !WIDE.matches && n > 0 && !(S.view === 'side' && S.side === 'slip');
    bar.hidden = !show;
    if (show) {
      const it = slipItems();
      const tot = it.reduce((a, x) => a * (x.o > 0 ? x.o : x.x.odd || 1), 1);
      setText($('#sbN'), n + ' seçim');
      setText($('#sbO'), 'Oran ' + fmtOdd(tot));
    }
  }
  function applyView() {
    $('#app').dataset.view = S.view;
  }
  const vis = (v) => WIDE.matches || S.view === v;
  function renderAll() {
    renderHeader();
    if (vis('scores')) renderScores();
    if (vis('panel')) renderPanels();
    renderSide();
    renderTicker();
    if (D) renderDrawer();
    syncPitches();
  }

  /* ---------- bildirimler ---------- */
  function toast(msg, o) {
    o = o || {};
    const box = $('#toasts');
    const el = doc.createElement('div');
    el.className = 'toast' + (o.kind ? ' ' + o.kind : '');
    el.innerHTML = (o.icon || '') + '<span>' + esc(msg) + '</span>' + (o.act ? '<button type="button">' + esc(o.act) + '</button>' : '');
    if (o.act) el.querySelector('button').addEventListener('click', () => {
      el.remove();
      o.fn();
    });
    box.appendChild(el);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => el.remove(), o.ms || 6000);
  }
  let AC = null;
  function beep(kind) {
    if (!S.sound || !AC || AC.state !== 'running') return;
    try {
      const t = AC.currentTime;
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(kind === 'goal' ? 880 : 620, t);
      o.frequency.exponentialRampToValueAtTime(kind === 'goal' ? 1320 : 930, t + 0.18);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g);
      g.connect(AC.destination);
      o.start(t);
      o.stop(t + 0.55);
    } catch (e) {}
  }
  function wakeAudio() {
    if (!S.sound) return;
    try {
      if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state !== 'running') AC.resume().catch(() => {});
    } catch (e) {
      AC = null;
    }
  }
  /* ---------- favori maç bildirimleri ---------- */
  // site açıkken (arka plandaki bir sekmede de) favori maçlarda gol, kırmızı kart, devre arası ve maç sonunu haber verir
  const NT = { ok: typeof window.Notification === 'function', sw: null, swp: null, unseen: 0, base: doc.title, lock: false, unlock: null };
  const inHost = () => HOSTED || MODE.why === 'host';
  const ntfPerm = () => (NT.ok ? Notification.permission : 'denied');
  const ntfOn = () => S.ntf && NT.ok && ntfPerm() === 'granted' && !inHost();
  const canAsk = () => NT.ok && ntfPerm() !== 'denied' && !inHost();
  function swOk() {
    return 'serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !inHost() && window.isSecureContext !== false;
  }
  function regSW() {
    if (NT.swp) return NT.swp;
    if (!swOk()) return Promise.resolve(null);
    NT.swp = navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((r) => (NT.sw = r)).catch(() => null);
    return NT.swp;
  }
  function openFromNtf(id) {
    try {
      window.focus();
    } catch (e) {}
    if (SIM.getMatch(id)) openDrawer(id, 'events');
    else UI.deep = { id, until: Date.now() + 30000 };
  }
  function sysNotify(m, kind, title, body, T) {
    if (!ntfOn()) return;
    // sayfa önündeyse ekrandaki bildirim yeter
    if (!doc.hidden && (!doc.hasFocus || doc.hasFocus())) return;
    const t = m.t[T === 1 ? 1 : 0];
    const opt = { body, tag: 'mp:' + m.id + ':' + kind, data: { id: m.id }, lang: 'tr' };
    if (LIVE && t.logo && !BADF.has(t.logo)) opt.icon = t.logo;
    const plain = () => {
      try {
        const n = new Notification(title, opt);
        n.onclick = () => {
          n.close();
          openFromNtf(m.id);
        };
      } catch (e) {}
    };
    if (NT.sw && NT.sw.showNotification) NT.sw.showNotification(title, opt).catch(plain);
    else plain();
  }
  function notify(m, kind, title, body, o) {
    o = o || {};
    toast(title + ' · ' + body, { kind: o.tk || 'fv', icon: o.icon || I.star, ms: 9000, act: 'Maça git', fn: () => openDrawer(m.id, 'events') });
    if (o.beep) beep(o.beep);
    sysNotify(m, kind, title, body, o.T);
    if (doc.hidden) {
      NT.unseen++;
      doc.title = '(' + NT.unseen + ') ' + NT.base;
    }
  }
  function phRank(m, st) {
    if (st.ph === 'pre') return 0;
    if (st.ph === '1H') return 1;
    if (st.ph === 'HT') return LIVE && m.status && m.status.pen ? 6 : st.et ? 4 : 2;
    if (st.ph === '2H') return st.et ? 5 : 3;
    return 9;
  }
  const FV = new Map();
  function favSnap(m) {
    const st = ST(m);
    return { rk: phRank(m, st), hi: st.sc.slice(), red: st.red.slice(), low: [0, 0] };
  }
  function seedFav(id) {
    const m = SIM.getMatch(id);
    if (m) FV.set(id, favSnap(m));
    else FV.delete(id);
  }
  function detectFav() {
    for (const id of S.fav) {
      const m = SIM.getMatch(id);
      if (!m) continue;
      const p = FV.get(id);
      // ilk görüşte yalnız durumu kaydet: sayfa açılınca eski olaylar için bildirim gelmez
      if (!p) {
        FV.set(id, favSnap(m));
        continue;
      }
      const st = ST(m);
      const rk = phRank(m, st);
      const sc = st.sc;
      const scl = m.home.name + ' ' + sc[0] + '-' + sc[1] + ' ' + m.away.name;
      const nm = m.home.name + ' - ' + m.away.name;
      const out = [];
      if (rk > p.rk && p.rk === 0 && rk < 9) out.push(['ko', 'Maç başladı', nm, { icon: I.whistle }]);
      for (let T = 0; T < 2; T++) {
        if (sc[T] > p.hi[T]) {
          const gs = st.keys.filter((k) => k.t === 'goal' && k.s === T);
          const ok = gs.length === sc[T];
          for (let n = p.hi[T] + 1; n <= sc[T]; n++) {
            const k = ok ? gs[n - 1] : null;
            const who = k && k.pl ? k.pl + (k.pen ? ' (pen.)' : k.og ? ' (kendi kalesine)' : '') + ' ' : '';
            out.push(['g' + T + '-' + n, 'GOL! ' + m.t[T].name, who + (k ? evMin(k) : minTxt(m, st)) + ' · ' + scl, { icon: I.ball, tk: 'goal', beep: 'goal', T, goal: 1 }]);
          }
          p.hi[T] = sc[T];
          p.low[T] = 0;
        } else if (sc[T] < p.hi[T]) {
          // skor düşüşü bir süre kalıcıysa (VAR) bildir; kaynaktaki anlık geri dönüşler bildirim üretmez
          if (!p.low[T]) p.low[T] = NOW;
          else if (NOW - p.low[T] > 25000) {
            out.push(['x' + T + '-' + p.hi[T], 'Gol iptal edildi', m.t[T].name + ' golü geçersiz sayıldı · ' + scl, { icon: I.x, tk: 'lost', T }]);
            p.hi[T] = sc[T];
            p.low[T] = 0;
          }
        } else p.low[T] = 0;
        if (st.red[T] > p.red[T]) {
          const rc = st.keys.filter((k) => k.t === 'rc' && k.s === T).pop();
          out.push(['r' + T + '-' + st.red[T], 'Kırmızı kart: ' + m.t[T].name, (rc && rc.pl ? rc.pl + ' ' : '') + (rc ? evMin(rc) : minTxt(m, st)) + ' · ' + scl, { icon: I.red, tk: 'rc', T }]);
          p.red[T] = st.red[T];
        }
      }
      if (rk > p.rk) {
        if (rk === 2) out.push(['ht', 'Devre arası', scl, { icon: I.whistle }]);
        else if (rk === 3 && p.rk === 2) out.push(['2h', 'İkinci yarı başladı', scl, { icon: I.whistle }]);
        else if (rk === 4) out.push(['et', 'Maç uzatmaya gidiyor', scl, { icon: I.whistle }]);
        else if (rk === 5 && p.rk === 4) out.push(['et1', 'Uzatmalar başladı', scl, { icon: I.whistle }]);
        else if (rk === 6) out.push(['pen', 'Penaltı atışları', scl, { icon: I.whistle }]);
        else if (rk === 9 && st.void) out.push(['void', /Ert/.test(st.disp || '') ? 'Maç ertelendi' : 'Maç iptal edildi', nm, { icon: I.x }]);
        else if (rk === 9) out.push(['ft', 'Maç bitti', scl + (st.disp === 'UZ' ? ' (uzatmalarda)' : ''), { icon: I.whistle, beep: 'ok' }]);
        p.rk = rk;
      }
      if (out.some((x) => x[3].goal)) FLASH.set(id, NOW + 4500);
      out.slice(-4).forEach((x) => notify(m, x[0], x[1], x[2], x[3]));
    }
  }
  function toggleFav(id) {
    const i = S.fav.indexOf(id);
    if (i >= 0) {
      S.fav.splice(i, 1);
      FV.delete(id);
      syncLock();
      toast('Favorilerden çıkarıldı', { icon: I.star, act: 'Geri al', fn: () => {
        if (!isFav(id)) S.fav.push(id);
        seedFav(id);
        saveSoon();
        renderAll();
      } });
      return;
    }
    const m = SIM.getMatch(id);
    if (!m) return;
    if (S.fav.length >= 40) {
      toast('En fazla 40 favori maç eklenebilir; önce birini çıkar.');
      return;
    }
    S.fav.push(id);
    seedFav(id);
    syncLock();
    const nm = m.home.name + ' - ' + m.away.name;
    if (ntfOn()) toast(nm + ' favorilerde: gol, kırmızı kart, devre arası ve maç sonunda bildirim gelecek.', { icon: I.star, kind: 'fv' });
    else if (canAsk()) toast(nm + ' favorilerde. Sekme arka plandayken de haber almak için bildirimleri aç.', { icon: I.star, kind: 'fv', act: 'Bildirimleri aç', fn: enableNtf, ms: 10000 });
    else toast(nm + ' favorilerde: gol, kırmızı kart ve maç sonu burada bildirilecek.', { icon: I.star, kind: 'fv' });
  }
  function enableNtf() {
    if (inHost()) {
      toast('claude.ai önizlemesinde sistem bildirimi açılamıyor; favori maç haberleri sayfada görünür. Siteyi kendi adresinden açınca bildirim de gelir.', { icon: I.bellOff, ms: 9000 });
      return;
    }
    if (!NT.ok) {
      const ios = /iP(hone|ad|od)/.test(navigator.userAgent || '');
      toast(ios ? 'iPhone\'da tarayıcı sekmesi sistem bildirimi gösteremiyor; favori maç haberleri site açıkken ekranda görünür.' : 'Bu tarayıcı sistem bildirimlerini desteklemiyor; favori maç haberleri sayfada görünür.', { icon: I.bellOff, ms: 9000 });
      return;
    }
    const done = (p) => {
      if (p === 'granted') {
        S.ntf = true;
        regSW();
        syncLock();
        toast('Bildirimler açık. Favori maçlarında gol, kırmızı kart, devre arası ve maç sonunda haber gelir; site bir sekmede açık kalmalı.', { icon: I.bell, kind: 'fv', ms: 9000 });
        if (!S.fav.length) toast('Bildirim almak istediğin maçların yanındaki yıldıza dokun.', { icon: I.star });
      } else {
        S.ntf = false;
        toast(p === 'denied' ? 'Bildirim izni kapalı. Adres çubuğundaki site ayarlarından izin verip zile tekrar dokunabilirsin.' : 'Bildirim izni verilmedi; istersen zile tekrar dokun.', { icon: I.bellOff, ms: 9000 });
      }
      saveSoon();
      renderAll();
    };
    const p0 = Notification.permission;
    if (p0 !== 'default') return done(p0);
    let fired = false;
    const once = (p) => {
      if (fired) return;
      fired = true;
      done(p);
    };
    try {
      const r = Notification.requestPermission(once);
      if (r && typeof r.then === 'function') r.then(once, () => once(Notification.permission));
    } catch (e) {
      once(Notification.permission);
    }
  }
  // bildirim açıkken sekmenin tarayıcı tarafından dondurulmasını zorlaştırır
  function syncLock() {
    const want = ntfOn() && S.fav.length > 0;
    if (want && !NT.lock && navigator.locks && navigator.locks.request) {
      NT.lock = true;
      try {
        navigator.locks.request('macpanel-ntf-' + Math.random().toString(36).slice(2), () => new Promise((res) => (NT.unlock = res))).catch(() => (NT.lock = false));
      } catch (e) {
        NT.lock = false;
      }
    } else if (!want && NT.lock && NT.unlock) {
      NT.unlock();
      NT.unlock = null;
      NT.lock = false;
    }
  }

  const SEEN = { g: new Map(), s: new Map(), c: new Map() };
  function detect() {
    const tracked = new Set(trackedIds());
    const ids = new Set(MS.map((m) => m.id));
    tracked.forEach((id) => ids.add(id));
    ids.forEach((id) => {
      const m = SIM.getMatch(id);
      if (!m) return;
      const st = ST(m);
      const prev = SEEN.g.get(id);
      SEEN.g.set(id, st.sc.slice());
      if (prev === undefined || st.sc[0] + st.sc[1] <= prev[0] + prev[1] || !tracked.has(id)) return;
      const T = st.sc[0] > prev[0] ? 0 : 1;
      const g = st.keys.filter((k) => k.t === 'goal').pop();
      const gm = g && g.sc && g.sc[0] === st.sc[0] && g.sc[1] === st.sc[1] ? evMin(g) : minTxt(m, st);
      if (isFav(id)) return;
      FLASH.set(id, NOW + 4500);
      toast('GOL! ' + m.t[T].name + ' · ' + m.home.code + ' ' + st.sc[0] + '-' + st.sc[1] + ' ' + m.away.code + ' (' + gm + ')', { kind: 'goal', icon: I.ball });
      beep('goal');
    });
    const nos = couponNo();
    CS.list.forEach((cp) => {
      const cs = couponState(cp);
      cs.res.forEach(({ s, m, ev }) => {
        const key = cp.id + '|' + s.k;
        const pv = SEEN.s.get(key);
        SEEN.s.set(key, ev.st);
        if (pv === 'open' && ev.st !== 'open' && m && cs.status === 'open') {
          const lb = SIM.selLabel(m, s);
          toast('Kupon #' + nos.get(cp.id) + ': ' + lb[0] + ' ' + lb[1] + (ev.st === 'won' ? ' tuttu' : ' yattı'), { kind: ev.st, icon: ev.st === 'won' ? I.check : I.x });
        }
      });
      const pv = SEEN.c.get(cp.id);
      SEEN.c.set(cp.id, cs.status);
      if (pv === 'open' && cs.status !== 'open') {
        toast('Kupon #' + nos.get(cp.id) + (cs.status === 'won' ? ' kazandı: +' + fmtTL(cp.stake * cs.tot) : ' kaybetti'), { kind: cs.status, icon: cs.status === 'won' ? I.check : I.x, ms: 9000 });
        beep('ok');
      }
    });
    S.targets.forEach((t) => {
      const s = SIM.parseKey(t.k);
      const m = s && SIM.getMatch(s.mid);
      if (!m) return;
      const ev = SIM.evalSel(m, ST(m), s);
      const pv = SEEN.s.get(t.k);
      SEEN.s.set(t.k, ev.st);
      if (pv === 'open' && ev.st !== 'open') {
        const lb = SIM.selLabel(m, s);
        toast('Hedef ' + (ev.st === 'won' ? 'tuttu' : 'yattı') + ': ' + lb[0] + ' ' + lb[1], { kind: ev.st, icon: ev.st === 'won' ? I.check : I.x });
      }
    });
  }
  function prune() {
    const old = (id) => {
      const m = SIM.getMatch(id);
      if (!m) return !SIM.isValidId(id);
      return ST(m).ph === 'FT' && NOW - ftAt(m) > 3 * 3600e3;
    };
    const t0 = S.targets.length, e0 = S.extra.length, f0 = S.fav.length;
    S.targets = S.targets.filter((t) => !old(t.k.split('|')[0]));
    S.extra = S.extra.filter((id) => !old(id));
    S.fav = S.fav.filter((id) => {
      const m = SIM.getMatch(id);
      if (!m) return SIM.isValidId(id);
      return !(ST(m).ph === 'FT' && NOW - ftAt(m) > 12 * 3600e3);
    });
    if (S.targets.length !== t0 || S.extra.length !== e0 || S.fav.length !== f0) saveSoon();
  }

  /* ---------- ilk açılış örnekleri ---------- */
  function seedExamples() {
    if (S.seeded) return;
    S.seeded = true;
    const live = MS.filter((m) => ST(m).ph === '1H' || ST(m).ph === '2H').sort((a, b) => a.ko - b.ko);
    const pre = MS.filter((m) => ST(m).ph === 'pre').sort((a, b) => a.ko - b.ko);
    const used = new Set(S.panels.slice(0, S.layout).filter(Boolean));
    const pool = live.filter((m) => !used.has(m.id)).concat(pre, live.filter((m) => used.has(m.id)));
    const add = (m, s) => {
      if (!m) return;
      s.mid = m.id;
      const o = SIM.oddOf(m, ST(m), s);
      if (o > 0) S.slip.push({ k: SIM.selKey(s), odd: o });
    };
    if (!LIVE && pool[0]) add(pool[0], { mk: 'ou', stat: 'goals', side: 2, per: 0, line: suggestLine(pool[0], ST(pool[0]), 'goals', 2), pick: 'Üst' });
    if (!LIVE && pool[1]) {
      const pr = SIM.probs(pool[1], ST(pool[1]));
      add(pool[1], { mk: '1x2', pick: pr.p1 >= pr.p2 ? '1' : '2' });
    }
    if (!LIVE && pool[2]) add(pool[2], { mk: 'btts', pick: 'Var' });
    S.exSlip = S.slip.length > 0;
    // hedefler artık kendiliğinden eklenmez; kullanıcı "Hedef ekle" ile kendisi seçer
    saveSoon();
  }

  /* ---------- olaylar ---------- */
  function setLayout(n) {
    if ([1, 2, 4, 6].indexOf(n) < 0) return;
    S.layout = n;
    UI.pick = -1;
  }
  function onClick(e) {
    wakeAudio();
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const a = b.dataset.act;
    const i = Number(b.dataset.i);
    switch (a) {
      case 'odd':
        toggleSel(b.dataset.sel);
        break;
      case 'open':
        openDrawer(b.dataset.id);
        break;
      case 'pin':
        pinMatch(b.dataset.id);
        break;
      case 'layout':
        setLayout(Number(b.dataset.n));
        break;
      case 'swap':
        UI.pick = UI.pick === i ? -1 : i;
        break;
      case 'pickm':
        S.panels[i] = b.dataset.id;
        S.hold[i] = false;
        UI.pick = -1;
        break;
      case 'pclose':
        S.panels[i] = null;
        S.hold[i] = true;
        UI.pick = -1;
        break;
      case 'focus': {
        const id = S.panels[i];
        S.panels.splice(i, 1);
        S.panels.unshift(id);
        S.hold.splice(i, 1);
        S.hold.unshift(false);
        setLayout(1);
        break;
      }
      case 'view':
        if (b.dataset.v === 'stats' || b.dataset.v === 'slip') {
          S.view = 'side';
          S.side = b.dataset.v === 'stats' ? 'stats' : S.side === 'mine' ? 'mine' : 'slip';
        } else S.view = b.dataset.v;
        applyView();
        break;
      case 'side':
        S.side = b.dataset.v;
        UI.xpick = false;
        break;
      case 'filter':
        S.filter = b.dataset.v;
        break;
      case 'market':
        S.market = b.dataset.v;
        break;
      case 'per':
        S.per = Number(b.dataset.v) || 0;
        break;
      case 'slip-rm':
        S.slip = S.slip.filter((x) => x.k !== b.dataset.key);
        S.exSlip = false;
        break;
      case 'oedit': {
        const it = slipItems().find((y) => y.x.k === b.dataset.key);
        if (!it || !(it.live > 0)) return;
        it.x.man = it.live;
        renderAll();
        const inp = $$('.oin').find((el) => el.dataset.key === b.dataset.key);
        if (inp) {
          inp.focus();
          inp.select();
        }
        saveSoon();
        return;
      }
      case 'oreset': {
        const x = S.slip.find((y) => y.k === b.dataset.key);
        if (x) delete x.man;
        break;
      }
      case 'retry':
        location.reload();
        return;
      case 'bclose':
        $('#banner').hidden = true;
        return;
      case 'slip-clear': {
        const prev = S.slip.slice();
        S.slip = [];
        S.exSlip = false;
        toast('Kupon temizlendi', { act: 'Geri al', fn: () => { S.slip = prev; renderAll(); saveSoon(); } });
        break;
      }
      case 'stake':
        S.stake = Number(b.dataset.v);
        break;
      case 'save':
        saveSlip();
        break;
      case 'cfilter':
        S.cfilter = b.dataset.v;
        break;
      case 'cdel':
        delCoupon(b.dataset.id);
        break;
      case 'creplay':
        replay(b.dataset.id);
        break;
      case 'tdel':
        S.targets = S.targets.filter((t) => t.k !== b.dataset.key);
        break;
      case 'xadd':
        UI.xpick = !UI.xpick;
        break;
      case 'xpick':
        if (S.extra.indexOf(b.dataset.id) < 0) S.extra.push(b.dataset.id);
        UI.xpick = false;
        if (D) toast('İstatistiklere eklendi');
        break;
      case 'xdel':
        S.extra = S.extra.filter((x) => x !== b.dataset.id);
        break;
      case 'dclose':
        closeDrawer();
        break;
      case 'dtab':
        if (D) D.tab = b.dataset.v;
        break;
      case 'tside':
        S.tf.side = Number(b.dataset.v);
        S.tf.line = 0;
        break;
      case 'tpick':
        S.tf.pick = b.dataset.v;
        break;
      case 'tline': {
        const m = D && SIM.getMatch(D.id);
        const cur = m ? SIM.count(ST(m), S.tf.stat, S.tf.side, 0) : 0;
        S.tf.line = Math.max(Math.floor(cur) + 0.5, S.tf.line + Number(b.dataset.d));
        break;
      }
      case 'tadd': {
        const m = D && SIM.getMatch(D.id);
        if (m) addTarget(m, { mk: 'ou', stat: S.tf.stat, side: S.tf.side, per: 0, line: S.tf.line, pick: S.tf.pick }, b.dataset.mode === 'slip');
        break;
      }
      case 'target': {
        const id = trackedIds()[0] || (MS.find((m) => ST(m).ph !== 'FT') || {}).id;
        if (id) openDrawer(id, 'target');
        break;
      }
      case 'slip-prune': {
        const bad = new Set(slipItems().filter((it) => !(it.o > 0)).map((it) => it.x.k));
        const prev = S.slip.slice();
        S.slip = S.slip.filter((x) => !bad.has(x.k));
        S.exSlip = false;
        if (S.slip.length !== prev.length) toast((prev.length - S.slip.length) + ' seçim kaldırıldı', { act: 'Geri al', fn: () => { S.slip = prev; renderAll(); saveSoon(); } });
        break;
      }
      case 'fav':
        toggleFav(b.dataset.id);
        break;
      case 'ntf':
        if (ntfOn()) {
          S.ntf = false;
          syncLock();
          toast('Sistem bildirimleri kapandı; favori maç haberleri sayfada görünmeye devam eder.', { icon: I.bellOff });
        } else enableNtf();
        break;
      case 'theme':
        THEME.user = THEME.v === 'dark' ? 'light' : 'dark';
        applyTheme(THEME.user);
        lsSet(TKEY, THEME.user);
        break;
      case 'sound':
        S.sound = !S.sound;
        if (S.sound) {
          wakeAudio();
          setTimeout(() => {
            if (!AC || AC.state !== 'running') toast('Bu görünümde ses çalınamıyor; gol bildirimleri ekranda görünmeye devam eder.');
            else beep('ok');
          }, 250);
        }
        break;
      default:
        return;
    }
    saveSoon();
    renderAll();
  }
  function onInput(e) {
    const t = e.target;
    if (t.id === 'q') {
      S.q = t.value.slice(0, 60);
      renderScores();
    } else if (t.id === 'stake') {
      const v = parseFloat(t.value.replace(/\./g, '').replace(',', '.'));
      S.stake = Number.isFinite(v) ? clamp(v, 0, 1e6) : 0;
      renderSide();
    } else if (t.classList && t.classList.contains('oin')) {
      const x = S.slip.find((y) => y.k === t.dataset.key);
      const v = parseFloat(t.value.replace(',', '.'));
      if (x && Number.isFinite(v) && v >= 1.01 && v <= 1000) {
        x.man = Math.round(v * 100) / 100;
        renderSide();
        renderHeader();
      }
    } else if (t.id === 'tLine') {
      const v = parseFloat(t.value.replace(',', '.'));
      if (Number.isFinite(v) && v >= 0 && v <= 60) {
        S.tf.line = Math.floor(v) + 0.5;
        renderDrawer();
      }
      return;
    } else return;
    saveSoon();
  }
  function onChange(e) {
    const t = e.target;
    if (t.id === 'tStat' && SIM.STAT[t.value]) {
      S.tf.stat = t.value;
      S.tf.line = 0;
    } else if (t.id === 'tMatch' && SIM.getMatch(t.value)) {
      D.id = t.value;
      S.tf.line = 0;
    } else if (t.id === 'tLine') {
      // odak çıkınca gösterilen değeri düzelt
    } else return;
    saveSoon();
    renderDrawer();
    syncPitches();
  }
  function onKey(e) {
    if (e.key !== 'Escape') return;
    if (UI.pick >= 0 || UI.xpick) {
      UI.pick = -1;
      UI.xpick = false;
      renderAll();
    } else if (D) closeDrawer();
  }

  /* ---------- döngü ---------- */
  // ayrıntısı (olaylar, tüm istatistikler) sık yenilenecek maçlar: ekrandaki paneller ve açık detay
  function focusIds() {
    const out = [];
    if (doc.hidden) return out;
    if (vis('panel')) S.panels.slice(0, S.layout).forEach((id) => id && out.push(id));
    if (D) out.push(D.id);
    return out;
  }
  function wantIds() {
    const ids = new Set(focusIds());
    S.panels.slice(0, S.layout).forEach((id) => id && ids.add(id));
    S.fav.forEach((id) => ids.add(id));
    S.extra.forEach((id) => ids.add(id));
    S.targets.forEach((t) => ids.add(t.k.split('|')[0]));
    S.slip.forEach((x) => ids.add(x.k.split('|')[0]));
    CS.list.forEach((cp) => {
      if (couponState(cp).status === 'open') cp.sels.forEach((s) => ids.add(s.mid));
    });
    return Array.from(ids);
  }
  let tickN = 0;
  function tick() {
    NOW = Date.now();
    refreshMatches();
    if (LIVE) SIM.want(focusIds(), wantIds());
    detect();
    detectFav();
    if (++tickN % 30 === 0) {
      prune();
      syncLock();
    }
    if (UI.deep) {
      if (SIM.getMatch(UI.deep.id)) {
        openDrawer(UI.deep.id, 'events');
        UI.deep = null;
      } else if (NOW > UI.deep.until) UI.deep = null;
    }
    // arka plandaki sekmede çizim seyrekleşir; algılama ve bildirimler her saniye çalışır
    if (!doc.hidden || tickN % 10 === 0) renderAll();
  }
  function snapshot() {
    return { S: JSON.parse(JSON.stringify(S)), D: D ? { id: D.id, tab: D.tab } : null };
  }
  function modeUI() {
    const foot = $('#foot'), mode = $('#mode'), ban = $('#banner');
    if (LIVE) {
      if (mode) {
        mode.classList.add('live');
        mode.innerHTML = '<i class="dot"></i>Canlı veri';
      }
      if (foot) foot.textContent = 'Skor, maç saati, istatistikler, şut haritası ve önemli olaylar 365Scores\'tan gelir; yayına göre 15–60 sn gecikebilir. İşaretsiz oranlar Bet365\'in 365Scores\'ta yayınlanan oranlarıdır; ≈ işaretli oranlar bu oranlara uydurulan modelden hesaplanır. Kuponlar sanaldır, para yatırılmaz.';
      const b = $('#mkts [data-v="ou25"]');
      if (b) b.textContent = 'Alt/Üst';
    } else if (ban && MODE.why && MODE.why !== 'forced') {
      ban.hidden = false;
      ban.innerHTML = MODE.why === 'host'
        ? '<span>claude.ai içinde sayfalar dış veri kaynaklarına bağlanamadığı için burada <b>simülasyon</b> çalışıyor. Aynı site bilgisayarında ya da bir web sunucusunda açıldığında 365Scores\'tan gerçek maçları çeker.</span><button class="ib sm" type="button" data-act="bclose" aria-label="Kapat">' + I.x + '</button>'
        : '<span>Gerçek maç verisine (365Scores) şu an ulaşılamadı' + (MODE.err ? ' <em>(' + esc(MODE.err) + ')</em>' : '') + '; şimdilik <b>simülasyon</b> gösteriliyor.</span><button class="btn sm" type="button" data-act="retry">Yeniden dene</button>';
    }
  }
  function boot(data) {
    restore(lsGet(UIKEY));
    if (data && data.S) restore(data.S);
    // izin sonradan geri alındıysa bildirim kapalı sayılır
    if (S.ntf && !ntfOn()) S.ntf = false;
    buildSprite();
    modeUI();
    // arma yüklenemezse bir sonraki çizimde renkli kalkan gelir
    doc.addEventListener('error', (e) => {
      const t = e.target;
      if (t && t.tagName === 'IMG' && t.classList.contains('bd')) {
        BADF.add(t.getAttribute('src'));
        t.style.visibility = 'hidden';
      }
    }, true);
    NOW = Date.now();
    refreshMatches();
    ensurePanels();
    seedExamples();
    if (LIVE) SIM.want(focusIds(), wantIds());
    detect();
    detectFav();
    applyView();
    const q = $('#q');
    if (q) q.value = S.q;
    doc.addEventListener('click', onClick);
    doc.addEventListener('input', onInput);
    doc.addEventListener('change', onChange);
    doc.addEventListener('keydown', onKey);
    doc.addEventListener('submit', (e) => e.preventDefault());
    if (WIDE.addEventListener) WIDE.addEventListener('change', () => { applyView(); renderAll(); });
    const dwh = $('.dwh'), dwp = $('.dwp');
    if (dwh && dwp && window.ResizeObserver) new ResizeObserver(() => dwp.style.setProperty('--dwh', dwh.offsetHeight + 'px')).observe(dwh);
    renderAll();
    if (data && data.D && data.D.id) openDrawer(data.D.id, data.D.tab);
    // bildirime tıklanınca açılan adres: #m=<maç>
    const hm = /^#m=([^&]+)/.exec(location.hash || '');
    if (hm) {
      try {
        UI.deep = { id: decodeURIComponent(hm[1]), until: Date.now() + 30000 };
        history.replaceState(null, '', location.pathname + location.search);
      } catch (e) {}
    }
    if (swOk()) {
      navigator.serviceWorker.addEventListener('message', (e) => {
        const d = e.data;
        if (d && d.mp === 'open' && typeof d.id === 'string') openFromNtf(d.id);
      });
      if (S.ntf) regSW();
    }
    syncLock();
    doc.addEventListener('visibilitychange', () => {
      NOW = Date.now();
      if (!doc.hidden) {
        NT.unseen = 0;
        if (doc.title !== NT.base) doc.title = NT.base;
        renderAll();
      }
      if (LIVE) SIM.want(focusIds(), wantIds());
    });
    initStore();
    BOOTED = true;
    // arka plandaki sekmede de saniyede bir çalışır (tarayıcı zamanlayıcıları orada yavaşlatır)
    if (MP.every) MP.every(tick, 1000);
    else setInterval(tick, 1000);
    requestAnimationFrame(frame);
    addEventListener('claude:export', (ev) => {
      try {
        ev.detail.setRows('#list', MS.map((m) => {
          const st = ST(m);
          const o = (p) => {
            const v = SIM.oddOf(m, st, { mid: m.id, mk: '1x2', pick: p });
            return v > 0 ? fmtOdd(v) : '';
          };
          return { Lig: m.L.name, Maç: m.home.name + ' - ' + m.away.name, Durum: minTxt(m, st), Skor: st.ph === 'pre' ? '' : st.sc.join('-'), '1': o('1'), X: o('X'), '2': o('2') };
        }));
      } catch (err) {}
    });
  }
  /* ---------- açılış: gerçek veri mi, simülasyon mu ---------- */
  async function chooseMode() {
    const h = String(location.hash || '').toLowerCase();
    if (h === '#sim' || !MP.live) return { mode: 'sim', why: 'forced' };
    // claude.ai önizlemesi dış siteye bağlanamaz
    if (HOSTED || window.claude) return { mode: 'sim', why: 'host' };
    const bt = $('#boot');
    if (bt) bt.hidden = false;
    try {
      await MP.live.start();
      return { mode: 'live', why: '' };
    } catch (e) {
      let err = '';
      try {
        err = String((MP.live.status && MP.live.status().lastErr) || '');
      } catch (x) {}
      return { mode: 'sim', why: 'net', err: err === 'bağlantı kurulamadı' ? 'tarayıcı bağlantıyı kuramadı ya da engelledi' : err };
    } finally {
      if (bt) bt.hidden = true;
    }
  }
  async function start(data) {
    MODE = await chooseMode();
    if (MODE.mode === 'live') {
      SIM = MP.live;
      LIVE = true;
      // ESPN sürümünün kuponları farklı maç numaraları taşıdığı için yeni anahtarlar
      UIKEY = 'macpanel.live2.ui.v1';
      CKEY = 'macpanel.live2.coupons.v1';
    }
    boot(data);
  }
  const hot = window.claude && window.claude.hot;
  if (hot && typeof hot.snapshot === 'function') hot.snapshot(snapshot);
  if (hot && typeof hot.ready === 'function') hot.ready((d) => start(d || {}));
  else start((hot && hot.data) || {});
})();
