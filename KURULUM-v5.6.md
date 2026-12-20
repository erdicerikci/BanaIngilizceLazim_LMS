# v5.6 — Hız güncellemesi (soru havuzu yüklemesi)

1. Önce yedek: Google Sheets → Dosya → Kopya oluştur.
2. Apps Script: `Kod.gs` içeriğini bu paketteki ile tamamen değiştirin → Dağıt → Dağıtımları yönet → ✏️ → Yeni sürüm → Dağıt.
3. GitHub: `index.html` ve `app.js` dosyalarını yükleyin (eskilerin üzerine). Ctrl+F5.

Veritabanı değişmez. v5.5 (ödev materyalleri) yüklü olmalı.

## Ne değişti
- Öğrenci hesapları artık tüm havuzu değil, yalnızca kendi ödevlerindeki soruları alır (doğru cevaplar da sızmaz).
- Sorular her yenilemede değil, sadece ilk girişte ve soru eklenip/düzenlenip/silindikten sonra çekilir.
- Öğrenci soru okumaları sunucuda 2 dk önbelleğe alınır; panelden yapılan her soru değişikliği önbelleği hemen sıfırlar.
- Not: Sheets'te soruyu elle düzenlerseniz öğrenciler değişikliği en geç 2 dakika içinde görür.
