# BlindSpot — kayıt ve e-posta kurtarma düzeltmesi

Bu güncelleme yerel DiDE kurulumunun hesap doğrulama akışını tamamlar.
Hesaplar ve PostgreSQL volume'u silinmez. JWT, e-posta şifreleme anahtarı,
parolalar, yetkiler ve normal e-posta doğrulaması korunur. Doğrulama bağlantıları
API yanıtına veya konsola yazdırılmaz; yalnızca ilgili e-posta kutusuna gönderilir.

## Düzeltilen durum

DiDE kayıt satırını mailden önce kaydediyordu. SMTP yoksa mail hatası dönüyor,
ancak kayıt kalıyordu; ikinci deneme "zaten kayıtlı" oluyordu. Parola sıfırlama
akışı ise SMTP yokken "gönderildi" cevabı verebiliyordu.

- SMTP ayarı yoksa kayıt ve parola sıfırlama artık veritabanına dokunmadan 503 döner.
- SMTP sonradan başarısız olursa önceki bekleyen hesap korunur; yeniden kayıt
  açmak yerine giriş kartındaki "Doğrulama e-postası gelmedi mi?" kullanılır.
- Yeniden gönderme, yalnızca aktif ve doğrulanmamış normal kullanıcıları işler.
  Bilinmeyen/doğrulanmış/pasif adreslerde aynı genel 202 yanıtı döner. İşlem
  yanıt sonrasında sınırlı bir arka plan kuyruğunda yürür.
- Yeni bağlantı 24 saat geçerlidir ve eskisinin yerini alır. Gönderim başarısızsa
  token güncellemesi geri alınır. Kullanıcı bağlantıyı kutusundan açmadan giriş yapamaz.
- Aynı adrese 60 saniyede bir; aynı IP'ye 10 dakikada en fazla 10 posta isteği.
  Bunlar tek uygulama süreci içindir; çoklu sunucu yayını için ortak limiter/kalıcı
  kuyruk gerekir. SMTP gönderimi sırasında sınırlı sayıda DB işlemi açık kalır.
- SMTP bağlantıları STARTTLS ister; sertifika doğrulaması kapatılmaz.
- Parola sıfırlama kodu artık Node'un kriptografik rastgele sayı üretecini kullanır.
- Doğrulama bağlantısı istek Host başlığından değil PUBLIC_BASE_URL'den üretilir.

## Windows'ta kurulum

ZIP'i normal bir klasöre tamamen ayıkla; proje klasörüne taşıma.
1_GUNCELLE_WINDOWS.cmd dalı ve dosya özetlerini kontrol eder, değişecek kodun
yedeğini proje dışında alır ve yerel live uygulamasını yeniden oluşturur.
Beklenmeyen kullanıcı değişiklikleri varsa üzerine yazmaz. GitHub'a commit/push yapmaz.

Mail göndericisi, üyelik adresinden farklı olabilir. Örneğin gönderici Gmail,
üyelik adresi Hacettepe olabilir. Gmail göndericisi için:

1. Google hesabında 2 Adımlı Doğrulama açık olmalı.
2. https://myaccount.google.com/apppasswords adresinde **DiDE BlindSpot** adlı
   bir uygulama şifresi oluştur. Ana Google şifreni kullanma.
3. Seçenek yoksa veya hesap/kurum politikası izin vermiyorsa dur. İki adımlı
   doğrulamayı, sertifika kontrollerini veya diğer güvenlik korumalarını kapatma.
4. 2_MAIL_AYARLA_WINDOWS.cmd dosyasını aç. Gönderici kullanımı için EVET yaz,
   @gmail.com adresini ve uygulama şifresini yalnızca bu yerel pencereye gir.
   Şifre yazılırken görünmez; sohbete veya terminal komut argümanına yazılmaz.
5. Yardımcı önce yerel konteynerden Gmail SMTP kimlik doğrulamasını test eder;
   bu test e-posta göndermez. Başarısızsa .env değişmez.
6. Başarılıysa mevcut .env'nin özel yedeği proje/build klasörünün dışında alınır,
   yalnızca SMTP alanları ve eksik genel ayarlar güncellenir. Gizli anahtarlar ve
   veritabanı parolası yenilenmez. Uygulama yeni ortamla yeniden açılır.
7. .env ve BlindSpot_OZEL_mail_yedek_* klasörünü GitHub'a veya sohbete yükleme.

SMTP testinin başarılı olması, teslimin kesin garantisi değildir. Gerçek
doğrulama mesajının doğru gelen kutusunda görülmesi ve bağlantının açılması ayrıca test edilir.
Bu yardımcı yalnızca kişisel Gmail/uygulama şifresi akışını kurar; Hacettepe
Exchange SMTP ayarlarını tahmin etmez. Google'ın izin vermediği hesabı zorlamaz.

## Takılan hesabı tamamla

http://localhost:3001 adresini Ctrl+F5 ile yenile. **Giriş → Doğrulama e-postası
gelmedi mi?** bölümünü aç. Daha önce DiDE'ye kaydolduğun e-postayı yaz
(gönderici adresini yazmak zorunda değilsin). Yeni bağlantıyı iste; spam klasörünü
de kontrol et. Maildeki bağlantıyı kendin aç, sonra DiDE için oluşturduğun parola
ile normal giriş yap. Bu parola Google/Hacettepe parolanla otomatik eşleşmez.
Gerekirse mail kurulumu tamamlandıktan sonra "Parolamı unuttum" kullanılabilir;
paylaşılan 60 saniyelik bekleme süresine uy.

Girişten sonra BlindSpot'a dön. Yeni bir gözlem eklemeden önce, seçtiğin nokta,
konu ve zaman için gerçekten ne gözlemlediğini doğrula. Deneme kaydı girersen
açıklamasında açıkça TEST olduğunu belirt; gerçek saha gözlemi gibi raporlama.
Kaydın sayfa yenilemede ve yalnızca uygulama konteyneri yeniden açıldığında
korunduğunu test et. Hiçbir aşamada volume silme.

## Yayın ve teslim henüz tamamlanmış sayılmaz

localhost yalnızca bu bilgisayarda çalışır. İnternete yayın için HTTPS adresi,
kalıcı PostGIS, güvenli ortam değişkenleri ve uygun SMTP ayrıca ayarlanır.
PUBLIC_BASE_URL canlı HTTPS kök adresine değiştirilmelidir; test adresi kalmamalı.
Gerçek kullanıcı oturumu, gerçek SMTP teslimi ve gerçek PostgreSQL token işlemi
son kullanıcı ortamında ayrıca doğrulanmalıdır. Birim testler bunların yerine geçmez.

Bu güncelleme tam güvenlik denetimi değildir: mevcut DiDE'nin diğer hesap
uçları, çoklu süreç limitleri, oturum iptali ve kalıcı mail kuyruğu bu paketin kapsamı değildir.
Final için JMeter ölçümleri, kanıt ekranları, kaynak doğrulaması, rapor/README,
öğrencinin kendi AI değerlendirmesi, canlı yayın ve PR teslim adımları ayrıca kontrol edilir.

Resmî referanslar:
- https://support.google.com/accounts/answer/185833?hl=tr
- https://nodemailer.com/smtp#verifying-the-configuration
- https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html
