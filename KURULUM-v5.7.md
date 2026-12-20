# v5.7 — Soru tipi filtresi ve tip bazında başarı

Kod.gs DEĞİŞMEDİ (v5.6 yeterli). Google Sheets'e de dokunulmadı.

GitHub'a yüklenecek 6 dosya (eskilerin üzerine): index.html, app.js, admin.js, report.js, student.js, runner.js. Sonra Ctrl+F5.

## Yenilikler
- Soru tipi, sorunun `seviye_konu` başlığından otomatik bulunur (ör. "B2 / Cloze Test – Zıtlık" → Cloze Test). Mevcut 1741 soru ve yeni eklenecekler kendiliğinden tipli olur.
- Sınav Oluştur ve Soru Havuzu ekranlarında "Soru tipi" filtresi (sayılarla, seçili sınava göre daralır). Sınav sorularında tip rozeti.
- Öğrenci Çalışma Masası'nda "Soru Tipine Göre Başarım" kartı (zayıftan güçlüye).
- Test raporunda (öğrenci ve admin) "Soru Tipleri" analizi. Eski çözülmüş testlerde de çalışır.
- Yeni soru eklerken seviye_konu'yu "B2 / Cloze Test – konu" biçiminde yazın; tip böyle tanınır. Tanınan adlar: SORU-ETIKET-REHBERI.md.
