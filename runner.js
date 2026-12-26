/* ==========================================================================
   Bana İngilizce Lazım LMS — Test Çözme Ekranı (runner.js)
   - Soru haritası (cevaplı / boş / işaretli), tek tek soru gezinmesi
   - Süre: bitiş saati kaydedilir, yenileme/kopma süreyi sıfırlamaz; uyarılar + otomatik teslim
   - Cevaplar her değişimde tarayıcıya yazılır (yenileme/bağlantı kopmasında kayıp olmaz)
   - Soru bazlı süre, soru geçişleri, cevap değiştirme sayısı kaydı
   - Konuşma cevabı: tarayıcıda kayıt → Google Drive'a yüklenir, Sheets'e yalnızca dosya kimliği yazılır
   - Dinleme sorularında sınırlı dinleme hakkı (v5.1: hak ses kaydı başına sayılır;
     aynı kaydı paylaşan sorular tek hak kullanır. Oynat'a basınca hak düşer, geri sarma kapalı.
     Oynatıcı soru alanının üstünde sabittir: ortak sorular arasında geçerken ses kesilmez,
     gruptan çıkınca duraklar ve konumu korunur; sayfa yenilense de kaldığı yerden sürer.)
   ========================================================================== */

const TestRunner = (() => {
  const MAX_REC_SEC = 180;
  const DEFAULT_LISTEN_PLAYS = 2;

  let run = null;
  let tickTimer = null;
  let saveTimer = null;
  let recorder = null;
  let recStream = null;
  let recChunks = [];
  let recStartedAt = 0;
  let recTickTimer = null;
  let recQid = '';
  const blobs = {};          // soru_id -> Blob (yükleme başarısız olursa yeniden denemek için)

  // ---------- dil (yabancı sınavlarda İngilizce arayüz) ----------
  const EN_EXAMS = ['itep', 'toefl', 'ielts', 'pte', 'linguaskill'];
  function langFor(assignment, questions) {
    // v6.7: Öğretmen atamada dili seçtiyse o geçerli; "Otomatik" ise sınav türüne göre
    try {
      const m = JSON.parse((assignment && assignment.soru_veya_icerik_json) || '{}');
      if (m && (m.yonerge_dili === 'tr' || m.yonerge_dili === 'en')) return m.yonerge_dili;
    } catch (e) { /* düz metin */ }
    const exam = String((assignment && assignment.sinav_turu) || (questions && questions[0] && questions[0].sinav_turu) || '').toLowerCase();
    return EN_EXAMS.some(e => exam.includes(e)) ? 'en' : 'tr';
  }
  const I18N = {
    tr: {
      mapTitle: 'Soru Haritası', lgAns: 'Cevaplı', lgBlank: 'Boş', lgFlag: 'İşaretli',
      prev: '← Önceki', flag: '🚩 Sonra Bak', unflag: '🚩 İşareti Kaldır', next: 'Sonraki →', finish: 'Bitir ✓',
      submit: 'Testi Bitir ve Gönder', submitAgain: 'Tekrar Gönder',
      progress: (a, n, f) => `<strong>${a}</strong> / ${n} cevaplandı${f ? ` · <strong>${f}</strong> işaretli` : ''}`,
      qTitle: (i, n) => `Soru ${i} / ${n}`, qShort: i => `Soru ${i}`,
      prepTitle: 'Sınav hazırlanıyor', prepDesc: 'Sorular yükleniyor. Süreniz henüz başlamadı.', prepNote: 'Lütfen sayfayı yenilemeyin.',
      busyTitle: 'Cevaplarınız gönderiliyor', busySteps: ['Cevaplar toplandı', 'Ses kayıtları yükleniyor', 'Sunucuya kaydediliyor', 'Sonuç hazırlanıyor'],
      busyWarn: 'Lütfen bu sayfadan ayrılmayın ve sekmeyi kapatmayın.', busyNote: 'Bu işlem 10–20 saniye sürebilir.',
      hlDo: 'Vurgula', hlClear: 'Temizle', hlClearAll: 'Tümünü temizle', hlTip: 'Metni seçip sağ tıklayarak vurgulayabilirsiniz.',
      edCut: 'Kes', edPaste: 'Yapıştır', edUndo: 'Geri Al', edRedo: 'Yinele',
      passage: 'Parça', passGrow: 'Büyüt', passShrink: 'Küçült', ctwHint: 'Her kelimenin eksik harflerini yazın.', ctwCount: (k, n) => `${k} / ${n} kelime dolduruldu`,
      qTitleGroup: (r, n) => `Sorular ${r} / ${n}`, grpChoose: 'Seçin', grpHint: 'Her madde için listeden bir cevap seçin.', grpGapHint: 'Boşlukları doldurun.',
      multiPick: (k, n) => `${k} / ${n} seçildi`, multiFull: n => `En fazla ${n} seçenek işaretleyebilirsiniz. Değiştirmek için önce birini kaldırın.`,
      multiHint: n => `${n} seçenek işaretleyin · sıra önemli değil · ${n} puan`, ask: '💬 Hocaya Sor',
      typeHere: 'Yanıtınızı buraya yazın...', words: n => `${n} kelime`,
      listenUnlimited: '🎧 Bu testte dinleme hakkı sınırsız.',
      listenRule: (l, m) => `🎧 Dinleme hakkı: <strong>${l}</strong> / ${m} · Oynat'a bastığınızda bir hak kullanılır. Durdurabilirsiniz ama geri saramazsınız.`,
      groupBase: r => `🔗 Bu kayıt <strong>Soru ${r}</strong> için ortaktır.`,
      groupProgress: 'Kayıt kaldığı yerden devam eder; sorular arasında geçerken kesilmez.',
      groupBefore: 'Dinlemeden önce bu soruları okuyun; kayıt çalarken sorular arasında geçebilirsiniz.',
      groupDone: '🔗 Bu ortak kaydın dinlenmesi tamamlandı. Kalan soruları cevaplayabilirsiniz.',
      locked: '🔒 Bu kayıt için dinleme hakkınız doldu.',
      noRec: 'Henüz ses kaydı eklenmedi.', yourRec: 'Kaydınız', uploading: '☁ Yükleniyor…', uploaded: '☁ Kaydedildi',
      uploadFail: '⚠ Yüklenemedi', retry: 'Tekrar dene', reRecord: '🔁 Yeniden Kaydet', startRec: '🎙️ Kaydı Başlat',
      stopRec: '⏹ Kaydı Bitir', addFile: '📁 Ses Dosyası Ekle', notes: 'İsterseniz kısa not / transkript ekleyebilirsiniz...',
      noRecSupport: 'Tarayıcınız ses kaydını desteklemiyor; "Ses Dosyası Ekle" ile telefonunuzdaki kaydı yükleyebilirsiniz.',
      micDenied: 'Mikrofon izni verilmedi. Tarayıcı ayarlarından izin verin veya ses dosyası ekleyin.',
      tooShort: 'Kayıt çok kısa, tekrar deneyin.', fileTooBig: 'Ses dosyası 9 MB altında olmalıdır.',
      uploadFailToast: 'Ses kaydı yüklenemedi. "Tekrar dene" ile yeniden gönderin.',
      last5: '⏳ Son 5 dakika kaldı. Boş soruları kontrol edin.',
      last1: '⚠ Son 1 dakika! Süre dolunca testiniz otomatik teslim edilecek.',
      timeUp: 'Süre doldu, testiniz teslim ediliyor.',
      expired: 'Test süresi dolmuştu; kayıtlı cevaplarınız teslim ediliyor.',
      resumed: 'Kaldığınız yerden devam ediyorsunuz. Süre geçen zamandan düşülür.',
      confirmTitle: 'Testi teslim etmek üzeresiniz',
      confirmStats: (r, a, n) => `Kalan süre: <strong>${r}</strong> · Cevaplanan: <strong>${a}</strong> / ${n}`,
      blankQs: n => `Boş sorular (${n}):`, flaggedQs: n => `İşaretli sorular (${n}):`,
      audioErr: '⚠ Bir ses kaydınız yüklenemedi! Geri dönüp “Tekrar dene”ye basın; aksi halde hocanız kaydınızı göremez.',
      audioUploading: '☁ Ses kaydınız hâlâ yükleniyor; teslim sırasında beklenecek.',
      noChange: 'Teslimden sonra cevaplarınızı değiştiremezsiniz.', back: 'Geri Dön', yesSubmit: 'Evet, Teslim Et',
      saving: 'Kaydediliyor...',
      submitFail: e => `⚠ Teslim edilemedi: ${e}. Cevaplarınız cihazınızda saklandı; "Tekrar Gönder" ile deneyin.`, conn: 'bağlantı sorunu'
    },
    en: {
      mapTitle: 'Question Map', lgAns: 'Answered', lgBlank: 'Unanswered', lgFlag: 'Flagged',
      prev: '← Back', flag: '🚩 Review Later', unflag: '🚩 Remove Flag', next: 'Next →', finish: 'Finish ✓',
      submit: 'Finish and Submit', submitAgain: 'Submit Again',
      progress: (a, n, f) => `<strong>${a}</strong> / ${n} answered${f ? ` · <strong>${f}</strong> flagged` : ''}`,
      qTitle: (i, n) => `Question ${i} of ${n}`, qShort: i => `Question ${i}`,
      prepTitle: 'Preparing your test', prepDesc: 'Loading questions. Your time has not started yet.', prepNote: 'Please do not refresh the page.',
      busyTitle: 'Submitting your answers', busySteps: ['Answers collected', 'Uploading recordings', 'Saving to the server', 'Preparing your result'],
      busyWarn: 'Please do not leave or close this page.', busyNote: 'This may take 10–20 seconds.',
      hlDo: 'Highlight', hlClear: 'Clear', hlClearAll: 'Clear all', hlTip: 'Select text and right-click to highlight.',
      edCut: 'Cut', edPaste: 'Paste', edUndo: 'Undo', edRedo: 'Redo',
      passage: 'Passage', passGrow: 'Expand', passShrink: 'Collapse', ctwHint: 'Type the missing letters of each word.', ctwCount: (k, n) => `${k} / ${n} words completed`,
      qTitleGroup: (r, n) => `Questions ${r} of ${n}`, grpChoose: 'Choose', grpHint: 'Choose one answer from the list for each item.', grpGapHint: 'Fill in the gaps.',
      multiPick: (k, n) => `${k} / ${n} selected`, multiFull: n => `You can choose only ${n} options. Remove one first to change your answer.`,
      multiHint: n => `Choose ${n} options · any order · ${n} marks`, ask: '💬 Ask Teacher',
      typeHere: 'Type your answer here...', words: n => `${n} words`,
      listenUnlimited: '🎧 You can listen to recordings as many times as you like in this test.',
      listenRule: (l, m) => `🎧 Plays left: <strong>${l}</strong> / ${m} · One play is used when you press Play. You can pause, but you cannot rewind.`,
      groupBase: r => `🔗 This recording is for <strong>Questions ${r}</strong>.`,
      groupProgress: 'It continues from where it stopped and keeps playing while you move between these questions.',
      groupBefore: 'Read these questions before you listen. You can move between them while the recording plays.',
      groupDone: '🔗 The recording has finished. You can answer the remaining questions.',
      locked: '🔒 You have no plays left for this recording.',
      noRec: 'No recording yet.', yourRec: 'Your recording', uploading: '☁ Uploading…', uploaded: '☁ Saved',
      uploadFail: '⚠ Upload failed', retry: 'Try again', reRecord: '🔁 Record Again', startRec: '🎙️ Start Recording',
      stopRec: '⏹ Stop Recording', addFile: '📁 Upload Audio File', notes: 'Optional: add short notes or a transcript...',
      noRecSupport: 'Your browser does not support recording. Use "Upload Audio File" to upload a recording from your phone.',
      micDenied: 'Microphone access was blocked. Allow it in your browser settings or upload an audio file. (Mikrofon izni verilmedi: tarayıcı ayarlarından izin verin.)',
      tooShort: 'The recording is too short. Please try again.', fileTooBig: 'The audio file must be smaller than 9 MB.',
      uploadFailToast: 'Your recording could not be uploaded. Press "Try again".',
      last5: '⏳ 5 minutes left. Check any unanswered questions.',
      last1: '⚠ 1 minute left! Your test will be submitted automatically when time runs out.',
      timeUp: 'Time is up. Your test is being submitted.',
      expired: 'Your time had already run out. Your saved answers are being submitted.',
      resumed: 'You are continuing where you left off. The timer kept running while you were away.',
      confirmTitle: 'You are about to submit your test',
      confirmStats: (r, a, n) => `Time left: <strong>${r}</strong> · Answered: <strong>${a}</strong> / ${n}`,
      blankQs: n => `Unanswered questions (${n}):`, flaggedQs: n => `Flagged questions (${n}):`,
      audioErr: '⚠ One of your recordings was not uploaded! Go back and press “Try again”, or your teacher will not receive it.',
      audioUploading: '☁ Your recording is still uploading. Submission will wait for it.',
      noChange: 'You cannot change your answers after you submit.', back: 'Go Back', yesSubmit: 'Yes, Submit',
      saving: 'Submitting...',
      submitFail: e => `⚠ Submission failed: ${e}. Your answers are saved on this device. Press "Submit Again".`, conn: 'connection problem'
    }
  };
  function t(key, ...args) {
    const d = I18N[(run && run.lang) || 'tr'];
    const v = d[key] !== undefined ? d[key] : I18N.tr[key];
    return typeof v === 'function' ? v(...args) : v;
  }

  // ---------- yardımcılar ----------
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const escAttr = s => esc(s).replace(/`/g, '&#96;');
  const parse = (raw, fb) => { try { const v = JSON.parse(raw || ''); return v === null || v === undefined ? fb : v; } catch { return fb; } };
  const mmss = sec => {
    const s = Math.max(0, Math.round(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };
  const wordCount = t => String(t || '').trim().split(/\s+/).filter(Boolean).length;
  const user = () => App.getEffectiveUser();
  const storageKey = odevId => `bil_run_${(user()?.kullanici_adi || 'x')}_${odevId}`;

  function isSpeakingQ(q) {
    const s = `${q.beceri || ''} ${q.soru_tipi || ''}`.toLowerCase();
    return s.includes('speaking') || s.includes('konuşma') || s.includes('konusma');
  }
  function isListeningQ(q) {
    const s = `${q.beceri || ''} ${q.soru_tipi || ''}`.toLowerCase();
    return s.includes('listening') || s.includes('dinleme');
  }
  function optionsOf(q) { return parse(q.secenekler_json, []); }

  // ---------- v6.8: birleşik çoklu seçim ("Choose TWO/THREE letters") ----------
  // Tek satır = N soru numarası. Doğru cevap listesinde N şık olur; sıra önemsizdir, her doğru şık 1 puan.
  const MULTI_RE = /\bchoose\s+(two|three|four|five|2|3|4|5)\s+(letters?|answers?|options?)\b|\b(iki|üç|dört|beş)\s+(seçenek|şık|harf)\w*\s+(seçin|işaretleyin)/i;
  function multiCountOf(q) {
    if (!q) return 0;
    const corr = parse(q.dogru_cevap_json, []);
    if (optionsOf(q).length < 3 || !Array.isArray(corr) || corr.length < 2) return 0;
    return MULTI_RE.test(String(q.soru_kok || '')) ? corr.length : 0;
  }
  function multiVals(q) {
    const v = parse(run.answers[q.soru_id], null);
    return Array.isArray(v) ? v : [];
  }
  // ---------- v7.0: TOEFL "Complete the Words" (eksik harfli kelimeler) ----------
  // Parçada "ma__ (1)" biçiminde N boşluk + doğru cevapta N kelime → N puanlık tek blok.
  const CTW_RE = /([A-Za-zÀ-ÖØ-öø-ÿ]*)(_+)\s*\((\d+)\)/g;
  function passageText(q) {
    return App.splitMedia(q.ust_metin_veya_ses).filter(p => App.mediaTypeOf(p) === 'text').map(p => App.mediaContentOf(p)).join('\n');
  }
  function ctwInfo(q) {
    if (!q) return null;
    run._ctw = run._ctw || {};
    if (run._ctw[q.soru_id] !== undefined) return run._ctw[q.soru_id];
    let info = null;
    const corr = parse(q.dogru_cevap_json, []);
    if (!optionsOf(q).length && Array.isArray(corr) && corr.length >= 2 && !isSpeakingQ(q)) {
      const m = Array.from(passageText(q).matchAll(CTW_RE));
      if (m.length === corr.length) info = { k: corr.length, pre: m.map(x => x[1]), us: m.map(x => x[2].length), corr: corr.map(String) };
    }
    run._ctw[q.soru_id] = info;
    return info;
  }
  function ctwCountOf(q) { const i = ctwInfo(q); return i ? i.k : 0; }
  function ctwVals(q) {
    const v = parse(run.answers[q.soru_id], null);
    return Array.isArray(v) ? v : [];
  }
  function itemCountOf(q) { return multiCountOf(q) || ctwCountOf(q) || 1; }

  // ---------- v7.0: cloze / paragraf boşlukları ----------
  function clozeNumOf(q) {
    const s = String(q.soru_kok || '');
    const m = s.match(/\((\d+)\)\s*numaral/i) || s.match(/\bblank\s*\(?(\d+)\)?/i) || s.match(/\((\d+)\)\s*(?:numbered\s+)?(?:blank|gap)/i);
    return m ? Number(m[1]) : 0;
  }
  /** Parça HTML'inde (kaçışlı metin) boşlukları işaretle: geçerli boşluk sarı, cevaplananlar dolu. */
  function decoratePassage(html, q) {
    const n = clozeNumOf(q);
    const raw = String(q.ust_metin_veya_ses || '').trim();
    const filled = {};
    if (n) run.questions.forEach(o => {
      const k = clozeNumOf(o);
      if (k && String(o.ust_metin_veya_ses || '').trim() === raw && run.answers[o.soru_id]) filled[k] = run.answers[o.soru_id];
    });
    let hit = false;
    let out = html.replace(/\((\d+)\)\s*-{2,}/g, (m0, d) => {
      const k = Number(d);
      const ans = filled[k];
      const inner = ans ? `(${k}) <span class="cz-fill">${esc(ans)}</span>` : `(${k}) ----`;
      if (k === n) { hit = true; return `<mark class="cz-cur">${inner}</mark>`; }
      return ans ? `<span class="cz-done">${inner}</span>` : inner;
    });
    // Numarasız tek boşluk (paragraf tamamlama): onu işaretle
    if (!hit && !n) {
      const cnt = (out.match(/-{4,}/g) || []).length;
      if (cnt === 1) out = out.replace(/-{4,}/, m0 => `<mark class="cz-cur">${m0}</mark>`);
    }
    return out;
  }
  function ctwPassage(html, q) {
    const info = ctwInfo(q);
    const vals = ctwVals(q);
    let i = 0;
    return html.replace(CTW_RE, (m0, pre, us, d) => {
      const k = i++;
      if (k >= info.k) return m0;
      const w = Math.max(us.length, 2) + 1.2;
      return `<span class="ctw-w">${pre}<input class="ctw-in" type="text" data-k="${k}" value="${escAttr(vals[k] || '')}" maxlength="${us.length + 6}" style="width:${w}ch" autocomplete="off" autocapitalize="off" spellcheck="false" oninput="TestRunner.ctwTyped(${k}, this.value)" aria-label="${escAttr(t('qShort', d))}" /><sup class="ctw-no">${esc(d)}</sup></span>`;
    });
  }
  function mediaHtml(parts, q, ctw) {
    // Metin parçaları süslenir, diğer medya (görsel, ses, video) olduğu gibi
    return parts.map(p => {
      const h = App.renderMediaPlayerHtml(p, false, { lang: run.lang });
      if (App.mediaTypeOf(p) !== 'text') return h;
      return ctw ? ctwPassage(h, q) : decoratePassage(h, q);
    }).join('');
  }

  /** Her sorunun ekranda gösterilen numara aralığı (çoklu seçim N numara kaplar). */
  function buildNumbering() {
    let n = 0;
    run.nums = run.questions.map(q => {
      const k = itemCountOf(q);
      const r = { a: n + 1, b: n + k, k };
      n += k;
      return r;
    });
    run.totalItems = n;
    buildGroups();
  }
  // ---------- v6.9: ortak yönergeli soru setleri tek ekranda ----------
  // "Questions 16–20 · … — Old Orchard" biçiminde, yönerge kısmı (— öncesi), şıkları ve medyası aynı olan
  // ardışık sorular bir grup olur. Her soru ayrı puanlanır; yalnızca ekranda birlikte gösterilir.
  const GROUP_MAX = 15;
  function stemParts(q) {
    const s = String(q.soru_kok || '');
    const i = s.indexOf(' — ');
    if (i < 15) return null;
    return { head: s.slice(0, i).trim(), item: s.slice(i + 3).trim() };
  }
  function groupable(q) {
    if (!q || multiCountOf(q) || ctwCountOf(q) || isSpeakingQ(q)) return false;
    if (!optionsOf(q).length && /writing|yazma/i.test(q.beceri || '')) return false;
    return Boolean(stemParts(q) && stemParts(q).item);
  }
  function sameSet(a, b) {
    const pa = stemParts(a), pb = stemParts(b);
    return Boolean(pa && pb && pa.head === pb.head &&
      String(a.sinav_turu || '') === String(b.sinav_turu || '') &&
      JSON.stringify(optionsOf(a)) === JSON.stringify(optionsOf(b)) &&
      String(a.ust_metin_veya_ses || '').trim() === String(b.ust_metin_veya_ses || '').trim());
  }
  function buildGroups() {
    const qs = run.questions;
    run.grp = qs.map(() => null);
    for (let i = 0; i < qs.length; i++) {
      if (!groupable(qs[i])) continue;
      let e = i;
      while (e + 1 < qs.length && e - i + 1 < GROUP_MAX && groupable(qs[e + 1]) && sameSet(qs[i], qs[e + 1])) e++;
      if (e > i) { const g = { s: i, e }; for (let k = i; k <= e; k++) run.grp[k] = g; i = e; }
    }
  }
  function grpOf(i) { return (run.grp && run.grp[i]) || null; }
  function leaderIdx(i) { const g = grpOf(i); return g ? g.s : i; }
  function endIdx(i) { const g = grpOf(i); return g ? g.e : i; }
  function pageLabel(i) {
    const g = grpOf(i);
    return g ? `${run.nums[g.s].a}–${run.nums[g.e].b}` : numLabel(i);
  }

  function numLabel(i) {
    const r = run.nums && run.nums[i];
    if (!r) return String(i + 1);
    return r.k > 1 ? `${r.a}–${r.b}` : String(r.a);
  }
  function answeredItems(q) {
    const k = multiCountOf(q);
    if (k) return Math.min(k, multiVals(q).length);
    const c = ctwCountOf(q);
    if (c) return ctwVals(q).slice(0, c).filter(v => String(v || '').trim()).length;
    return isAnswered(q) ? 1 : 0;
  }

  // ---------- dinleme kaydı kimliği ----------
  /** Sorunun ses kaydını tanımlayan anahtar (Drive kimliği / adres). Ses yoksa soru kimliği. */
  function audioKeyOf(q) {
    if (!q) return '';
    if (q._audioKey !== undefined) return q._audioKey;
    let key = '';
    App.splitMedia(q.ust_metin_veya_ses).some(part => {
      if (App.mediaTypeOf(part) !== 'audio') return false;
      const content = App.mediaContentOf(part);
      key = App.extractDriveFileId(content) || content.slice(0, 200);
      return true;
    });
    q._audioKey = key ? 'a:' + key : 'q:' + q.soru_id;
    return q._audioKey;
  }
  function isUnlimited() { return !isFinite(run.listenMax); }
  function playsOf(q) {
    return Math.max(run.plays[audioKeyOf(q)] || 0, run.plays[q.soru_id] || 0);
  }
  /** Aynı kaydı paylaşan soruların numaraları (1'den başlar). */
  function sharedNumbers(q) {
    const key = audioKeyOf(q);
    if (!key.startsWith('a:')) return [];
    return run.questions.map((x, i) => (audioKeyOf(x) === key ? i + 1 : 0)).filter(Boolean);
  }
  function rangeText(nums) {
    if (!nums.length) return '';
    const contiguous = nums.every((n, i) => i === 0 || n === nums[i - 1] + 1);
    return contiguous && nums.length > 2 ? `${nums[0]}–${nums[nums.length - 1]}` : nums.join(', ');
  }
  /** Medyayı ses ve ses-dışı olarak ayırır (ses sabit oynatıcıya gider). */
  function splitAudioMedia(q) {
    const parts = App.splitMedia(q.ust_metin_veya_ses);
    const audio = parts.find(p => App.mediaTypeOf(p) === 'audio') || '';
    const rest = parts.filter(p => p !== audio);
    return { audio, rest: App.joinMedia(rest) };
  }
  /** Dinleme hakkı uygulanan soru: Listening becerisi veya sesli yönergesi olan her soru
   *  (ör. Speaking içindeki Listen and Repeat, PTE Repeat Sentence). */
  function isLimitedAudioQ(q) {
    if (!q) return false;
    if (q._limitedAudio !== undefined) return q._limitedAudio;
    q._limitedAudio = isListeningQ(q) || Boolean(splitAudioMedia(q).audio);
    return q._limitedAudio;
  }
  /** Sayaç yalnızca sorunun ses kaydını (sabit oynatıcı) izler; öğrencinin kendi kaydı sayılmaz. */
  function isPromptAudio(a) { return Boolean(a && a.closest && a.closest('#runAudioDock')); }
  function listenRuleHtml(q) {
    if (isUnlimited()) return t('listenUnlimited');
    const left = Math.max(0, run.listenMax - playsOf(q));
    return t('listenRule', left, run.listenMax);
  }
  function curQ() { return run ? run.questions[run.idx] : null; }

  // ---------- kalıcılık ----------
  function snapshot() {
    flushCurrent();
    return {
      v: 1,
      startedAt: run.startedAt,
      deadline: run.deadline,
      limitMin: run.limitMin,
      idx: run.idx,
      answers: run.answers,
      flags: run.flags,
      hl: run.hl || {},
      qTime: run.qTime,
      visits: run.visits,
      changes: run.changes,
      transitions: run.transitions,
      plays: run.plays,
      pos: run.pos,
      cihaz: run.cihaz,
      audio: Object.fromEntries(Object.entries(run.audio).map(([k, v]) => [k, {
        file_id: v.file_id || '', dur: v.dur || 0, label: v.label || '', mime: v.mime || '', error: Boolean(v.error && !v.file_id)
      }]))
    };
  }

  function saveNow() {
    if (!run) return;
    try { localStorage.setItem(storageKey(run.assignment.odev_id), JSON.stringify(snapshot())); } catch { /* dolu depolama */ }
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 350);
  }

  function readSaved(odevId) {
    const st = parse(localStorage.getItem(storageKey(odevId)), null);
    return st && st.v === 1 ? st : null;
  }

  function clearSaved(odevId) {
    try { localStorage.removeItem(storageKey(odevId)); } catch { /* yok say */ }
  }

  /** Test listesi için: bu test için yarım kalmış oturum var mı? */
  function savedInfo(odevId) {
    const st = readSaved(odevId);
    if (!st) return null;
    const remaining = Math.round((st.deadline - Date.now()) / 1000);
    return { remaining, expired: remaining <= 0, answered: Object.values(st.answers || {}).filter(v => String(v || '').trim()).length };
  }

  // ---------- zaman ölçümü ----------
  function flushCurrent() {
    if (!run || !run.curEnterAt) return;
    const q = curQ();
    if (!q) return;
    const now = Date.now();
    const g = grpOf(run.idx);
    const members = g ? run.questions.slice(g.s, g.e + 1) : [q];
    const share = (now - run.curEnterAt) / 1000 / members.length;
    members.forEach(m => { run.qTime[m.soru_id] = (run.qTime[m.soru_id] || 0) + share; });
    run.curEnterAt = now;
  }

  function enterQuestion(newIdx, isFirst) {
    stopRecordingIfAny();
    flushCurrent();
    if (run.dockKey) rememberDockPos();
    run.idx = leaderIdx(Math.max(0, Math.min(run.questions.length - 1, newIdx)));
    const q = curQ();
    run.curEnterAt = Date.now();
    run.questions.slice(run.idx, endIdx(run.idx) + 1).forEach(m => { run.visits[m.soru_id] = (run.visits[m.soru_id] || 0) + 1; });
    if (!isFirst) {
      run.transitions.push([run.idx + 1, Math.round((Date.now() - run.startedAt) / 1000)]);
      if (run.transitions.length > 150) run.transitions.shift();
    } else if (!run.transitions.length) {
      run.transitions.push([run.idx + 1, Math.round((Date.now() - run.startedAt) / 1000)]);
    }
    renderQuestion();
    renderMap();
    scheduleSave();
  }

  // ---------- başlatma ----------
  function listenMaxOf(meta) {
    // audio_max_plays: 0 = sınırsız, >0 = hak sayısı, yoksa (eski ödevler) varsayılan
    return String(meta.audio_max_plays) === '0' ? Infinity
      : (Number(meta.audio_max_plays) > 0 ? Number(meta.audio_max_plays) : DEFAULT_LISTEN_PLAYS);
  }

  /** precheck: undefined → gerekirse önce sınav öncesi kontrol ekranı; nesne → kontrol sonucu. */
  function start(assignment, isPlacement, precheck) {
    const meta = parse(assignment.soru_veya_icerik_json, {});
    const qIds = meta.question_ids || [];
    if (App.needsFull(qIds)) {      // yönetici hafif listesi: tam soruları çekip yeniden başlat
      showPreparing(assignment, qIds);
      App.ensureFull(qIds).then(() => start(assignment, isPlacement, precheck));
      return;
    }
    let questions = qIds.map(id => App.state.questions.find(q => q.soru_id === id)).filter(Boolean);
    // v6.8: panel hâlâ yükleniyorsa (ör. yeni atanan sınav) bekle, sonra yeniden dene
    if (questions.length < qIds.length && App.isRefreshing() && !start._waiting) {
      showPreparing(assignment, qIds);
      start._waiting = true;
      App.whenIdle().then(() => { start._waiting = false; start(assignment, isPlacement, precheck); });
      return;
    }
    if (!questions.length) { hidePreparing(); return App.showToast('Bu teste ait soru bulunamadı.'); }

    const limitMin = Number(meta.duration_min) || 30;
    const saved = readSaved(assignment.odev_id);

    if (typeof PreCheck !== 'undefined') {
      if (!saved && precheck === undefined) {
        // Yeni sınav: süre, öğrenci "Sınava Başla"ya basınca başlar
        return PreCheck.open({
          assignment, questions, limitMin,
          lang: langFor(assignment, questions),
          listenMax: listenMaxOf(meta),
          onStart: res => start(assignment, isPlacement, res || null)
        });
      }
      if (saved) {
        // Yarım kalan sınav: kontrol ekranı yok, sesler arka planda hazırlanır
        try { App.preloadDriveAudio(PreCheck.needs(questions).driveIds); } catch (e) { /* yok say */ }
      }
    }

    run = {
      assignment, questions, isPlacement: Boolean(isPlacement), meta,
      lang: langFor(assignment, questions),
      limitMin,
      listenMax: listenMaxOf(meta),
      cihaz: precheck || saved?.cihaz || null,
      startedAt: saved?.startedAt || Date.now(),
      deadline: saved?.deadline || (Date.now() + limitMin * 60000),
      idx: 0,
      answers: saved?.answers || {},
      flags: saved?.flags || {},
      hl: saved?.hl || {},
      qTime: saved?.qTime || {},
      visits: saved?.visits || {},
      changes: saved?.changes || {},
      transitions: saved?.transitions || [],
      plays: saved?.plays || {},
      pos: saved?.pos || {},          // ses anahtarı -> devam eden dinlemenin konumu (sn)
      dockKey: '',
      audio: {},
      curEnterAt: 0,
      submitting: false,
      warned5: false,
      warned1: false,
      resumed: Boolean(saved)
    };
    Object.entries(saved?.audio || {}).forEach(([k, v]) => { run.audio[k] = Object.assign({}, v); });
    buildNumbering();

    if (run.deadline <= Date.now()) {
      // Süre biz yokken dolmuş: kayıtlı cevaplarla teslim et
      showRunnerShell();
      App.showToast(t('expired'));
      return submit(true);
    }

    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('visibilitychange', onVisibility);
    showRunnerShell();
    buildShell();
    enterQuestion(Math.min(saved?.idx || 0, questions.length - 1), true);
    startTick();
    if (saved) App.showToast(t('resumed'));
  }

  function langOfAssignment(assignment, qIds) {
    const qs = (qIds || []).slice(0, 3).map(id => App.state.questions.find(q => q.soru_id === id)).filter(Boolean);
    return langFor(assignment, qs);
  }
  function showPreparing(assignment, qIds) {
    const runner = document.getElementById('stuActiveRunner');
    if (!runner || run) return;
    const L = I18N[langOfAssignment(assignment, qIds)] || I18N.tr;
    runner.style.display = 'block';
    document.getElementById('runnerTitle').textContent = assignment.baslik || 'Test';
    const timer = document.getElementById('runnerTimer');
    if (timer) timer.textContent = '⏱ —';
    const sub = document.getElementById('runnerSubmitBtn');
    if (sub) sub.style.display = 'none';
    document.getElementById('runnerQuestionsBody').innerHTML = `
      <div class="run-preparing" role="status" aria-live="polite">
        <span class="bil-spin big" aria-hidden="true"></span>
        <h4>${L.prepTitle}</h4>
        <p>${L.prepDesc}</p>
        <p style="font-size:0.85rem;">${L.prepNote}</p>
      </div>`;
    runner.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function hidePreparing() {
    if (run) return;
    const runner = document.getElementById('stuActiveRunner');
    if (runner && runner.querySelector('.run-preparing')) runner.style.display = 'none';
  }

  function showRunnerShell() {
    document.getElementById('stuActiveRunner').style.display = 'block';
    // Büyük harf dönüşümü (ör. QUESTION MAP) doğru dil kuralıyla yapılsın
    document.getElementById('stuActiveRunner').setAttribute('lang', run.lang === 'en' ? 'en' : 'tr');
    document.getElementById('runnerTitle').textContent = run.assignment.baslik;
    document.getElementById('runnerResultBox').innerHTML = '';
    const runner = document.getElementById('stuActiveRunner');
    runner.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function beforeUnload(e) {
    if (run) { if (!run.submitting) saveNow(); e.preventDefault(); e.returnValue = ''; }
  }

  function onVisibility() {
    if (document.hidden && run) saveNow();
  }

  // ---------- iskelet ----------
  function buildShell() {
    const body = document.getElementById('runnerQuestionsBody');
    body.innerHTML = `
      <div id="runBanner" class="run-banner" style="display:none;"></div>
      <div class="run-layout">
        <aside class="run-map-wrap">
          <div class="run-map-title">${t('mapTitle')}</div>
          <div id="runMap" class="run-map"></div>
          <div class="run-legend">
            <span><i class="lg lg-ans"></i>${t('lgAns')}</span>
            <span><i class="lg lg-blank"></i>${t('lgBlank')}</span>
            <span><i class="lg lg-flag"></i>${t('lgFlag')}</span>
          </div>
          <div id="runProgress" class="run-progress"></div>
        </aside>
        <section class="run-main">
          <div id="runAudioDock" class="run-audio-dock" style="display:none;"></div>
          <div id="runQuestion"></div>
          <div class="run-nav">
            <button type="button" id="runPrev" class="btn-secondary" onclick="TestRunner.prev()">${t('prev')}</button>
            <button type="button" id="runFlagBtn" class="btn-secondary" onclick="TestRunner.toggleFlag()">${t('flag')}</button>
            <button type="button" id="runNext" class="btn-primary" onclick="TestRunner.next()">${t('next')}</button>
          </div>
        </section>
      </div>
      <div id="runConfirm" class="run-confirm" style="display:none;"></div>`;

    // Dinleme hakkı sayacı (play olayı kabarcıklanmaz → capture)
    body.addEventListener('play', onAudioPlay, true);
    body.addEventListener('ended', onAudioEnded, true);
    body.addEventListener('timeupdate', onAudioTime, true);
    body.addEventListener('seeking', onAudioSeek, true);

    const submitBtn = document.getElementById('runnerSubmitBtn');
    if (submitBtn) {
      submitBtn.style.display = '';
      submitBtn.disabled = false;
      submitBtn.textContent = t('submit');
      submitBtn.setAttribute('onclick', 'TestRunner.askFinish()');
    }
  }

  // ---------- render ----------
  function isAnswered(q) {
    const v = run.answers[q.soru_id];
    if (String(v || '').trim()) return true;
    const au = run.audio[q.soru_id];
    return Boolean(au && (au.file_id || au.local));
  }

  function renderMap() {
    const map = document.getElementById('runMap');
    if (!map || !run) return;
    map.innerHTML = run.questions.map((q, i) => {
      const g = grpOf(i);
      if (g && i !== g.s) return '';
      if (g) {
        const members = run.questions.slice(g.s, g.e + 1);
        const got = members.filter(isAnswered).length;
        const gcls = ['run-dot', 'wide'];
        if (got === members.length) gcls.push('ans'); else if (got) gcls.push('part');
        const fl = members.some(m => run.flags[m.soru_id]);
        if (fl) gcls.push('flag');
        if (run.idx === g.s) gcls.push('cur');
        const lab = pageLabel(i);
        return `<button type="button" class="${gcls.join(' ')}" onclick="TestRunner.go(${i})" title="${t('qShort', lab)}">${lab}<small class="run-dot-sub">${got}/${members.length}</small>${fl ? '<span class="fl">⚑</span>' : ''}</button>`;
      }
      const cls = ['run-dot'];
      const k = itemCountOf(q) > 1 ? itemCountOf(q) : 0;
      const got = k ? answeredItems(q) : 0;
      if (k ? got >= k : isAnswered(q)) cls.push('ans');
      else if (k && got) cls.push('part');
      if (k) cls.push('wide');
      if (run.flags[q.soru_id]) cls.push('flag');
      if (i === run.idx) cls.push('cur');
      const label = numLabel(i);
      return `<button type="button" class="${cls.join(' ')}" onclick="TestRunner.go(${i})" title="${t('qShort', label)}">${label}${k ? `<small class="run-dot-sub">${got}/${k}</small>` : ''}${run.flags[q.soru_id] ? '<span class="fl">⚑</span>' : ''}</button>`;
    }).join('');

    const answered = run.questions.reduce((s, q) => s + answeredItems(q), 0);
    const flagged = run.questions.filter(q => run.flags[q.soru_id]).length;
    const prog = document.getElementById('runProgress');
    if (prog) {
      const pct = Math.round((answered / run.totalItems) * 100);
      prog.innerHTML = `
        <div class="run-bar"><div style="width:${pct}%"></div></div>
        <div>${t('progress', answered, run.totalItems, flagged)}</div>`;
    }

    const layoutEl = document.querySelector('#runnerQuestionsBody .run-layout');
    if (layoutEl && layoutEl.classList.contains('split-mode')) {
      const curDot = map.querySelector('.run-dot.cur');
      if (curDot) map.scrollLeft = Math.max(0, curDot.offsetLeft - map.clientWidth / 2);
    }
    const prev = document.getElementById('runPrev');
    const next = document.getElementById('runNext');
    if (prev) prev.disabled = run.idx === 0;
    if (next) {
      const last = endIdx(run.idx) === run.questions.length - 1;
      next.textContent = last ? t('finish') : t('next');
      next.setAttribute('onclick', last ? 'TestRunner.askFinish()' : 'TestRunner.next()');
    }
    const fb = document.getElementById('runFlagBtn');
    const q = curQ();
    if (fb && q) {
      const on = run.questions.slice(run.idx, endIdx(run.idx) + 1).some(m => run.flags[m.soru_id]);
      fb.textContent = on ? t('unflag') : t('flag');
      fb.className = on ? 'btn-accent' : 'btn-secondary';
    }
  }

  const SPLIT_MIN = 380;
  function _hideHl() { try { hideHlMenu(); } catch { /* yok say */ } }     // bu uzunluktan uzun parçalar solda sabit panelde gösterilir
  function renderQuestion() {
    const box = document.getElementById('runQuestion');
    const q = curQ();
    if (!box || !q) return;
    // Gezinme düğmeleri bölünmüş görünümde sağ sütuna taşınır; yeniden çizmeden önce yerine al
    const navEl = document.querySelector('#runnerQuestionsBody .run-nav');
    const mainEl = document.querySelector('#runnerQuestionsBody .run-main');
    if (navEl && mainEl && navEl.parentElement !== mainEl) mainEl.appendChild(navEl);
    _hideHl();
    const oldBody = document.getElementById('runPassageBody');
    const oldKey = run.passKey;
    const oldScroll = oldBody ? oldBody.scrollTop : 0;
    const opts = optionsOf(q);
    const speaking = isSpeakingQ(q);
    const cur = run.answers[q.soru_id] || '';
    const total = run.totalItems;
    const multiK = multiCountOf(q);

    let input = '';
    if (multiK) {
      const sel = multiVals(q);
      input = `<div class="run-multi-hint">${t('multiHint', multiK)}</div>
        <div class="options-list">${opts.map((o, i) => `
        <label class="option-item ${sel.includes(o) ? 'selected' : ''}">
          <input type="checkbox" value="${i}" ${sel.includes(o) ? 'checked' : ''} onchange="TestRunner.toggleMulti(${i}, this)" />
          <span class="option-letter">${String.fromCharCode(65 + i)}</span>
          <span class="option-text">${esc(o)}</span>
        </label>`).join('')}</div>
        <div class="run-multi-count" id="runMultiCount" aria-live="polite">${t('multiPick', sel.length, multiK)}</div>`;
    } else if (opts.length) {
      input = `<div class="options-list">${opts.map((o, i) => `
        <label class="option-item ${cur === o ? 'selected' : ''}">
          <input type="radio" name="run_opt" value="${i}" ${cur === o ? 'checked' : ''} onchange="TestRunner.pick(${i})" />
          <span class="option-letter">${String.fromCharCode(65 + i)}</span>
          <span class="option-text">${esc(o)}</span>
        </label>`).join('')}</div>`;
    } else if (speaking) {
      input = recordingBoxHtml(q);
    } else if (ctwCountOf(q)) {
      input = `<div class="run-multi-count" id="runCtwCount" aria-live="polite">${t('ctwCount', answeredItems(q), ctwCountOf(q))}</div>`;
    } else {
      const isWriting = /writing|yazma/i.test(q.beceri || '');
      input = `
        ${isWriting && editBarExam() ? editBarHtml() : ''}
        <textarea id="runText" rows="${isWriting ? 10 : 4}" placeholder="${t('typeHere')}" spellcheck="false" autocorrect="off" autocapitalize="off" autocomplete="off" oninput="TestRunner.typed(this.value)">${esc(cur)}</textarea>
        <div class="run-wc" id="runWc">${t('words', wordCount(cur))}</div>`;
    }

    const listening = isLimitedAudioQ(q);
    const media = splitAudioMedia(q);
    const useDock = listening && Boolean(media.audio);

    const grp = grpOf(run.idx);
    let stemHtml = `<p class="quiz-question-stem">${esc(q.soru_kok || '')}</p>`;
    let titleText = t('qTitle', numLabel(run.idx), total);
    if (grp) {
      const r = groupBody(grp);
      stemHtml = r.stem;
      input = r.body;
      titleText = t('qTitleGroup', pageLabel(run.idx), total);
    }
    const ctw = Boolean(ctwCountOf(q));
    if (ctw) {
      titleText = t('qTitleGroup', numLabel(run.idx), total);
      stemHtml = `<p class="quiz-question-stem">${esc(q.soru_kok || '')}</p><div class="run-multi-hint">${t('ctwHint')}</div>`;
    }

    const parts = App.splitMedia(useDock ? media.rest : q.ust_metin_veya_ses);
    const textParts = parts.filter(p => App.mediaTypeOf(p) === 'text');
    const textLen = textParts.map(p => App.mediaContentOf(p)).join('').length;
    const split = !ctw && !listening && textLen >= SPLIT_MIN;
    const passKey = split ? `${textLen}:${String(q.ust_metin_veya_ses || '').slice(0, 80)}` : '';
    const mediaBlock = split
      ? mediaHtml(parts.filter(p => App.mediaTypeOf(p) !== 'text'), q, false)
      : (ctw ? `<div class="ctw-passage">${mediaHtml(parts, q, true)}</div>` : mediaHtml(parts, q, false));

    const card = `
      <div class="quiz-question-card run-q">
        <div class="row-flex" style="justify-content:space-between; margin-bottom:6px;">
          <div class="row-flex">
            <strong>${titleText}</strong>
            ${q.beceri ? `<span class="badge">${esc(q.beceri)}</span>` : ''}
          </div>
          <button type="button" class="btn-secondary btn-sm" onclick="StudentModule.openAskTeacherModal('Soru ${pageLabel(run.idx)} (${escAttr(run.assignment.baslik)})', '${escAttr(q.soru_id)}')">${t('ask')}</button>
        </div>
        ${listening && !useDock ? `<div class="run-audio-rule">${listenRuleHtml(q)}</div>` : ''}
        ${ctw ? stemHtml + mediaBlock : mediaBlock + stemHtml}
        ${input}
      </div>`;

    box.innerHTML = split ? `
      <div class="run-split">
        <aside class="run-passage" id="runPassage">
          <div class="run-passage-head"><strong>${t('passage')}</strong>${hlEnabled() ? `<span class="run-hl-tip">${t('hlTip')}</span>` : ''}
            <button type="button" class="btn-secondary btn-sm run-passage-toggle" onclick="TestRunner.togglePassage()">${t('passGrow')}</button></div>
          <div class="run-passage-body" id="runPassageBody">${mediaHtml(textParts, q, false)}</div>
        </aside>
        <div class="run-split-q">${card}</div>
      </div>` : card;

    run.passKey = passKey;
    const layout = document.querySelector('#runnerQuestionsBody .run-layout');
    if (layout) layout.classList.toggle('split-mode', split);
    if (split) {
      const right = box.querySelector('.run-split-q');
      if (navEl && right) right.appendChild(navEl);
      // v7.1: bilgisayarda harita şeridi ekranın üstüne hizalanır; böylece sayfa değil sütunlar kayar
      if (window.innerWidth > 960 && layout) {
        const wrap = layout.querySelector('.run-map-wrap');
        const top = wrap ? wrap.getBoundingClientRect().top : 0;
        const want = 74;
        if (Math.abs(top - want) > 24) window.scrollBy({ top: top - want, behavior: run._aligned ? 'auto' : 'smooth' });
        run._aligned = true;
      }
      const body = document.getElementById('runPassageBody');
      if (body) {
        applyHl();
        if (passKey === oldKey) body.scrollTop = oldScroll;
        const mark = body.querySelector('.cz-cur');
        if (mark) {
          const top = mark.getBoundingClientRect().top - body.getBoundingClientRect().top;
          if (top < 0 || top > body.clientHeight - 40) body.scrollTop += top - body.clientHeight / 3;
        }
      }
      const curDot = document.querySelector('#runMap .run-dot.cur');
      const mapEl = document.getElementById('runMap');
      if (curDot && mapEl) mapEl.scrollLeft = curDot.offsetLeft - mapEl.clientWidth / 2;
    }

    App.hydrateDriveAudioPlayers(box);
    if (useDock) showDock(q, media.audio);
    else hideDock();
  }

  // ---------- v7.3: IELTS vurgulama (gerçek IELTS on Computer gibi: seç → sağ tık → Highlight / Clear) ----------
  function examName() {
    return String((run && run.assignment && run.assignment.sinav_turu) || (run && run.questions[0] && run.questions[0].sinav_turu) || '').toLowerCase();
  }
  function hlEnabled() { return Boolean(run) && /ielts/.test(examName()); }
  function textOffset(root, node, off) {
    const r = document.createRange();
    r.setStart(root, 0);
    r.setEnd(node, off);
    return r.toString().length;
  }
  function hlList() {
    run.hl = run.hl || {};
    return run.hl[run.passKey] || (run.hl[run.passKey] = []);
  }
  function mergeIntervals(list) {
    const s = list.filter(x => x.e > x.s).sort((a, b) => a.s - b.s);
    const out = [];
    s.forEach(x => {
      const last = out[out.length - 1];
      if (last && x.s <= last.e) last.e = Math.max(last.e, x.e);
      else out.push({ s: x.s, e: x.e });
    });
    return out;
  }
  function applyHl() {
    const body = document.getElementById('runPassageBody');
    if (!body || !hlEnabled() || !run.passKey) return;
    body.querySelectorAll('mark.hl').forEach(m => m.replaceWith(...m.childNodes));
    body.normalize();
    const list = (run.hl && run.hl[run.passKey]) || [];
    if (!list.length) return;
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let pos = 0, n;
    while ((n = walker.nextNode())) { nodes.push({ n, s: pos, e: pos + n.nodeValue.length }); pos += n.nodeValue.length; }
    nodes.forEach(t => {
      const segs = list.map(x => ({ a: Math.max(x.s, t.s) - t.s, b: Math.min(x.e, t.e) - t.s })).filter(x => x.a < x.b);
      if (!segs.length) return;
      const txt = t.n.nodeValue;
      const frag = document.createDocumentFragment();
      let cur = 0;
      segs.forEach(x => {
        if (x.a > cur) frag.appendChild(document.createTextNode(txt.slice(cur, x.a)));
        const m = document.createElement('mark');
        m.className = 'hl';
        m.textContent = txt.slice(x.a, x.b);
        frag.appendChild(m);
        cur = x.b;
      });
      if (cur < txt.length) frag.appendChild(document.createTextNode(txt.slice(cur)));
      t.n.replaceWith(frag);
    });
  }
  let hlPending = null;   // { s, e } seçili ya da tıklanan aralık
  function hlMenu() {
    let m = document.getElementById('runHlMenu');
    if (!m) {
      m = document.createElement('div');
      m.id = 'runHlMenu';
      m.className = 'run-hl-menu';
      m.setAttribute('role', 'menu');
      document.body.appendChild(m);
      m.addEventListener('mousedown', e => e.preventDefault());
    }
    return m;
  }
  function hideHlMenu() { const m = document.getElementById('runHlMenu'); if (m) m.style.display = 'none'; hlPending = null; }
  function showHlMenu(x, y, canHl, canClear) {
    const m = hlMenu();
    m.innerHTML = `
      <button type="button" role="menuitem" ${canHl ? '' : 'disabled'} onclick="TestRunner.hlAction('add')">${t('hlDo')}</button>
      <button type="button" role="menuitem" ${canClear ? '' : 'disabled'} onclick="TestRunner.hlAction('clear')">${t('hlClear')}</button>
      <button type="button" role="menuitem" ${hlList().length ? '' : 'disabled'} onclick="TestRunner.hlAction('all')">${t('hlClearAll')}</button>`;
    m.style.display = 'block';
    const w = 170, h = 120;
    m.style.left = Math.min(x, window.innerWidth - w - 8) + 'px';
    m.style.top = Math.min(y, window.innerHeight - h - 8) + 'px';
  }
  function selectionInterval(body) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
    const r = sel.getRangeAt(0);
    if (!body.contains(r.startContainer) || !body.contains(r.endContainer)) return null;
    const s = textOffset(body, r.startContainer, r.startOffset);
    const e = textOffset(body, r.endContainer, r.endOffset);
    return e > s ? { s, e } : null;
  }
  function openHlAt(ev, x, y) {
    if (!hlEnabled() || !run || run.submitting) return false;
    const body = document.getElementById('runPassageBody');
    if (!body || !body.contains(ev.target)) return false;
    let iv = selectionInterval(body);
    const mark = ev.target.closest && ev.target.closest('mark.hl');
    if (!iv && mark) {
      const s = textOffset(body, mark, 0);
      iv = { s, e: s + mark.textContent.length };
    }
    hlPending = iv;
    const list = hlList();
    const overlaps = Boolean(iv && list.some(x => x.s < iv.e && x.e > iv.s));
    if (!iv && !list.length) return false;
    showHlMenu(x, y, Boolean(iv && selectionInterval(body)), overlaps);
    return true;
  }
  function hlAction(kind) {
    if (!run) return hideHlMenu();
    const iv = hlPending;
    let list = hlList();
    if (kind === 'add' && iv) list = mergeIntervals(list.concat([iv]));
    else if (kind === 'clear' && iv) {
      const out = [];
      list.forEach(x => {
        if (x.e <= iv.s || x.s >= iv.e) { out.push(x); return; }
        if (x.s < iv.s) out.push({ s: x.s, e: iv.s });
        if (x.e > iv.e) out.push({ s: iv.e, e: x.e });
      });
      list = out;
    } else if (kind === 'all') list = [];
    run.hl[run.passKey] = list;
    try { window.getSelection().removeAllRanges(); } catch { /* yok say */ }
    hideHlMenu();
    applyHl();
    scheduleSave();
  }
  document.addEventListener('contextmenu', ev => { if (openHlAt(ev, ev.clientX, ev.clientY)) ev.preventDefault(); });
  document.addEventListener('touchend', ev => {
    if (!hlEnabled()) return;
    setTimeout(() => {
      const body = document.getElementById('runPassageBody');
      if (!body || !body.contains(ev.target) || !selectionInterval(body)) return;
      const rect = window.getSelection().getRangeAt(0).getBoundingClientRect();
      openHlAt(ev, rect.left, rect.bottom + 8);
    }, 350);
  }, { passive: true });
  document.addEventListener('mousedown', ev => { const m = document.getElementById('runHlMenu'); if (m && m.style.display === 'block' && !m.contains(ev.target)) hideHlMenu(); });
  document.addEventListener('scroll', () => hideHlMenu(), true);
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') hideHlMenu(); });

  // ---------- v7.3: TOEFL yazma araç çubuğu (gerçek TOEFL: Cut, Paste, Undo, Redo + kelime sayacı) ----------
  function editBarExam() { return Boolean(run) && /toefl/.test(examName()); }
  function editBarHtml() {
    const b = (cmd, label) => `<button type="button" class="btn-secondary btn-sm" onmousedown="event.preventDefault()" onclick="TestRunner.editCmd('${cmd}')">${label}</button>`;
    return `<div class="run-edit-bar" role="toolbar">${b('cut', t('edCut'))}${b('paste', t('edPaste'))}${b('undo', t('edUndo'))}${b('redo', t('edRedo'))}</div>`;
  }
  function editCmd(cmd) {
    const ta = document.getElementById('runText');
    if (!ta || !run || run.submitting) return;
    ta.focus();
    if (cmd === 'cut') {
      const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
      if (!sel) return;
      run.clip = sel;           // gerçek sınavdaki gibi yalnızca bu düzenleyici içinde
      document.execCommand('delete');
    } else if (cmd === 'paste') {
      if (!run.clip) return;
      if (!document.execCommand('insertText', false, run.clip)) {
        const s = ta.selectionStart, e = ta.selectionEnd;
        ta.setRangeText(run.clip, s, e, 'end');
        ta.dispatchEvent(new Event('input'));
      }
    } else if (cmd === 'undo' || cmd === 'redo') {
      document.execCommand(cmd);
    }
  }

  function groupBody(g) {
    const members = run.questions.slice(g.s, g.e + 1);
    const lead = members[0];
    const opts = optionsOf(lead);
    const head = stemParts(lead).head;
    const L = i => String.fromCharCode(65 + i);
    const short = s => { s = String(s); return s.length > 70 ? s.slice(0, 67) + '…' : s; };
    let body = '';
    if (opts.length) {
      body += `<div class="run-grp-hint">${t('grpHint')}</div>
        <div class="run-grp-list">${opts.map((o, i) => `<div><span class="option-letter">${L(i)}</span> ${esc(o)}</div>`).join('')}</div>`;
    } else {
      body += `<div class="run-grp-hint">${t('grpGapHint')}</div>`;
    }
    body += '<div class="run-grp-rows">' + members.map((m, k) => {
      const qi = g.s + k;
      const item = stemParts(m).item;
      const cur = run.answers[m.soru_id] || '';
      const no = `<span class="run-grp-no">${numLabel(qi)}</span>`;
      if (opts.length) {
        const sel = opts.indexOf(cur);
        return `<label class="run-grp-row ${cur ? 'done' : ''}">${no}<span class="run-grp-item">${esc(item)}</span>
          <select onchange="TestRunner.pickIn(${qi}, this.value)" aria-label="${escAttr(numLabel(qi) + ' ' + item)}">
            <option value="">— ${t('grpChoose')} —</option>
            ${opts.map((o, i) => `<option value="${i}" ${sel === i ? 'selected' : ''}>${L(i)} · ${esc(short(o))}</option>`).join('')}
          </select></label>`;
      }
      const inputHtml = `<input type="text" class="run-grp-gap" value="${escAttr(cur)}" oninput="TestRunner.typedIn(${qi}, this.value)" aria-label="${escAttr(numLabel(qi))}" autocomplete="off" spellcheck="false" />`;
      const parts = item.split(/_{3,}/);
      const line = parts.length > 1
        ? esc(parts[0]) + inputHtml + parts.slice(1).map(esc).join('')
        : `${esc(item)} ${inputHtml}`;
      return `<div class="run-grp-row gap ${cur ? 'done' : ''}">${no}<span class="run-grp-item">${line}</span></div>`;
    }).join('') + '</div>';
    return { stem: `<p class="quiz-question-stem">${esc(head)}</p>`, body };
  }

  function ctwTyped(k, val) {
    const q = curQ();
    const info = ctwInfo(q);
    if (!info || run.submitting) return;
    const arr = ctwVals(q).slice(0, info.k);
    while (arr.length < info.k) arr.push('');
    arr[k] = String(val || '');
    run.answers[q.soru_id] = arr.some(x => x.trim()) ? JSON.stringify(arr) : '';
    const c = document.getElementById('runCtwCount');
    if (c) c.textContent = t('ctwCount', answeredItems(q), info.k);
    renderMap();
    scheduleSave();
  }

  function togglePassage() {
    const p = document.getElementById('runPassage');
    if (!p) return;
    const on = p.classList.toggle('expanded');
    const b = p.querySelector('.run-passage-toggle');
    if (b) b.textContent = on ? t('passShrink') : t('passGrow');
  }

  function pickIn(qi, v) {
    const q = run && run.questions[qi];
    if (!q || run.submitting) return;
    const val = v === '' ? '' : (optionsOf(q)[Number(v)] ?? '');
    recordChange(q, val);
    run.answers[q.soru_id] = val;
    const row = document.querySelectorAll('#runQuestion .run-grp-row')[qi - leaderIdx(qi)];
    if (row) row.classList.toggle('done', Boolean(val));
    renderMap();
    scheduleSave();
  }

  function typedIn(qi, val) {
    const q = run && run.questions[qi];
    if (!q || run.submitting) return;
    run.answers[q.soru_id] = val;
    const row = document.querySelectorAll('#runQuestion .run-grp-row')[qi - leaderIdx(qi)];
    if (row) row.classList.toggle('done', Boolean(String(val).trim()));
    renderMap();
    scheduleSave();
  }

  // ---------- sabit dinleme oynatıcısı ----------
  function dockAudio() { return document.querySelector('#runAudioDock audio'); }

  function rememberDockPos() {
    const a = dockAudio();
    if (!a || !run.dockKey) return;
    if (a.dataset.counting === '1' && !a.ended) {
      run.pos[run.dockKey] = Math.max(Number(a.dataset.maxT) || 0, a.currentTime || 0);
    }
  }

  /** Gruptan çıkınca: ses duraklar, konum korunur (yeni hak sayılmaz). */
  function hideDock() {
    const dock = document.getElementById('runAudioDock');
    if (!dock) return;
    const a = dockAudio();
    if (a && !a.paused) { rememberDockPos(); a.pause(); scheduleSave(); }
    dock.style.display = 'none';
  }

  function showDock(q, audioPart) {
    const dock = document.getElementById('runAudioDock');
    if (!dock) return;
    const key = audioKeyOf(q);
    const shared = sharedNumbers(q);

    if (run.dockKey !== key || !dockAudio()) {
      // Farklı kayıt: öncekinin konumunu sakla, yenisini kur
      const old = dockAudio();
      if (old) { rememberDockPos(); old.pause(); }
      run.dockKey = key;
      dock.innerHTML = `
        <div class="run-audio-rule" id="runAudioRule">${listenRuleHtml(q)}</div>
        <div class="run-audio-group" id="runAudioGroup"></div>
        ${App.renderMediaPlayerHtml(audioPart, false, { lang: run.lang })}`;
      App.hydrateDriveAudioPlayers(dock);
      if (!isUnlimited()) dock.querySelectorAll('.audio-card-actions').forEach(el => el.remove());

      const a = dockAudio();
      const resumeAt = Number(run.pos[key]) || 0;
      if (a && resumeAt > 0) {
        // Yarım kalmış dinleme (başka gruba geçiş / sayfa yenileme): kaldığı yerden, hak düşmeden
        a.dataset.counting = '1';
        a.dataset.maxT = String(resumeAt);
        const seekTo = () => { try { a.currentTime = resumeAt; } catch { /* yok say */ } };
        if (a.readyState >= 1) seekTo();
        else a.addEventListener('loadedmetadata', seekTo, { once: true });
      }
    }

    const rule = document.getElementById('runAudioRule');
    if (rule) rule.innerHTML = listenRuleHtml(q);
    const grp = document.getElementById('runAudioGroup');
    if (grp) {
      const inProgress = (Number(run.pos[key]) || 0) > 0;
      grp.style.display = shared.length > 1 ? 'block' : 'none';
      grp.innerHTML = shared.length > 1
        ? `${t('groupBase', rangeText(shared))} ${inProgress ? t('groupProgress') : t('groupBefore')}`
        : '';
    }
    dock.style.display = 'block';
    lockExhaustedAudio();
  }

  // ---------- cevap girişi ----------
  function recordChange(q, newVal) {
    const old = run.answers[q.soru_id] || '';
    if (old && old !== newVal) run.changes[q.soru_id] = (run.changes[q.soru_id] || 0) + 1;
  }

  function pick(optIdx) {
    const q = curQ();
    const val = optionsOf(q)[optIdx];
    if (val === undefined) return;
    recordChange(q, val);
    run.answers[q.soru_id] = val;
    document.querySelectorAll('#runQuestion .option-item').forEach((el, i) => el.classList.toggle('selected', i === optIdx));
    // v7.0: cloze cevabı parçada hemen görünsün
    const pb = document.getElementById('runPassageBody');
    if (pb && clozeNumOf(q)) {
      const st = pb.scrollTop;
      const tp = App.splitMedia(q.ust_metin_veya_ses).filter(p => App.mediaTypeOf(p) === 'text');
      pb.innerHTML = mediaHtml(tp, q, false);
      pb.scrollTop = st;
    }
    renderMap();
    scheduleSave();
  }

  function toggleMulti(optIdx, el) {
    const q = curQ();
    const k = multiCountOf(q);
    const val = optionsOf(q)[optIdx];
    if (!k || val === undefined) return;
    const sel = multiVals(q).filter(v => v !== val);
    const adding = !multiVals(q).includes(val);
    if (adding && sel.length >= k) {
      if (el) el.checked = false;
      const c = document.getElementById('runMultiCount');
      if (c) { c.textContent = t('multiFull', k); c.classList.add('warn'); }
      return;
    }
    if (adding) sel.push(val);
    // sıra seçenek sırasına göre tutulur (öğrencinin tıklama sırası önemsiz)
    const opts = optionsOf(q);
    sel.sort((x, y) => opts.indexOf(x) - opts.indexOf(y));
    const newVal = sel.length ? JSON.stringify(sel) : '';
    recordChange(q, newVal);
    run.answers[q.soru_id] = newVal;
    document.querySelectorAll('#runQuestion .option-item').forEach((lab, i) => lab.classList.toggle('selected', sel.includes(opts[i])));
    const c = document.getElementById('runMultiCount');
    if (c) { c.textContent = t('multiPick', sel.length, k); c.classList.remove('warn'); }
    renderMap();
    scheduleSave();
  }

  function typed(val) {
    const q = curQ();
    if (!q) return;
    // yazarken her tuş "değişiklik" sayılmasın: yalnızca ilk metin girildiğinde kaydedilir
    run.answers[q.soru_id] = val;
    const wc = document.getElementById('runWc');
    if (wc) wc.textContent = t('words', wordCount(val));
    renderMap();
    scheduleSave();
  }

  function toggleFlag() {
    const members = run.questions.slice(run.idx, endIdx(run.idx) + 1);
    const on = !members.some(m => run.flags[m.soru_id]);
    members.forEach(m => { if (on) run.flags[m.soru_id] = true; else delete run.flags[m.soru_id]; });
    renderMap();
    scheduleSave();
  }

  function go(i) { if (run && leaderIdx(i) !== run.idx) enterQuestion(i); }
  function next() { if (run && endIdx(run.idx) < run.questions.length - 1) enterQuestion(endIdx(run.idx) + 1); }
  function prev() { if (run && run.idx > 0) enterQuestion(leaderIdx(run.idx - 1)); }

  // ---------- dinleme hakkı ----------
  function onAudioPlay(e) {
    const a = e.target;
    if (!run || !a || a.tagName !== 'AUDIO' || !isPromptAudio(a)) return;
    const q = curQ();
    if (!isLimitedAudioQ(q) || isUnlimited()) return;
    if (a.dataset.counting === '1') return;          // duraklatıp devam etmek yeni hak değildir
    if (playsOf(q) >= run.listenMax) {
      a.pause();
      lockExhaustedAudio();
      return;
    }
    // Yeni dinleme: hak şimdi düşer (başka soruya geçip dönmek hakkı geri vermez)
    a.dataset.counting = '1';
    a.dataset.maxT = '0';
    const key = audioKeyOf(q);
    run.plays[key] = playsOf(q) + 1;
    saveNow();
    const rule = document.getElementById('runAudioRule');
    if (rule) rule.innerHTML = listenRuleHtml(q);
  }

  function onAudioTime(e) {
    const a = e.target;
    if (!run || !a || a.tagName !== 'AUDIO' || !isPromptAudio(a) || a.dataset.counting !== '1') return;
    if (a.currentTime > (Number(a.dataset.maxT) || 0)) a.dataset.maxT = String(a.currentTime);
    if (run.dockKey && a === dockAudio() && !a.ended) {
      run.pos[run.dockKey] = Number(a.dataset.maxT) || 0;
      scheduleSave();
    }
  }

  function onAudioSeek(e) {
    const a = e.target;
    if (!run || !a || a.tagName !== 'AUDIO' || !isPromptAudio(a) || isUnlimited()) return;
    const q = curQ();
    if (!isLimitedAudioQ(q)) return;
    const maxT = Number(a.dataset.maxT) || 0;
    // Geri sarma kapalı (ileri sarmak avantaj sağlamaz)
    if (a.currentTime < maxT - 0.75) a.currentTime = maxT;
  }

  function onAudioEnded(e) {
    const a = e.target;
    if (!run || !a || a.tagName !== 'AUDIO' || !isPromptAudio(a)) return;
    const q = curQ();
    if (!isLimitedAudioQ(q) || isUnlimited()) return;
    a.dataset.counting = '';
    a.dataset.maxT = '0';
    if (run.dockKey && a === dockAudio()) {
      delete run.pos[run.dockKey];   // dinleme tamamlandı
      const grp = document.getElementById('runAudioGroup');
      if (grp && grp.style.display !== 'none') grp.innerHTML = t('groupDone');
    }
    saveNow();
    try { a.currentTime = 0; } catch { /* yok say */ }
    lockExhaustedAudio();
  }

  function lockExhaustedAudio() {
    const q = curQ();
    if (!q || !isLimitedAudioQ(q) || isUnlimited() || playsOf(q) < run.listenMax) return;
    if ((Number(run.pos[audioKeyOf(q)]) || 0) > 0) return;   // son dinleme yarım: kaldığı yerden sürebilir
    document.querySelectorAll('#runAudioDock audio').forEach(a => {
      if (a.dataset.counting === '1' && !a.ended) return;   // son hak çalıyorsa bitene kadar bekle
      a.pause();
      a.controls = false;
      a.style.display = 'none';
      if (!a.parentElement.querySelector('.run-audio-locked')) {
        a.insertAdjacentHTML('afterend', `<div class="run-audio-locked">${t('locked')}</div>`);
      }
    });
    document.querySelectorAll('#runAudioDock iframe').forEach(f => { f.style.display = 'none'; });
  }

  // ---------- ses kaydı ----------
  function recordingBoxHtml(q) {
    const au = run.audio[q.soru_id];
    const txt = run.answers[q.soru_id] || '';
    let preview = `<small class="run-muted">${t('noRec')}</small>`;
    if (au && (au.local || au.file_id)) {
      const player = au.local
        ? `<audio controls src="${escAttr(au.local)}" style="width:100%;"></audio>`
        : App.renderUploadedFileHtml(au.file_id, 'audio', t('yourRec'));
      let status = '';
      if (au.uploading) status = `<span class="rec-status up">${t('uploading')}</span>`;
      else if (au.file_id) status = `<span class="rec-status ok">${t('uploaded')}</span>`;
      else if (au.error) status = `<span class="rec-status err">${t('uploadFail')} <button type="button" class="btn-secondary btn-sm" onclick="TestRunner.retryUpload()">${t('retry')}</button></span>`;
      preview = `${player}<div class="rec-meta">${status}<span>⏱ ${mmss(au.dur || 0)}</span><span>${esc(au.label || '')}</span></div>`;
    }
    return `
      <div class="rec-box">
        <div class="row-flex">
          <button type="button" id="recBtn" class="btn-accent btn-sm" onclick="TestRunner.toggleRecord()">${au && (au.local || au.file_id) ? t('reRecord') : t('startRec')}</button>
          <span id="recTimer" class="rec-timer">00:00</span>
          <label class="btn-secondary btn-sm" style="cursor:pointer; margin:0;">${t('addFile')}
            <input type="file" accept="audio/*" style="display:none;" onchange="TestRunner.attachFile(event)" />
          </label>
        </div>
        <div id="recPreview" style="margin-top:8px;">${preview}</div>
        <textarea id="runText" rows="2" placeholder="${t('notes')}" spellcheck="false" oninput="TestRunner.typed(this.value)" style="margin-top:8px;">${esc(txt)}</textarea>
      </div>`;
  }

  function refreshRecPreview() {
    const q = curQ();
    const box = document.getElementById('recPreview');
    if (!q || !box) return;
    // yalnızca önizleme bölümünü yeniden çiz
    const tmp = document.createElement('div');
    tmp.innerHTML = recordingBoxHtml(q);
    const newPrev = tmp.querySelector('#recPreview');
    if (newPrev) box.innerHTML = newPrev.innerHTML;
    const btn = document.getElementById('recBtn');
    const au = run.audio[q.soru_id];
    if (btn && !(recorder && recorder.state === 'recording')) btn.textContent = au && (au.local || au.file_id) ? t('reRecord') : t('startRec');
    App.hydrateDriveAudioPlayers(box);
    renderMap();
  }

  function pickMime() {
    const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    if (window.MediaRecorder && MediaRecorder.isTypeSupported) {
      const ok = list.find(t => MediaRecorder.isTypeSupported(t));
      if (ok) return ok;
    }
    return '';
  }

  async function toggleRecord() {
    if (recorder && recorder.state === 'recording') return stopRecordingIfAny();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      return App.showToast(t('noRecSupport'));
    }
    const q = curQ();
    try {
      recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return App.showToast(t('micDenied'));
    }
    recQid = q.soru_id;
    recChunks = [];
    const mime = pickMime();
    recorder = mime ? new MediaRecorder(recStream, { mimeType: mime }) : new MediaRecorder(recStream);
    recorder.ondataavailable = e => { if (e.data && e.data.size > 0) recChunks.push(e.data); };
    recorder.onstop = onRecordStopped;
    recorder.start(1000);
    recStartedAt = Date.now();
    const btn = document.getElementById('recBtn');
    if (btn) btn.textContent = t('stopRec');
    recTickTimer = setInterval(() => {
      const sec = (Date.now() - recStartedAt) / 1000;
      const t = document.getElementById('recTimer');
      if (t) t.textContent = mmss(sec);
      if (sec >= MAX_REC_SEC) stopRecordingIfAny();
    }, 250);
  }

  function stopRecordingIfAny() {
    if (recorder && recorder.state === 'recording') recorder.stop();
  }

  function onRecordStopped() {
    clearInterval(recTickTimer);
    const dur = Math.round((Date.now() - recStartedAt) / 1000);
    if (recStream) recStream.getTracks().forEach(t => t.stop());
    const mime = (recorder && recorder.mimeType) || 'audio/webm';
    const qid = recQid;
    const blob = new Blob(recChunks, { type: mime });
    recorder = null; recStream = null;
    const t = document.getElementById('recTimer');
    if (t) t.textContent = '00:00';
    if (!run || !qid) return;
    if (blob.size < 1200) { App.showToast(t('tooShort')); return refreshRecPreview(); }
    acceptAudio(qid, blob, dur, `Mikrofon kaydı`);
  }

  function attachFile(ev) {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (f.size > 9 * 1024 * 1024) return App.showToast(t('fileTooBig'));
    const q = curQ();
    // Süreyi dosyadan öğren
    const url = URL.createObjectURL(f);
    const probe = new Audio();
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => {
      const dur = isFinite(probe.duration) ? Math.round(probe.duration) : 0;
      acceptAudio(q.soru_id, f, dur, f.name);
    };
    probe.onerror = () => acceptAudio(q.soru_id, f, 0, f.name);
    probe.src = url;
  }

  function acceptAudio(qid, blob, dur, label) {
    const prevLocal = run.audio[qid]?.local;
    if (prevLocal) { try { URL.revokeObjectURL(prevLocal); } catch { /* */ } }
    blobs[qid] = blob;
    run.audio[qid] = { local: URL.createObjectURL(blob), dur, label, mime: blob.type || 'audio/webm', uploading: true, file_id: '' };
    if (curQ()?.soru_id === qid) refreshRecPreview();
    uploadAudio(qid);
  }

  async function uploadAudio(qid) {
    const au = run.audio[qid];
    const blob = blobs[qid];
    if (!au || !blob) return;
    au.uploading = true; au.error = false;
    const res = await App.uploadBlob(blob, `soru-${qid}`);
    if (!run) return;
    const cur = run.audio[qid];
    if (!cur || cur.local !== au.local) return; // arada yeniden kaydedildi
    cur.uploading = false;
    if (res.ok) {
      cur.file_id = res.file_id; cur.mime = res.mime || cur.mime; cur.error = false;
      delete blobs[qid];
      scheduleSave();
    } else {
      cur.error = true;
      App.showToast(run.lang === 'en' ? t('uploadFailToast') : (res.error || t('uploadFailToast')));
    }
    if (curQ()?.soru_id === qid) refreshRecPreview(); else renderMap();
  }

  function retryUpload() {
    const q = curQ();
    if (q) uploadAudio(q.soru_id);
    refreshRecPreview();
  }

  // ---------- süre ----------
  function startTick() {
    if (tickTimer) clearInterval(tickTimer);
    updateTimer();
    tickTimer = setInterval(() => {
      updateTimer();
      if (run && Math.round((run.deadline - Date.now()) / 1000) % 5 === 0) saveNow();
    }, 1000);
  }

  function remainingSec() { return Math.round((run.deadline - Date.now()) / 1000); }

  function updateTimer() {
    if (!run) return;
    const rem = remainingSec();
    const el = document.getElementById('runnerTimer');
    if (el) {
      el.textContent = `⏱ ${mmss(rem)}`;
      el.classList.toggle('timer-warn', rem <= 300 && rem > 60);
      el.classList.toggle('timer-danger', rem <= 60);
    }
    if (rem <= 300 && !run.warned5 && run.limitMin * 60 > 360) {
      run.warned5 = true;
      banner(t('last5'), 'warn');
    }
    if (rem <= 60 && !run.warned1) {
      run.warned1 = true;
      banner(t('last1'), 'danger');
    }
    if (rem <= 0 && !run.submitting) {
      clearInterval(tickTimer);
      App.showToast(t('timeUp'));
      submit(true);
    }
  }

  function banner(msg, kind) {
    const b = document.getElementById('runBanner');
    if (!b) return;
    b.textContent = msg;
    b.className = `run-banner ${kind}`;
    b.style.display = 'block';
    setTimeout(() => { if (b) b.style.display = 'none'; }, 9000);
  }

  // ---------- bitirme ----------
  function askFinish() {
    if (!run || run.submitting) return;
    flushCurrent();
    const blank = run.questions.map((q, i) => ({ q, i })).filter(x => answeredItems(x.q) < itemCountOf(x.q));
    const blankItems = run.questions.reduce((s, q) => s + (itemCountOf(q) - answeredItems(q)), 0);
    const flagged = run.questions.map((q, i) => ({ q, i })).filter(x => run.flags[x.q.soru_id]);
    const uploading = Object.values(run.audio).some(a => a.uploading);
    const box = document.getElementById('runConfirm');
    if (!box) return submit(false);
    const chips = list => list.map(x => `<button type="button" class="run-dot ${itemCountOf(x.q) > 1 ? 'wide' : ''}" onclick="TestRunner.closeConfirm(); TestRunner.go(${x.i})">${numLabel(x.i)}</button>`).join('');
    box.innerHTML = `
      <div class="run-confirm-card">
        <h3 style="margin-top:0;">${t('confirmTitle')}</h3>
        <p style="margin:0 0 8px;">${t('confirmStats', mmss(remainingSec()), run.totalItems - blankItems, run.totalItems)}</p>
        ${blank.length ? `<div class="run-confirm-row"><strong>${t('blankQs', blankItems)}</strong> <div class="run-map">${chips(blank)}</div></div>` : ''}
        ${flagged.length ? `<div class="run-confirm-row"><strong>${t('flaggedQs', flagged.length)}</strong> <div class="run-map">${chips(flagged)}</div></div>` : ''}
        ${Object.values(run.audio).some(a => a.error) ? `<p class="rec-status err" style="color:#b91c1c;font-weight:700;">${t('audioErr')}</p>` : ''}
        ${uploading ? `<p class="rec-status up">${t('audioUploading')}</p>` : ''}
        <p style="color:var(--muted); font-size:0.85rem;">${t('noChange')}</p>
        <div class="row-flex" style="justify-content:flex-end;">
          <button type="button" class="btn-secondary" onclick="TestRunner.closeConfirm()">${t('back')}</button>
          <button type="button" class="btn-primary" onclick="TestRunner.submit(false)">${t('yesSubmit')}</button>
        </div>
      </div>`;
    box.style.display = 'flex';
  }

  function closeConfirm() {
    const box = document.getElementById('runConfirm');
    if (box) box.style.display = 'none';
  }

  async function waitUploads(maxMs) {
    const t0 = Date.now();
    while (Object.values(run.audio).some(a => a.uploading) && Date.now() - t0 < maxMs) {
      await new Promise(r => setTimeout(r, 300));
    }
  }

  /**
   * Çoklu seçim satırını N ayrı rapor maddesine açar: önce doğru seçilenler, sonra yanlışlar, en sonda boşlar.
   * Böylece puan, rapor ve analizler değişmeden "her doğru şık 1 puan, sıra önemsiz" kuralıyla çalışır.
   */
  function pushMultiItems(answers, q, qIdx, k) {
    const correctList = parse(q.dogru_cevap_json, []).map(c => String(c).trim());
    const norm = x => String(x).trim().toLowerCase();
    const cset = new Set(correctList.map(norm));
    const sel = multiVals(q).map(x => String(x).trim()).slice(0, k);
    const right = sel.filter(x => cset.has(norm(x)));
    const wrong = sel.filter(x => !cset.has(norm(x)));
    const slots = right.concat(wrong);
    while (slots.length < k) slots.push('');
    const lt = String(q.seviye_konu || '').split(' - ');
    const time = Math.round(run.qTime[q.soru_id] || 0);
    const range = `${run.nums[qIdx].a}–${run.nums[qIdx].b}`;
    slots.forEach((val, s) => {
      answers.push({
        soru_no: run.nums[qIdx].a + s,
        soru_id: q.soru_id,
        beceri: q.beceri,
        tip: App.questionTypeOf(q),
        konu: lt.slice(1).join(' - ').trim() || q.kazanim || '',
        seviye: lt[0].trim(),
        soru_kok: String(q.soru_kok || '').slice(0, 300),
        cevap: val || '(Boş bırakıldı)',
        dogru_cevap: correctList.join(' | '),
        is_correct: Boolean(val && cset.has(norm(val))),
        sure_sn: Math.round(time / k),
        ziyaret: run.visits[q.soru_id] || 0,
        degisiklik: s === 0 ? (run.changes[q.soru_id] || 0) : 0,
        isaretli: Boolean(run.flags[q.soru_id]),
        grup: range,
        grup_secim: sel.join(' | '),
        ...(isLimitedAudioQ(q) ? { dinleme: playsOf(q) } : {})
      });
    });
  }

  /** Complete the Words: her boşluk ayrı madde (sıra önemli). Öğrenci eksik harfleri yazar; tam kelime de kabul edilir. */
  function pushCtwItems(answers, q, qIdx) {
    const info = ctwInfo(q);
    const vals = ctwVals(q);
    const norm = x => String(x || '').trim().toLowerCase();
    const lt = String(q.seviye_konu || '').split(' - ');
    const time = Math.round(run.qTime[q.soru_id] || 0);
    const range = `${run.nums[qIdx].a}–${run.nums[qIdx].b}`;
    const words = info.pre.map((pre, k) => {
      const typed = String(vals[k] || '').trim();
      if (!typed) return '';
      return norm(typed) === norm(info.corr[k]) ? typed : pre + typed;
    });
    words.forEach((full, k) => {
      answers.push({
        soru_no: run.nums[qIdx].a + k,
        soru_id: q.soru_id,
        beceri: q.beceri,
        tip: App.questionTypeOf(q),
        konu: lt.slice(1).join(' - ').trim() || q.kazanim || '',
        seviye: lt[0].trim(),
        soru_kok: String(q.soru_kok || '').slice(0, 300),
        cevap: full || '(Boş bırakıldı)',
        dogru_cevap: info.corr[k],
        is_correct: Boolean(full && norm(full) === norm(info.corr[k])),
        sure_sn: Math.round(time / info.k),
        ziyaret: run.visits[q.soru_id] || 0,
        degisiklik: 0,
        isaretli: Boolean(run.flags[q.soru_id]),
        grup: range,
        grup_tur: 'kelime',
        grup_secim: words.map(w => w || '—').join(' | '),
        grup_dogru: info.corr.join(' | ')
      });
    });
  }

  function buildPayload(auto) {
    flushCurrent();
    const eff = user();
    let correctCount = 0;
    let gradable = 0;
    const answers = [];
    run.questions.forEach((q, qIdx) => {
      const mk = multiCountOf(q);
      if (mk) { pushMultiItems(answers, q, qIdx, mk); return; }
      if (ctwCountOf(q)) { pushCtwItems(answers, q, qIdx); return; }
      const correctList = parse(q.dogru_cevap_json, []);
      const val = String(run.answers[q.soru_id] || '').trim();
      const au = run.audio[q.soru_id];
      let isCorrect = null;
      if (correctList.length > 0) {
        isCorrect = Boolean(val && correctList.some(c => String(c).trim().toLowerCase() === val.toLowerCase()));
      }
      const lt = String(q.seviye_konu || '').split(' - ');
      const hasAudio = Boolean(au && au.file_id);
      const item = {
        soru_no: run.nums[qIdx].a,
        soru_id: q.soru_id,
        beceri: q.beceri,
        tip: App.questionTypeOf(q),
        konu: lt.slice(1).join(' - ').trim() || q.kazanim || '',
        seviye: lt[0].trim(),
        soru_kok: String(q.soru_kok || '').slice(0, 300),
        cevap: val.slice(0, 3500) || (hasAudio ? '(Ses kaydı gönderildi)' : '(Boş bırakıldı)'),
        dogru_cevap: correctList.join(' | '),
        is_correct: isCorrect,
        sure_sn: Math.round(run.qTime[q.soru_id] || 0),
        ziyaret: run.visits[q.soru_id] || 0,
        degisiklik: run.changes[q.soru_id] || 0,
        isaretli: Boolean(run.flags[q.soru_id])
      };
      if (val) item.kelime = wordCount(val);
      if (au && (au.file_id || au.local)) {
        item.has_audio = hasAudio;
        item.audio_file_id = au.file_id || '';
        item.audio_sure_sn = au.dur || 0;
        item.audio_label = au.label || '';
        if (!hasAudio) item.audio_yuklenemedi = true;
      }
      if (isLimitedAudioQ(q)) item.dinleme = playsOf(q);
      answers.push(item);
    });
    answers.forEach(a => { if (a.is_correct !== null && a.is_correct !== undefined) { gradable++; if (a.is_correct) correctCount++; } });

    const payload = {
      response_text: `${answers.length} soru yanıtlandı.`,
      answers,
      started_at: new Date(run.startedAt).toISOString(),
      submitted_at: new Date().toISOString(),
      duration_sec: Math.max(0, Math.round((Date.now() - run.startedAt) / 1000)),
      time_limit_min: run.limitMin,
      time_up: Boolean(auto),
      gecisler: run.transitions,
      cihaz_kontrolu: run.cihaz || undefined,
      surum: 5
    };
    fitPayload(payload);
    return { payload, correctCount, gradable, answers, eff };
  }

  /** Google Sheets hücre sınırına (≈50.000 karakter) sığdır. */
  function fitPayload(p) {
    const size = () => JSON.stringify(p).length;
    if (size() <= 46000) return;
    p.gecisler = (p.gecisler || []).slice(-40); p.kirpildi = true;
    if (size() <= 46000) return;
    p.answers.forEach(a => { a.soru_kok = String(a.soru_kok || '').slice(0, 60); });
    if (size() <= 46000) return;
    p.answers.forEach(a => { a.cevap = String(a.cevap || '').slice(0, 1200); });
    if (size() <= 46000) return;
    p.answers.forEach(a => { a.cevap = String(a.cevap || '').slice(0, 500); });
  }

  async function submit(auto) {
    if (!run || run.submitting) return;
    run.submitting = true;
    closeConfirm();
    stopRecordingIfAny();
    if (tickTimer) clearInterval(tickTimer);

    const submitBtn = document.getElementById('runnerSubmitBtn');
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = t('saving'); }
    const navBtns = document.querySelectorAll('#runnerQuestionsBody button, #runnerQuestionsBody input, #runnerQuestionsBody textarea');
    navBtns.forEach(b => { b.disabled = true; });

    // v6.8: tam ekran bekleme penceresi
    const hasRec = Object.keys(run.audio).length > 0;
    const steps = t('busySteps').filter((s, i) => i !== 1 || hasRec);
    const stepIdx = { collect: 0, upload: hasRec ? 1 : -1, save: hasRec ? 2 : 1, result: hasRec ? 3 : 2 };
    App.busyShow({ title: t('busyTitle'), steps, warn: t('busyWarn'), note: t('busyNote') });
    App.busyStep(stepIdx.collect, 'done');
    if (hasRec) App.busyStep(stepIdx.upload, 'active');

    await waitUploads(25000);
    if (hasRec) App.busyStep(stepIdx.upload, 'done');
    App.busyStep(stepIdx.save, 'active');

    const placement = run.isPlacement;
    const title = run.assignment.baslik;
    const odevId = run.assignment.odev_id;
    const { payload, correctCount, gradable, eff } = buildPayload(auto);
    const pct = gradable ? Math.round((correctCount / gradable) * 100) : 0;

    const res = await App.apiCall({
      action: 'submitAssignment',
      odev_id: odevId,
      ogrenci_kullanici_adi: eff.kullanici_adi,
      puan: gradable ? `%${pct} (${correctCount}/${gradable})` : 'Bitirildi',
      ogrenci_cevabi_json: payload
    });

    if (!res.ok) {
      App.busyHide();
      navBtns.forEach(b => { b.disabled = false; });
      run.submitting = false;
      saveNow();
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = t('submitAgain'); }
      if (!res.oturum_gecersiz) banner(t('submitFail', res.error || t('conn')), 'danger');
      if (!auto || !(remainingSec() > 0)) {
        // süre dolduysa tick durdu; kullanıcı butonla tekrar deneyebilir
      }
      if (submitBtn) submitBtn.setAttribute('onclick', 'TestRunner.submit(false)');
      return;
    }

    App.busyStep(stepIdx.save, 'done');
    App.busyStep(stepIdx.result, 'active');
    cleanup();
    clearSaved(odevId);
    document.getElementById('stuActiveRunner').style.display = 'none';
    run = null;

    try { await App.refreshAll(); } finally { App.busyHide(); }

    const box = document.getElementById('runnerResultBox');
    if (placement) {
      box.innerHTML = `
        <div class="card" style="background:var(--success-bg); border-color:var(--success-border);">
          <h3 style="margin-top:0;">✅ Seviye Tespit Sınavınız Tamamlandı</h3>
          <p style="margin:0;">Yanıtlarınız başarıyla eğitmeninize gönderildi ve sınav kilitlendi.</p>
        </div>`;
      App.showToast('Seviye tespit sınavı tamamlandı ve eğitmeninize iletildi.');
    } else {
      StudentModule.showSavedPracticeReport(odevId);
      App.showToast(auto ? 'Süre doldu; testiniz teslim edildi. Raporunuz aşağıda.' : 'Practice test tamamlandı! Detaylı raporunuz aşağıda.');
    }
  }

  function cleanup() {
    try { const a = dockAudio(); if (a) a.pause(); } catch { /* yok say */ }
    if (tickTimer) clearInterval(tickTimer);
    clearTimeout(saveTimer);
    clearInterval(recTickTimer);
    window.removeEventListener('beforeunload', beforeUnload);
    document.removeEventListener('visibilitychange', onVisibility);
    if (recStream) recStream.getTracks().forEach(t => t.stop());
    Object.values(run?.audio || {}).forEach(a => { if (a.local) { try { URL.revokeObjectURL(a.local); } catch { /* */ } } });
  }

  /** Çıkış yapılırken: cevaplar zaten kayıtlı, yalnızca zamanlayıcıları durdur. */
  function onLogout() {
    if (run) { saveNow(); cleanup(); run = null; }
    const r = document.getElementById('stuActiveRunner');
    if (r) r.style.display = 'none';
  }

  function isActive() { return Boolean(run) || (typeof PreCheck !== 'undefined' && PreCheck.isOpen()); }

  return {
    start, savedInfo, clearSaved, isActive, onLogout,
    pick, toggleMulti, pickIn, typedIn, ctwTyped, togglePassage, hlAction, editCmd, typed, toggleFlag, go, next, prev,
    toggleRecord, attachFile, retryUpload,
    askFinish, closeConfirm, submit
  };
})();
