/* Maç simülasyonu ve canlı oran modeli.
   Her maç, kimliğinden türetilen tohumla önceden üretilen olay akışıdır; ekranda görünen
   durum duvar saatinden hesaplanır. Böylece sayfayı yenileyen ya da başka cihazdan açan
   herkes aynı dakikada aynı skoru görür ve kayıtlı kuponlar her zaman yeniden hesaplanabilir. */
(function (G) {
  'use strict';
  const MP = G.MP || (G.MP = {});
  const LEAGUES = MP.LEAGUES;

  const SEED = 0x2b7e1516;
  const EPOCH = Date.UTC(2026, 0, 1);
  const ROUND = 150 * 60000; // bir lig turu (ms)
  const GAP = 15 * 60000; // aynı turdaki maçların başlama aralığı
  const HT = 15 * 60; // devre arası (sn)

  function hash() {
    let h = SEED;
    for (let i = 0; i < arguments.length; i++) {
      h = Math.imul(h ^ (arguments[i] | 0), 0x9e3779b1);
      h ^= h >>> 15;
      h = Math.imul(h, 0x85ebca6b);
      h ^= h >>> 13;
    }
    return h >>> 0;
  }
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ---------- takımlar ve forma renkleri ---------- */
  LEAGUES.forEach((L, li) => {
    L.idx = li;
    L.teams = L.teams.map((t, ti) => ({ name: t[0], code: t[1], c1: t[2], c2: t[3], r: t[4], ti, lg: L.id, form: (ti * 7 + li) % 3 }));
  });
  const LG = {};
  LEAGUES.forEach((L) => (LG[L.id] = L));

  function rgb(h) {
    const n = parseInt(h.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }
  function cdist(a, b) {
    const A = rgb(a), B = rgb(b);
    return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
  }
  const TURF = '#2d7f3e';
  function kit(t) {
    return cdist(t.c1, TURF) < 95 ? t.c2 : t.c1;
  }
  function kits(h, a) {
    const hc = kit(h);
    let ac = kit(a);
    if (cdist(hc, ac) < 120) ac = ac === a.c1 ? a.c2 : a.c1;
    if (cdist(hc, ac) < 120 || cdist(ac, TURF) < 95) ac = cdist(hc, '#f4f4f4') > 200 ? '#f4f4f4' : '#161616';
    return [hc, ac];
  }

  /* ---------- fikstür ---------- */
  function roundOf(L, t) {
    return Math.floor((t - EPOCH - L.phase * 60000) / ROUND);
  }
  function kickoff(L, k, j) {
    return EPOCH + L.phase * 60000 + k * ROUND + j * GAP;
  }
  function fixtures(L, k) {
    const R = rng(hash(11, L.idx, k));
    const ix = L.teams.map((_, i) => i);
    for (let i = ix.length - 1; i > 0; i--) {
      const j = Math.floor(R() * (i + 1));
      const t = ix[i];
      ix[i] = ix[j];
      ix[j] = t;
    }
    const out = [];
    for (let j = 0; j < L.per; j++) out.push([ix[2 * j], ix[2 * j + 1]]);
    return out;
  }

  /* ---------- beklenen sayılar ----------
     Takım başına tüm maç için beklenen değer; q = takımın oyun üstünlüğü payı.
     Katsayılar, motor 4000'er maçlık denemeyle çalıştırılarak uyduruldu (a + b·d + c·d², d = q − 0.5). */
  const FIT = {
    open: [10.608, 19.503, 3.217],
    head: [1.521, 2.722, 0.783],
    fk: [0.872, 1.419, 0.598],
    pen: [0.229, 0.443, 0.214],
    shots: [13.23, 24.087, 4.812],
    sotNG: [2.994, 5.455, 0.76],
    cor: [5.452, 9.85, 3.519],
    fouls: [12.892, -0.676, -6.062],
    cards: [2.131, -0.142, -0.861],
    offs: [2.451, 2.295, -1.518],
    att: [74.789, 52.145, -37.598],
    dang: [42.634, 77.434, 8.683]
  };
  function fit(k, q) {
    const f = FIT[k], d = q - 0.5;
    return f[0] + f[1] * d + f[2] * d * d;
  }

  function prm(m, T, red) {
    const q = m.q[T];
    const rf = Math.pow(0.9, red[T]) * Math.pow(1.06, red[1 - T]);
    return {
      f: (0.45 + 1.1 * q) * Math.pow(0.92, red[T]) * Math.pow(1.06, red[1 - T]),
      att: clamp((0.5 + 0.55 * (q - 0.5)) * rf, 0.2, 0.85),
      dang: clamp((0.5 + 0.6 * (q - 0.5)) * rf, 0.2, 0.85),
      xg: m.xgm[T] * Math.pow(0.85, red[T]) * Math.pow(1.1, red[1 - T])
    };
  }

  /* ---------- olay üretimi ----------
     Koordinatlar metre: x 0 (ev sahibi kalesi) → 105, y 0 → 68. Ev sahibi sağa hücum eder. */
  function gen(m, seed) {
    const R = rng(seed);
    const U = (a, b) => a + (b - a) * R();
    const s1 = 1 + Math.floor(R() * 4);
    const s2 = 3 + Math.floor(R() * 5);
    m.s1 = s1;
    m.s2 = s2;
    const E = [];
    const red = [0, 0], yel = [0, 0];
    const kick1 = R() < 0.5 ? 0 : 1;
    const ax = (S, x) => (S === 0 ? x : 105 - x);
    const ay = (S, y) => (S === 0 ? y : 68 - y);
    for (let per = 1; per <= 2; per++) {
      let c = per === 1 ? 0 : 2700;
      const end = per === 1 ? 2700 + s1 * 60 : 5400 + s2 * 60;
      const off = per === 1 ? 0 : m.htW - 2700 + HT;
      let T = per === 1 ? kick1 : 1 - kick1;
      let start = 'ko', sx = 52.5, sy = 34;
      const ev = (t, s, x, y, o) => {
        const e = { w: Math.round(c + off), c: Math.round(c), p: per, t, s, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
        if (o) for (const key in o) e[key] = o[key];
        E.push(e);
        return e;
      };
      let corner, shot, foul, offside;
      corner = (S) => {
        ev('cor', S, ax(S, 104.6), R() < 0.5 ? 0.6 : 67.4);
        c += U(18, 32);
        if (R() < 0.28) return shot(S, 'head', U(94, 100), U(26, 42));
        if (R() < 0.2) {
          T = S;
          start = 'keep';
          return;
        }
        T = 1 - S;
        start = 'turn';
      };
      shot = (S, kind, px, py) => {
        const P = prm(m, S, red);
        let xg;
        if (kind === 'pen') xg = 0.76;
        else if (kind === 'fk') xg = 0.03 + 0.06 * R();
        else xg = clamp(-Math.log(1 - R()) * P.xg * (kind === 'head' ? 0.7 : 1), 0.01, 0.8);
        xg = Math.round(xg * 100) / 100;
        const X = ax(S, px), Y = ay(S, py);
        if (R() < xg) {
          ev('goal', S, ax(S, 104.4), ay(S, 31.5 + 5 * R()), { xg, k: kind });
          c += U(50, 85);
          T = 1 - S;
          start = 'ko';
          return;
        }
        const r = R();
        if (kind === 'pen') {
          if (r < 0.7) {
            ev('sot', S, X, Y, { xg, k: kind });
            c += U(6, 12);
            if (R() < 0.35) return corner(S);
            T = 1 - S;
            start = 'turn';
          } else {
            ev('shot', S, X, Y, { xg, k: kind });
            c += U(8, 14);
            T = 1 - S;
            start = 'gk';
          }
          return;
        }
        if (r < 0.25) {
          ev('sot', S, X, Y, { xg, k: kind });
          c += U(3, 8);
          if (R() < 0.3) return corner(S);
          T = 1 - S;
          start = 'turn';
          return;
        }
        if (r < 0.55) {
          ev('blk', S, X, Y, { xg, k: kind });
          c += U(2, 6);
          if (R() < 0.4) return corner(S);
          T = 1 - S;
          start = 'turn';
          return;
        }
        ev('shot', S, X, Y, { xg, k: kind });
        c += U(8, 16);
        T = 1 - S;
        start = 'gk';
      };
      foul = (F, V, x, y) => {
        // x, y: faule uğrayan takımın hücum yönüne göre
        ev('foul', F, ax(V, x), ay(V, y));
        c += U(4, 9);
        const rc = R();
        if (rc < 0.006 && red[F] < 2) {
          ev('rc', F, ax(V, x), ay(V, y));
          red[F]++;
          c += U(30, 60);
        } else if (rc < 0.166) {
          if (yel[F] >= 2 && R() < 0.07 && red[F] < 2) {
            ev('rc', F, ax(V, x), ay(V, y), { y2: 1 });
            red[F]++;
          } else {
            ev('yc', F, ax(V, x), ay(V, y));
            yel[F]++;
          }
          c += U(20, 40);
        }
        const inBox = x >= 88.5 && y > 13.9 && y < 54.1;
        if (inBox && R() < 0.1) {
          ev('pen', V, ax(V, 94), ay(V, 34));
          c += U(45, 100);
          return shot(V, 'pen', 94, 34);
        }
        if (inBox) x = 86 - 4 * R();
        T = V;
        start = 'fk';
        sx = x;
        sy = y;
        if (x >= 74 && R() < 0.2) {
          ev('fk', V, ax(V, x), ay(V, y));
          c += U(15, 30);
          start = 'turn';
          return shot(V, 'fk', x, y);
        }
      };
      offside = (S) => {
        ev('off', S, ax(S, U(72, 92)), ay(S, U(10, 58)));
        c += U(6, 12);
        T = 1 - S;
        start = 'fk';
        sx = U(12, 30);
        sy = U(10, 58);
      };

      while (c < end) {
        const P = prm(m, T, red);
        const O = 1 - T;
        let lvl = 0;
        if (start === 'ko') {
          ev('ko', T, 52.5, 34);
          c += U(3, 6);
        } else if (start === 'gk') {
          ev('gk', T, ax(T, 5.5), ay(T, U(26, 42)));
          c += U(7, 14);
        } else if (start === 'thr') {
          ev('thr', T, ax(T, sx), sy < 34 ? 0.4 : 67.6);
          c += U(5, 10);
          lvl = sx < 50 ? 0 : sx < 76 ? 1 : 2;
        } else if (start === 'fk') {
          ev('fk', T, ax(T, sx), ay(T, sy));
          c += U(8, 16);
          lvl = sx < 50 ? 0 : sx < 76 ? 1 : 2;
        } else if (start === 'keep') lvl = 1;
        else lvl = R() < 0.1 ? 1 : 0;
        start = 'turn';
        if (c >= end) break;
        if (lvl === 0) {
          ev('safe', T, ax(T, U(16, 50)), ay(T, U(8, 60)));
          c += U(6, 17) * P.f;
          if (c >= end) break;
          if (R() < P.att) lvl = 1;
          else {
            const r = R();
            if (r < 0.07) foul(O, T, U(20, 50), U(6, 62));
            else if (r < 0.15) {
              start = 'thr';
              sx = U(15, 50);
              sy = R() * 68;
            } else if (r < 0.23) {
              T = O;
              start = 'thr';
              sx = U(55, 90);
              sy = R() * 68;
            } else T = O;
            continue;
          }
        }
        if (lvl === 1) {
          ev('att', T, ax(T, U(52, 76)), ay(T, U(6, 62)));
          c += U(4, 12) * P.f;
          if (c >= end) break;
          if (R() < P.dang) lvl = 2;
          else {
            const r = R();
            if (r < 0.13) foul(O, T, U(50, 76), U(6, 62));
            else if (r < 0.155) offside(T);
            else if (r < 0.255) {
              start = 'thr';
              sx = U(50, 80);
              sy = R() * 68;
            } else if (r < 0.355) {
              T = O;
              start = 'thr';
              sx = U(25, 55);
              sy = R() * 68;
            } else T = O;
            continue;
          }
        }
        ev('dang', T, ax(T, U(78, 97)), ay(T, U(12, 56)));
        c += U(2, 8) * P.f;
        if (c >= end) break;
        const r = R();
        if (r < 0.25) shot(T, 'open', U(80, 96), U(18, 50));
        else if (r < 0.325) corner(T);
        else if (r < 0.425) foul(O, T, U(80, 99), U(14, 54));
        else if (r < 0.46) offside(T);
        else T = O;
      }
      c = Math.max(c, end);
      if (per === 1) {
        m.htW = Math.round(c);
        ev('ht', -1, 52.5, 34);
      } else {
        m.ftW = Math.round(c + off);
        ev('ft', -1, 52.5, 34);
      }
    }
    m.h2W = m.htW + HT;
    for (let T = 0; T < 2; T++) {
      const n = 3 + Math.floor(R() * 3);
      const times = [];
      if (R() < 0.45) times.push(2700);
      while (times.length < n) times.push(Math.round(U(55, 88) * 60));
      times.sort((a, b) => a - b);
      times.forEach((cl) => E.push({ w: cl + m.h2W - 2700, c: cl, p: 2, t: 'sub', s: T, x: 52.5, y: 68 }));
    }
    E.sort((a, b) => a.w - b.w);
    m.ev = E;
  }

  function makeMatch(L, k, j) {
    const fx = fixtures(L, k)[j];
    if (!fx) return null;
    const home = L.teams[fx[0]], away = L.teams[fx[1]];
    const R = rng(hash(23, L.idx, k, j));
    const d = (home.r - away.r) / 10 + 0.25;
    const tempo = 0.86 + 0.28 * R();
    const lam = [clamp(1.4 * Math.exp(0.2 * d) * tempo, 0.35, 3.6), clamp(1.12 * Math.exp(-0.2 * d) * tempo, 0.25, 3.2)];
    const q0 = 1 / (1 + Math.exp(-0.36 * d));
    const m = { id: L.id + '.' + k + '.' + j, L, k, j, home, away, t: [home, away], ko: kickoff(L, k, j), lam, q: [q0, 1 - q0] };
    m.kit = kits(home, away);
    m.xgm = [0, 1].map((T) => {
      const q = m.q[T];
      return clamp((lam[T] - 0.06 * fit('fk', q) - 0.76 * fit('pen', q)) / (fit('open', q) + 0.7 * fit('head', q)), 0.02, 0.45);
    });
    m.rate = [0, 1].map((T) => {
      const q = m.q[T];
      return {
        goals: lam[T],
        shots: fit('shots', q),
        sot: lam[T] + fit('sotNG', q),
        cor: fit('cor', q),
        fouls: fit('fouls', q),
        cards: fit('cards', q),
        offs: fit('offs', q)
      };
    });
    m.pacc = [0, 1].map((T) => Math.round(clamp(71 + (m.t[T].r - 60) * 0.55 + (m.q[T] - 0.5) * 12 + (R() - 0.5) * 4, 64, 93)));
    gen(m, hash(31, L.idx, k, j));
    return m;
  }

  const cache = new Map();
  function getMatch(id) {
    let m = cache.get(id);
    if (m) return m;
    const p = String(id).split('.');
    const L = LG[p[0]], k = Number(p[1]), j = Number(p[2]);
    if (!L || p.length !== 3 || !Number.isInteger(k) || !Number.isInteger(j) || j < 0 || j >= L.per) return null;
    m = makeMatch(L, k, j);
    if (!m) return null;
    cache.set(id, m);
    if (cache.size > 400) cache.delete(cache.keys().next().value);
    return m;
  }

  function around(now, back, ahead) {
    const out = [];
    for (const L of LEAGUES) {
      const k0 = roundOf(L, now - back), k1 = roundOf(L, now + ahead);
      for (let k = k0; k <= k1; k++)
        for (let j = 0; j < L.per; j++) {
          const ko = kickoff(L, k, j);
          if (ko >= now - back && ko <= now + ahead) out.push(L.id + '.' + k + '.' + j);
        }
    }
    return out;
  }

  /* ---------- anlık durum ---------- */
  const CK = ['goals', 'shots', 'sot', 'offt', 'blk', 'cor', 'att', 'dang', 'fouls', 'fk', 'yc', 'rc', 'offs', 'thr', 'gk', 'saves', 'pens', 'subs', 'xg', 'pos'];
  const MOMW = { att: 1, dang: 2.5, shot: 4, blk: 3, sot: 5, goal: 8, cor: 2.5, pen: 5 };
  const POSS = { ko: 1, gk: 1, thr: 1, fk: 1, safe: 1, att: 1, dang: 1, cor: 1, pen: 1, sot: 1, blk: 1 };
  function cnt() {
    const o = {};
    CK.forEach((k) => (o[k] = [0, 0]));
    return o;
  }
  function fresh() {
    return { i: 0, x: -1e12, sc: [0, 0], red: [0, 0], cnt: [cnt(), cnt(), cnt()], mom: new Float32Array(100), keys: [], pt: -1, lw: 0, lp: 1, last: null, prev: null, susp: -1e9 };
  }
  function apply(st, e) {
    const s = e.s, C0 = st.cnt[0], C = st.cnt[e.p];
    if (st.pt >= 0 && e.w > st.lw) {
      C.pos[st.pt] += e.w - st.lw;
      C0.pos[st.pt] += e.w - st.lw;
    }
    st.lw = e.w;
    st.lp = e.p;
    const inc = (k, side, v) => {
      C[k][side] += v;
      C0[k][side] += v;
    };
    const t = e.t;
    if (t === 'shot' || t === 'blk' || t === 'sot' || t === 'goal') {
      inc('shots', s, 1);
      inc('xg', s, e.xg || 0);
      if (t === 'shot') inc('offt', s, 1);
      if (t === 'blk') inc('blk', s, 1);
      if (t === 'sot' || t === 'goal') inc('sot', s, 1);
      if (t === 'sot') inc('saves', 1 - s, 1);
      if (t === 'goal') {
        inc('goals', s, 1);
        st.sc[s]++;
        st.susp = e.w;
        st.keys.push({ t: 'goal', s, c: e.c, p: e.p, w: e.w, sc: st.sc.slice(), pen: e.k === 'pen' });
      } else if (e.k === 'pen') st.keys.push({ t: 'penmiss', s, c: e.c, p: e.p, w: e.w, saved: t === 'sot' });
    } else if (t === 'att') inc('att', s, 1);
    else if (t === 'dang') inc('dang', s, 1);
    else if (t === 'cor') inc('cor', s, 1);
    else if (t === 'foul') inc('fouls', s, 1);
    else if (t === 'fk') inc('fk', s, 1);
    else if (t === 'off') inc('offs', s, 1);
    else if (t === 'thr') inc('thr', s, 1);
    else if (t === 'gk') inc('gk', s, 1);
    else if (t === 'yc' || t === 'rc' || t === 'pen' || t === 'sub') {
      inc(t === 'yc' ? 'yc' : t === 'rc' ? 'rc' : t === 'pen' ? 'pens' : 'subs', s, 1);
      if (t === 'rc') {
        st.red[s]++;
        st.susp = e.w;
      }
      if (t === 'pen') st.susp = e.w;
      st.keys.push({ t, s, c: e.c, p: e.p, w: e.w, y2: e.y2 });
    } else if (t === 'ht' || t === 'ft') st.keys.push({ t, s: -1, c: e.c, p: e.p, w: e.w, sc: st.sc.slice() });
    if (t !== 'sub') {
      st.pt = POSS[t] ? s : -1;
      st.prev = st.last;
      st.last = e;
    }
    const wgt = MOMW[t];
    if (wgt && s >= 0) {
      const bi = e.p === 1 ? Math.min(49, (e.c / 60) | 0) : 50 + Math.min(49, ((e.c - 2700) / 60) | 0);
      st.mom[bi] += s === 0 ? wgt : -wgt;
    }
  }
  function stateAt(m, now) {
    const x = (now - m.ko) / 1000;
    let st = m.st;
    if (!st || x < st.x - 2) st = m.st = fresh();
    const E = m.ev;
    while (st.i < E.length && E[st.i].w <= x) {
      apply(st, E[st.i]);
      st.i++;
    }
    st.x = x;
    st.ph = x < 0 ? 'pre' : x < m.htW ? '1H' : x < m.h2W ? 'HT' : x < m.ftW ? '2H' : 'FT';
    st.clk = st.ph === '1H' ? x : st.ph === '2H' ? x - m.h2W + 2700 : st.ph === 'HT' ? m.htW : st.ph === 'FT' ? m.ftW - m.h2W + 2700 : 0;
    return st;
  }
  // canlı topla oynama (sn) — son olaydan bu yana geçen süre dahil
  function poss(st, per) {
    const P = st.cnt[per].pos.slice();
    const live = st.ph === '1H' || st.ph === '2H';
    if (live && st.pt >= 0 && (per === 0 || per === st.lp)) P[st.pt] += Math.max(0, st.x - st.lw);
    return P;
  }
  function count(st, stat, side, per) {
    const C = st.cnt[per || 0];
    const g = (k) => (side === 2 ? C[k][0] + C[k][1] : C[k][side]);
    return stat === 'cards' ? g('yc') + g('rc') : g(stat);
  }

  /* ---------- oran modeli ---------- */
  function remain(st) {
    const mn = st.clk / 60;
    switch (st.ph) {
      case 'pre':
        return [1, 47.5 / 97.5];
      case '1H': {
        const r1 = Math.max(0.25, 47.5 - mn);
        return [(r1 + 50) / 97.5, r1 / 97.5];
      }
      case 'HT':
        return [50 / 97.5, 0];
      case '2H':
        return [Math.max(0.25, 95 - mn) / 97.5, 0];
      default:
        return [0, 0];
    }
  }
  const redF = (st, T) => Math.pow(0.6885, st.red[T]) * Math.pow(1.236, st.red[1 - T]);
  function pois(mu, n) {
    const p = [Math.exp(-mu)];
    for (let i = 1; i <= n; i++) p[i] = (p[i - 1] * mu) / i;
    return p;
  }
  function pOverN(cur, mu, line) {
    const need = Math.floor(line - cur);
    if (need < 0) return 1;
    let s = 0, p = Math.exp(-mu);
    for (let i = 0; i <= need; i++) {
      s += p;
      p = (p * mu) / (i + 1);
    }
    return clamp(1 - s, 0, 1);
  }
  function res3(P, Q, h, a) {
    let p1 = 0, px = 0, p2 = 0, bt = 0, sum = 0;
    for (let i = 0; i < P.length; i++)
      for (let j = 0; j < Q.length; j++) {
        const p = P[i] * Q[j];
        sum += p;
        const H = h + i, A = a + j;
        if (H > A) p1 += p;
        else if (H === A) px += p;
        else p2 += p;
        if (H > 0 && A > 0) bt += p;
      }
    return [p1 / sum, px / sum, p2 / sum, bt / sum];
  }
  function probs(m, st) {
    const key = st.i + ':' + Math.floor(st.x / 15) + ':' + st.ph;
    if (st._pk === key) return st._pr;
    const [r, r1] = remain(st);
    const f = [redF(st, 0), redF(st, 1)];
    const mu = [m.lam[0] * r * f[0], m.lam[1] * r * f[1]];
    const mu1 = [m.lam[0] * r1 * f[0], m.lam[1] * r1 * f[1]];
    const a = res3(pois(mu[0], 12), pois(mu[1], 12), st.sc[0], st.sc[1]);
    const g1 = st.cnt[1].goals;
    const b = res3(pois(mu1[0], 10), pois(mu1[1], 10), g1[0], g1[1]);
    st._pk = key;
    st._pr = { r, r1, mu, mu1, p1: a[0], px: a[1], p2: a[2], bt: a[3], h1: b[0], hx: b[1], h2: b[2] };
    return st._pr;
  }
  function pOver(m, st, stat, side, per, line) {
    const pr = probs(m, st);
    const cur = count(st, stat, side, per);
    let mu;
    if (stat === 'goals') {
      const M = per === 1 ? pr.mu1 : pr.mu;
      mu = side === 2 ? M[0] + M[1] : M[side];
    } else {
      const fr = per === 1 ? pr.r1 : pr.r;
      const rt = (T) => m.rate[T][stat] * fr;
      mu = side === 2 ? rt(0) + rt(1) : rt(side);
    }
    return pOverN(cur, mu, line);
  }
  function evalSel(m, st, s) {
    const ph = st.ph, ft = ph === 'FT', h1 = ph === 'HT' || ph === '2H' || ft;
    switch (s.mk) {
      case '1x2':
      case 'dc': {
        if (!ft) return { st: 'open' };
        const r = st.sc[0] > st.sc[1] ? '1' : st.sc[0] === st.sc[1] ? 'X' : '2';
        return { st: s.pick.indexOf(r) >= 0 ? 'won' : 'lost' };
      }
      case 'ht': {
        if (!h1) return { st: 'open' };
        const g = st.cnt[1].goals;
        const r = g[0] > g[1] ? '1' : g[0] === g[1] ? 'X' : '2';
        return { st: s.pick === r ? 'won' : 'lost' };
      }
      case 'btts': {
        if (st.sc[0] > 0 && st.sc[1] > 0) return { st: s.pick === 'Var' ? 'won' : 'lost' };
        if (ft) return { st: s.pick === 'Yok' ? 'won' : 'lost' };
        return { st: 'open' };
      }
      case 'ou': {
        const v = count(st, s.stat, s.side, s.per);
        const done = s.per === 1 ? h1 : ft;
        const need = Math.floor(s.line) + 1;
        if (v > s.line) return { st: s.pick === 'Üst' ? 'won' : 'lost', v, need };
        if (done) return { st: s.pick === 'Alt' ? 'won' : 'lost', v, need };
        return { st: 'open', v, need };
      }
    }
    return { st: 'open' };
  }
  function selProb(m, st, s) {
    const pr = probs(m, st);
    switch (s.mk) {
      case '1x2':
        return s.pick === '1' ? pr.p1 : s.pick === 'X' ? pr.px : pr.p2;
      case 'dc':
        return s.pick === '1X' ? pr.p1 + pr.px : s.pick === '12' ? pr.p1 + pr.p2 : pr.px + pr.p2;
      case 'btts':
        return s.pick === 'Var' ? pr.bt : 1 - pr.bt;
      case 'ht':
        return s.pick === '1' ? pr.h1 : s.pick === 'X' ? pr.hx : pr.h2;
      case 'ou': {
        const po = pOver(m, st, s.stat, s.side, s.per, s.line);
        return s.pick === 'Üst' ? po : 1 - po;
      }
    }
    return 0;
  }
  const MARGIN = { '1x2': 0.065, dc: 0.05, btts: 0.055, ht: 0.07, ou: 0.055 };
  function toOdd(p, mg) {
    if (!(p > 0.015) || p > 0.94) return 0;
    let o = 1 / (p * (1 + mg));
    if (o < 1.01) return 0;
    if (o < 2) o = Math.round(o * 100) / 100;
    else if (o < 4) o = Math.round(o * 20) / 20;
    else if (o < 10) o = Math.round(o * 10) / 10;
    else if (o < 20) o = Math.round(o * 2) / 2;
    else o = Math.min(100, Math.round(o));
    return o;
  }
  // > 0: oran, 0: kapalı, -1: askıda (gol, penaltı ya da kırmızı kart sonrası)
  function oddOf(m, st, s) {
    if (st.ph === 'FT') return 0;
    if ((s.mk === 'ht' || (s.mk === 'ou' && s.per === 1)) && st.ph !== 'pre' && st.ph !== '1H') return 0;
    if (evalSel(m, st, s).st !== 'open') return 0;
    if (st.x - st.susp < 25) return -1;
    return toOdd(selProb(m, st, s), MARGIN[s.mk] || 0.06);
  }

  /* ---------- seçim anahtarları ve etiketler ---------- */
  const STAT = { goals: 'Gol', shots: 'Şut', sot: 'İsabetli şut', cor: 'Korner', cards: 'Kart', fouls: 'Faul', offs: 'Ofsayt' };
  const lower = (s) => s.toLocaleLowerCase('tr-TR');
  function selKey(s) {
    return [s.mid, s.mk, s.stat || '', s.side === undefined ? '' : s.side, s.per || 0, s.line === undefined ? '' : s.line, s.pick].join('|');
  }
  function grpKey(s) {
    return [s.mid, s.mk, s.stat || '', s.side === undefined ? '' : s.side, s.per || 0, s.line === undefined ? '' : s.line].join('|');
  }
  function parseKey(k) {
    const p = String(k).split('|');
    if (p.length !== 7) return null;
    const s = { mid: p[0], mk: p[1], per: Number(p[4]) || 0, pick: p[6] };
    if (p[2]) s.stat = p[2];
    if (p[3] !== '') s.side = Number(p[3]);
    if (p[5] !== '') s.line = Number(p[5]);
    return valid(s) ? s : null;
  }
  const PICKS = { '1x2': ['1', 'X', '2'], dc: ['1X', '12', 'X2'], btts: ['Var', 'Yok'], ht: ['1', 'X', '2'], ou: ['Alt', 'Üst'] };
  function valid(s) {
    if (!s || !PICKS[s.mk] || PICKS[s.mk].indexOf(s.pick) < 0 || typeof s.mid !== 'string') return false;
    if (s.mk === 'ou') {
      if (!STAT[s.stat] || [0, 1, 2].indexOf(s.side) < 0 || [0, 1].indexOf(s.per) < 0) return false;
      if (!Number.isFinite(s.line) || s.line < 0 || s.line > 60 || Math.abs((s.line % 1) - 0.5) > 1e-9) return false;
    }
    return true;
  }
  function selLabel(m, s) {
    switch (s.mk) {
      case '1x2':
        return ['Maç sonucu', s.pick];
      case 'dc':
        return ['Çifte şans', s.pick];
      case 'btts':
        return ['Karşılıklı gol', s.pick];
      case 'ht':
        return ['İlk yarı sonucu', s.pick];
      case 'ou': {
        const who = s.side === 2 ? (s.stat === 'goals' ? 'Toplam gol' : 'Toplam ' + lower(STAT[s.stat])) : (m ? m.t[s.side].name : (s.side === 0 ? 'Ev sahibi' : 'Deplasman')) + ' ' + lower(STAT[s.stat]);
        return [(s.per === 1 ? 'İY ' : '') + who + ' ' + s.line, s.pick];
      }
    }
    return ['', s.pick];
  }

  function ftAt(m) {
    return m.ko + m.ftW * 1000;
  }
  // ekranda gösterilecek maçlar: son 4,5 saatte başlayanlar ve önümüzdeki 3 saat
  function list(now) {
    const out = [];
    for (const id of around(now, 4.5 * 3600e3, 3 * 3600e3)) {
      const m = getMatch(id);
      if (!m) continue;
      if (stateAt(m, now).ph === 'FT' && now - ftAt(m) > 2 * 3600e3) continue;
      out.push(m);
    }
    return out;
  }

  MP.sim = {
    LIVE: false, LEAGUES, list, ftAt, isValidId: (id) => !!getMatch(id),
    EPOCH, ROUND, HT, around, roundOf, kickoff, getMatch, stateAt, poss, count, probs, oddOf, evalSel, selProb,
    selKey, grpKey, parseKey, valid, selLabel, STAT, PICKS,
    _gen: gen, _fit: fit, _prm: prm, _hash: hash, _rng: rng
  };
})(typeof window !== 'undefined' ? window : globalThis);
