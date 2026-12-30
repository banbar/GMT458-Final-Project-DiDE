# Elif — DiDE BlindSpot ilk çalıştırma

Bu paket **ilk geliştirilen sürümdür**, tüm final tesliminin tamamlandığı anlamına gelmez.
Önce demo, sonra kalıcı veritabanı ve canlı DiDE kurulumu yapılmalıdır.

## 1. Windows'ta en kolay deneme

Node.js kuruluysa ZIP'i çıkarttıktan sonra **START_DEMO_WINDOWS.cmd** dosyasına çift tıklayabilirsin.
Bu dosya npm bağımlılıklarını indirir ve demo sunucusunu başlatır. Terminal penceresi açık kalmalıdır.
Aşağıdaki adımlar aynı işlemin VS Code üzerinden alternatifidir.

1. ZIP'i ayrı bir klasöre çıkart. Orijinal GitHub klasörünü henüz silme/değiştirme.
2. Çıkarttığın klasörde `package.json` bulunan klasörü VS Code ile aç.
3. Terminal → New Terminal aç.
4. Node kuruluysa şu komutları sırayla çalıştır:

```powershell
npm.cmd ci
npm.cmd run demo:blindspot
```

Tarayıcıda **http://localhost:3000/blindspot.html** aç.
Terminal açık kalsın. Durdurmak için Ctrl+C.
Node bulunamazsa Node.js'in LTS sürümü kurulmalı; kurulumdan sonra VS Code yeniden açılmalı.
Port doluysa PowerShell'de `$env:PORT=3002` yazıp demo komutunu tekrar çalıştır.
Yeni adres http://localhost:3002/blindspot.html olur.

Demo için PostgreSQL, .env, e-posta hesabı, GitHub oturumu ya da Docker gerekmez.
Leaflet pakete dahildir. İnternet yalnızca OpenStreetMap altlık haritası için gereklidir.
DEMO etiketi zorunludur: Örnek kayıtlar saha verisi değildir; kayıtlar sunucu kapanınca silinir.

## 2. İlk denemede ne yapacağım?

- Konu: Çöp / atık; Güncellik: Son 30 gün.
- Gri hücreler hiç gözlem kaydı olmayan yerlerdir. Bu, kimsenin fiziksel olarak gitmediğini kanıtlamaz.
- Bir gri hücreye tıkla. Sağda sonuç, geçmiş tarih ve açıklama seç.
- Yalnızca seçili noktayı değerlendirdiğini onayla ve kaydet.
- Hücre rengi, kapsam göstergesi ve geçmiş listesi güncellenir.
- Mor hücrede hem sorun görüldü hem görülmedi kayıtları vardır; biri diğerini silmez.
- Sarı hücrede eski gözlem vardır. 30 günden 90 güne geçince eski örnek güncel sayılır.
- Aydınlatmaya geç: Diğer konunun gözlemleri bu konuda kapsam oluşturmaz.
- GeoJSON düğmesi güncel hücre özetini dışarı aktarır; kimlik veya gözlem açıklamalarını içermez.

## 3. Docker ile aynı demo

Docker Desktop açıkken proje klasöründe:

```powershell
docker build -f Dockerfile.blindspot -t dide-blindspot .
docker run --rm -p 127.0.0.1:3000:3000 dide-blindspot
```

Bu Docker imajının varsayılanı **DEMO**dur. Kalıcı canlı uygulama olduğunu iddia etmeyin.
`docker compose -f compose.blindspot.yml up --build demo` alternatifi .env gerektirir;
compose dosyasındaki live profiline ait zorunlu PGPASSWORD da parse edilir.

## 4. Canlı DiDE + PostgreSQL/PostGIS (ikinci aşama)

- `.env.example` dosyasını `.env` adıyla kopyala.
- PGPASSWORD, JWT_SECRET ve EMAIL_ENCRYPTION_KEY için kendine ait güçlü değerler koy.
- E-posta anahtarı 32–128 karakter, harf ve sayı içermeli. Gerçek anahtarı paylaşma veya kaybetme.
- Kalıcı kullanıcı kaydı/doğrulama için SMTP yapılandır. E-posta doğrulamasını atlatmak bu paketin parçası değildir.
- Docker Desktop açıkken:

```powershell
docker compose -f compose.blindspot.yml --profile live up --build live
```

Ana DiDE: http://localhost:3001 — giriş yaptıktan sonra başlıktaki BlindSpot düğmesine bas.
BlindSpot: http://localhost:3001/blindspot.html

İlk boş veritabanında DiDE şeması ve BlindSpot migration otomatik yüklenir.
Var olan veritabanında `blindspot/001_schema.sql` dosyasını pgAdmin Query Tool ile **bir kez** çalıştır.
Migration tekrar çalıştırılabilir; kullanıcı, olay veya mevcut grid tablolarını silmez.
Eski volume'da init dosyaları yeniden çalışmaz. Volume silmek çözüm değildir: verileri kaybettirir.

Canlı sistemde veri okumak/yazmak için DiDE girişi gerekir. Yanlış/eksik migration bir hata verir;
sistem sessizce demo verisine geçmez. Beytepe gridine gerçek kayıt eklemek için saha gözlemi yapılmalıdır.

## 5. GitHub'a aktarım — birlikte yapılacak

Önce kendi fork'unu GitHub Desktop'ta aç. Yeni dal adı `2220674019-blindspot` olsun
(öğrenci numaran farklıysa düzelt). `.git` klasörünü taşımadan paketin kaynak dosyalarını bu dala kopyala.
`.env`, `node_modules`, ZIP dosyaları veya gerçek kişisel veri yükleme.
Değişen dosyaları kontrol edip commit/push yap. Daha sonra PR açılır.

## 6. Final için henüz tamamlanmamış işler

- Senin Windows bilgisayarında demo ve canlı DiDE oturumunun doğrulanması.
- Gerçek saha verisi ve `/images/ss` ekran görüntüleri.
- En az iki Scopus kaydının okul erişimiyle doğrulanması ve raporun tamamlanması.
- JMeter ölçümü, gerçek sonuç dosyaları ve ekran görüntüleri.
- AWS/Render üzerinde canlı PostGIS uygulaması, HTTPS ve gerçek CI/CD deploy adımı.
- Öğrencinin kendi yazacağı, yardımın kapsamını doğru anlatan AI kullanım sayfası ve promptlar.
- Öğrenci numarasıyla başlayan daldan PR.

GitHub Pages bu Node + PostgreSQL uygulamasını tek başına çalıştırmaz. ZIP'i Pages'a yüklemek yeterli değildir.
