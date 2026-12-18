# Bana İngilizce Lazım LMS — v5.1 güncellemesi

## Kurulum (5 dakika)

1. **Önce yedek:** Google Sheets veritabanınızı açın → Dosya → Kopya oluştur.
2. **Apps Script:** `Kod.gs` içeriğini bu paketteki `Kod.gs` (v5.2) ile tamamen değiştirin.
   Dağıt → Dağıtımları yönet → ✏️ → Sürüm: **Yeni sürüm** → Dağıt. (URL değişmez.)
3. **GitHub:** Şu 9 dosyayı yükleyin (eskilerin üzerine yazın):
   `index.html`, `style.css`, `app.js`, `admin.js`, `adminui.js`, `runner.js`, `report.js`
   ve **yeni dosyalar** `blueprints.js`, `precheck.js`
4. Siteyi **Ctrl+F5** ile yenileyin.
5. Soru Havuzu → **🧹 Şık Harflerini Temizle**. Önce kaç sorunun etkileneceğini ve örnekleri gösterir;
   onaylarsanız uygular.
6. Soru Havuzu → **🌐 Yönergeleri İngilizceye Çevir** (iTEP/TOEFL Speaking yönergelerindeki Türkçe cümleler).

Not: Güncellemeyi, o sırada sınav çözen öğrenci yokken yapın.

## Neler değişti

- **Şık harfleri:** "A) drink" → "drink". Harfler ekranda otomatik eklenir. Yeni JSON yüklemelerinde
  önekler kendiliğinden silinir. Elle düzelttiğiniz sorulara dokunulmaz. Ses, soru numaraları ve
  verilmiş ödevler değişmez.
- **Dinleme hakkı:** Sınav atarken seçilir (1 / 2 / 3 / Sınırsız). Hak, soru başına değil
  **ses kaydı başına** sayılır. Aynı MP3'ü kullanan sorular (ör. bir lecture'ın 4 sorusu)
  tek hakkı paylaşır. Öğrenci Oynat'a bastığında hak düşer. Durdurabilir ama geri saramaz.
  Oynatıcı soru alanının üstünde sabit durur: ortak sorular arasında geçerken ses kesilmez.
  Gruptan çıkınca ses duraklar, dönünce kaldığı yerden sürer (yeni hak sayılmaz).
  Sayfa yenilenirse de kaldığı saniyeden devam eder. Kilit, kayıt sonuna kadar çalınca devreye girer.
  Sınırlı modda "Drive oynatıcısını kullan / Drive'da aç" düğmeleri öğrenciye gösterilmez.
  Dinleme hakkı, sesli yönergesi olan Speaking maddelerine de (ör. TOEFL Listen and Repeat) uygulanır;
  öğrencinin kendi ses kaydını dinlemesi sayılmaz.
- **Soru ekleme ekranı:** Aradaki çizgi sürüklenebilir (çift tık: varsayılan). JSON paneli
  gizlenebilir ve tam ekran açılabilir (Esc ile çıkılır). Dar pencerede paneller alt alta dizilir.
  Tercihleriniz tarayıcıda hatırlanır.

- **Sınav oluşturucu:** Sınav/beceri/seviye/medya filtresi ve arama. "Filtredekilerin hepsini ekle",
  "Rastgele N ekle", sağda sıralı liste (↑ ↓ ✕, "Beceriye göre sırala"). Aynı kaydı veya okuma
  parçasını paylaşan sorular birlikte eklenir/taşınır/çıkarılır (kutucukla kapatılabilir).
  Öğrenci görünümü ve kağıt (PDF) görünümü önizlemesi. Kağıtta ortak parça bir kez basılır.
  Not: Artık soru seçmeden sınav atanamaz (eskiden boş seçim tüm havuzu alıyordu).

- **Otomatik oluşturucu:** Sınav + format (Kısa / Uzun seviye tespit, Tam deneme) + öğrenci seçin,
  "⚡ Otomatik Oluştur"a basın. Şablona göre havuzdan rastgele seçer; öğrencinin daha önce gördüğü
  sorular hariç tutulur, az kullanılanlar önceliklidir, seviyeler A1→C1 yayılır. Başlık, süre,
  dinleme hakkı ve sınav türü otomatik dolar. Eksik bölümler tabloda gösterilir.
  Tüm sınavlar için şablon var: iTEP, TOEFL, IELTS, PTE, Linguaskill, YDS, YÖKDİL, YDT, Genel İngilizce.
- **📊 Havuz durumu:** Her bölümde kaç soru/grup olduğunu ve bu havuzla kaç form çıkacağını gösterir.
- Şablon sayıları `blueprints.js` içinde; soru adlandırma kuralları `SORU-ETIKET-REHBERI.md` içinde.

- **Sınav öncesi kontrol:** Öğrenci sınava başlamadan önce sınav bilgileri ve kuralları, kulaklık testi,
  mikrofon testi (canlı ses göstergesi + 4 sn deneme kaydı) ve seslerin önceden yüklenmesi ekranını görür.
  Süre "Sınava Başla"ya basınca başlar. Yarım kalan sınava dönülürken bu ekran gösterilmez.
  Sonuç öğretmen raporunda "Cihaz kontrolü" satırında görünür.
- **İngilizce sınav arayüzü:** iTEP, TOEFL, IELTS, PTE ve Linguaskill sınavlarında test ekranı İngilizce;
  YDS, YÖKDİL, YDT ve Genel İngilizce'de Türkçe. Teknik sorunlarda kısa Türkçe yardım satırı çıkar.

- **Sınav zaman penceresi:** Sınav atarken isteğe bağlı açılış ve kapanış tarih-saati seçilir.
  Öğrenci açılıştan önce başlayamaz (düğme açılış anında kendiliğinden etkinleşir), kapanıştan sonra
  yeni başlayamaz; pencere içinde başlayan öğrenci kendi süresini tamamlar. Bildirimde tarih aralığı yazar.
  Kapanış + sınav süresi + 15 dk sonrasında gelen teslim raporda "geç teslim" olarak işaretlenir.

Eski ödevler (dinleme hakkı seçilmeden atanmış olanlar) eskisi gibi 2 hak ile çalışır.
