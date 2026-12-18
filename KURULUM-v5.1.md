# Bana İngilizce Lazım LMS — v5.1 güncellemesi

## Kurulum (5 dakika)

1. **Önce yedek:** Google Sheets veritabanınızı açın → Dosya → Kopya oluştur.
2. **Apps Script:** `Kod.gs` içeriğini bu paketteki `Kod.gs` ile tamamen değiştirin.
   Dağıt → Dağıtımları yönet → ✏️ → Sürüm: **Yeni sürüm** → Dağıt. (URL değişmez.)
3. **GitHub:** Değişen 6 dosyayı yükleyin (eskilerin üzerine yazın):
   `index.html`, `style.css`, `app.js`, `admin.js`, `adminui.js`, `runner.js`
4. Siteyi **Ctrl+F5** ile yenileyin.
5. Soru Havuzu → **🧹 Şık Harflerini Temizle**. Önce kaç sorunun etkileneceğini ve örnekleri gösterir;
   onaylarsanız uygular.

Not: Güncellemeyi, o sırada sınav çözen öğrenci yokken yapın.

## Neler değişti

- **Şık harfleri:** "A) drink" → "drink". Harfler ekranda otomatik eklenir. Yeni JSON yüklemelerinde
  önekler kendiliğinden silinir. Elle düzelttiğiniz sorulara dokunulmaz. Ses, soru numaraları ve
  verilmiş ödevler değişmez.
- **Dinleme hakkı:** Sınav atarken seçilir (1 / 2 / 3 / Sınırsız). Hak, soru başına değil
  **ses kaydı başına** sayılır. Aynı MP3'ü kullanan sorular (ör. bir lecture'ın 4 sorusu)
  tek hakkı paylaşır. Öğrenci Oynat'a bastığında hak düşer. Durdurabilir ama geri saramaz.
  Sınırlı modda "Drive oynatıcısını kullan / Drive'da aç" düğmeleri öğrenciye gösterilmez.
- **Soru ekleme ekranı:** Aradaki çizgi sürüklenebilir (çift tık: varsayılan). JSON paneli
  gizlenebilir ve tam ekran açılabilir (Esc ile çıkılır). Dar pencerede paneller alt alta dizilir.
  Tercihleriniz tarayıcıda hatırlanır.

Eski ödevler (dinleme hakkı seçilmeden atanmış olanlar) eskisi gibi 2 hak ile çalışır.
