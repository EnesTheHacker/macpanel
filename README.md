# MaçPanel

Günün iddaa bülteni, bütün oranlar, canlı skorlar, maç tavsiyeleri ve kupon takibi. Site olarak tarayıcıda, uygulama olarak Android'de çalışır.

- **Site:** https://enesthehacker.github.io/macpanel/
- **Android uygulaması:** https://enesthehacker.github.io/macpanel/macpanel.apk

## Neler var

- **Bülten:** Günün bütün maçları. Maç sonucu, çifte şans, 1.5 / 2.5 / 3.5 alt/üst ve karşılıklı gol listede görünür; "+" düğmesi maçın bütün oranlarını açar.
- **Canlı:** Oynanan maçlar için saha görüntüsü, istatistikler, canlı oranlar ve canlı tavsiyeler. Bilgisayarda saha görüntüsü kendiliğinden açılır; telefonu yavaşlattığı için telefonda ve uygulamada "Saha görüntüsünü aç" düğmesiyle açılır. "Yayın görünümü" OBS için tam ekran düzendir, bilgisayarda çıkar.
- **Tavsiyeler:** Maç öncesi tavsiyeler, hazır kuponlar ve oynanan maçlardan öne çıkan bahisler. Her birinin ihtimali, adil oranı ve nedeni yazar; sonuçları kaydedilir.
- **Kuponum:** Oranlara dokunarak kupon hazırla, takip et; maçlar bitince kendiliğinden sonuçlanır. Kuponlar sanaldır, para yatırılmaz, yalnızca o cihazda saklanır.
- **Bildirimler:** Canlı tavsiyeler; favori ve kupon maçlarında gol, kırmızı kart, devre arası ve maç sonu; kupon sonucu.

## Android uygulaması

Uygulama kapalıyken ve ekran kilitliyken de canlı maçları izler, uygun bir bahis çıkınca bildirim gönderir.

1. `macpanel.apk` dosyasını telefona indir ve aç. Telefon sorarsa bu kaynaktan yüklemeye izin ver.
2. Uygulamada "Bildirimleri aç"a dokun, bildirim iznini ver ve pil kısıtlamasını kaldır.
3. Xiaomi, Huawei, Oppo, Vivo ve Samsung gibi telefonlarda ayarlardan uygulama için "otomatik başlatma"yı aç ve onu uykuya alınan uygulamalardan çıkar; yoksa telefon arka plandaki izlemeyi durdurabilir.

İzleme açıkken bildirim çubuğunda sessiz bir "canlı maç izleniyor" bildirimi durur; Android bunu zorunlu tutar. Üzerindeki "Durdur" izlemeyi kapatır. Android 8 ve üstünde çalışır.

**Güncelleme:** Uygulama açılınca yeni sürümü haber verir. "İndir ve kur"a dokun ya da yukarıdaki adresten `macpanel.apk` dosyasını yeniden indir; eskisini silmeden üstüne kur, favoriler ve kuponlar kalır. Tek istisna: 22 Aralık 2026'da kısa süre yayında kalan 1.2 başka bir anahtarla imzalıydı. Telefonda o sürüm varsa Android "uygulama yüklenmedi" der; önce onu sil, sonra yenisini kur.

## Yayında kullanmak (OBS)

Kaynak ekle > Tarayıcı > URL: `https://enesthehacker.github.io/macpanel/#yayin`. Genişlik 1920, yükseklik 1080 iyi sonuç verir. Koyu tema için `https://enesthehacker.github.io/macpanel/?tema=koyu#yayin`. Kuponu OBS'te göstermek için kaynağa sağ tıkla, "Etkileşim"i seç ve kuponu orada hazırla; OBS'in kaydı tarayıcınınkinden ayrıdır.

## Tavsiyeler nasıl hesaplanıyor

- **Maç öncesi:** Oranlardan iki takımın gol beklentisi çıkarılır, dünya oranları ve takımların son maçlarıyla karşılaştırılır. İhtimali yüksek olup oranı en az kesilmiş bahis öne çıkar.
- **Canlı:** Maçtan önceki beklenti dakikaya, skora ve kırmızı karta göre yeniden hesaplanır, canlı oranlarla birleştirilir. Hesap, 14-21 Aralık 2026'da bitmiş ve ayarlarda hiç kullanılmamış 561 maçta denendi: %70-80 ihtimal verilen sonuçların %75'i gerçekleşti.
- **Garanti değildir.** Tavsiye bir hesaptır. Canlı oranlarda oynanan her 100 TL'nin ortalama 20 TL'den fazlası oranların içinde kalır; uzun vadede kazandıran bir yöntem değildir. 18+

## Veri

Maçlar, skorlar ve oranlar İddaa'nın herkese açık veri servisinden gelir. Saha görüntüsü, istatistik ve form: [Powered by SportScore](https://sportscore.com/). İddaa'nın oran açmadığı maçlarda ≈ işaretli oranlar dünya bürolarının oranlarından hesaplanır. Veri TV yayınından geride olabilir; oynamadan önce oranı kendi sitenden kontrol et. İddaa ve SportScore ile bir bağlantısı yoktur; servisler değişirse veri gelmeyebilir.

## Geliştirme

Site derleme gerektirmez: `index.html`, `css/`, `js/`. Uygulamanın kaynağı `android/` klasöründedir ve sitenin dosyalarını içinde taşır:

```
ANDROID_JAR=<android.jar> KEY=<imza.jks> KEY_PASS=<parola> android/build.sh macpanel.apk
```

Yeni sürüm: `android/AndroidManifest.xml` içindeki `versionCode` ve `versionName` artırılır, aynı anahtarla derlenir, `surum.json` aynı numaraya getirilir. `index.html` içindeki `?v=` sayısı da artırılır; yoksa tarayıcı bir süre eski dosyaları kullanabilir. Uygulama açıldığında yeni sürümü haber verir. İmza anahtarı depoda tutulmaz; anahtar kaybolursa kurulu uygulama güncellenemez.
