# Bana İngilizce Lazım LMS — v7.1 Kurulum

## v7.1: bölünmüş ekranda iki sütun da kayar
- Bilgisayarda parçalı sorularda sayfa sabit kalır. Soru haritası ekranın üstüne hizalanır ve orada durur.
- Sol (parça) ve sağ (soru ve şıklar) sütun aynı yüksekliktedir. Fare hangi sütunun üzerindeyse o sütun kendi içinde kayar.
- Önceki / Sonraki düğmeleri sağ sütunun altında her zaman görünür.
- v7.1 için değişen dosyalar: `index.html` (?v=7.1), `runner.js` ve `style.css`. v7.0'ı yüklemediyseniz aşağıdaki listedeki dosyaları da yükleyin.

---

Bu paket v6.9'un üzerine kuruldu. v6.7, v6.8 ve v6.9'daki değişiklikler de bu pakette var.

## Yenilikler

### 1. TOEFL "Complete the Words" düzeltildi
- **Görünüm:** paragraf gerçek TOEFL'deki gibi görünür. Her eksik kelimenin yerinde küçük bir kutu vardır, kelimenin başı yazılı kalır ("ma[ny]") ve öğrenci sadece eksik harfleri yazar. Öğrenci tam kelimeyi yazarsa da doğru kabul edilir.
- **Puanlama:** her boşluk ayrı 1 puandır, 10 boşluk 10 puan eder. Eskiden tek soru sayılıyordu ve öğrenci doğru yazsa bile çoğu zaman yanlış çıkıyordu.
- **Harita ve rapor:** haritada "1–10 · 7/10" tek kutu olarak görünür. Raporda "Sorular 1–10 · 7/10 doğru" diye tek kart çıkar; öğrencinin kelimeleri ve doğru kelimeler sırayla yazılır.
- **Sheets:** değiştirmeniz gereken bir şey yok. Sistem parçadaki "ma__ (1)" biçimini ve doğru cevaptaki kelime listesini otomatik tanır.
- **Eski raporlar:** daha önce teslim edilmiş TOEFL raporları değişmez. Yeni çözümler doğru puanlanır.

### 2. Cloze ve paragraf soruları: sarı işaretleme
- Parçada sorulan boşluk sarı renkle işaretlenir, ör. "(3) ----".
- Öğrencinin daha önce cevapladığı boşlukların yerinde seçtiği ifade yeşil görünür, ör. "(1) since". Öğrenci şık seçtiği anda parça güncellenir.
- Paragraf tamamlama sorularında tek "----" boşluğu varsa o da sarı işaretlenir.
- Sheets'te değiştirmeniz gereken bir şey yok. Sistem "(n) numaralı boşluk" ifadesini ve parçadaki "(n)----" işaretini tanır.

### 3. Uzun parçalı sorularda bölünmüş ekran
- **Kapsam:** parça metni uzunsa (yaklaşık 380 karakterden fazla) bu düzen kullanılır. YDS, YÖKDİL ve YDT okuma ile cloze, TOEFL ve iTEP okuma, IELTS Reading bu kapsamdadır.
- **Bilgisayarda:**
  - Parça solda kendi kaydırma çubuğuyla durur, soru sağda değişir. Sayfa uzamaz.
  - Aynı parçanın soruları arasında geçerken parça yerinde kalır ve kaydırma konumu korunur. Sarı boşluk görünmüyorsa parça kendiliğinden ona kayar.
  - Soru haritası bu sorularda üste, yatay kayan ince bir şeride taşınır. Önceki / Sonraki düğmeleri sağ sütunda durur.
- **Telefonda:** parça üstte, kendi içinde kayan kısa bir kutuda durur ve "Büyüt / Küçült" düğmesi vardır. Soru hemen altında görünür.
- **Kapsam dışı:** dinleme soruları ve kısa metinli sorular eskisi gibi tek sütun kalır.

## Kurulum
GitHub'a şu dosyaları yükleyin:

- `index.html` (sürüm ?v=7.1)
- `runner.js`
- `report.js`
- `student.js`
- `style.css`

Daha önceki paketleri yüklemediyseniz `app.js`, `admin.js`, `precheck.js` ve Kod.gs'yi de yükleyin. Kod.gs için **Dağıt → Dağıtımları yönet → Yeni sürüm** adımlarını izleyin.
