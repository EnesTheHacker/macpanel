# MaçPanel

Canlı maç takip paneli: aynı anda bir ila altı maçı sahada izle, istatistikleri gör, skor listesindeki oranlara dokunarak sanal kupon hazırla.

**Site:** https://enesthehacker.github.io/macpanel/

## Neler var

- **Gerçek maçlar:** Bugünün maçları ESPN'in herkese açık skor servisinden gelir: skor, dakika, şut, isabetli şut, korner, faul, kart, ofsayt, topla oynama, pas, goller, kartlar ve oyuncu değişiklikleri. Canlı maçlar yaklaşık 20 saniyede bir yenilenir.
- **Saha görünümü:** Premier League, LaLiga, Serie A gibi liglerde top, olayın sahada gerçekten olduğu yerde gösterilir. Süper Lig'de ESPN konum vermediği için saha yaklaşık çizilir; skor ve sayılar gerçektir.
- **Oranlar:** 1-X-2 ve ana alt/üst oranları, varsa, DraftKings'in ESPN'de yayınlanan oranlarıdır. ≈ işaretli oranlar (korner, kart, KG, ilk yarı...) bu oranlardan ve maçın gidişinden modelle hesaplanır; bir bahis sitesinin oranı değildir.
- **Hedef takibi:** "Başakşehir isabetli şut 5.5 Üst" gibi hedefler ilerleme çubuğuyla takip edilir.
- **Sanal kupon:** Seçimleri topla, istersen kendi bahis sitendeki oranı yaz, kaydet. Kuponlar sanaldır: para yatırılmaz, yalnızca tarayıcında saklanır.

## Ligler

Süper Lig, Premier League, LaLiga, Serie A, Bundesliga, Ligue 1, Şampiyonlar Ligi, Avrupa Ligi, Konferans Ligi, Eredivisie, Liga Portugal, Championship, 2. Bundesliga, Belçika Pro Lig, İskoçya Premiership.

## Kullanım

- **Tarayıcıda:** Yukarıdaki site bağlantısını aç.
- **Yayında (OBS):** Kaynak ekle > Tarayıcı > URL olarak site bağlantısını yaz. Genişlik 1920, yükseklik 1080 iyi sonuç verir.
- **Kendi bilgisayarında:** Depoyu indir (Code > Download ZIP), çıkar ve `index.html` dosyasına çift tıkla. Kurulum gerekmez.
- **Simülasyon:** Adresin sonuna `#sim` eklersen gerçek veri yerine simülasyon açılır.

## Notlar

- Veri TV yayınından 15-60 saniye geride olabilir; dakika ESPN güncelledikçe ilerler.
- ESPN'e ulaşılamazsa site simülasyona geçer ve üstte bunu söyleyen bir uyarı çıkar; "Yeniden dene" tekrar bağlanır.
- ESPN ve DraftKings ile bir bağlantısı yoktur. ESPN'in bu servisi resmî olarak belgelenmemiştir; ileride değişirse veri gelmeyebilir.
