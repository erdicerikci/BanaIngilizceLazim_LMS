# Bana İngilizce Lazım LMS — v5.3 güncellemesi (kompakt arayüz)

## Kurulum

1. **Önce yedek:** Google Sheets veritabanınızı açın → Dosya → Kopya oluştur.
2. **Apps Script:** `Kod.gs` içeriğini bu paketteki `Kod.gs` (v5.3) ile tamamen değiştirin.
   Dağıt → Dağıtımları yönet → ✏️ → Sürüm: **Yeni sürüm** → Dağıt. (URL değişmez.)
3. **GitHub:** Şu 5 dosyayı yükleyin (eskilerin üzerine yazın):
   `index.html`, `style.css`, `app.js`, `admin.js`, `adminui.js`
4. Siteyi **Ctrl+F5** ile yenileyin.

Veritabanında hiçbir sütun veya soru değişmez. Ses dosyaları, soru numaraları ve verilmiş ödevler aynen kalır.

## Neler değişti

- **Soru Havuzu tabloyla açılır.** Üstte yalnızca filtreler, "⬆ JSON Aktar" ve "+ Yeni Soru" var.
- **Satıra tıklayınca önizleme penceresi:** soru öğrencinin göreceği gibi, ses çalar, doğru şık yeşil,
  konu/kazanım/açıklama altta. ‹ › düğmeleri veya klavyede ← → ile filtrelenmiş listede gezinilir,
  Esc kapatır. Pencereden "Düzenle", "Medya" ve "Sil" yapılabilir. Düzenleyip kaydedince aynı soruya döner.
- **Soru ekleme/düzenleme/JSON aktarma** artık sayfanın üstünde değil, bir pencerede açılır.
  Kaydedilmemiş değişiklik varsa kapatırken sorar.
- **Seçim şeridi:** Soru işaretleyince görünür: Medya ekle · Seçilenlerle sınav oluştur · Sil.
- **Sınav Oluştur ayrı menüde** (Soru Havuzu'nun altında). Alttaki sabit çubuk:
  soru sayısı · süre · dinleme · hedef + Önizle / PDF / "Ata ve ödevlere git".
  Ödevler & Onay sayfasında "+ Yeni sınav" düğmesi var.
- **Kaldırılanlar:** "Şık Harflerini Temizle" ve "Yönergeleri İngilizceye Çevir" araçları.
  Yeni eklenen sorulardaki "A) " önekleri yine **otomatik** silinir.
- **Bildirimleri temizle:** Zil menüsünde "🗑 Temizle". Öğretmen kendi bildirimlerini, öğrenci yalnızca
  kendi bildirimlerini siler; başkasınınkine dokunulmaz. Silme geri alınamaz (önce onay sorar).
