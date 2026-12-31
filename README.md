# GMT 458 - Web GIS Final Projesi: DiDE (Digital Detectives of Environment)

Bu proje, **DiDE (Digital Detectives of Environment)** katılımcı CBS uygulamasının yeni bir özellikle geliştirilmesi, Docker ile paketlenmesi, Render üzerinde HTTPS ile canlıya alınması ve JMeter ile yük testinin yapılmasını içerir.

- **Canlı Uygulama (HTTPS):** https://gmt458-final-project-dide-9h66.onrender.com

---

## 1. Kurulum ve Mevcut Yapı

Uygulama önce yerel bilgisayarda (`http://localhost:3000`) çalıştırıldı. Yönetici (Supervisor) panelinden temel olay türleri (*bank, çöp kutusu, geri dönüşüm kutusu, sigara izmariti, sigara içme alanı, mama kabı*) eklendi.

![Yerel Harita](images/ss/01.jpg)
*Şekil 1: Uygulamanın yerel sunucudaki harita görünümü.*

![Yönetici Paneli](images/ss/figure1.png)
*Şekil 2: Yönetici panelinin ilk (boş) hali.*

![Olay Türleri](images/ss/figure2.png)
*Şekil 3: Tanımlanan olay türleri listesi.*

---

## 2. Yapılan Katkı: Topluluk Doğrulama ve Geri Bildirim Sistemi

### Neden Eklendi?
Katılımcı CBS (VGI) uygulamalarında kullanıcıların girdiği verilerin doğruluğunu ve güncelliğini korumak zordur. Hatalı girilen veya sonradan çözülen sorunlar haritada kaldığında uygulamanın güvenilirliği azalır. Literatürde gönüllü coğrafi verilerin kalitesini artırmak için topluluk tabanlı doğrulama yöntemlerinin etkili olduğu belirtilmektedir (Goodchild & Li, 2012; Senaratne vd., 2017). Bu nedenle DiDE'ye **Doğrulama (Verification)** modülü eklendi.

### Neler Yapıldı?
- **Durum Oylaması:** Kullanıcılar haritadaki bir noktaya tıklayıp **Correct (Doğru)**, **Incorrect (Hatalı)** veya **Improved (İyileştirildi)** oyu verebilir. `Improved` seçildiğinde kanıt fotoğrafı yükleme alanı açılır.
- **Yorum ve Güven Skoru (`trust_score`):** Kullanıcılar isteğe bağlı yorum bırakabilir. Oylara göre otomatik güven skoru hesaplanır ve haritadaki işaretçiler renk değiştirir (**Yeşil:** yüksek güven, **Sarı:** orta/kararsız, **Kırmızı:** düşük güven).
- **Otomatik Moderasyon:** Bir nokta toplam **5 adet `Incorrect`** oyu aldığında sistem tarafından otomatik olarak pasifleştirilir ve haritadan kaldırılır.
- **API Uç Noktaları:**
  - `GET /api/event/:id/feedback`: Olayın oy sayılarını, yorumlarını ve `trust_score` değerini döndürür.
  - `POST /api/event/:id/feedback`: Giriş yapmış kullanıcının oyunu ve yorumunu kaydeder.

![Feedback API](images/ss/02-feedback.png)
*Şekil 4: `GET /api/event/1/feedback` API yanıtı.*

![Renkli İşaretçiler](images/ss/figure9.png)
*Şekil 5: Oylara göre haritada renk değiştiren işaretçiler.*

![Doğrulama Arayüzü](images/ss/figure10.png)
*Şekil 6: Doğrulama penceresi, yorumlar ve `%50` güven skoru.*

![Fotoğraf Yükleme](images/ss/figure13.png)
*Şekil 7: `Improved` seçildiğinde açılan fotoğraf yükleme alanı.*

![Sentetik Oy Testi](images/ss/figure14.png)
*Şekil 8: 5 `Incorrect` oy kuralını test etmek için pgAdmin üzerinden 4 sentetik oy eklenmesi.*

![Otomatik Kaldırma](images/ss/figure16.jpg)
*Şekil 9: 4 `Incorrect` oyu sonrası görünüm (sol) ve 5. oy ile noktanın haritadan kaldırılması (sağ).*

---

## 3. Docker Paketleme

Uygulamanın her ortamda aynı şekilde çalışması için `Dockerfile` ve `.dockerignore` eklendi. Ayrıca `docker compose up -d` komutuyla OSRM rotalama konteynerleri (`prepare`, `foot`, `bike`, `car`) çalıştırıldı.

![Docker Çalıştırma](images/ss/figure4.png)
*Şekil 10: Docker sürüm kontrolü ve konteynerlerin başlatılması.*

---

## 4. Buluta Dağıtım (Render), Veritabanı Aktarımı ve HTTPS

- Uygulama **Render** üzerinde canlıya alındı ve ücretsiz **PostgreSQL 18 (Frankfurt)** veritabanı (`dide-db`) oluşturuldu.
- Yerel PostGIS veritabanı `pg_dump` ile yedeklenip `psql` ile Render veritabanına aktarıldı.
- Render'ın otomatik SSL sertifikası sayesinde site **HTTPS** üzerinden güvenli şekilde çalışmaktadır.

![Canlı Site](images/ss/figure19.png)
*Şekil 11: HTTPS bağlantısı ve aktarılan noktalarla canlı DiDE haritası.*

---

## 5. Performans Testi (Apache JMeter)

Canlı uygulamanın yük altındaki performansını ölçmek için **Apache JMeter 5.6.3** kullanıldı.

- **Hedef:** `https://gmt458-final-project-dide-9h66.onrender.com/` (`GET`)
- **Ayarlar:** 20 sanal kullanıcı, 5 saniye ramp-up, 2 döngü (Toplam 40 istek)

| Metrik | Sonuç |
| :--- | :--- |
| Toplam İstek (`# Samples`) | 40 |
| Hata Oranı (`Error %`) | 0.00% |
| Ortalama Yanıt (`Average`) | 274 ms |
| En Düşük / En Yüksek (`Min` / `Max`) | 86 ms / 2201 ms |
| İşlem Hacmi (`Throughput`) | 5.7/sec |

Uygulama 40 isteğin tamamını **%0.00 hata** ve ortalama **274 ms** yanıt süresiyle karşıladı. En yüksek sürenin (`2201 ms`) görülmesi, ücretsiz Render sunucusunun ilk istekteki uyanma gecikmesinden kaynaklanmaktadır.

![JMeter Sonuçları](images/ss/figure23.png)
*Şekil 12: Apache JMeter Summary Report sonuç tablosu.*

---

## 6. CI/CD (GitHub Actions)
## 6. CI/CD (GitHub Actions)

Projede sürekli entegrasyon ve dağıtım (CI/CD) süreçlerini otomatikleştirmek için `.github/workflows/ci.yml` dosyası eklendi. Her `push` ve `pull request` işleminde GitHub Actions otomatik olarak Node.js bağımlılıklarını kurmakta ve Docker imajının sorunsuz derlendiğini (`docker build`) doğrulamaktadır.

![GitHub Actions CI/CD](images/ss/github_actions.png)
*Şekil 13: GitHub Actions CI/CD iş akışının başarıyla tamamlanması.*

## 7. Yapay Zeka (AI) Kullanım Raporu

### Nasıl Kullanıldı ve Neler Öğrenildi?
Yapay zeka (Gemini); mevcut DiDE kod yapısını anlamak, doğrulama modülünü planlamak, Docker/Render dağıtımını yapmak ve JMeter testini kurmak için kullanıldı. Bu süreçte bir Web GIS uygulamasının yerelden buluta nasıl taşındığı, PostGIS yedeğinin nasıl aktarıldığı ve yük testlerinin nasıl yorumlandığı öğrenildi.

### Karşılaşılan Hatalar ve Çözümleri
1. **Veritabanı Şifre Hatası (`auth_failed`):** Render ayarlarına `PGPASSWORD` girilirken `1` ve `l` karakterleri karıştı. Şifre Render panelinden doğrudan kopyalanarak düzeltildi.
2. **Eksik Tablo Hatası (`relation "public.event" does not exist`):** İlk deploy sonrası bulut veritabanı boştu. Yerel veritabanı `pg_dump` / `psql` ile aktarılarak çözüldü.
3. **`pg_dump` Tanınmama Hatası:** PostgreSQL Windows PATH'e ekli değildi. Komut doğrudan `C:\Program Files\PostgreSQL\*\bin\pg_dump.exe` yoluyla çalıştırıldı.

### Örnek Promptlar
- *"DiDE projesine kullanıcıların noktaları Doğru, Hatalı, İyileştirildi olarak oylayabileceği ve güven skoru hesaplayan bir sistem nasıl eklerim?"*
- *"Yerel PostgreSQL veritabanımı Render'daki veritabanına nasıl aktarırım?"*
- *"Apache JMeter ile canlıya aldığım siteye 20 kullanıcıyla nasıl yük testi yaparım?"*

---

## 8. Kaynakça (Scopus)

- Goodchild, M. F., & Li, L. (2012). Assuring the quality of volunteered geographic information. *Spatial Statistics*, 1, 110–120. https://doi.org/10.1016/j.spasta.2012.03.002
- Senaratne, H., Mobasheri, A., Ali, A. L., Capineri, C., & Haklay, M. (2017). A review of volunteered geographic information quality assessment methods. *International Journal of Geographical Information Science*, 31(1), 139–167. https://doi.org/10.1080/13658816.2016.1189556