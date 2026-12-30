# GMT458 teslim kontrolü — Elif Ertuğrul / 2220674019

Bu dosya "her şey tamamlandı" iddiası değildir; kanıtlanan durumları ayırır.

## Hazır olanlar

- Kendi fork'u ve `2220674019-blindspot` dalı; README raporu.
- BlindSpot kodu, ayrı demo, yerel Docker/PostGIS canlı mod kurulumu.
- Yerelde kayıt/e-posta doğrulama/giriş ve TEST kaydı; sayfa yenilemesinde geri okuma.
- Docker içindeki 43 testin tamamı başarılı.
- Gerçek JMeter: 1 ve 10 istemci, 660 istekte 0 hata; CSV ve gerçek grafikler raporda.
- Ücretsiz Render HTTPS **demo** yayını; 64 hücre, DEMO uyarısı ve başarılı okuma API'leri.
- İki referansın DOI/EID eşleşmesi, Scopus kaynaklı açık ORCID metadatasından kontrol edildi.
- Öğrencinin son talebiyle kısa AI desteği/çalışma notları README'ye eklendi.

Hocanın güncel talimatına ilişkin öğrencinin verdiği bilgiye göre ayrı kişisel AI raporu eklenmedi.
Bu notlar öğrencinin bağımsız yazdığı bir kişisel değerlendirme olarak sunulmaz.

## Teslimden önce yapılacak işlemler

1. Bu belge/kanıt güncellemesini normal commit/push ile GitHub'a gönder.
2. Render'da bu yeni commit için otomatik deploy oluşup oluşmadığını kontrol et. İlk deploy'u
   otomatik CI/CD kanıtı diye sunma. GitHub Actions'ın son sonucunu da kontrol et; bekliyorsa
   geçti diye yazma. Kontrolleri kapatarak veya tekrar tekrar çalıştırarak yeşil sonuç üretmeye çalışma.
3. Upstream'e PR aç: base `banbar/GMT458-Final-Project-DiDE`, base branch `main`;
   head `elifertugrul777/GMT458-Final-Project-DiDE`, compare branch `2220674019-blindspot`.
   Açıklama için [PR metnini](PR_DESCRIPTION.md) kullan. Açılmadan PR var/merge oldu diye yazma.
4. GMT458 teslim/peer-review ekranının istediği alanlara repo/rapor ve demo bağlantılarını gir;
   PR alanı varsa oluşturduğun gerçek PR adresini ekle. Form görülmeden ek dosya zorunluluğu
   veya tüm teslimin tamamlandığı varsayılmaz.

Repo/dal raporu:
https://github.com/elifertugrul777/GMT458-Final-Project-DiDE/tree/2220674019-blindspot

Demo:
https://elif-blindspot-demo.onrender.com/blindspot.html

PR karşılaştırma ekranı (tek başına oluşturulmuş PR değildir):
https://github.com/banbar/GMT458-Final-Project-DiDE/compare/main...elifertugrul777:2220674019-blindspot?expand=1

`.env`, uygulama şifresi, özel yedek veya gerçek kişisel veri yükleme.
Gösterim yayını geçicidir; kalıcı/hesaplı tam bulut DiDE kurulumu olarak tanımlama.
