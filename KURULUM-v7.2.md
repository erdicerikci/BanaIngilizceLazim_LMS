# Bana İngilizce Lazım LMS — v7.2 Kurulum

## Yenilik: silinen atamaların mesajları kalmaz
- **Sunucu (Kod.gs):** bir atamayı sildiğinizde, ona ait tüm bildirimler de silinir. Buna "Yeni Görev", "Öğretmen Geri Bildirimi" ve size gelen "Yeni Teslim" bildirimleri dahildir; öğrenci teslim satırlarına ait olanlar da silinir.
- **Öğrenci ekranı (app.js):** artık var olmayan bir atamaya ait görev, geri bildirim ve teslim mesajları gösterilmez. Daha önceden kalmış eski kayıtlar için de güvencedir. Belge bildirimleri ve "Hocaya Soru" yanıtları etkilenmez.
- **Sekme ikonu:** `index.html` içinde, daha önce gönderilen ikon korunuyor.

## Kurulum
1. **GitHub:** `index.html` (?v=7.2) ve `app.js` dosyalarını yükleyin. Depodaki `CNAME` dosyasına dokunmayın.
2. **Apps Script:** paketteki `Kod.gs` dosyasını yapıştırıp **Dağıt → Dağıtımları yönet → Düzenle → Yeni sürüm → Dağıt** adımlarını izleyin. Web uygulaması adresi değişmez. Bu dosya sizin v6.7 Kod.gs'inizdir; yalnızca atama silme işlemine bildirim temizliği eklendi.

Kod.gs'i güncellemeseniz bile `app.js` sayesinde silinmiş atamaların mesajları öğrencide görünmez. Kod.gs güncellemesi bu kayıtların tabloda birikmesini de önler.
