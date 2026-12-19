# v5.4 — YÖKDİL alanları

GitHub'a şu 3 dosyayı yükleyin (eskilerin üzerine): index.html, admin.js, blueprints.js
Ctrl+F5 ile yenileyin. Kod.gs ve veritabanı değişmez.

- Sınav türleri: "YÖKDİL Fen", "YÖKDİL Sağlık", "YÖKDİL Sosyal"
  (soru ekleme, havuz filtresi, öğrenci hedef sınavı, sınav oluşturucu).
- Düz "YÖKDİL" seçeneği listelerden kaldırıldı. Hedef sınavı daha önce "YÖKDİL" kaydedilmiş
  bir öğrenci varsa, onun satırında bu değer korunur (düzenleyip alanını seçebilirsiniz).
- Üç alan da YÖKDİL şablonunu kullanır (80 soru / 180 dk); otomatik oluşturucu alanları karıştırmaz.

Not: index.html artık dosyaları "?v=5.4" etiketiyle yükler. Böylece tarayıcı eski dosyaları önbellekten
getirmez; her güncellemede bu numarayı ben artıracağım.
