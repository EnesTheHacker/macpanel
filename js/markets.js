/* Bahis pazarları: adlar, seçenekler, sonuçlandırma.
   Her skor pazarı tek bir kuralla tanımlı: (ilk yarı skoru, maç skoru) -> tuttu mu?
   Aynı kural hem kuponu sonuçlandırır hem de olasılık hesabında kullanılır; ikisi ayrışamaz. */
(function (g) {
  'use strict';
  const MT = (g.MT = g.MT || {});

  const w = (d) => (d > 0 ? 1 : d === 0 ? 2 : 3); // 1 ev, 2 beraberlik, 3 deplasman
  const dc = (d, no) => (no === 1 ? d >= 0 : no === 2 ? d !== 0 : d <= 0);
  const ou = (t, L, no) => (no === 1 ? t < L : t > L);
  const yes = (v, no) => (no === 1 ? !!v : !v);
  const odd = (t, no) => (t % 2 === 1) === (no === 1);
  const more = (x, y) => (x > y ? 1 : x === y ? 2 : 3);
  const pair = (t) => { const m = /(\d+)\s*[:-]\s*(\d+)/.exec(t || ''); return m ? [+m[1], +m[2]] : null; };

  const X12 = ['1', '0', '2'], DC = ['1 ve 0', '1 ve 2', '0 ve 2'], AU = ['Alt', 'Üst'], VY = ['Var', 'Yok'], EH = ['Evet', 'Hayır'], TC = ['Tek', 'Çift'];
  const HALF = ['1.', 'Eşit', '2.'];
  const lX12 = ['1', 'X', '2'], lDC = ['1X', '12', 'X2'], lHALF = ['1. yarı', 'Eşit', '2. yarı'];

  /* key: [kodlar, ad, kısa ad, kaynak seçenek adları, ekrandaki adlar, grup, kural(no, çizgi, h1, a1, h, a, ad)]
     Kural yoksa (oyuncu, penaltı…) sonuç elle işaretlenir. */
  const T = {
    MS: [['1_1', '4_4'], 'Maç sonucu', 'MS', X12, lX12, 'ana', (n, L, i, j, h, a) => w(h - a) === n],
    CS: [['2_92', '4_129'], 'Çifte şans', 'ÇŞ', DC, lDC, 'ana', (n, L, i, j, h, a) => dc(h - a, n)],
    AU: [['2_101', '4_14'], 'Alt / Üst', '', AU, AU, 'gol', (n, L, i, j, h, a) => ou(h + a, L, n)],
    KG: [['2_89', '4_131'], 'Karşılıklı gol', 'KG', VY, VY, 'gol', (n, L, i, j, h, a) => yes(h && a, n)],
    HND: [['2_100', '4_12'], 'Handikaplı maç sonucu', 'HMS', X12, lX12, 'ana', (n, L, i, j, h, a) => w(h + L - a) === n],
    TG: [['2_4'], 'Toplam gol', 'TG', ['0-1 gol', '2-3 gol', '4-5 gol', '6+ gol'], ['0-1', '2-3', '4-5', '6+'], 'gol', (n, L, i, j, h, a) => (h + a < 2 ? 1 : h + a < 4 ? 2 : h + a < 6 ? 3 : 4) === n],
    TC: [['2_91', '4_136'], 'Tek / Çift', '', TC, TC, 'gol', (n, L, i, j, h, a) => odd(h + a, n)],
    IYS: [['2_88', '4_47'], 'İlk yarı sonucu', 'İY', X12, lX12, 'yari', (n, L, i, j) => w(i - j) === n],
    IYC: [['2_77', '4_625'], 'İlk yarı çifte şans', 'İY ÇŞ', DC, lDC, 'yari', (n, L, i, j) => dc(i - j, n)],
    IYAU: [['2_60', '4_63'], 'İlk yarı Alt / Üst', 'İY', AU, AU, 'yari', (n, L, i, j) => ou(i + j, L, n)],
    IYKG: [['2_720', '4_735'], 'İlk yarı karşılıklı gol', 'İY KG', VY, VY, 'yari', (n, L, i, j) => yes(i && j, n)],
    IYTC: [['2_719'], 'İlk yarı Tek / Çift', 'İY', TC, TC, 'yari', (n, L, i, j) => odd(i + j, n)],
    Y2S: [['2_36', '4_321'], 'İkinci yarı sonucu', '2Y', X12, lX12, 'yari', (n, L, i, j, h, a) => w(h - i - (a - j)) === n],
    Y2KG: [['2_821', '4_790'], 'İkinci yarı karşılıklı gol', '2Y KG', VY, VY, 'yari', (n, L, i, j, h, a) => yes(h - i && a - j, n)],
    IYMS: [['2_90'], 'İlk yarı / Maç sonucu', 'İY/MS', ['1/1', '1/0', '1/2', '0/1', '0/0', '0/2', '2/1', '2/0', '2/2'], ['1/1', '1/X', '1/2', 'X/1', 'X/X', 'X/2', '2/1', '2/X', '2/2'], 'yari', (n, L, i, j, h, a) => (w(i - j) - 1) * 3 + w(h - a) === n],
    EIY: [['2_722', '4_737'], '1 ilk yarı Alt / Üst', '1 İY', AU, AU, 'takim', (n, L, i) => ou(i, L, n)],
    DIY: [['2_723', '4_738'], '2 ilk yarı Alt / Üst', '2 İY', AU, AU, 'takim', (n, L, i, j) => ou(j, L, n)],
    EAU: [['2_603', '4_203'], '1 Alt / Üst', '1', AU, AU, 'takim', (n, L, i, j, h) => ou(h, L, n)],
    DAU: [['2_604', '4_207'], '2 Alt / Üst', '2', AU, AU, 'takim', (n, L, i, j, h, a) => ou(a, L, n)],
    CGY: [['2_6', '4_199'], 'Daha çok gol olan yarı', 'Çok gol', HALF, lHALF, 'gol', (n, L, i, j, h, a) => more(i + j, h + a - i - j) === n],
    ECG: [['2_84'], '1 en çok hangi yarıda atar', '1 çok gol', HALF, lHALF, 'takim', (n, L, i, j, h) => more(i, h - i) === n],
    DCG: [['2_85'], '2 en çok hangi yarıda atar', '2 çok gol', HALF, lHALF, 'takim', (n, L, i, j, h, a) => more(j, a - j) === n],
    YA: [['2_729'], 'Her iki yarı 1.5 Alt', 'İki yarı 1.5 Alt', EH, EH, 'gol', (n, L, i, j, h, a) => yes(i + j < 2 && h + a - i - j < 2, n)],
    YU: [['2_730'], 'Her iki yarı 1.5 Üst', 'İki yarı 1.5 Üst', EH, EH, 'gol', (n, L, i, j, h, a) => yes(i + j > 1 && h + a - i - j > 1, n)],
    KGY: [['2_866'], 'Yarılarda karşılıklı gol (1Y / 2Y)', 'KG 1Y/2Y', ['Hayır / Hayır', 'Evet / Hayır', 'Evet / Evet', 'Hayır / Evet'], ['Yok/Yok', 'Var/Yok', 'Var/Var', 'Yok/Var'], 'gol',
      (n, L, i, j, h, a) => { const p = !!(i && j), q = !!(h - i && a - j); return (p ? (q ? 3 : 2) : q ? 4 : 1) === n; }],
    EHG: [['2_861'], '1 her iki yarıda gol atar', '1 iki yarı gol', EH, EH, 'takim', (n, L, i, j, h) => yes(i && h - i, n)],
    DHG: [['2_862'], '2 her iki yarıda gol atar', '2 iki yarı gol', EH, EH, 'takim', (n, L, i, j, h, a) => yes(j && a - j, n)],
    E2Y: [['2_69'], '1 her iki yarıyı kazanır', '1 iki yarı', EH, EH, 'takim', (n, L, i, j, h, a) => yes(i > j && h - i > a - j, n)],
    D2Y: [['2_72'], '2 her iki yarıyı kazanır', '2 iki yarı', EH, EH, 'takim', (n, L, i, j, h, a) => yes(i < j && h - i < a - j, n)],
    EYK: [['2_727'], '1 en az bir yarı kazanır', '1 yarı kazanır', EH, EH, 'takim', (n, L, i, j, h, a) => yes(i > j || h - i > a - j, n)],
    DYK: [['2_728'], '2 en az bir yarı kazanır', '2 yarı kazanır', EH, EH, 'takim', (n, L, i, j, h, a) => yes(i < j || h - i < a - j, n)],
    MSAU: [['2_7'], 'Maç sonucu ve Alt / Üst', 'MS +', ['1 ve Alt', '0 ve Alt', '2 ve Alt', '1 ve Üst', '0 ve Üst', '2 ve Üst'], ['1 + Alt', 'X + Alt', '2 + Alt', '1 + Üst', 'X + Üst', '2 + Üst'], 'kombo', (n, L, i, j, h, a) => w(h - a) + (h + a > L ? 3 : 0) === n],
    MSKG: [['2_698', '4_708'], 'Maç sonucu ve karşılıklı gol', 'MS +', ['1 ve Var', '1 ve Yok', '0 ve Var', '0 ve Yok', '2 ve Var', '2 ve Yok'], ['1 + KG Var', '1 + KG Yok', 'X + KG Var', 'X + KG Yok', '2 + KG Var', '2 + KG Yok'], 'kombo', (n, L, i, j, h, a) => w(h - a) * 2 - (h && a ? 1 : 0) === n],
    AUKG: [['2_700', '4_710'], 'Alt / Üst ve karşılıklı gol', '', ['Alt ve Var', 'Üst ve Var', 'Alt ve Yok', 'Üst ve Yok'], ['Alt + KG Var', 'Üst + KG Var', 'Alt + KG Yok', 'Üst + KG Yok'], 'kombo', (n, L, i, j, h, a) => (h && a ? 0 : 2) + (h + a > L ? 2 : 1) === n],
    IYSKG: [['2_699', '4_709'], 'İlk yarı sonucu ve ilk yarı KG', 'İY +', ['1 ve Var', '1 ve Yok', '0 ve Var', '0 ve Yok', '2 ve Var', '2 ve Yok'], ['1 + KG Var', '1 + KG Yok', 'X + KG Var', 'X + KG Yok', '2 + KG Var', '2 + KG Yok'], 'kombo', (n, L, i, j) => w(i - j) * 2 - (i && j ? 1 : 0) === n],
    IYSAU: [['2_724', '4_739'], 'İlk yarı sonucu ve ilk yarı Alt / Üst', 'İY +', ['1 ve Alt', '0 ve Alt', '2 ve Alt', '1 ve Üst', '0 ve Üst', '2 ve Üst'], ['1 + Alt', 'X + Alt', '2 + Alt', '1 + Üst', 'X + Üst', '2 + Üst'], 'kombo', (n, L, i, j) => w(i - j) + (i + j > L ? 3 : 0) === n],
    FARK: [['2_11'], 'Kaç farkla kazanır', 'Fark', ['Ev 3+', 'Ev 2', 'Ev 1', 'Dep 1', 'Dep 2', 'Dep 3+', '0'], ['1, 3+ fark', '1, 2 fark', '1, 1 fark', '2, 1 fark', '2, 2 fark', '2, 3+ fark', 'Berabere'], 'skor',
      (n, L, i, j, h, a) => { const d = h - a; return (d === 0 ? 7 : d > 0 ? 4 - Math.min(d, 3) : 3 + Math.min(-d, 3)) === n; }],
    SKOR: [['2_86'], 'Maç skoru', 'Skor', null, null, 'skor', (n, L, i, j, h, a, t) => { const p = pair(t); return p ? p[0] === h && p[1] === a : h > 6 || a > 6 || !SK[h + ':' + a]; }],
    IYSK: [['2_717'], 'İlk yarı skoru', 'İY skor', null, null, 'skor', (n, L, i, j, h, a, t) => { const p = pair(t); return p ? p[0] === i && p[1] === j : !IS[i + ':' + j]; }],
    IMSK: [['2_718'], 'İlk yarı / maç skoru', 'İY/MS skor', null, null, 'skor',
      (n, L, i, j, h, a, t) => { const q = String(t).split(' '); if (q.length !== 2) return false; const f = (x, u, v) => { const p = pair(x); return p ? p[0] === u && p[1] === v : u + v >= 4; }; return f(q[0], i, j) && (q[1] === '4+' ? h + a >= 4 : f(q[1], h, a)); }],
    KAL: [['4_23'], 'Kalan süreyi kim kazanır', 'Kalan', X12, lX12, 'ana', (n, L, i, j, h, a) => w(h - L[0] - (a - L[1])) === n],
    KAL1: [['4_707'], 'İlk yarının kalanını kim kazanır', 'İY kalan', X12, lX12, 'yari', (n, L, i, j) => w(i - L[0] - (j - L[1])) === n],
    // Gol sırası, korner ve kart: kendi sayaçları var
    ILK: [['2_87'], 'İlk golü kim atar', 'İlk gol', ['1', 'Gol Olmaz', '2'], ['1', 'Gol olmaz', '2'], 'gol', null, 'ng'],
    SIR: [['4_34'], 'Sıradaki golü kim atar', 'Sıradaki gol', ['1', 'Olmaz', '2'], ['1', 'Olmaz', '2'], 'gol', null, 'ng'],
    KRN: [['2_48', '4_211'], 'Toplam korner Alt / Üst', 'Korner', AU, AU, 'korner', null, 'co', (h, a) => h + a],
    KRI: [['2_49', '4_218'], 'İlk yarı korner Alt / Üst', 'İY korner', AU, AU, 'korner', null, 'hco', (h, a) => h + a],
    KRE: [['2_822', '4_731'], '1 korner Alt / Üst', '1 korner', AU, AU, 'korner', null, 'co', (h) => h],
    KRD: [['2_823', '4_732'], '2 korner Alt / Üst', '2 korner', AU, AU, 'korner', null, 'co', (h, a) => a],
    KRT: [['2_658', '4_792'], 'Toplam kart Alt / Üst', 'Kart', AU, AU, 'korner', null, 'yc'],
  };
  const SK = {}, IS = {};
  ('1:0 2:0 2:1 3:0 3:1 3:2 4:0 4:1 4:2 5:0 5:1 6:0 0:0 1:1 2:2 3:3 0:1 0:2 1:2 0:3 1:3 2:3 0:4 1:4 2:4 0:5 1:5 0:6').split(' ').forEach((x) => { SK[x] = 1; });
  ('0:0 1:1 2:2 1:0 2:0 2:1 0:1 0:2 1:2').split(' ').forEach((x) => { IS[x] = 1; });

  const byCode = {};
  Object.keys(T).forEach((k) => T[k][0].forEach((c) => { byCode[c] = k; }));

  const GROUPS = [['ana', 'Maç sonucu'], ['gol', 'Goller'], ['yari', 'Yarılar'], ['takim', 'Takım golleri'], ['kombo', 'Kombine'], ['skor', 'Skor'], ['korner', 'Korner ve kart'], ['oyuncu', 'Oyuncular'], ['diger', 'Diğer']];

  const num = (x) => (x == null || x === '' ? null : +x);
  const team = (t, m) => t.replace(/^1 /, (m ? m.home : 'Ev sahibi') + ' ').replace(/^2 /, (m ? m.away : 'Deplasman') + ' ');
  const hnd = (L) => (L < 0 ? '0:' + -L : L + ':0');
  const ln = (L) => String(L);

  /* Kaynaktan gelen ham pazarı iç biçime çevirir. Seçenek adları beklenenle uyuşmazsa pazar
     tanınmamış sayılır: ekranda kaynağın yazdığı adla görünür, otomatik sonuçlandırılmaz. */
  function parse(raw, names) {
    const code = raw.t + '_' + raw.st; let key = byCode[code]; const d = key && T[key];
    const outs = (raw.o || []).map((o) => ({ no: o.no, n: String(o.n), odd: +o.odd || 0, w: +o.wodd || +o.odd || 0 }));
    if (d && d[3] && outs.some((o) => d[3][o.no - 1] !== o.n)) key = null;
    let line = null;
    if (key) {
      if (key === 'KAL' || key === 'KAL1') { line = pair(raw.sov); if (!line) key = null; }
      else if (/^(AU|HND|IYAU|EAU|DAU|EIY|DIY|MSAU|AUKG|IYSAU|SIR|KRN|KRI|KRE|KRD|KRT)$/.test(key)) { line = num(raw.sov); if (line == null || isNaN(line)) key = null; }
    }
    const meta = names && names[code];
    const m = { id: raw.i, code, key: key || code, known: !!key, line, sov: raw.sov == null ? null : String(raw.sov), open: raw.s === 1, mbs: raw.mbc || null, outs };
    if (!key) { m.name = fill(meta ? meta[0] : 'Diğer bahis', m.sov); m.group = /Oyuncu|Kaleci/.test(m.name) ? 'oyuncu' : /Korner|Kart/i.test(m.name) ? 'korner' : 'diger'; } else m.group = d[5];
    return m;
  }
  const fill = (n, sov) => { if (sov == null) return n.replace(/\s*\(?\s*\{\w\}\s*\.?\s*(Gol)?\s*\)?/g, ''); const p = String(sov).split('|'); return n.replace(/\{(\w)\}/g, (_, k) => (k === 'h' ? '(' + hnd(+sov) + ')' : p[+k] != null ? p[+k] : '')); };

  // Pazar başlığı: "2.5 Alt / Üst", "Handikaplı maç sonucu (0:1)"
  function title(m, match) {
    if (!m.known) return m.name;
    const k = m.key, n = team(T[k][1], match);
    if (k === 'HND') return n + ' (' + hnd(m.line) + ')';
    if (k === 'KAL' || k === 'KAL1') return n + ' (' + m.line.join('-') + ' sonrası)';
    if (k === 'SIR') return m.line + '. golü kim atar';
    if (m.line != null) return /Alt \/ Üst/.test(n) ? n.replace('Alt / Üst', ln(m.line) + ' Alt / Üst') : n;
    return n;
  }
  // Seçeneğin kısa adı: "Üst", "1X"
  function outName(m, o) { const d = m.known && T[m.key]; const t = d && d[4] ? d[4][o.no - 1] : o.n; return String(t).replace(/^diğer$/i, 'Diğer').replace(':', '-'); }
  // Kuponda ve tavsiyede görünen tam kısa ad: "2.5 Üst", "MS 1", "İY 1.5 Alt"
  function pick(key, no, line, n) {
    const d = T[key]; if (!d) return n || '';
    const o = d[4] ? d[4][no - 1] : String(n || '').replace(':', '-').replace(/^diğer$/i, 'Diğer'), s = d[2];
    if (key === 'AU') return ln(line) + ' ' + o;
    if (key === 'HND') return 'HMS (' + hnd(line) + ') ' + o;
    if (key === 'MSAU' || key === 'IYSAU') { const q = o.split(' + '); return (key === 'MSAU' ? 'MS ' : 'İY ') + q[0] + ' + ' + ln(line) + ' ' + q[1]; }
    if (key === 'AUKG') return ln(line) + ' ' + o;
    if (key === 'MSKG' || key === 'IYSKG') return s.replace(' +', ' ') + o;
    if (key === 'KAL' || key === 'KAL1') return (key === 'KAL' ? 'Kalan süre ' : 'İY kalan süre ') + o + ' (' + line.join('-') + ' sonrası)';
    if (key === 'SIR') return line + (no === 2 ? '. gol olmaz' : '. golü ' + (no === 1 ? 'ev' : 'dep') + ' atar');
    if (key === 'EAU' || key === 'DAU') return (key === 'EAU' ? 'Ev ' : 'Dep ') + ln(line) + ' ' + o;
    if (key === 'EIY' || key === 'DIY') return (key === 'EIY' ? 'Ev İY ' : 'Dep İY ') + ln(line) + ' ' + o;
    if (line != null) return (s ? s.replace(/^1 /, 'Ev ').replace(/^2 /, 'Dep ') + ' ' : '') + ln(line) + ' ' + o;
    return (s ? s.replace(/^1 /, 'Ev ').replace(/^2 /, 'Dep ') + ' ' : '') + o;
  }
  // Düz cümle: "Toplam en az 3 gol"
  function say(key, no, line, m, n) {
    const H = m.home, A = m.away, up = Math.floor(line) + 1, dn = Math.ceil(line) - 1;
    const res = (x) => (x === 1 ? H + ' kazanır' : x === 2 ? 'Berabere biter' : A + ' kazanır');
    switch (key) {
      case 'MS': return res(no);
      case 'CS': return no === 1 ? H + ' yenilmez' : no === 2 ? 'Berabere bitmez' : A + ' yenilmez';
      case 'AU': return no === 2 ? 'Maçta en az ' + up + ' gol olur' : 'Maçta en çok ' + dn + ' gol olur';
      case 'KG': return no === 1 ? 'İki takım da gol atar' : 'En az bir takım gol atamaz';
      case 'HND': {
        const L = Math.abs(line), fav = line < 0 ? H : A, dog = line < 0 ? A : H;
        if (no === 2) return fav + ' tam ' + L + ' farkla kazanır';
        if ((line < 0) === (no === 1)) return fav + ' en az ' + (L + 1) + ' farkla kazanır';
        return L === 1 ? dog + ' yenilmez' : fav + ' ' + L + ' ya da daha fazla farkla kazanamaz';
      }
      case 'IYS': return 'İlk yarı: ' + res(no).replace('Berabere biter', 'berabere biter');
      case 'IYC': return 'İlk yarı: ' + (no === 1 ? H + ' yenilmez' : no === 2 ? 'berabere bitmez' : A + ' yenilmez');
      case 'IYAU': return no === 2 ? 'İlk yarıda en az ' + up + ' gol olur' : dn ? 'İlk yarıda en çok ' + dn + ' gol olur' : 'İlk yarıda gol olmaz';
      case 'IYKG': return no === 1 ? 'İlk yarıda iki takım da gol atar' : 'İlk yarıda en az bir takım gol atamaz';
      case 'Y2S': return 'İkinci yarı: ' + res(no).replace('Berabere biter', 'berabere biter');
      case 'EAU': case 'DAU': { const t = key === 'EAU' ? H : A; return no === 2 ? t + ' en az ' + up + ' gol atar' : dn ? t + ' en çok ' + dn + ' gol atar' : t + ' gol atamaz'; }
      case 'EIY': case 'DIY': { const t = key === 'EIY' ? H : A; return no === 2 ? t + ' ilk yarıda en az ' + up + ' gol atar' : dn ? t + ' ilk yarıda en çok ' + dn + ' gol atar' : t + ' ilk yarıda gol atamaz'; }
      case 'TG': return 'Toplam ' + ['0 ya da 1', '2 ya da 3', '4 ya da 5', '6 veya daha fazla'][no - 1] + ' gol olur';
      case 'SIR': return no === 2 ? line + '. gol olmaz' : line + '. golü ' + (no === 1 ? H : A) + ' atar';
      case 'ILK': return no === 2 ? 'Maçta gol olmaz' : 'İlk golü ' + (no === 1 ? H : A) + ' atar';
      case 'KAL': case 'KAL1': { const w0 = (key === 'KAL' ? 'Skor ' : 'İlk yarıda skor ') + line.join('-') + ' iken, kalan sürede '; return w0 + (no === 2 ? 'iki takım eşit sayıda gol atar' : (no === 1 ? H : A) + ' daha çok gol atar'); }
      case 'TC': return 'Toplam gol sayısı ' + (no === 1 ? 'tek' : 'çift') + ' olur';
      default: return '';
    }
  }

  /* Bir seçimin durumu.
     s = {phase:'pre'|'live'|'done'|'stop', half: 1 (ilk yarı) | 2 (sonrası), h, a, h1, a1, co:[h,a], hco:[h,a], yc:[h,a], rc:[h,a], goals:['h','a',…]}
     Dönen: 'won' | 'lost' | 'open' | 'manual' (elle) | 'void' */
  function settle(leg, s) {
    const d = T[leg.key];
    if (!s || s.phase === 'pre') return 'open';
    if (s.phase === 'stop') return 'manual';
    if (!d) return s.phase === 'done' ? 'manual' : 'open';
    const done = s.phase === 'done';
    if (d[6]) return score(leg, s, d[6], done);
    if (d[7] === 'ng') return nextGoal(leg, s, done);
    return count(leg, s, d, done);
  }
  function score(leg, s, f, done) {
    if (s.h == null || s.a == null) return done ? 'manual' : 'open';
    const ht = s.half === 1 && !done ? null : s.h1 != null && s.a1 != null ? [s.h1, s.a1] : undefined; // null: devre bitmedi, undefined: bilinmiyor
    const N = done ? 0 : 7; let hit = false, miss = false;
    const chk = (i, j, h, a) => { if (f(leg.no, leg.line, i, j, h, a, leg.n)) hit = true; else miss = true; };
    for (let x = 0; x <= N && !(hit && miss); x++) for (let y = 0; y <= N && !(hit && miss); y++) {
      const h = s.h + x, a = s.a + y;
      if (ht) chk(ht[0], ht[1], h, a);
      else if (ht === undefined) { for (let i = 0; i <= s.h; i++) for (let j = 0; j <= s.a; j++) chk(i, j, h, a); } // devre skoru şimdiki skoru aşamaz
      else { for (let i = s.h; i <= h; i++) for (let j = s.a; j <= a; j++) chk(i, j, h, a); }
    }
    if (hit && miss) return done ? 'manual' : 'open';
    return hit ? 'won' : 'lost';
  }
  function nextGoal(leg, s, done) {
    if (s.h == null) return done ? 'manual' : 'open';
    const n = leg.key === 'ILK' ? 1 : leg.line, tot = s.h + s.a;
    if (tot < n) return done ? (leg.no === 2 ? 'won' : 'lost') : 'open';
    if (leg.no === 2) return 'lost';
    let who = s.goals && s.goals.length === tot ? s.goals[n - 1] : s.a === 0 ? 'h' : s.h === 0 ? 'a' : null;
    if (!who) return 'manual';
    return (who === 'h') === (leg.no === 1) ? 'won' : 'lost';
  }
  function count(leg, s, d, done) {
    const f = d[7], v = s[f];
    if (leg.key === 'KRT') {
      if (!s.yc || !s.rc) return done ? 'manual' : 'open';
      const y = s.yc[0] + s.yc[1], r = s.rc[0] + s.rc[1], lo = y + r, hi = y + 2 * r; // ikinci sarıdan kırmızı iki türlü sayılabiliyor
      if (lo > leg.line) return leg.no === 2 ? 'won' : 'lost';
      if (!done) return 'open';
      if (hi < leg.line) return leg.no === 1 ? 'won' : 'lost';
      return 'manual';
    }
    if (!v || v[0] == null || v[1] == null) return done ? 'manual' : 'open';
    const n = d[8](v[0], v[1]), end = done || (f === 'hco' && s.half === 2);
    if (n > leg.line) return leg.no === 2 ? 'won' : 'lost';
    return end ? (leg.no === 1 ? 'won' : 'lost') : 'open';
  }

  MT.markets = { T, GROUPS, byCode, parse, title, outName, pick, say, settle, hnd, score: (key) => (T[key] ? T[key][6] : null) };
})(typeof window !== 'undefined' ? window : globalThis);
