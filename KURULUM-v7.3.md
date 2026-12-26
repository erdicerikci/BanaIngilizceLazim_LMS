# Bana İngilizce Lazım LMS — v7.3 Kurulum

## Yenilikler (gerçek sınav arayüzleri örnek alındı)

### 1. IELTS'te vurgulama (yalnızca IELTS)
- **Nasıl çalışır:** IELTS on Computer'daki gibi öğrenci parçada metni seçer ve sağ tıklar. Menüden **Highlight** (Vurgula), **Clear** (Temizle) ya da **Clear all** (Tümünü temizle) seçilir. Telefon ve tablette metin seçilince menü kendiliğinden açılır.
- **Kalıcılık:** vurgular aynı parçanın soruları arasında geçerken kaybolmaz. Sayfa yenilense de cihazda saklanır.
- **Görünürlük:** öğretmen raporunda görünmez. Gerçek sınavda da değerlendirici görmez.
- **Kapsam:** YDS, YÖKDİL, YDT, TOEFL ve iTEP'te vurgulama yok. e-YDS'de de altını çizme ya da not alma aracı yok.

### 2. Yazma bölümü
- **TOEFL:** gerçek sınavdaki gibi yazma kutusunun üstünde **Cut / Paste / Undo / Redo** düğmeleri var. Kelime sayacı zaten vardı. Paste yalnızca bu kutuda kesilen metni yapıştırır, gerçek sınav da böyle çalışır.
- **Diğer sınavlar (IELTS dahil):** araç çubuğu yok, kelime sayacı var. Klavye kısayollarıyla kopyala-yapıştır her yerde çalışır.
- **Kalın, italik ve altı çizili yazma eklenmedi,** çünkü hiçbir gerçek sınavda yok.
- **Yazım denetimi kapatıldı:** tarayıcının yanlış kelimelerin altını kırmızı çizmesi artık yazma kutularında yok. Gerçek sınavlarda da yazım denetimi yok.

### 3. Yönetici panelinde Yenile düğmesi
- Üst çubukta **↻ Yenile** düğmesi ve "Son güncelleme" saati var. Basınca soru listesi dahil her şey yeniden alınır.
- Panel açılırken ve yenilenirken üstte "Yönetici paneli yükleniyor…" şeridi görünür. Düğme yükleme bitene kadar kilitli kalır.

## Kurulum
GitHub'a şu dosyaları yükleyin:

- `index.html` (?v=7.3, sekme ikonu korunuyor)
- `app.js`
- `runner.js`
- `style.css`

Depodaki `CNAME` dosyasına dokunmayın.

**Kod.gs bu sürümde değişmedi.** v7.2 Kod.gs'i yüklediyseniz yapacak bir şey yok.
