# Bana İngilizce Lazım LMS — v6.9 Kurulum

Bu paket v6.8'in üzerine kuruldu. Daha önceki paketleri yüklemediyseniz sorun değil, v6.7 ve v6.8'deki değişiklikler de bu pakette var.

## Yenilik: ortak yönergeli setler tek ekranda
Aynı yönergeyi, aynı şıkları ve aynı ses ya da metni paylaşan ardışık sorular öğrenciye tek ekranda gösterilir.

- **Eşleştirme** (ör. Questions 16–20, 7 şık ve 5 yer):
  - Şık listesi üstte bir kez görünür.
  - Her yerin yanında bir açılır menü vardır.
- **Başlık eşleştirme, özet tamamlama, TRUE/FALSE/NOT GIVEN:** aynı düzen kullanılır.
- **Form, not ve cümle tamamlama** (ör. 1–10): boşluk kutusu cümlenin içine, ______ olan yere yerleşir.
- **Soru haritası:** set tek kutu olarak görünür (ör. "16–20 · 3/5"). Kutu kısmen doluysa mavi, tamamsa yeşil olur.
- **Gezinme:** "İleri" düğmesi setin tamamını geçer.
- **Puanlama:** her madde ayrı puanlanır, sıra önemlidir. Raporlar eskisi gibi madde madde görünür.

**Sheets'te değiştirmeniz gereken bir şey yok.** Sistem soru kökündeki " — " işaretinin önündeki kısmı yönerge olarak kabul eder. Örnek: `Questions 16–20 · Which feature … — North Gate`. Bu kısmı ve şıkları aynı olan ardışık soruları otomatik gruplar.

Bu işaret olmayan sorular (YDS, YÖKDİL, YDT gibi) eskisi gibi tek tek gösterilir. MC soruları "Questions 11–15 · Choose the correct letter" yönergesini paylaşsa bile şıkları farklı olduğu için gruplanmaz.

## Kurulum
GitHub'a şu dosyaları yükleyin:

- `index.html` (sürüm ?v=6.9)
- `runner.js`
- `style.css`

v6.8'i yüklemediyseniz `app.js`, `report.js` ve `student.js` dosyalarını da yükleyin. v6.7'yi de yüklemediyseniz `admin.js`, `precheck.js` ve Kod.gs'yi de yükleyin. Kod.gs için **Dağıt → Dağıtımları yönet → Yeni sürüm** adımlarını izleyin.
