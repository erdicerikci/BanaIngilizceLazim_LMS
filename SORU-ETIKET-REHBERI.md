# Soru Etiket Rehberi (Otomatik Oluşturucu için)

Otomatik oluşturucu soruları `beceri`, `soru_tipi`, `seviye_konu` ve `kazanim` alanlarındaki
anahtar kelimelerle tanır. Yeni JSON hazırlarken (siz veya Claude) bu adları kullanın.
Büyük/küçük harf ve Türkçe karakter fark etmez. Şablon sayıları `blueprints.js` dosyasındadır.

## Genel kurallar

- `seviye_konu` CEFR ile başlasın: `B1 / Conversation`, `A2-B1 / Gardening`.
  Sorular seviyelere yayılırken bu kullanılır.
- Ortak parça/kayıt: aynı okuma metni veya aynı ses bağlantısı kullanan sorular otomatik grup olur.
  Okuma metni en az 120 karakter olmalı ve gruptaki her soruda **birebir aynı** yazılmalıdır.
- Şıklara harf yazmayın (`"drink"`, `"A) drink"` değil).

## iTEP
| Bölüm | Nasıl tanınır |
|---|---|
| Grammar – Cümle Tamamlama | beceri `Grammar & Vocabulary`, kazanımda "Error Identification" **yok** |
| Grammar – Hata Bulma | kazanımda `Error Identification` |
| Listening – Kısa Diyalog | `Short Conversation` |
| Listening – Uzun Diyalog | `Advising Conversation` / `Long Conversation` |
| Listening – Lecture | `Lecture` / `Academic Talk` |
| Reading | beceri `Reading` (parça grubu) |
| Writing | `Short Response` (kısa), `Opinion Essay` (uzun) |
| Speaking | beceri `Speaking` |

## TOEFL iBT (2026)
`Complete the Words` · `Read in Daily Life` · `Academic Passage` · `Choose a Response` ·
`Conversation` · `Announcement` · `Academic Talk` · `Build a Sentence` · `Write an Email` ·
`Academic Discussion` · `Listen and Repeat` · `Take an Interview`

## IELTS
Listening `Part 1`–`Part 4` (her part bir ses grubu) · Reading parça grupları ·
Writing `Task 1` / `Task 2` · Speaking `Part 1` / `Part 2` / `Part 3`

## PTE Academic
`Read Aloud`, `Repeat Sentence`, `Describe Image`, `Re-tell Lecture`, `Answer Short Question`,
`Summarize Group Discussion`, `Respond to a Situation`, `Summarize Written Text`, `Write Essay`,
`Reading & Writing Fill in the Blanks`, `Multiple Choice`, `Reorder Paragraphs`, `Fill in the Blanks`,
`Summarize Spoken Text`, `Highlight Correct Summary`, `Select Missing Word`,
`Highlight Incorrect Words`, `Write from Dictation`

## Linguaskill
`Read and Select`, `Gapped Sentences`, `Multiple-choice Gap-fill`, `Open Gap-fill`, `Extended Reading`,
`Listen and Select`, `Extended Listening`, Writing `Part 1` (e-posta) / `Part 2`, Speaking

## YDS / YÖKDİL / YDT (soru_tipi olarak yazın)
`Kelime Bilgisi` · `Dil Bilgisi` · `Cloze Test` · `Cümle Tamamlama` · `Çeviri (İng-Tr)` ·
`Çeviri (Tr-İng)` · `Paragraf (Okuma)` · `Diyalog Tamamlama` · `Duruma Uygun İfade` ·
`Anlamca En Yakın Cümle` · `Paragraf Tamamlama` · `Anlam Bütünlüğünü Bozan Cümle`

Cloze Test ve Paragraf (Okuma) soruları ortak metinle gruplanır (cloze: 5 boşluk, okuma: YDS 4 / YÖKDİL 3 soru).

## Genel İngilizce
Yalnızca `beceri` kullanılır: Grammar & Vocabulary, Listening, Reading, Writing, Speaking.
