/* Ligler ve takımlar. Puanlar (son sütun) yalnızca simülasyonun güç dengesi içindir. */
(function (G) {
  'use strict';
  const MP = G.MP || (G.MP = {});
  // per: bir turda oynanan maç sayısı, phase: turun dakika kayması (ligler sırayla başlar)
  MP.LEAGUES = [
    { id: 'tr', name: 'Süper Lig', flag: 'tr', per: 3, phase: 0, teams: [
      ['Galatasaray', 'GAL', '#a90432', '#fdb912', 85],
      ['Fenerbahçe', 'FEN', '#13295a', '#ffe600', 84],
      ['Beşiktaş', 'BJK', '#16181a', '#ffffff', 80],
      ['Trabzonspor', 'TRA', '#7a1e36', '#68b8e8', 77],
      ['Başakşehir', 'BAS', '#f26b21', '#1b2d5b', 73],
      ['Samsunspor', 'SAM', '#e1121b', '#ffffff', 72],
      ['Göztepe', 'GOZ', '#ffd000', '#d7141a', 70],
      ['Konyaspor', 'KON', '#0c8a3e', '#ffffff', 68],
      ['Kocaelispor', 'KOC', '#0a7a3b', '#111111', 67],
      ['Erzurumspor', 'ERZ', '#1060b0', '#ffffff', 66]
    ] },
    { id: 'en', name: 'Premier League', flag: 'en', per: 3, phase: 25, teams: [
      ['Manchester City', 'MCI', '#6cabdd', '#1c2c5b', 88],
      ['Arsenal', 'ARS', '#ef0107', '#ffffff', 88],
      ['Liverpool', 'LIV', '#c8102e', '#00b2a9', 87],
      ['Chelsea', 'CHE', '#034694', '#ffffff', 83],
      ['Newcastle', 'NEW', '#241f20', '#ffffff', 81],
      ['Brentford', 'BRE', '#e30613', '#ffffff', 75],
      ['Bournemouth', 'BOU', '#da291c', '#111111', 74],
      ['Fulham', 'FUL', '#ffffff', '#111111', 73],
      ['Leeds United', 'LEE', '#ffffff', '#1d428a', 72],
      ['Coventry City', 'COV', '#6bb8e6', '#ffffff', 70]
    ] },
    { id: 'es', name: 'LaLiga', flag: 'es', per: 2, phase: 50, teams: [
      ['Real Madrid', 'RMA', '#ffffff', '#febe10', 88],
      ['Barcelona', 'BAR', '#a50044', '#004d98', 88],
      ['Atlético Madrid', 'ATM', '#cb3524', '#ffffff', 84],
      ['Villarreal', 'VIL', '#ffe667', '#005187', 80],
      ['Real Betis', 'BET', '#0bb363', '#ffffff', 77],
      ['Real Sociedad', 'RSO', '#0067b1', '#ffffff', 77],
      ['Sevilla', 'SEV', '#ffffff', '#d71920', 76],
      ['Racing Santander', 'RAC', '#00804a', '#ffffff', 67]
    ] },
    { id: 'de', name: 'Bundesliga', flag: 'de', per: 2, phase: 75, teams: [
      ['Bayern München', 'FCB', '#dc052d', '#ffffff', 89],
      ['Bayer Leverkusen', 'B04', '#e32221', '#111111', 84],
      ['Borussia Dortmund', 'BVB', '#fde100', '#111111', 84],
      ['Eintracht Frankfurt', 'SGE', '#111111', '#e1000f', 79],
      ['Mainz 05', 'M05', '#c3141e', '#ffffff', 74],
      ['1. FC Köln', 'KOE', '#ffffff', '#ed1c24', 72],
      ['FC Augsburg', 'FCA', '#ba3733', '#46714d', 71],
      ['SC Paderborn', 'SCP', '#005ca9', '#111111', 67]
    ] },
    { id: 'd2', name: '2. Bundesliga', flag: 'de', per: 2, phase: 100, teams: [
      ['VfL Wolfsburg', 'WOB', '#65b32e', '#ffffff', 74],
      ['Schalke 04', 'S04', '#004d9d', '#ffffff', 72],
      ['Hertha BSC', 'BSC', '#005ca9', '#ffffff', 71],
      ['FC St. Pauli', 'STP', '#6b4a3a', '#ffffff', 70],
      ['Hannover 96', 'H96', '#c8102e', '#111111', 70],
      ['Karlsruher SC', 'KSC', '#00529f', '#ffffff', 68],
      ['Dynamo Dresden', 'SGD', '#fdb913', '#111111', 67],
      ['Arminia Bielefeld', 'DSC', '#004e95', '#111111', 66]
    ] },
    { id: 'it', name: 'Serie A', flag: 'it', per: 2, phase: 125, teams: [
      ['Inter', 'INT', '#0068a8', '#111111', 87],
      ['Napoli', 'NAP', '#12a0d7', '#ffffff', 85],
      ['Milan', 'MIL', '#fb090b', '#111111', 84],
      ['Juventus', 'JUV', '#ffffff', '#111111', 84],
      ['Atalanta', 'ATA', '#1e71b8', '#111111', 82],
      ['Roma', 'ROM', '#8e1f2f', '#f0bc42', 81],
      ['Sassuolo', 'SAS', '#00a752', '#111111', 72],
      ['Parma', 'PAR', '#ffdd00', '#0032a0', 70]
    ] }
  ];

  // Düzenli çalışan iş: arka plandaki sekmede tarayıcılar zamanlayıcıları dakikada bire kadar
  // yavaşlatabildiği için tik, mümkünse küçük bir Worker'dan gelir; olmazsa setInterval kullanılır.
  MP.every = function (fn, ms) {
    let w = null, id = 0;
    const run = () => {
      try {
        fn();
      } catch (e) {
        if (typeof console !== 'undefined') console.error(e);
      }
    };
    const fallback = () => {
      if (w) w.terminate();
      w = null;
      if (!id) id = setInterval(run, ms);
    };
    try {
      if (typeof Worker === 'function' && typeof Blob === 'function' && typeof URL !== 'undefined' && URL.createObjectURL) {
        const url = URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},' + Math.max(50, ms | 0) + ')'], { type: 'text/javascript' }));
        w = new Worker(url);
        let got = false;
        w.onmessage = () => {
          got = true;
          run();
        };
        w.onerror = (e) => {
          if (e && e.preventDefault) e.preventDefault();
          fallback();
        };
        // işçi hiç çalışmazsa (ör. güvenlik kuralı engellediyse) normal zamanlayıcıya geç
        setTimeout(() => {
          if (!got && w) fallback();
        }, Math.max(3000, ms * 3));
      }
    } catch (e) {
      w = null;
    }
    if (!w) fallback();
    return () => {
      if (w) w.terminate();
      w = null;
      clearInterval(id);
      id = -1;
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
