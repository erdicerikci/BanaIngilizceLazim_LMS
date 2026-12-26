# Bana İngilizce Lazım LMS — v6.8 Kurulum

Bu paket v6.7'nin üzerine kuruldu. v6.7'yi henüz yüklemediyseniz sorun değil, v6.7'deki değişiklikler de bu pakette var.

## Yenilikler

### 1. Birleşik çoklu seçim soruları ("Choose TWO / THREE letters")
- Öğrenci tek ekranda en fazla N şık işaretler. Fazlasını seçmeye çalışırsa uyarı çıkar.
- **Sıra önemsizdir.** Doğrular B, C, E ise C, E, B seçen öğrenci de 3/3 alır. Her doğru şık 1 puandır.
- Soru haritasında blok tek bir kutu olarak görünür, ör. "19–22 · 3/4". Kutu kısmen cevaplanmışsa mavi, tamamsa yeşil olur.
- Diğer sorular buna göre numaralanır. Örneğin 4 numara kaplayan bir blokta toplam "/40" olarak sayılır.
- Raporda blok tek kart olarak gösterilir: "Sorular 19–22 · 3/4 doğru". Seçilen ve doğru şıklar yan yana yazılır. Hata Defteri'nde de tek kart olur.

**Sheets'te nasıl yazılır?** Tek satır yeterlidir:
- **soru_kok:** "Choose TWO letters" / "Choose THREE letters" / "Choose FOUR letters" ifadesini içermelidir. Örnek: `Questions 19–21 · Choose THREE letters, A–G. Which THREE benefits are mentioned?`
  Türkçe de olur: "Üç seçenek işaretleyin".
- **secenekler_json:** tüm şıklar, ör. 7 şık.
- **dogru_cevap_json:** tüm doğru şıklar, ör. `["less water", "no pesticides", "more jobs"]`.

Bu ifade yoksa soru eskisi gibi tek cevaplı çalışır. Böylece mevcut sorularınız etkilenmez.

### 2. Öğrenci paneli bekleme ekranları
- **Panel yüklenirken:** üstte "Ödevleriniz ve sınavlarınız yükleniyor…" şeridi ve gri yer tutucular görünür.
- **Yenile düğmesi:** öğrenci panelinin sağ üstünde "↻ Yenile" düğmesi ve "Son güncelleme" saati var. Sınav sırasında yenileme yapılmaz.
- **Sınav açılırken:** sorular hazır değilse "Sınav hazırlanıyor · Süreniz henüz başlamadı" ekranı çıkar.
- **Gönderirken:** "Testi Bitir" onaylanınca tüm ekranı kaplayan bir pencere açılır.
  - Adımlar sırayla işaretlenir: Cevaplar toplandı → (varsa) Ses kayıtları → Sunucuya kaydediliyor → Sonuç hazırlanıyor.
  - Kırmızı "Lütfen bu sayfadan ayrılmayın" uyarısı görünür.
  - Arkadaki butonlar kilitlenir.
  - Öğrenci sekmeyi kapatmaya çalışırsa tarayıcı uyarı verir.
  - Pencere sonuç ekranı gelince kapanır.
  - Gönderim başarısız olursa pencere kapanır ve "Tekrar Gönder" düğmesi çıkar. Cevaplar cihazda kayıtlı kalır.
- İngilizce yönergeli sınavlarda bu metinler İngilizce görünür.

### 3. Biraz daha hızlı açılış
Öğrenci girişinde bir istek turu kaldırıldı: "Hata Defteri" kartları artık diğer verilerle aynı anda isteniyor. Asıl bekleme süresi Google Apps Script'in yanıt süresinden geliyor. Bu süre kalıcı olarak ancak hosting ile kısalır.

## Kurulum

### GitHub
Değişen dosyaları depoya yükleyin:

- `index.html` (sürüm ?v=6.8)
- `app.js`
- `runner.js`
- `report.js`
- `student.js`
- `style.css`
- `admin.js` ve `precheck.js` (v6.7 değişiklikleri; v6.7'yi yüklediyseniz zaten güncel)

### Apps Script (Kod.gs)
- **v6.7'yi yüklediyseniz:** Kod.gs'de bir şey değiştirmenize gerek yok.
- **v6.7'yi yüklemediyseniz:** paketteki Kod.gs'yi yapıştırıp **Dağıt → Dağıtımları yönet → Düzenle → Yeni sürüm** adımlarını izleyin. Bu Kod.gs, mevcut atamaların yönerge dilini değiştirmek için gerekir.

## Notlar
- Otomatik sınav oluşturucu bir satırı bir soru olarak sayar. Birleşik soru eklerseniz toplam numara satır sayısından fazla olur. Bu IELTS'teki gerçek numaralamaya uygundur.
- Yönetici panelindeki sınav önizlemesi birleşik soruyu henüz tek seçimli gösterir. Öğrenci ekranı ve puanlama doğrudur.
