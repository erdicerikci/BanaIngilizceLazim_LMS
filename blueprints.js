/* ==========================================================================
   Bana İngilizce Lazım LMS — Sınav Şablonları (blueprints.js)
   --------------------------------------------------------------------------
   Her sınav için üç mod: kisa (kısa seviye tespit), uzun (uzun seviye tespit),
   tam (tam deneme). Otomatik oluşturucu bu tablolara göre havuzdan soru çeker.

   Bölüm alanları:
     ad       : ekranda görünen ad
     beceri   : (isteğe bağlı) sorunun "beceri" alanı bunlardan biri olmalı
     eslesen  : (isteğe bağlı) soru_tipi + seviye_konu + kazanim içinde geçmesi gereken
                anahtar kelimelerden en az biri (büyük/küçük harf ve Türkçe karakter fark etmez)
     haric    : (isteğe bağlı) bu kelimelerden biri geçerse bölüme dahil edilmez
     sayi     : istenen miktar
     birim    : 'soru' → sayi kadar soru (ortak parça/kayıt grupları bölünmez, biraz aşabilir)
                'grup' → sayi kadar ortak parça/kayıt (her biri tüm sorularıyla gelir)
     ops      : true → yalnızca "kısa sürüme 1 Writing ekle" işaretliyse eklenir

   Sayıları değiştirmek için yalnızca bu dosyayı düzenlemeniz yeterlidir.
   Yeni sorularda soru_tipi / seviye_konu adlarını aşağıdaki anahtar kelimelerle uyumlu yazın.
   ========================================================================== */

const ExamBlueprints = (() => {
  // ---------- ortak bölüm tanımları ----------
  const W = (ad, eslesen, sayi, ops) => ({ ad, beceri: ['Writing'], eslesen, sayi, birim: 'soru', ops: Boolean(ops) });

  // ÖSYM sınavları (YDS / YÖKDİL / YDT) için soru tipi anahtarları
  const OSYM = {
    kelime: { ad: 'Kelime Bilgisi', eslesen: ['kelime bilgisi', 'vocabulary'], haric: ['cloze'] },
    gramer: { ad: 'Dil Bilgisi', eslesen: ['dil bilgisi', 'dilbilgisi', 'grammar'], haric: ['cloze', 'kelime'] },
    cloze: { ad: 'Cloze Test', eslesen: ['cloze', 'bosluk doldurma'] },
    cumle: { ad: 'Cümle Tamamlama', eslesen: ['cumle tamamlama', 'sentence completion'] },
    cevEnTr: { ad: 'Çeviri (İng→Tr)', eslesen: ['ing-tr', 'ingilizce-turkce', 'ingilizceden turkceye', 'english-turkish', 'en-tr'] },
    cevTrEn: { ad: 'Çeviri (Tr→İng)', eslesen: ['tr-ing', 'turkce-ingilizce', 'turkceden ingilizceye', 'turkish-english', 'tr-en'] },
    okuma: { ad: 'Paragraf (Okuma)', eslesen: ['paragraf (okuma)', 'okuma parcasi', 'okuma', 'reading passage', 'paragraf sorusu'], haric: ['tamamlama', 'butunlug', 'bozan', 'ilgisiz'] },
    diyalog: { ad: 'Diyalog Tamamlama', eslesen: ['diyalog', 'dialogue'] },
    durum: { ad: 'Duruma Uygun İfade', eslesen: ['duruma uygun', 'situation'] },
    yakin: { ad: 'Anlamca En Yakın Cümle', eslesen: ['anlamca', 'yakin anlam', 'restatement'] },
    parTam: { ad: 'Paragraf Tamamlama', eslesen: ['paragraf tamamlama', 'paragraph completion'] },
    ilgisiz: { ad: 'Anlam Bütünlüğünü Bozan Cümle', eslesen: ['bozan cumle', 'butunlugunu bozan', 'ilgisiz cumle', 'irrelevant'] }
  };
  const O = (k, sayi, birim) => Object.assign({}, OSYM[k], { sayi, birim: birim || 'soru' });

  const B = {
    // ===================================================================
    iTEP: {
      not: 'iTEP Academic. Kısa: Core\'un yarısı · Uzun: Academic-Core · Tam: Academic-Plus.',
      kisa: { sure: 30, dinleme: 1, bolumler: [
        { ad: 'Grammar – Cümle Tamamlama', beceri: ['Grammar & Vocabulary'], haric: ['error identification'], sayi: 6, birim: 'soru' },
        { ad: 'Grammar – Hata Bulma', beceri: ['Grammar & Vocabulary'], eslesen: ['error identification'], sayi: 6, birim: 'soru' },
        { ad: 'Listening – Kısa Diyalog', beceri: ['Listening'], eslesen: ['short conversation'], sayi: 2, birim: 'soru' },
        { ad: 'Listening – Lecture', beceri: ['Listening'], eslesen: ['lecture', 'academic talk'], sayi: 1, birim: 'grup' },
        { ad: 'Reading – Parçalar', beceri: ['Reading'], sayi: 1, birim: 'grup' },
        W('Writing – Kısa Yanıt (isteğe bağlı)', ['short response', '50-100', 'note'], 1, true)
      ] },
      uzun: { sure: 50, dinleme: 1, bolumler: [
        { ad: 'Grammar – Cümle Tamamlama', beceri: ['Grammar & Vocabulary'], haric: ['error identification'], sayi: 13, birim: 'soru' },
        { ad: 'Grammar – Hata Bulma', beceri: ['Grammar & Vocabulary'], eslesen: ['error identification'], sayi: 12, birim: 'soru' },
        { ad: 'Listening – Kısa Diyalog', beceri: ['Listening'], eslesen: ['short conversation'], sayi: 4, birim: 'soru' },
        { ad: 'Listening – Uzun Diyalog', beceri: ['Listening'], eslesen: ['advising conversation', 'long conversation', 'uzun diyalog'], sayi: 1, birim: 'grup' },
        { ad: 'Listening – Lecture', beceri: ['Listening'], eslesen: ['lecture', 'academic talk'], sayi: 1, birim: 'grup' },
        { ad: 'Reading – Parçalar', beceri: ['Reading'], sayi: 2, birim: 'grup' }
      ] },
      tam: { sure: 90, dinleme: 1, bolumler: [
        { ad: 'Grammar – Cümle Tamamlama', beceri: ['Grammar & Vocabulary'], haric: ['error identification'], sayi: 13, birim: 'soru' },
        { ad: 'Grammar – Hata Bulma', beceri: ['Grammar & Vocabulary'], eslesen: ['error identification'], sayi: 12, birim: 'soru' },
        { ad: 'Listening – Kısa Diyalog', beceri: ['Listening'], eslesen: ['short conversation'], sayi: 4, birim: 'soru' },
        { ad: 'Listening – Uzun Diyalog', beceri: ['Listening'], eslesen: ['advising conversation', 'long conversation', 'uzun diyalog'], sayi: 1, birim: 'grup' },
        { ad: 'Listening – Lecture', beceri: ['Listening'], eslesen: ['lecture', 'academic talk'], sayi: 1, birim: 'grup' },
        { ad: 'Reading – Parçalar', beceri: ['Reading'], sayi: 2, birim: 'grup' },
        W('Writing – Kısa Yanıt', ['short response', '50-100', 'note'], 1),
        W('Writing – Görüş Yazısı', ['opinion essay', 'argumentative', '100-200', 'essay'], 1),
        { ad: 'Speaking', beceri: ['Speaking'], sayi: 2, birim: 'soru' }
      ] }
    },

    // ===================================================================
    TOEFL: {
      not: 'TOEFL iBT (21 Ocak 2026 formatı, ETS: yaklaşık 90 dk — Reading ~30, Listening ~29, Writing ~23, Speaking ~8). Kısa: her görev tipinden örnek · Uzun: kısaltılmış tam form · Tam: gerçek sınav hacmi ve süresi.',
      kisa: { sure: 35, dinleme: 1, bolumler: [
        { ad: 'Reading – Complete the Words', eslesen: ['complete the words', 'harf tamamlama'], sayi: 1, birim: 'soru' },
        { ad: 'Reading – Read in Daily Life', eslesen: ['read in daily life'], sayi: 1, birim: 'grup' },
        { ad: 'Reading – Academic Passage', beceri: ['Reading'], eslesen: ['academic passage'], sayi: 1, birim: 'grup' },
        { ad: 'Listening – Choose a Response', eslesen: ['choose a response'], sayi: 4, birim: 'soru' },
        { ad: 'Listening – Conversation', beceri: ['Listening'], eslesen: ['conversation'], haric: ['choose a response'], sayi: 1, birim: 'grup' },
        { ad: 'Listening – Academic Talk', beceri: ['Listening'], eslesen: ['academic talk'], sayi: 1, birim: 'grup' },
        { ad: 'Writing – Build a Sentence', eslesen: ['build a sentence'], sayi: 5, birim: 'soru' },
        W('Writing – Write an Email (isteğe bağlı)', ['write an email'], 1, true)
      ] },
      uzun: { sure: 70, dinleme: 1, bolumler: [
        { ad: 'Reading – Complete the Words', eslesen: ['complete the words', 'harf tamamlama'], sayi: 2, birim: 'soru' },
        { ad: 'Reading – Read in Daily Life', eslesen: ['read in daily life'], sayi: 3, birim: 'grup' },
        { ad: 'Reading – Academic Passage', beceri: ['Reading'], eslesen: ['academic passage'], sayi: 2, birim: 'grup' },
        { ad: 'Listening – Choose a Response', eslesen: ['choose a response'], sayi: 8, birim: 'soru' },
        { ad: 'Listening – Conversation', beceri: ['Listening'], eslesen: ['conversation'], haric: ['choose a response'], sayi: 3, birim: 'grup' },
        { ad: 'Listening – Announcement', eslesen: ['announcement'], sayi: 2, birim: 'grup' },
        { ad: 'Listening – Academic Talk', beceri: ['Listening'], eslesen: ['academic talk'], sayi: 2, birim: 'grup' },
        { ad: 'Writing – Build a Sentence', eslesen: ['build a sentence'], sayi: 10, birim: 'soru' },
        W('Writing – Write an Email', ['write an email'], 1),
        W('Writing – Academic Discussion', ['academic discussion'], 1),
        { ad: 'Speaking – Listen and Repeat', eslesen: ['listen and repeat'], sayi: 7, birim: 'soru' },
        { ad: 'Speaking – Take an Interview', eslesen: ['take an interview'], sayi: 4, birim: 'soru' }
      ] },
      tam: { sure: 90, dinleme: 1, bolumler: [
        { ad: 'Reading – Complete the Words', eslesen: ['complete the words', 'harf tamamlama'], sayi: 3, birim: 'soru' },
        { ad: 'Reading – Read in Daily Life', eslesen: ['read in daily life'], sayi: 5, birim: 'grup' },
        { ad: 'Reading – Academic Passage', beceri: ['Reading'], eslesen: ['academic passage'], sayi: 3, birim: 'grup' },
        { ad: 'Listening – Choose a Response', eslesen: ['choose a response'], sayi: 12, birim: 'soru' },
        { ad: 'Listening – Conversation', beceri: ['Listening'], eslesen: ['conversation'], haric: ['choose a response'], sayi: 4, birim: 'grup' },
        { ad: 'Listening – Announcement', eslesen: ['announcement'], sayi: 3, birim: 'grup' },
        { ad: 'Listening – Academic Talk', beceri: ['Listening'], eslesen: ['academic talk'], sayi: 3, birim: 'grup' },
        { ad: 'Writing – Build a Sentence', eslesen: ['build a sentence'], sayi: 10, birim: 'soru' },
        W('Writing – Write an Email', ['write an email'], 1),
        W('Writing – Academic Discussion', ['academic discussion'], 1),
        { ad: 'Speaking – Listen and Repeat', eslesen: ['listen and repeat'], sayi: 7, birim: 'soru' },
        { ad: 'Speaking – Take an Interview', eslesen: ['take an interview'], sayi: 4, birim: 'soru' }
      ] }
    },

    // ===================================================================
    IELTS: {
      not: 'IELTS Academic. Listening bölümleri ve Reading parçaları ortak kayıt/parça grubu olarak gelir.',
      kisa: { sure: 40, dinleme: 1, bolumler: [
        { ad: 'Listening – Part 1', beceri: ['Listening'], eslesen: ['part 1', 'section 1'], sayi: 1, birim: 'grup' },
        { ad: 'Listening – Part 3 veya 4', beceri: ['Listening'], eslesen: ['part 3', 'part 4', 'section 3', 'section 4'], sayi: 1, birim: 'grup' },
        { ad: 'Reading – Parçalar', beceri: ['Reading'], sayi: 1, birim: 'grup' },
        W('Writing – Task 1 (isteğe bağlı)', ['task 1'], 1, true)
      ] },
      uzun: { sure: 100, dinleme: 1, bolumler: [
        { ad: 'Listening – Part 1', beceri: ['Listening'], eslesen: ['part 1', 'section 1'], sayi: 1, birim: 'grup' },
        { ad: 'Listening – Part 2', beceri: ['Listening'], eslesen: ['part 2', 'section 2'], sayi: 1, birim: 'grup' },
        { ad: 'Listening – Part 3', beceri: ['Listening'], eslesen: ['part 3', 'section 3'], sayi: 1, birim: 'grup' },
        { ad: 'Listening – Part 4', beceri: ['Listening'], eslesen: ['part 4', 'section 4'], sayi: 1, birim: 'grup' },
        { ad: 'Reading – Parçalar', beceri: ['Reading'], sayi: 2, birim: 'grup' },
        W('Writing – Task 2', ['task 2'], 1),
        { ad: 'Speaking – Part 1 & 2', beceri: ['Speaking'], eslesen: ['part 1', 'part 2'], sayi: 2, birim: 'soru' }
      ] },
      tam: { sure: 165, dinleme: 1, bolumler: [
        { ad: 'Listening – Part 1', beceri: ['Listening'], eslesen: ['part 1', 'section 1'], sayi: 1, birim: 'grup' },
        { ad: 'Listening – Part 2', beceri: ['Listening'], eslesen: ['part 2', 'section 2'], sayi: 1, birim: 'grup' },
        { ad: 'Listening – Part 3', beceri: ['Listening'], eslesen: ['part 3', 'section 3'], sayi: 1, birim: 'grup' },
        { ad: 'Listening – Part 4', beceri: ['Listening'], eslesen: ['part 4', 'section 4'], sayi: 1, birim: 'grup' },
        { ad: 'Reading – Parçalar', beceri: ['Reading'], sayi: 3, birim: 'grup' },
        W('Writing – Task 1', ['task 1'], 1),
        W('Writing – Task 2', ['task 2'], 1),
        { ad: 'Speaking – Part 1', beceri: ['Speaking'], eslesen: ['part 1'], sayi: 1, birim: 'soru' },
        { ad: 'Speaking – Part 2', beceri: ['Speaking'], eslesen: ['part 2'], sayi: 1, birim: 'soru' },
        { ad: 'Speaking – Part 3', beceri: ['Speaking'], eslesen: ['part 3'], sayi: 1, birim: 'soru' }
      ] }
    },

    // ===================================================================
    PTE: {
      not: 'PTE Academic. Görev sayıları resmî aralıkların ortalamasıdır (gerçek sınavda değişir).',
      kisa: { sure: 30, dinleme: 1, bolumler: [
        { ad: 'Reading – R&W Fill in the Blanks', eslesen: ['reading & writing', 'r&w fill', 'reading and writing'], sayi: 3, birim: 'soru' },
        { ad: 'Reading – Reorder Paragraphs', eslesen: ['reorder'], sayi: 1, birim: 'soru' },
        { ad: 'Reading – Fill in the Blanks', beceri: ['Reading'], eslesen: ['fill in the blanks'], haric: ['reading & writing', 'reading and writing', 'r&w'], sayi: 2, birim: 'soru' },
        { ad: 'Listening – Highlight Correct Summary', eslesen: ['highlight correct summary'], sayi: 1, birim: 'soru' },
        { ad: 'Listening – Select Missing Word', eslesen: ['select missing word'], sayi: 1, birim: 'soru' },
        { ad: 'Listening – Highlight Incorrect Words', eslesen: ['highlight incorrect words'], sayi: 1, birim: 'soru' },
        { ad: 'Listening – Write from Dictation', eslesen: ['write from dictation'], sayi: 2, birim: 'soru' },
        W('Writing – Summarize Written Text (isteğe bağlı)', ['summarize written text'], 1, true)
      ] },
      uzun: { sure: 70, dinleme: 1, bolumler: [
        { ad: 'Speaking – Read Aloud', eslesen: ['read aloud'], sayi: 3, birim: 'soru' },
        { ad: 'Speaking – Repeat Sentence', eslesen: ['repeat sentence'], sayi: 5, birim: 'soru' },
        { ad: 'Speaking – Describe Image', eslesen: ['describe image'], sayi: 3, birim: 'soru' },
        { ad: 'Speaking – Answer Short Question', eslesen: ['answer short question'], sayi: 3, birim: 'soru' },
        W('Writing – Summarize Written Text', ['summarize written text'], 1),
        W('Writing – Essay', ['write essay', 'essay'], 1),
        { ad: 'Reading – R&W Fill in the Blanks', eslesen: ['reading & writing', 'r&w fill', 'reading and writing'], sayi: 3, birim: 'soru' },
        { ad: 'Reading – Multiple Choice', beceri: ['Reading'], eslesen: ['multiple choice'], sayi: 2, birim: 'soru' },
        { ad: 'Reading – Reorder Paragraphs', eslesen: ['reorder'], sayi: 1, birim: 'soru' },
        { ad: 'Reading – Fill in the Blanks', beceri: ['Reading'], eslesen: ['fill in the blanks'], haric: ['reading & writing', 'reading and writing', 'r&w'], sayi: 2, birim: 'soru' },
        { ad: 'Listening – Summarize Spoken Text', eslesen: ['summarize spoken text'], sayi: 1, birim: 'soru' },
        { ad: 'Listening – Multiple Choice', beceri: ['Listening'], eslesen: ['multiple choice'], sayi: 2, birim: 'soru' },
        { ad: 'Listening – Fill in the Blanks', beceri: ['Listening'], eslesen: ['fill in the blanks'], sayi: 1, birim: 'soru' },
        { ad: 'Listening – Highlight Correct Summary', eslesen: ['highlight correct summary'], sayi: 1, birim: 'soru' },
        { ad: 'Listening – Select Missing Word', eslesen: ['select missing word'], sayi: 1, birim: 'soru' },
        { ad: 'Listening – Highlight Incorrect Words', eslesen: ['highlight incorrect words'], sayi: 1, birim: 'soru' },
        { ad: 'Listening – Write from Dictation', eslesen: ['write from dictation'], sayi: 2, birim: 'soru' }
      ] },
      tam: { sure: 120, dinleme: 1, bolumler: [
        { ad: 'Speaking – Read Aloud', eslesen: ['read aloud'], sayi: 6, birim: 'soru' },
        { ad: 'Speaking – Repeat Sentence', eslesen: ['repeat sentence'], sayi: 10, birim: 'soru' },
        { ad: 'Speaking – Describe Image', eslesen: ['describe image'], sayi: 5, birim: 'soru' },
        { ad: 'Speaking – Re-tell Lecture', eslesen: ['re-tell lecture', 'retell lecture'], sayi: 2, birim: 'soru' },
        { ad: 'Speaking – Answer Short Question', eslesen: ['answer short question'], sayi: 5, birim: 'soru' },
        { ad: 'Speaking – Summarize Group Discussion', eslesen: ['summarize group discussion'], sayi: 2, birim: 'soru' },
        { ad: 'Speaking – Respond to a Situation', eslesen: ['respond to a situation'], sayi: 2, birim: 'soru' },
        W('Writing – Summarize Written Text', ['summarize written text'], 2),
        W('Writing – Essay', ['write essay', 'essay'], 1),
        { ad: 'Reading – R&W Fill in the Blanks', eslesen: ['reading & writing', 'r&w fill', 'reading and writing'], sayi: 5, birim: 'soru' },
        { ad: 'Reading – Multiple Choice (çoklu)', beceri: ['Reading'], eslesen: ['multiple answers', 'multiple choice, multiple', 'çoklu'], sayi: 2, birim: 'soru' },
        { ad: 'Reading – Reorder Paragraphs', eslesen: ['reorder'], sayi: 2, birim: 'soru' },
        { ad: 'Reading – Fill in the Blanks', beceri: ['Reading'], eslesen: ['fill in the blanks'], haric: ['reading & writing', 'reading and writing', 'r&w'], sayi: 4, birim: 'soru' },
        { ad: 'Reading – Multiple Choice (tek)', beceri: ['Reading'], eslesen: ['single answer', 'multiple choice, single', 'tek cevap'], sayi: 2, birim: 'soru' },
        { ad: 'Listening – Summarize Spoken Text', eslesen: ['summarize spoken text'], sayi: 1, birim: 'soru' },
        { ad: 'Listening – Multiple Choice', beceri: ['Listening'], eslesen: ['multiple choice'], sayi: 3, birim: 'soru' },
        { ad: 'Listening – Fill in the Blanks', beceri: ['Listening'], eslesen: ['fill in the blanks'], sayi: 2, birim: 'soru' },
        { ad: 'Listening – Highlight Correct Summary', eslesen: ['highlight correct summary'], sayi: 2, birim: 'soru' },
        { ad: 'Listening – Select Missing Word', eslesen: ['select missing word'], sayi: 2, birim: 'soru' },
        { ad: 'Listening – Highlight Incorrect Words', eslesen: ['highlight incorrect words'], sayi: 2, birim: 'soru' },
        { ad: 'Listening – Write from Dictation', eslesen: ['write from dictation'], sayi: 3, birim: 'soru' }
      ] }
    },

    // ===================================================================
    Linguaskill: {
      not: 'Linguaskill (General/Business). Gerçek sınavda Reading ve Listening uyarlamalıdır; burada sabit sayılar kullanılır.',
      kisa: { sure: 30, dinleme: 1, bolumler: [
        { ad: 'Reading – Read and Select', eslesen: ['read and select'], sayi: 3, birim: 'soru' },
        { ad: 'Reading – Gapped Sentences', eslesen: ['gapped sentences'], sayi: 3, birim: 'soru' },
        { ad: 'Reading – Multiple-choice Gap-fill', eslesen: ['multiple-choice gap-fill', 'multiple choice gap fill'], sayi: 3, birim: 'soru' },
        { ad: 'Reading – Open Gap-fill', eslesen: ['open gap-fill', 'open gap fill'], sayi: 3, birim: 'soru' },
        { ad: 'Listening – Listen and Select', eslesen: ['listen and select'], sayi: 4, birim: 'soru' },
        { ad: 'Listening – Extended Listening', eslesen: ['extended listening'], sayi: 1, birim: 'grup' },
        W('Writing – Part 1 E-posta (isteğe bağlı)', ['part 1', 'email', 'e-posta'], 1, true)
      ] },
      uzun: { sure: 75, dinleme: 1, bolumler: [
        { ad: 'Reading – Read and Select', eslesen: ['read and select'], sayi: 5, birim: 'soru' },
        { ad: 'Reading – Gapped Sentences', eslesen: ['gapped sentences'], sayi: 5, birim: 'soru' },
        { ad: 'Reading – Multiple-choice Gap-fill', eslesen: ['multiple-choice gap-fill', 'multiple choice gap fill'], sayi: 5, birim: 'soru' },
        { ad: 'Reading – Open Gap-fill', eslesen: ['open gap-fill', 'open gap fill'], sayi: 5, birim: 'soru' },
        { ad: 'Reading – Extended Reading', eslesen: ['extended reading'], sayi: 1, birim: 'grup' },
        { ad: 'Listening – Listen and Select', eslesen: ['listen and select'], sayi: 8, birim: 'soru' },
        { ad: 'Listening – Extended Listening', eslesen: ['extended listening'], sayi: 2, birim: 'grup' },
        W('Writing – Part 1 E-posta', ['part 1', 'email', 'e-posta'], 1),
        { ad: 'Speaking – Interview & Reading Aloud', beceri: ['Speaking'], eslesen: ['interview', 'reading aloud', 'part 1', 'part 2'], sayi: 2, birim: 'soru' }
      ] },
      tam: { sure: 150, dinleme: 1, bolumler: [
        { ad: 'Reading – Read and Select', eslesen: ['read and select'], sayi: 6, birim: 'soru' },
        { ad: 'Reading – Gapped Sentences', eslesen: ['gapped sentences'], sayi: 6, birim: 'soru' },
        { ad: 'Reading – Multiple-choice Gap-fill', eslesen: ['multiple-choice gap-fill', 'multiple choice gap fill'], sayi: 6, birim: 'soru' },
        { ad: 'Reading – Open Gap-fill', eslesen: ['open gap-fill', 'open gap fill'], sayi: 6, birim: 'soru' },
        { ad: 'Reading – Extended Reading', eslesen: ['extended reading'], sayi: 2, birim: 'grup' },
        { ad: 'Listening – Listen and Select', eslesen: ['listen and select'], sayi: 12, birim: 'soru' },
        { ad: 'Listening – Extended Listening', eslesen: ['extended listening'], sayi: 3, birim: 'grup' },
        W('Writing – Part 1 E-posta', ['part 1', 'email', 'e-posta'], 1),
        W('Writing – Part 2 Uzun Metin', ['part 2', 'report', 'essay', 'article'], 1),
        { ad: 'Speaking – 5 Bölüm', beceri: ['Speaking'], sayi: 5, birim: 'soru' }
      ] }
    },

    // ===================================================================
    YDS: {
      not: 'YDS: 80 soru / 180 dk (ÖSYM). Kısa ve uzun sürümler soru tipi oranlarını korur.',
      kisa: { sure: 45, dinleme: 1, bolumler: [O('kelime', 2), O('gramer', 4), O('cloze', 1, 'grup'), O('cumle', 3), O('cevEnTr', 1), O('cevTrEn', 1), O('okuma', 1, 'grup'), O('diyalog', 1), O('ilgisiz', 1)] },
      uzun: { sure: 90, dinleme: 1, bolumler: [O('kelime', 3), O('gramer', 5), O('cloze', 1, 'grup'), O('cumle', 5), O('cevEnTr', 2), O('cevTrEn', 1), O('okuma', 3, 'grup'), O('diyalog', 2), O('yakin', 2), O('parTam', 2), O('ilgisiz', 2)] },
      tam: { sure: 180, dinleme: 1, bolumler: [O('kelime', 6), O('gramer', 10), O('cloze', 2, 'grup'), O('cumle', 10), O('cevEnTr', 3), O('cevTrEn', 3), O('okuma', 5, 'grup'), O('diyalog', 5), O('yakin', 4), O('parTam', 4), O('ilgisiz', 5)] }
    },

    'YÖKDİL': {
      not: 'YÖKDİL: 80 soru / 180 dk (ÖSYM). Okuma: 5 parça × 3 soru.',
      kisa: { sure: 45, dinleme: 1, bolumler: [O('kelime', 2), O('gramer', 4), O('cloze', 1, 'grup'), O('cumle', 3), O('cevEnTr', 2), O('cevTrEn', 1), O('okuma', 1, 'grup'), O('parTam', 1), O('ilgisiz', 1)] },
      uzun: { sure: 90, dinleme: 1, bolumler: [O('kelime', 3), O('gramer', 7), O('cloze', 1, 'grup'), O('cumle', 5), O('cevEnTr', 3), O('cevTrEn', 3), O('okuma', 3, 'grup'), O('parTam', 3), O('ilgisiz', 3)] },
      tam: { sure: 180, dinleme: 1, bolumler: [O('kelime', 6), O('gramer', 14), O('cloze', 2, 'grup'), O('cumle', 11), O('cevEnTr', 6), O('cevTrEn', 6), O('okuma', 5, 'grup'), O('parTam', 6), O('ilgisiz', 6)] }
    },

    YDT: {
      not: 'YDT: 80 soru / 120 dk (ÖSYM).',
      kisa: { sure: 35, dinleme: 1, bolumler: [O('kelime', 2), O('gramer', 3), O('cloze', 1, 'grup'), O('cumle', 2), O('cevEnTr', 2), O('cevTrEn', 1), O('okuma', 1, 'grup'), O('diyalog', 1), O('durum', 1), O('ilgisiz', 1)] },
      uzun: { sure: 60, dinleme: 1, bolumler: [O('kelime', 3), O('gramer', 5), O('cloze', 1, 'grup'), O('cumle', 4), O('cevEnTr', 3), O('cevTrEn', 3), O('okuma', 2, 'grup'), O('diyalog', 2), O('durum', 2), O('yakin', 2), O('parTam', 2), O('ilgisiz', 2)] },
      tam: { sure: 120, dinleme: 1, bolumler: [O('kelime', 5), O('gramer', 10), O('cloze', 1, 'grup'), O('cumle', 8), O('cevEnTr', 6), O('cevTrEn', 6), O('okuma', 5, 'grup'), O('diyalog', 5), O('durum', 5), O('yakin', 5), O('parTam', 5), O('ilgisiz', 5)] }
    },

    // ===================================================================
    'Genel İngilizce (A1-C1)': {
      not: 'Genel İngilizce: beceri bazlı. Sorular A1\'den C1\'e yayılır.',
      kisa: { sure: 30, dinleme: 1, bolumler: [
        { ad: 'Grammar & Vocabulary', beceri: ['Grammar & Vocabulary'], sayi: 15, birim: 'soru' },
        { ad: 'Listening', beceri: ['Listening'], sayi: 4, birim: 'soru' },
        { ad: 'Reading', beceri: ['Reading'], sayi: 1, birim: 'grup' },
        W('Writing (isteğe bağlı)', null, 1, true)
      ] },
      uzun: { sure: 60, dinleme: 1, bolumler: [
        { ad: 'Grammar & Vocabulary', beceri: ['Grammar & Vocabulary'], sayi: 25, birim: 'soru' },
        { ad: 'Listening', beceri: ['Listening'], sayi: 8, birim: 'soru' },
        { ad: 'Reading', beceri: ['Reading'], sayi: 2, birim: 'grup' },
        W('Writing', null, 1)
      ] },
      tam: { sure: 90, dinleme: 1, bolumler: [
        { ad: 'Grammar & Vocabulary', beceri: ['Grammar & Vocabulary'], sayi: 30, birim: 'soru' },
        { ad: 'Listening', beceri: ['Listening'], sayi: 12, birim: 'soru' },
        { ad: 'Reading', beceri: ['Reading'], sayi: 3, birim: 'grup' },
        W('Writing', null, 2),
        { ad: 'Speaking', beceri: ['Speaking'], sayi: 2, birim: 'soru' }
      ] }
    }
  };

  // YÖKDİL yalnızca alanlarıyla listelenir (Fen / Sağlık / Sosyal); üçü aynı şablonu kullanır.
  const BB = {};
  Object.keys(B).forEach(k => {
    if (k !== 'YÖKDİL') BB[k] = B[k];
    if (k === 'iTEP') {
      // iTEP Business-Plus: Academic ile aynı bölüm yapısı, iş hayatı içerikli sorular
      BB['iTEP Business'] = Object.assign({}, B[k], { not: 'iTEP Business (Business-Plus formatı, iş hayatı içerikli). Kısa: Core\'un yarısı · Uzun: Business-Core · Tam: Business-Plus.' });
    }
    if (k === 'YÖKDİL') {
      ['Fen', 'Sağlık', 'Sosyal'].forEach(a => {
        BB['YÖKDİL ' + a] = Object.assign({}, B[k], { not: B[k].not.replace('YÖKDİL:', 'YÖKDİL ' + a + ':') });
      });
    }
  });

  const MODLAR = {
    kisa: 'Kısa Seviye Tespit',
    uzun: 'Uzun Seviye Tespit',
    tam: 'Tam Deneme'
  };

  /** Türkçe karakter ve büyük/küçük harf farkını kaldırır. */
  function norm(s) {
    return String(s || '')
      .toLocaleLowerCase('tr-TR')
      .replace(/ı/g, 'i').replace(/ç/g, 'c').replace(/ğ/g, 'g')
      .replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  /** Soru bu bölüme uyuyor mu? */
  function matches(q, bolum) {
    if (bolum.beceri && bolum.beceri.length) {
      const b = norm(q.beceri);
      if (!bolum.beceri.some(x => norm(x) === b)) return false;
    }
    const hay = norm(`${q.soru_tipi || ''} | ${q.seviye_konu || ''} | ${q.kazanim || ''}`);
    if (bolum.eslesen && bolum.eslesen.length && !bolum.eslesen.some(k => hay.includes(norm(k)))) return false;
    if (bolum.haric && bolum.haric.some(k => hay.includes(norm(k)))) return false;
    return true;
  }

  function exams() { return Object.keys(BB); }
  function get(exam, mod) { return BB[exam] && BB[exam][mod] ? BB[exam][mod] : null; }
  function note(exam) { return BB[exam] ? BB[exam].not : ''; }

  return { exams, get, note, matches, norm, MODLAR };
})();
