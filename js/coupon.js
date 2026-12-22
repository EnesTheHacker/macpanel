/* Kupon mantığı: satır durumu, kupon durumu, sonuçlandırma. Hem ekranda hem arka plandaki izleyicide kullanılır. */
(function (g) {
  'use strict';
  const MT = (g.MT = g.MT || {}), U = MT.util, F = MT.feed, K = MT.markets, now = () => Date.now();
  const total = (L) => L.reduce((t, l) => (l.res === 'void' ? t : t * l.odd), 1);
  const mOf = (l) => F.get(l.mid) || (l.ev && F.byEvent(l.ev)) || null;
  const same = (a, b) => a.key === b.key && String(a.line) === String(b.line) && a.no === b.no && (!a.t || a.n === b.n);
  const judge = (l, m) => K.settle(l.t ? Object.assign({}, l, { key: '?' }) : l, F.state(m)); // tanınmayan pazar elle işaretlenir
  function info(l) { // bir kupon satırının şu anki durumu
    const m = mOf(l), s = m && F.score(m), old = now() / 1000 - l.ko > 3.5 * 86400, st = l.res || (m ? judge(l, m) : old ? 'manual' : 'open');
    const tx = l.fs || (m ? (s ? s[0] + '-' + s[1] + ' · ' : F.phase(m) === 'pre' ? U.dayName(U.day(m.ko)) + ' ' : '') + F.clock(m) : old ? 'Sonuç artık servis edilmiyor' : U.dayName(U.day(l.ko)) + ' ' + U.hm(l.ko)); return { m, st, tx, live: !!m && F.phase(m) === 'live' };
  }
  function state(c) { const L = c.legs.map(info), n = (k) => L.filter((x) => x.st === k).length, end = c.legs.every((l) => l.res), dead = c.legs.some((l) => l.res === 'lost'); return { L, won: n('won'), lost: n('lost'), man: n('manual'), st: dead || n('lost') ? 'lost' : end ? 'won' : 'open', sure: end || dead }; }
  // Biten maçların satırlarını işaretler. Değişiklik olduysa true; kupon ilk kez kesinleşince done(c, sonuç)
  function settle(saved, done) {
    let ch = false; saved.forEach((c) => { c.legs.forEach((l) => { if (l.res) return; const m = mOf(l); if (!m || F.phase(m) !== 'done') return; const r = judge(l, m); if (r === 'won' || r === 'lost') { const s = F.score(m); l.res = r; l.fs = s ? 'MS ' + s[0] + '-' + s[1] : 'MS'; ch = true; } });
      const z = state(c); if (z.sure && c.done !== z.st) { const first = !c.done; c.done = z.st; ch = true; if (first && now() - c.at > 60000 && done) done(c, z.st); } }); return ch;
  }
  const text = (c, st) => ({ title: st === 'won' ? 'Kuponun tuttu!' : 'Kuponun yattı', body: c.legs.length + ' maç, oran ' + U.odd(total(c.legs)) + '. ' + (st === 'won' ? 'Bütün bahisler tuttu.' : 'Tutmayan: ' + c.legs.filter((l) => l.res === 'lost').map((l) => l.home + ' - ' + l.away + (l.fs ? ' (' + l.fs + ')' : '')).join(', ') + '.') });
  MT.coupon = { total, mOf, same, judge, info, state, settle, text };
})(typeof window !== 'undefined' ? window : globalThis);
