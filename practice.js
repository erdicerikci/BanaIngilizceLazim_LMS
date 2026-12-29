/* ==========================================================================
   Bana İngilizce Lazım LMS — v7.6 Günlük Pratik (practice.js)
   Günün kelimesi · Günün 5 sorusu · Kelime bilmecesi · Kelime defteri · Haftalık lig
   Misafirlerde her şey bu cihazda (localStorage) tutulur; sunucuya hiç gidilmez.
   Kodlu öğrencilerde yalnızca günlük puan toplamı lige gönderilir.
   ========================================================================== */
const Practice = (() => {
  const LS_PREFIX = 'bil_practice_v1_';
  const DATA_VER = '7.6';
  const PTS = { word: 10, perQuestion: 10, wordle: 30 };
  const MAX_GUESSES = 6;
  let data = null;
  let dictSet = null;
  let loading = null;
  let wordleInput = '';
  let wordleMsg = '';
  let league = null;
  let leagueAt = 0;
  let leagueLoading = false;

  /* ---------- v7.7: telefona yükleme (misafir) ---------- */
  const INSTALL_HIDE_KEY = 'bil_guest_install_hide_v1';
  let installEvt = null;   // Android Chrome "Uygulamayı yükle" olayı
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isMobile = isIOS || isAndroid || /Mobi/i.test(ua);
  const isStandalone = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; repaintInstall(); });
  window.addEventListener('appinstalled', () => { installEvt = null; repaintInstall(); });

  /* ---------- yardımcılar ---------- */
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  function todayKey(d) { d = d || new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function keyOffset(days) { const d = new Date(); d.setDate(d.getDate() + days); return todayKey(d); }
  function dayNum(key) { const [y, m, d] = key.split('-').map(Number); return Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(2026, 0, 1)) / 864e5); }
  const mod = (n, m) => ((n % m) + m) % m;

  function isGuest() { return !!(App.state && App.state.guest); }
  function uname() {
    if (isGuest()) return 'misafir';
    const eff = App.getEffectiveUser && App.getEffectiveUser();
    return (eff && eff.kullanici_adi) || 'misafir';
  }
  /** Yalnızca gerçek öğrenci oturumu puan gönderir (misafir ve yönetici ön izlemesi göndermez). */
  function canSubmit() {
    const u = App.state && App.state.currentUser;
    return !isGuest() && !!u && u.rol !== 'admin' && !!App.state.token;
  }

  function loadState() {
    try {
      const st = JSON.parse(localStorage.getItem(LS_PREFIX + uname()) || 'null');
      if (st && st.days) { st.notebook = st.notebook || []; return st; }
    } catch (e) { /* bozuk kayıt */ }
    return { days: {}, notebook: [] };
  }
  function saveState(st) {
    // 60 günden eski günleri temizle (kayıt büyümesin)
    const cut = keyOffset(-60);
    Object.keys(st.days).forEach(k => { if (k < cut) delete st.days[k]; });
    try { localStorage.setItem(LS_PREFIX + uname(), JSON.stringify(st)); } catch (e) { /* depolama dolu */ }
  }
  function dayOf(st, key) { if (!st.days[key]) st.days[key] = {}; return st.days[key]; }

  function quizScore(d, qs) {
    if (!d.quiz || !qs) return d.quiz ? (d.quiz.score || 0) : 0;
    return (d.quiz.answers || []).reduce((t, a, i) => t + (qs[i] && a === qs[i].a ? 1 : 0), 0);
  }
  function dayPoints(d) {
    return (d.word ? PTS.word : 0) + ((d.quiz && d.quiz.score) || 0) * PTS.perQuestion + (d.wordle && d.wordle.solved ? PTS.wordle : 0);
  }
  function tasksDone(d) {
    return (d.word ? 1 : 0) + (d.quiz && d.quiz.done ? 1 : 0) + (d.wordle && d.wordle.done ? 1 : 0);
  }
  function streakOf(st) {
    let n = 0;
    let off = tasksDone(st.days[todayKey()] || {}) ? 0 : -1;   // bugün henüz yapılmadıysa dünden say
    while (tasksDone(st.days[keyOffset(off)] || {}) > 0) { n++; off--; }
    return { n, activeToday: tasksDone(st.days[todayKey()] || {}) > 0 };
  }
  function weekPoints(st) {
    const now = new Date();
    const dow = now.getDay() || 7;   // 1 = pazartesi
    let sum = 0;
    for (let i = 0; i < dow; i++) sum += dayPoints(st.days[keyOffset(-i)] || {});
    return sum;
  }

  /** Çalışma Masası için hızlı özet (veri dosyası yüklenmeden). */
  function summary() {
    const st = loadState();
    const d = st.days[todayKey()] || {};
    return { done: tasksDone(d), total: 3, streak: streakOf(st).n, week: weekPoints(st) };
  }

  /* ---------- içerik yükleme (yalnızca panel açılınca) ---------- */
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => res(); s.onerror = () => rej(new Error(src));
      document.head.appendChild(s);
    });
  }
  function ensureData() {
    if (data) return Promise.resolve();
    if (!loading) {
      loading = Promise.all([
        window.BIL_PRACTICE_DATA ? Promise.resolve() : loadScript(`practice-data.js?v=${DATA_VER}`),
        window.BIL_WORDLE_DICT ? Promise.resolve() : loadScript(`wordle-dict.js?v=${DATA_VER}`)
      ]).then(() => {
        data = window.BIL_PRACTICE_DATA;
        dictSet = new Set(String(window.BIL_WORDLE_DICT || '').split(' '));
      }).catch(err => { loading = null; throw err; });
    }
    return loading;
  }
  function todayContent(key) {
    const n = dayNum(key || todayKey());
    const qDay = data.days[mod(n, data.days.length)];
    return {
      word: data.words[mod(n, data.words.length)],
      wordle: data.wordle[mod(n, data.wordle.length)],
      questions: qDay.map(i => data.questions[i])
    };
  }

  /* ---------- puan gönderme ---------- */
  function afterProgress(st) {
    saveState(st);
    try { if (typeof StudentModule !== 'undefined' && StudentModule.markActive && !isGuest()) StudentModule.markActive(); } catch (e) { /* yok say */ }
    if (canSubmit()) {
      const key = todayKey();
      App.apiCall({ action: 'submitPracticePoints', tarih: key, puan: dayPoints(st.days[key] || {}) })
        .then(() => { leagueAt = 0; if (isPanelActive()) loadLeague(true); })
        .catch(() => { /* çevrimdışı: bir sonraki görevde yeniden denenir */ });
    }
  }

  function isPanelActive() { return document.getElementById('panel-practice')?.classList.contains('active'); }

  /* ---------- ana çizim ---------- */
  async function render() {
    const box = document.getElementById('practiceBody');
    if (!box) return;
    if (!data) {
      box.innerHTML = `<div class="card pr-loading">Günün içeriği hazırlanıyor…</div>`;
      try { await ensureData(); } catch (e) {
        box.innerHTML = `<div class="card pr-loading">İçerik yüklenemedi. İnternet bağlantını kontrol edip <button type="button" class="btn-secondary btn-sm" onclick="Practice.render()">tekrar dene</button>.</div>`;
        return;
      }
    }
    const st = loadState();
    const key = todayKey();
    const d = dayOf(st, key);
    const c = todayContent(key);
    const sk = streakOf(st);
    const done = tasksDone(d);
    const guest = isGuest();
    const first = guest ? '' : String(App.getEffectiveUser()?.ad_soyad || '').split(' ')[0];

    box.innerHTML = `
      <div class="pr-hero">
        <div class="pr-hero-top">
          <div>
            <div class="pr-hello">${first ? esc(first) + ', bugünkü' : 'Bugünkü'} görevlerin hazır</div>
            <div class="pr-sub">${done === 3 ? 'Harika! Bugünün tüm görevlerini bitirdin. Yarın yeni kelime ve sorular seni bekliyor.' : sk.n && !sk.activeToday ? `Serini bozma! ${sk.n} gündür devam ediyorsun.` : 'Her gün 3 kısa görev: kelime, 5 soru ve bilmece.'}</div>
          </div>
          <div class="pr-stats">
            <div class="pr-stat streak"><b>🔥 ${sk.n}</b><span>gün seri</span></div>
            <div class="pr-stat"><b>${weekPoints(st)}</b><span>bu hafta puan</span></div>
          </div>
        </div>
        <div class="pr-progress-row"><div class="pr-progress"><div style="width:${Math.round(done / 3 * 100)}%"></div></div><strong>${done} / 3</strong></div>
        <div class="pr-chips">
          <span class="pr-chip ${d.word ? 'ok' : ''}">${d.word ? '✓' : '1'} Günün kelimesi · +${PTS.word}</span>
          <span class="pr-chip ${d.quiz && d.quiz.done ? 'ok' : ''}">${d.quiz && d.quiz.done ? '✓' : '2'} Günün 5 sorusu · +${PTS.perQuestion * 5}</span>
          <span class="pr-chip ${d.wordle && d.wordle.done ? 'ok' : ''}">${d.wordle && d.wordle.done ? '✓' : '3'} Kelime bilmecesi · +${PTS.wordle}</span>
        </div>
      </div>
      <div class="ad-slot" data-ad-slot="practice"></div>
      <div class="pr-grid">
        <section class="card pr-card" id="prWordCard">${wordHtml(c.word, d, st)}</section>
        <section class="card pr-card" id="prQuizCard">${quizHtml(c.questions, d)}</section>
        <section class="card pr-card pr-wide" id="prWordleCard">${wordleHtml(c.wordle, d, st)}</section>
        <section class="card pr-card" id="prNotebookCard">${notebookHtml(st)}</section>
        <section class="card pr-card" id="prLeagueCard">${guest ? guestLeagueHtml() : leagueHtml()}</section>
        ${guest && showInstallCard() ? `<section class="card pr-card pr-wide pr-install" id="prInstallCard">${installHtml()}</section>` : ''}
        <section class="card pr-card pr-wide pr-social" id="prSocialCard">${socialHtml()}</section>
      </div>`;
    if (typeof Ads !== 'undefined') Ads.fillSlots();
    if (!guest) loadLeague(false);
  }

  /* ---------- v7.9: Instagram + kelvo ---------- */
  const IG_URL = 'https://www.instagram.com/banaingilizcelazim.com.tr/';
  const KELVO_URL = 'https://play.google.com/store/apps/details?id=com.kelvo.app';
  function socialHtml() {
    return `
      <div class="pr-label">BİZİ TAKİP ET</div>
      <div class="pr-soc-grid">
        <a class="pr-soc pr-soc-ig" href="${IG_URL}" target="_blank" rel="noopener">
          <span class="pr-soc-ic"><svg class="ig-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5"/><circle cx="12" cy="12" r="4.3"/><circle cx="17.6" cy="6.4" r="1.1" fill="currentColor" stroke="none"/></svg></span>
          <span class="pr-soc-txt"><b>Instagram</b><small>Günün kelimesi, sınav soruları ve ipuçları her gün akışında.</small></span>
          <span class="pr-soc-btn">Takip et</span>
        </a>
        <a class="pr-soc pr-soc-kv" href="${KELVO_URL}" target="_blank" rel="noopener">
          <img class="pr-soc-app" src="icons/kelvo.png?v=7.9" alt="kelvo" />
          <span class="pr-soc-txt"><b>kelvo · Kelime Oyunu</b><small>Pre-Beginner'dan B2'ye 3.800+ kelime, günlük seri, VS Arenası.</small></span>
          <span class="pr-soc-btn">Google Play</span>
        </a>
      </div>`;
  }

  /* ---------- 1) günün kelimesi ---------- */
  function wordHtml(w, d, st) {
    const saved = st.notebook.some(x => x.w === w.w);
    return `
      <div class="pr-label">GÜNÜN KELİMESİ · ${esc(w.l)}</div>
      <div class="pr-word-row"><span class="pr-word">${esc(w.w)}</span><span class="pr-pos">${esc(posTr(w.p))}</span>
        <button type="button" class="btn-secondary btn-sm" onclick="Practice.speak('${esc(w.w)}')" aria-label="Kelimeyi dinle">🔊 Dinle</button></div>
      <div class="pr-mean">${esc(w.t)}</div>
      <div class="pr-example"><i>${esc(w.x)}</i><br><span>${esc(w.xt)}</span>
        <button type="button" class="pr-mini" onclick="Practice.speak(${esc(JSON.stringify(w.x))})" aria-label="Örnek cümleyi dinle">🔊</button></div>
      <div class="pr-actions">
        ${d.word ? `<span class="pr-done">✓ Öğrendin · +${PTS.word} puan</span>` : `<button type="button" class="btn-primary btn-sm" onclick="Practice.learnWord()">Öğrendim ✓ (+${PTS.word})</button>`}
        <button type="button" class="btn-secondary btn-sm" ${saved ? 'disabled' : ''} onclick="Practice.addToNotebook('${esc(w.w)}', ${esc(JSON.stringify(w.t))})">${saved ? '📒 Defterinde' : '📒 Defterime ekle'}</button>
      </div>`;
  }
  function posTr(p) { return ({ verb: 'fiil', noun: 'isim', adjective: 'sıfat', adverb: 'zarf' })[p] || p; }

  function learnWord() {
    const st = loadState();
    const d = dayOf(st, todayKey());
    if (d.word) return;
    d.word = true;
    afterProgress(st);
    App.showToast(`+${PTS.word} puan! Günün kelimesini öğrendin.`);
    render();
  }

  function speak(text) {
    try {
      if (!('speechSynthesis' in window)) return App.showToast('Bu tarayıcı sesli okumayı desteklemiyor.');
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text));
      u.lang = 'en-US'; u.rate = 0.9;
      const v = window.speechSynthesis.getVoices().find(x => /^en(-|_)(US|GB)/i.test(x.lang));
      if (v) u.voice = v;
      window.speechSynthesis.speak(u);
    } catch (e) { /* ses yok */ }
  }

  /* ---------- 2) günün 5 sorusu ---------- */
  function quizHtml(qs, d) {
    const q = d.quiz || { answers: [] };
    const answers = q.answers || [];
    if (q.done) {
      const score = q.score || 0;
      return `
        <div class="pr-label">GÜNÜN 5 SORUSU</div>
        <div class="pr-quiz-done"><div class="pr-big">${score} / 5</div><div>doğru · <b>+${score * PTS.perQuestion} puan</b></div>
          <div class="pr-sub">${score === 5 ? 'Kusursuz! 🎉' : score >= 3 ? 'Güzel iş! Yanlışlarının açıklamalarına göz at.' : 'Yarın yeni sorularla tekrar dene, her gün biraz daha iyi!'}</div></div>
        <details class="pr-review"><summary>Soruları ve açıklamaları gör</summary>
          ${qs.map((x, i) => `<div class="pr-rev ${answers[i] === x.a ? 'ok' : 'bad'}"><div><b>${i + 1}.</b> ${esc(x.q)}</div>
            <div>Doğru cevap: <b>${esc(x.o[x.a])}</b>${answers[i] !== x.a ? ` · Senin cevabın: ${esc(x.o[answers[i]] || '—')}` : ''}</div><small>${esc(x.e)}</small></div>`).join('')}
        </details>`;
    }
    const i = answers.length;
    const pending = q.pending;   // cevaplanmış ama "sonraki"ye basılmamış soru
    const idx = pending !== undefined ? i - 1 : i;
    const cur = qs[idx];
    const chosen = pending !== undefined ? answers[idx] : null;
    return `
      <div class="pr-label-row"><div class="pr-label">GÜNÜN 5 SORUSU</div><span class="pr-count">Soru ${idx + 1} / 5 · ${esc(cur.l)}</span></div>
      <div class="pr-dots">${qs.map((x, k) => `<span class="${k < answers.length ? (answers[k] === x.a ? 'ok' : 'bad') : k === idx ? 'cur' : ''}"></span>`).join('')}</div>
      <div class="pr-q">${esc(cur.q).replace('___', '<span class="pr-blank">_____</span>')}</div>
      <div class="pr-opts">
        ${cur.o.map((o, k) => {
          let cls = '';
          if (chosen !== null) cls = k === cur.a ? 'ok' : (k === chosen ? 'bad' : 'dim');
          return `<button type="button" class="pr-opt ${cls}" ${chosen !== null ? 'disabled' : ''} onclick="Practice.answer(${k})"><span>${'ABCD'[k]}</span>${esc(o)}</button>`;
        }).join('')}
      </div>
      ${chosen !== null ? `
        <div class="pr-expl ${chosen === cur.a ? 'ok' : 'bad'}"><b>${chosen === cur.a ? 'Doğru! +' + PTS.perQuestion : 'Yanlış.'}</b> ${esc(cur.e)}</div>
        <button type="button" class="btn-primary btn-sm" onclick="Practice.nextQuestion()">${idx === 4 ? 'Sonucu gör' : 'Sonraki soru →'}</button>` : ''}`;
  }

  function answer(k) {
    const st = loadState();
    const key = todayKey();
    const d = dayOf(st, key);
    const qs = todayContent(key).questions;
    d.quiz = d.quiz || { answers: [] };
    if (d.quiz.done || d.quiz.pending !== undefined) return;
    d.quiz.answers.push(k);
    d.quiz.pending = true;
    d.quiz.score = quizScore(d, qs);
    saveState(st);
    const card = document.getElementById('prQuizCard');
    if (card) card.innerHTML = quizHtml(qs, d);
  }

  function nextQuestion() {
    const st = loadState();
    const key = todayKey();
    const d = dayOf(st, key);
    const qs = todayContent(key).questions;
    if (!d.quiz) return;
    delete d.quiz.pending;
    if (d.quiz.answers.length >= 5) {
      d.quiz.done = true;
      d.quiz.score = quizScore(d, qs);
      afterProgress(st);
      App.showToast(`5 sorunun ${d.quiz.score} tanesini bildin · +${d.quiz.score * PTS.perQuestion} puan`);
      render();
      return;
    }
    saveState(st);
    const card = document.getElementById('prQuizCard');
    if (card) card.innerHTML = quizHtml(qs, d);
  }

  /* ---------- 3) kelime bilmecesi ---------- */
  /** Wordle renklendirmesi: 2 = doğru yer, 1 = kelimede var, 0 = yok (tekrarlı harfler doğru sayılır). */
  function scoreGuess(guess, answer) {
    const res = [0, 0, 0, 0, 0];
    const left = {};
    for (let i = 0; i < 5; i++) {
      if (guess[i] === answer[i]) res[i] = 2;
      else left[answer[i]] = (left[answer[i]] || 0) + 1;
    }
    for (let i = 0; i < 5; i++) {
      if (res[i] === 0 && left[guess[i]]) { res[i] = 1; left[guess[i]]--; }
    }
    return res;
  }

  function wordleHtml(wd, d, st) {
    const w = d.wordle || { guesses: [] };
    const ans = wd.w;
    const rows = [];
    const keyState = {};
    for (let r = 0; r < MAX_GUESSES; r++) {
      const g = w.guesses[r];
      if (g) {
        const sc = scoreGuess(g, ans);
        sc.forEach((s, i) => { keyState[g[i]] = Math.max(keyState[g[i]] === undefined ? -1 : keyState[g[i]], s); });
        rows.push(`<div class="wd-row">${g.split('').map((ch, i) => `<span class="wd-cell s${sc[i]}">${esc(ch.toUpperCase())}</span>`).join('')}</div>`);
      } else if (r === w.guesses.length && !w.done) {
        const cur = wordleInput.padEnd(5, ' ');
        rows.push(`<div class="wd-row cur">${cur.split('').map(ch => `<span class="wd-cell ${ch.trim() ? 'typed' : ''}">${esc(ch.trim().toUpperCase())}</span>`).join('')}</div>`);
      } else {
        rows.push(`<div class="wd-row">${'<span class="wd-cell"></span>'.repeat(5)}</div>`);
      }
    }
    const saved = st.notebook.some(x => x.w === ans);
    const kb = ['qwertyuiop', 'asdfghjkl', '+zxcvbnm-'].map(line => `<div class="wd-krow">${line.split('').map(ch => {
      if (ch === '+') return `<button type="button" class="wd-key wide" onclick="Practice.wordleKey('Enter')">ENTER</button>`;
      if (ch === '-') return `<button type="button" class="wd-key wide" onclick="Practice.wordleKey('Backspace')" aria-label="Sil">⌫</button>`;
      const s = keyState[ch];
      return `<button type="button" class="wd-key ${s === undefined ? '' : 's' + s}" onclick="Practice.wordleKey('${ch}')">${ch.toUpperCase()}</button>`;
    }).join('')}</div>`).join('');
    return `
      <div class="pr-label-row"><div class="pr-label">KELİME BİLMECESİ</div><span class="pr-count">5 harfli İngilizce kelime · ${MAX_GUESSES} hak</span></div>
      <div class="wd-wrap">
        <div class="wd-board" aria-label="Bilmece tahtası">${rows.join('')}</div>
        <div class="wd-side">
          ${w.done ? `
            <div class="wd-result ${w.solved ? 'ok' : 'bad'}">
              <b>${w.solved ? `Bildin! ${w.guesses.length}. denemede · +${PTS.wordle} puan` : 'Bu sefer olmadı.'}</b>
              <div>Kelime: <b>${esc(ans.toUpperCase())}</b> — ${esc(wd.t)}</div>
              <div class="pr-actions">
                <button type="button" class="btn-secondary btn-sm" onclick="Practice.speak('${esc(ans)}')">🔊 Dinle</button>
                <button type="button" class="btn-secondary btn-sm" ${saved ? 'disabled' : ''} onclick="Practice.addToNotebook('${esc(ans)}', ${esc(JSON.stringify(wd.t))})">${saved ? '📒 Defterinde' : '📒 Defterime ekle'}</button>
                <button type="button" class="btn-secondary btn-sm" onclick="Practice.shareWordle()">📤 Sonucu paylaş</button>
              </div>
            </div>` : `
            <div class="wd-help"><span class="wd-cell s2 mini">A</span> doğru yer <span class="wd-cell s1 mini">B</span> kelimede var <span class="wd-cell s0 mini">C</span> yok</div>
            <div class="wd-msg" role="status" aria-live="polite">${esc(wordleMsg)}</div>
            <div class="wd-kb">${kb}</div>`}
        </div>
      </div>`;
  }

  function redrawWordle() {
    const card = document.getElementById('prWordleCard');
    if (!card || !data) return;
    const st = loadState();
    const key = todayKey();
    card.innerHTML = wordleHtml(todayContent(key).wordle, dayOf(st, key), st);
  }

  function wordleKey(k) {
    if (!data) return;
    const st = loadState();
    const key = todayKey();
    const d = dayOf(st, key);
    d.wordle = d.wordle || { guesses: [] };
    if (d.wordle.done) return;
    wordleMsg = '';
    if (k === 'Backspace') { wordleInput = wordleInput.slice(0, -1); return redrawWordle(); }
    if (k === 'Enter') {
      if (wordleInput.length < 5) { wordleMsg = '5 harf yazmalısın.'; return redrawWordle(); }
      if (!dictSet.has(wordleInput)) { wordleMsg = `"${wordleInput.toUpperCase()}" sözlükte yok, başka bir kelime dene.`; return redrawWordle(); }
      const ans = todayContent(key).wordle.w;
      d.wordle.guesses.push(wordleInput);
      wordleInput = '';
      if (d.wordle.guesses[d.wordle.guesses.length - 1] === ans) {
        d.wordle.done = true; d.wordle.solved = true;
        afterProgress(st);
        App.showToast(`Tebrikler! +${PTS.wordle} puan`);
        return render();
      }
      if (d.wordle.guesses.length >= MAX_GUESSES) {
        d.wordle.done = true; d.wordle.solved = false;
        afterProgress(st);
        return render();
      }
      saveState(st);
      return redrawWordle();
    }
    if (/^[a-z]$/i.test(k) && wordleInput.length < 5) { wordleInput += k.toLowerCase(); return redrawWordle(); }
  }

  async function shareWordle() {
    const st = loadState();
    const key = todayKey();
    const d = dayOf(st, key);
    if (!d.wordle || !d.wordle.done) return;
    const ans = todayContent(key).wordle.w;
    const grid = d.wordle.guesses.map(g => scoreGuess(g, ans).map(s => ['⬜', '🟨', '🟩'][s]).join('')).join('\n');
    const [y, m, dd] = key.split('-');
    const text = `bil! Kelime Bilmecesi ${dd}.${m}.${y} — ${d.wordle.solved ? d.wordle.guesses.length : 'X'}/${MAX_GUESSES}\n${grid}\nlms.banaingilizcelazim.com.tr`;
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      App.showToast('Sonuç kopyalandı, istediğin yere yapıştırabilirsin.');
    } catch (e) { /* paylaşım iptal edildi */ }
  }

  document.addEventListener('keydown', e => {
    if (!isPanelActive() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable) return;
    if (!document.getElementById('prWordleCard')) return;
    if (e.key === 'Enter' || e.key === 'Backspace' || /^[a-zA-Z]$/.test(e.key)) {
      const st = loadState();
      const d = st.days[todayKey()] || {};
      if (d.wordle && d.wordle.done) return;
      // Enter bir düğmeye odaklıyken o düğmeye bırakılır
      if (e.key === 'Enter' && document.activeElement && document.activeElement.tagName === 'BUTTON' && !document.activeElement.classList.contains('wd-key')) return;
      e.preventDefault();
      wordleKey(e.key);
    }
  });

  /* ---------- kelime defteri ---------- */
  function notebookHtml(st) {
    const list = st.notebook.slice().reverse();
    return `
      <div class="pr-label-row"><div class="pr-label">KELİME DEFTERİM</div><span class="pr-count">${list.length} kelime</span></div>
      ${list.length ? `<div class="pr-nb">${list.slice(0, 60).map(x => `
        <div class="pr-nb-row"><button type="button" class="pr-mini" onclick="Practice.speak('${esc(x.w)}')" aria-label="${esc(x.w)} dinle">🔊</button>
          <b>${esc(x.w)}</b><span>${esc(x.t)}</span>
          <button type="button" class="pr-mini" onclick="Practice.removeFromNotebook('${esc(x.w)}')" aria-label="${esc(x.w)} sil">✕</button></div>`).join('')}</div>`
        : `<p class="ws-muted">Günün kelimesini ya da bilmece kelimesini "📒 Defterime ekle" ile buraya kaydedebilirsin.</p>`}`;
  }
  function addToNotebook(w, t) {
    const st = loadState();
    if (!st.notebook.some(x => x.w === w)) st.notebook.push({ w, t, tarih: todayKey() });
    if (st.notebook.length > 300) st.notebook = st.notebook.slice(-300);
    saveState(st);
    App.showToast(`"${w}" kelime defterine eklendi.`);
    render();
  }
  function removeFromNotebook(w) {
    const st = loadState();
    st.notebook = st.notebook.filter(x => x.w !== w);
    saveState(st);
    const card = document.getElementById('prNotebookCard');
    if (card) card.innerHTML = notebookHtml(st);
  }

  /* ---------- haftalık lig ---------- */
  function guestLeagueHtml() {
    return `
      <div class="pr-label">HAFTALIK LİG</div>
      <div class="pr-locked">
        <div class="pr-lock-ico" aria-hidden="true">🏆</div>
        <b>Lig, kodlu öğrencilere özel</b>
        <p>Kayıtlı öğrenciler her hafta puanlarıyla sıralamaya girer. Deneme sınavları, sınav analizi ve öğretmen takibi de premium tarafta.</p>
        <button type="button" class="btn-primary btn-sm" onclick="App.openPanel('panel-guest-premium')">Premium'u incele</button>
      </div>`;
  }
  function leagueHtml() {
    const head = `<div class="pr-label-row"><div class="pr-label">HAFTALIK LİG</div>${league && league.hafta_bit ? `<span class="pr-count">Pazar gece biter</span>` : ''}</div>`;
    if (!league) return head + `<p class="ws-muted">${leagueLoading ? 'Sıralama yükleniyor…' : 'Sıralama birazdan görünecek.'}</p>`;
    if (!league.ok) return head + `<p class="ws-muted">Sıralama şu an alınamadı. ${esc(league.error || '')}</p>`;
    const rows = league.liste || [];
    const me = league.benim;
    return head + (rows.length ? `
      <div class="pr-league">${rows.slice(0, 10).map(r => `
        <div class="pr-lg-row ${r.ben ? 'me' : ''} ${r.sira === 1 ? 'first' : ''}"><span>${r.sira}.</span><b>${esc(r.ben ? 'Sen' : r.ad)}</b><span>${r.puan}</span></div>`).join('')}
      </div>
      ${me && me.sira > 10 ? `<div class="pr-lg-row me"><span>${me.sira}.</span><b>Sen</b><span>${me.puan}</span></div>` : ''}
      <small class="ws-muted">${league.katilimci} öğrenci bu hafta puan topladı. Yalnızca ad ve soyadın baş harfi görünür.</small>`
      : `<p class="ws-muted">Bu hafta henüz kimse puan toplamadı. İlk sen ol!</p>`);
  }
  async function loadLeague(force) {
    if (isGuest() || leagueLoading) return;
    if (!force && league && Date.now() - leagueAt < 60000) { paintLeague(); return; }
    leagueLoading = true;
    const eff = App.getEffectiveUser && App.getEffectiveUser();
    const res = await App.apiCall({ action: 'getLeague', kullanici_adi: eff ? eff.kullanici_adi : '' });
    leagueLoading = false;
    league = res && res.ok !== undefined ? res : { ok: false };
    if (res && !res.ok && /Bilinmeyen işlem/.test(res.error || '')) league = { ok: false, error: 'Sunucu henüz güncellenmemiş (Kod.gs v7.6 gerekli).' };
    leagueAt = Date.now();
    paintLeague();
  }
  function paintLeague() {
    const card = document.getElementById('prLeagueCard');
    if (card && !isGuest()) card.innerHTML = leagueHtml();
  }

  /* ---------- telefona yükle kartı ---------- */
  function showInstallCard() {
    if (isStandalone()) return false;                       // zaten uygulama olarak açılmış
    try { return localStorage.getItem(INSTALL_HIDE_KEY) !== '1'; } catch (e) { return true; }
  }
  function guestLink() {
    return location.origin + location.pathname.replace(/index\.html$/, '') + '?misafir=1';
  }
  function qrSvg(text) {
    try {
      const q = qrcode(0, 'M');
      q.addData(text);
      q.make();
      return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    } catch (e) { return ''; }
  }
  function installHtml() {
    const head = `<div class="pr-label-row"><div class="pr-label">📲 TELEFONA YÜKLE</div>
      <button type="button" class="pr-mini" onclick="Practice.hideInstall()" aria-label="Bu kartı gizle">Gizle ✕</button></div>`;
    const perks = `<div class="pr-inst-perks"><span>📱 Ana ekranda ikon</span><span>⚡ Tek dokunuşla aç</span><span>🔥 Serini her gün sürdür</span></div>`;
    if (isIOS) {
      return head + `
        <div class="pr-inst-title">Bana İngilizce Lazım'ı iPhone'una uygulama gibi ekle</div>
        <ol class="pr-inst-steps">
          <li>Safari'de alttaki <b>Paylaş</b> düğmesine dokun <span class="pr-inst-ico">⬆︎</span> (kare ve yukarı ok).</li>
          <li>Listeyi kaydırıp <b>Ana Ekrana Ekle</b>'yi seç, sonra <b>Ekle</b>'ye dokun.</li>
          <li>Ana ekrandaki <b>bil!</b> ikonundan aç ve <b>Misafir olarak başla</b>'ya bir kez dokun.</li>
        </ol>${perks}
        <p class="ws-muted">Not: iPhone, ana ekrandaki uygulamayı Safari'den ayrı tutar; serin ve kelime defterin uygulamada yeniden başlar. Uygulamayı ekledikten sonra hep oradan devam et.</p>`;
    }
    if (isMobile) {
      return head + `
        <div class="pr-inst-title">Bana İngilizce Lazım'ı telefonuna uygulama olarak yükle</div>
        ${installEvt
          ? `<button type="button" class="btn-primary" onclick="Practice.installApp()">⬇ Uygulamayı yükle</button>`
          : `<ol class="pr-inst-steps"><li>Tarayıcının sağ üstündeki menüye dokun (<b>⋮</b>).</li><li><b>Uygulamayı yükle</b> ya da <b>Ana ekrana ekle</b>'yi seç.</li><li>Ana ekrandaki <b>bil!</b> ikonundan aç; kaldığın yerden devam edersin.</li></ol>`}
        ${perks}
        <p class="ws-muted">Mağazadan indirmen gerekmez, yer kaplamaz; her zaman en güncel sürüm açılır.</p>`;
    }
    // bilgisayar: telefonla okutulacak QR kodu
    return head + `
      <div class="pr-inst-desk">
        <div class="pr-inst-qr" aria-label="Telefonla okutulacak QR kodu">${qrSvg(guestLink())}</div>
        <div class="pr-inst-text">
          <div class="pr-inst-title">Telefonunda da oyna</div>
          <ol class="pr-inst-steps">
            <li>Telefonunun kamerasıyla bu kodu okut; site misafir olarak açılır.</li>
            <li>Açılan sayfada bu kartın gösterdiği adımlarla <b>ana ekrana ekle</b>.</li>
            <li>Her gün ana ekrandaki <b>bil!</b> ikonundan gir, serini bozma.</li>
          </ol>
          ${perks}
          <p class="ws-muted">Mağazadan indirmen gerekmez. Bilgisayardaki ilerlemen telefona taşınmaz; telefonda yeni bir seri başlar.</p>
        </div>
      </div>`;
  }
  function repaintInstall() {
    const card = document.getElementById('prInstallCard');
    if (!card) return;
    if (!showInstallCard()) { card.remove(); return; }
    card.innerHTML = installHtml();
  }
  async function installApp() {
    if (!installEvt) return;
    installEvt.prompt();
    try { await installEvt.userChoice; } catch (e) { /* vazgeçildi */ }
    installEvt = null;
    repaintInstall();
  }
  function hideInstall() {
    try { localStorage.setItem(INSTALL_HIDE_KEY, '1'); } catch (e) { /* yok say */ }
    document.getElementById('prInstallCard')?.remove();
    App.showToast('Kart gizlendi. İstersen sol menüdeki "📲 Telefona yükle" ile tekrar açabilirsin.');
  }
  /** Menüden: kartı yeniden göster ve oraya kaydır. */
  function openInstall() {
    try { localStorage.removeItem(INSTALL_HIDE_KEY); } catch (e) { /* yok say */ }
    App.openPanel('panel-practice');
    setTimeout(() => {
      const el = document.getElementById('prInstallCard');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else if (isStandalone()) App.showToast('Zaten uygulamanın içindesin 👍');
    }, 400);
  }

  function onLogout() { league = null; leagueAt = 0; wordleInput = ''; wordleMsg = ''; }

  return {
    render, summary, learnWord, speak, answer, nextQuestion, wordleKey, shareWordle,
    addToNotebook, removeFromNotebook, onLogout, scoreGuess, todayKey,
    installApp, hideInstall, openInstall
  };
})();
