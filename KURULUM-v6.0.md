# v6.0 — Ders Hazırlığı (öğrenciye özel ders planı) + hocadan okunur hata kartları

Bu paket v5.9 (Sahne açılış ekranı) üzerine kurulur. Kod.gs DEĞİŞTİ.

## Kurulum (sırayla)
1. Yedek: Google Sheets → Dosya → Kopya oluştur.
2. Apps Script: Kod.gs içeriğini bu paketteki ile tamamen değiştirin → Dağıt → Dağıtımları yönet → ✏️ → Yeni sürüm → Dağıt.
   (İlk istekte "Ders_Planlari" ve "Ogrenci_Kartlari" sayfaları otomatik oluşur; elle bir şey yapmayın.)
3. GitHub'a yükleyin (eskilerin üzerine; lessonprep.js YENİ dosya): index.html, app.js, admin.js, adminui.js, student.js, style.css, lessonprep.js
4. Siteyi Ctrl+F5 ile yenileyin.

DERS-PLANI-JSON-REHBERI.md yalnızca sizin içindir (GitHub'a yüklemeyin).

## Yenilikler
- Menü → "🎓 Ders Hazırlığı": öğrenci seç → o öğrenciye özel ders planları. Plana: havuzdan soru, havuz dışı soru (elle yaz veya JSON yapıştır), görsel/PDF (yalnızca siz görürsünüz), not, kelime listesi, bağlantı/YouTube.
- Sahne Modu açılışında "📚 Ders planlarım": plan sırayla açılır; öğrenci otomatik seçilir.
- Soruda "📓 Hata defterine ekle" (doğru da yanlış da) → üstteki "📤 Gönder" ile öğrencinin Hata Defterim ekranına OKUNUR kart olarak gider (çözülmez; cevap + açıklama görünür).
- Kelime listesi öğesinde "🃏" → ders kelimelerine eklenir, "Canlı Ders Notunu Kaydet" ile öğrenciye flash kart olur.
- Havuz dışı soruda "➕ Havuza kaydet" isteğe bağlı (kaydetmezseniz sadece planda kalır).
- Öğrenci Hata Defterim'de "Hocamdan gelen kartlar" bölümü + bildirim.
