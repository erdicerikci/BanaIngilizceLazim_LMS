# Bana İngilizce Lazım LMS — v7.4 Kurulum

## Yenilikler
- **E-posta bildirimleri.** Öğrenci ve yönetici e-posta adresini **📲 Bildirimler** penceresinden kendisi girer. E-postalar sizin Gmail hesabınızdan "Bana İngilizce Lazım" adıyla gider.
- **Telefon bildirimleri.** LMS telefona uygulama gibi eklenebilir (ana ekran ikonu, tam ekran). Bildirimler kilit ekranına düşer. iPhone'da iOS 16.4 ve sonrası gerekir ve ana ekrana eklemek şarttır. Android'de doğrudan çalışır. Bilgisayarda da açılabilir.
- **Ne zaman gider?**
  - **Öğrenciye:** yeni sınav veya ödev, yeni belge, sonuç veya geri bildirim, hocanın cevabı, ders notu, Hata Defteri kartı.
  - **Size:** öğrenci teslimi, "Hocaya Soru", yeni öğrenci kaydı.
  - Herkes kendi panelinden e-postayı ya da bu cihazdaki bildirimleri kapatabilir.
- **Kurulum rehberi.**
  - Bilgisayardan girene QR kod gösterilir; telefonuyla okutup LMS'i telefonda açar.
  - Telefondan girene kendi telefonuna göre iPhone ya da Android adımları gösterilir.
  - Panelin üstündeki hatırlatma kartı kapatılırsa 14 gün görünmez.

## Kurulum

### 1. GitHub (yeni dosyalar ve klasörler var)
**Yeni dosyalar:**
- `notify.js`, `sw.js`, `manifest.webmanifest`, `firebase-config.js`
- `vendor/` klasörü: `qrcode.js`, `firebase-app-compat.js`, `firebase-messaging-compat.js`
- `icons/` klasörü: `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `badge-96.png`, `icon-full.svg`

**Değişen dosyalar:** `index.html` (?v=7.4), `app.js`, `style.css`

GitHub'da **Add file → Upload files** ekranına `vendor` ve `icons` klasörlerini olduğu gibi sürükleyebilirsiniz; klasör yapısı korunur. `sw.js` ve `manifest.webmanifest` ana dizinde, `index.html`'in yanında durmalı. Depodaki `CNAME` dosyasına dokunmayın.

### 2. Apps Script
1. Paketteki `Kod.gs`'i yapıştırıp kaydedin.
2. **Gizli anahtarı ekleyin.** Sol menüde ⚙️ **Proje Ayarları (Project Settings)** → en altta **Komut dosyası özellikleri (Script properties)** → **Komut dosyası özelliği ekle**.
   - Özellik: `FCM_SERVICE_ACCOUNT`
   - Değer: Firebase'den indirdiğiniz hizmet hesabı `.json` dosyasını Not Defteri ile açın. İçindeki metnin **tamamını** (ilk `{` işaretinden son `}` işaretine kadar) buraya yapıştırın.
   - **Komut dosyası özelliklerini kaydet**'e basın.
3. **İzinleri onaylayın.** Editörde üstteki fonksiyon listesinden `bildirimIzinleriniOnayla`'yı seçip ▶ **Çalıştır**'a basın. Google e-posta gönderme izni isteyecek; hesabınızı seçip izin verin. "Google bu uygulamayı doğrulamadı" uyarısı çıkarsa **Gelişmiş → (proje adı)'na git (güvenli değil)** deyin. Bu sizin kendi betiğiniz.
4. **Dağıtın.** **Dağıt → Dağıtımları yönet → Düzenle → Yeni sürüm → Dağıt.** Web uygulaması adresi değişmez.
5. `.json` dosyası artık Apps Script'te duruyor. Bilgisayarınızdaki kopyasını güvenli bir yerde saklayın ya da silin; kimseyle paylaşmayın.

### 3. Deneme
1. LMS'e girip **📲 Bildirimler**'e tıklayın, e-postanızı yazıp **Kaydet**'e basın.
2. Telefonunuzda LMS'i açın, ana ekrana ekleyin ve **🔔 Bu cihazda bildirimleri aç**'a basın.
3. **Deneme bildirimi gönder**'e basın. E-postanıza ve telefonunuza deneme mesajı gelmeli.

Sistem ilk istekte `PushTokens` sayfasını ve `Users` sayfasındaki yeni sütunları (eposta, eposta_bildirim, push_bildirim) kendisi ekler.
