# Bana İngilizce Lazım LMS — v6.7 Kurulum

Bu paket sizin v6.6 dosyalarınızın üzerine kuruldu. Diğer hiçbir özelliğe dokunulmadı.

## Yenilikler

1. **Yönerge dili seçimi**
   - Sınav Oluştur ekranında yeni bir alan var: **Yönerge Dili**. Seçenekler: Otomatik, Türkçe, English.
   - Otomatik seçilirse eskisi gibi çalışır: iTEP, TOEFL, IELTS, PTE ve Linguaskill English olur, diğer sınavlar Türkçe olur.
   - **Mevcut atamalar da değiştirilebilir.** Ödevler listesinde her sınav ya da practice atamasının yanında "🌐 Yönerge dili" seçicisi var. Değişiklik hemen kaydedilir; yeniden atama yapmanız gerekmez.
   - Değişiklik, öğrenci sınavı bir sonraki açışında geçerli olur.

2. **Dinlemesiz sınavlarda cihaz kontrolü yok**
   - Bazı sınavlarda dinleme, konuşma ya da ses dosyası yoktur (YDS, YÖKDİL, YDT, okuma ve dil bilgisi testleri). Bu sınavlarda ön ekranın başlığı artık "Sınav Bilgileri" / "Test Information".
   - Hoparlör, mikrofon ve ses yükleme adımları bu sınavlarda görünmez.
   - Öğrenci doğrudan **Sınava Başla** düğmesine basar. Süre bu düğmeye basılınca başlar.
   - Dinleme olan sınavlar eskisi gibi kontrol yapmaya devam eder.

## Kurulum

### 1. GitHub
Aşağıdaki dosyaları depoya yükleyip eskilerinin üzerine yazın:

- `index.html` (sürüm ?v=6.7 oldu ve dil seçimi alanı eklendi)
- `admin.js`
- `runner.js`
- `precheck.js`

Diğer dosyalar değişmedi. Yine de hepsini yüklemenizde sakınca yok.

### 2. Apps Script (Kod.gs) — gerekli
Yeni işlem `updateAssignmentMeta` bu adımı gerektirir. Bu adımı atlarsanız mevcut atamaların dilini değiştiremezsiniz; yeni atamalarda seçim yine çalışır.

**Kolay yol:** paketteki `Kod.gs` dosyasını olduğu gibi yapıştırın. Bu dosya sizin v6.6 Kod.gs'nizdir ve üç küçük ek içerir. Gemini anahtarı dosyada değil, betik özelliklerinde durduğu için kaybolmaz.

**Elle eklemek isterseniz:**

1. `ADMIN_ACTIONS` listesinde `'deleteAssignment',` ifadesinin yanına `'updateAssignmentMeta',` ekleyin.
2. `ACTIONS` haritasında `deleteAssignment: handleDeleteAssignment,` satırının altına şunu ekleyin: `updateAssignmentMeta: handleUpdateAssignmentMeta,`
3. `handleUpdateAssignmentMeta` fonksiyonunu paketteki Kod.gs'den kopyalayın. Fonksiyon, `handleSubmitAssignment` fonksiyonunun hemen üstündedir.

Ardından **Dağıt → Dağıtımları yönet → Düzenle → Yeni sürüm → Dağıt** adımlarını izleyin. Web uygulaması adresi değişmez.

## Güvenlik notu
Yeni işlem yalnızca yönetici oturumuyla çalışır. Atama içeriğinde yalnızca `yonerge_dili` anahtarını değiştirir. Sorular, süre, ses linkleri ve öğrenci cevapları etkilenmez.
