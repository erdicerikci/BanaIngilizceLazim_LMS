/* ==========================================================================
   Bana İngilizce Lazım LMS — v8.3 Günlük Pratik (practice.js)
   Günün kelimesi · 5 soru · bilmece · deyim · Dinle & Yaz · Eşleştir · Cümle Kur · Hata Avı
   Mini Okuma · Kelime Defteri (aralıklı tekrar + kart modu) · Mini Seviye Testi · Haftalık lig
   Misafirlerde her şey bu cihazda (localStorage) tutulur; sunucuya hiç gidilmez.
   Kodlu öğrencilerde yalnızca günlük puan toplamı lige gönderilir.
   ========================================================================== */
const Practice = (() => {
  const LS_PREFIX = 'bil_practice_v1_';
  const DATA_VER = '7.6';
  const PTS = { word: 10, perQuestion: 10, wordle: 30 };
  const MAX_GUESSES = 6;
  let data = null;
  let data2 = null;
  const DATA2_VER = '8.4';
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
  /* ---------- v8.3: görev listesi ---------- */
  const TASKS = [
    { id: 'word', ic: '📖', t: 'Günün kelimesi', pts: 10 },
    { id: 'quiz', ic: '✅', t: 'Günün 5 sorusu', pts: 50 },
    { id: 'wordle', ic: '🔤', t: 'Kelime bilmecesi', pts: 30 },
    { id: 'idiom', ic: '💬', t: 'Günün deyimi', pts: 5, yeni: true },
    { id: 'dict', ic: '🎧', t: 'Dinle & Yaz', pts: 10, yeni: true },
    { id: 'match', ic: '⏱️', t: 'Kelime Eşleştir', pts: 10, yeni: true },
    { id: 'build', ic: '🧩', t: 'Cümle Kur', pts: 10, yeni: true },
    { id: 'hunt', ic: '🔎', t: 'Hata Avı', pts: 10, yeni: true },
    { id: 'read', ic: '📚', t: 'Mini Okuma', pts: 10, yeni: true },
    { id: 'review', ic: '📒', t: 'Kelime Defterim', pts: 10, yeni: true }
  ];
  const TASK_BY_ID = Object.fromEntries(TASKS.map(t => [t.id, t]));
  const HUNT_N = 8;

  function dueList(st) { const k = todayKey(); return (st.notebook || []).filter(x => !x.due || x.due <= k); }
  function taskDone(id, d, st) {
    switch (id) {
      case 'word': return !!d.word;
      case 'quiz': return !!(d.quiz && d.quiz.done);
      case 'wordle': return !!(d.wordle && d.wordle.done);
      case 'idiom': return !!d.idiom;
      case 'dict': case 'build': case 'hunt': case 'read': case 'match': return !!(d[id] && d[id].done);
      case 'review': return !!d.reviewPts || (!!st && (st.notebook || []).length > 0 && dueList(st).length === 0);
    }
    return false;
  }
  function activeTasks(st) { return TASKS.filter(t => t.id !== 'review' || (st && (st.notebook || []).length > 0)); }
  function dayPoints(d) {
    return (d.word ? PTS.word : 0) + ((d.quiz && d.quiz.score) || 0) * PTS.perQuestion + (d.wordle && d.wordle.solved ? PTS.wordle : 0)
      + (d.idiom ? 5 : 0)
      + (d.dict && d.dict.done ? (d.dict.score || 0) * 2 : 0)
      + (d.match && d.match.done ? 10 : 0)
      + (d.build && d.build.done ? (d.build.score || 0) * 2 : 0)
      + (d.hunt && d.hunt.done ? Math.round((d.hunt.score || 0) * 10 / HUNT_N) : 0)
      + (d.read && d.read.done ? (d.read.score || 0) * 5 : 0)
      + (d.reviewPts ? 10 : 0);
  }
  /** st verilmezse "Kelime Defterim" sayılmaz (seri hesabı için yeterli). */
  function tasksDone(d, st) { return TASKS.reduce((n, t) => n + (taskDone(t.id, d, st) ? 1 : 0), 0); }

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
    const tasks = activeTasks(st);
    return { done: tasks.filter(t => taskDone(t.id, d, st)).length, total: tasks.length, streak: streakOf(st).n, week: weekPoints(st) };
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
        window.BIL_WORDLE_DICT ? Promise.resolve() : loadScript(`wordle-dict.js?v=${DATA_VER}`),
        window.BIL_PRACTICE_DATA2 ? Promise.resolve() : loadScript(`practice-data2.js?v=${DATA2_VER}`)
      ]).then(() => {
        data = window.BIL_PRACTICE_DATA;
        data2 = window.BIL_PRACTICE_DATA2 || {};
        dictSet = new Set(String(window.BIL_WORDLE_DICT || '').split(' '));
      }).catch(err => { loading = null; throw err; });
    }
    return loading;
  }
  function pickN(arr, start, n) { const out = []; if (!arr || !arr.length) return out; for (let j = 0; j < n; j++) out.push(arr[mod(start + j, arr.length)]); return out; }
  function todayContent(key) {
    const n = dayNum(key || todayKey());
    const qDay = data.days[mod(n, data.days.length)];
    const D2 = data2 || {};
    const sent = D2.sentences || [];
    const lq = D2.levelq || [];
    const byL = L => (L === 'A1' || L === 'A2' ? lq : data.questions).filter(q => q.l === L);
    const level = [];
    ['A1', 'A2', 'B1', 'B2', 'C1'].forEach((L, k) => { pickN(byL(L), n * 2 + 11 * k + 37, 2).forEach(q => level.push(Object.assign({ l: L }, q))); });
    return {
      word: data.words[mod(n, data.words.length)],
      wordle: data.wordle[mod(n, data.wordle.length)],
      questions: qDay.map(i => data.questions[i]),
      idiom: D2.idioms && D2.idioms.length ? D2.idioms[mod(n, D2.idioms.length)] : null,
      dict: pickN(sent, n * 5, 5),
      build: pickN(sent, n * 5 + Math.floor(sent.length / 2), 5),
      hunt: pickN(D2.hunt, n * HUNT_N, HUNT_N),
      reading: D2.readings && D2.readings.length ? D2.readings[mod(n, D2.readings.length)] : null,
      match: pickN(data.words, n * 8 + 180, 8),
      level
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

  /* ---------- ana çizim (v8.3: görev listesi + tek etkinlik görünümü) ---------- */
  let view = null;   // null = görev listesi; yoksa açık etkinliğin kimliği
  function open(id) { stopMatchTimer(); view = id; resetTransient(); render(); scrollTop(); }
  function back() { stopMatchTimer(); view = null; resetTransient(); render(); scrollTop(); }
  function scrollTop() { try { document.getElementById('panel-practice')?.scrollIntoView({ block: 'start' }); window.scrollTo({ top: 0 }); } catch (e) { /* yok say */ } }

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
    if (!isPanelActive()) stopMatchTimer();
    const st = loadState();
    const key = todayKey();
    const d = dayOf(st, key);
    const c = todayContent(key);
    if (view) { box.innerHTML = activityHtml(view, c, d, st); afterActivityRender(view); return; }

    const sk = streakOf(st);
    const tasks = activeTasks(st);
    const done = tasks.filter(t => taskDone(t.id, d, st)).length;
    const total = tasks.length;
    const guest = isGuest();
    const first = guest ? '' : String(App.getEffectiveUser()?.ad_soyad || '').split(' ')[0];

    box.innerHTML = `
      <div class="pr-hero">
        <div class="pr-hero-top">
          <div>
            <div class="pr-hello">${first ? esc(first) + ', bugünkü' : 'Bugünkü'} görevlerin hazır</div>
            <div class="pr-sub">${done === total ? 'Harika! Bugünün tüm görevlerini bitirdin. Yarın hepsi yenileniyor.' : sk.n && !sk.activeToday ? `Serini bozma! ${sk.n} gündür devam ediyorsun.` : 'Her gün yenilenen kısa görevler: istediğinden başla, puan topla.'}</div>
          </div>
          <div class="pr-stats">
            <div class="pr-stat streak"><b>🔥 ${sk.n}</b><span>gün seri</span></div>
            <div class="pr-stat"><b>${weekPoints(st)}</b><span>bu hafta puan</span></div>
          </div>
        </div>
        <div class="pr-progress-row"><div class="pr-progress"><div style="width:${Math.round(done / total * 100)}%"></div></div><strong>${done} / ${total}</strong></div>
      </div>
      <div class="ad-slot" data-ad-slot="practice"></div>
      <div class="px-head"><span class="pr-label">BUGÜNÜN GÖREVLERİ</span><span class="pr-count">Her gün yenilenir</span></div>
      <div class="px-list">
        ${TASKS.map(t => taskRowHtml(t, c, d, st)).join('')}
      </div>
      ${levelBannerHtml(st)}
      <div class="pr-grid">
        <section class="card pr-card" id="prLeagueCard">${guest ? guestLeagueHtml() : leagueHtml()}</section>
        ${guest && showInstallCard() ? `<section class="card pr-card pr-wide pr-install" id="prInstallCard">${installHtml()}</section>` : `<section class="card pr-card pr-social" id="prSocialCard">${socialHtml()}</section>`}
        ${guest && showInstallCard() ? `<section class="card pr-card pr-wide pr-social" id="prSocialCard">${socialHtml()}</section>` : ''}
      </div>`;
    if (typeof Ads !== 'undefined') Ads.fillSlots();
    if (!guest) loadLeague(false);
  }

  function taskSub(id, c, d, st) {
    switch (id) {
      case 'word': return d.word ? `${c.word.w} · ${c.word.t}` : 'Bugünün kelimesini öğren';
      case 'quiz': return d.quiz && d.quiz.done ? `${d.quiz.score || 0} / 5 doğru` : d.quiz && d.quiz.answers && d.quiz.answers.length ? `${d.quiz.answers.length} / 5 cevaplandı` : '5 soruluk mini test';
      case 'wordle': return d.wordle && d.wordle.done ? (d.wordle.solved ? `${d.wordle.guesses.length}. denemede bildin` : 'Bu sefer olmadı, yarın yenisi var') : '5 harfli kelimeyi 6 denemede bul';
      case 'idiom': return c.idiom ? `${c.idiom.p} · ${c.idiom.k}` : '';
      case 'dict': return d.dict && d.dict.done ? `${d.dict.score} / 5 cümle doğru` : '5 cümleyi dinle, duyduğunu yaz';
      case 'match': return d.match && d.match.done ? `${d.match.time} saniyede bitirdin${st.matchBest ? ` · rekorun ${st.matchBest} sn` : ''}` : '60 saniyede 8 çift, rekorunu kır';
      case 'build': return d.build && d.build.done ? `${d.build.score} / 5 cümle doğru` : 'Karışık kelimeleri doğru sıraya diz';
      case 'hunt': return d.hunt && d.hunt.done ? `${d.hunt.score} / ${HUNT_N} doğru` : 'Türklerin en sık yaptığı hatalar';
      case 'read': return d.read && d.read.done ? `${d.read.score} / 2 doğru` : c.reading ? `${c.reading.title} · ${c.reading.l}` : '80 kelimelik parça, 2 soru';
      case 'review': { if (!(st.notebook || []).length) return 'Kelime ekledikçe burada tekrar edip kart modunda çalışırsın'; const n = dueList(st).length; return n ? `Bugün tekrar edilecek ${n} kelime` : 'Bugünlük tekrar tamam · kart moduna geçebilirsin'; }
    }
    return '';
  }
  function taskPtsLabel(id, d) {
    const t = TASK_BY_ID[id];
    if (taskDone(id, d, null) || (id === 'review' && d.reviewPts)) return '';
    return `+${t.pts}`;
  }
  function taskRowHtml(t, c, d, st) {
    const ok = taskDone(t.id, d, st);
    const due = t.id === 'review' ? dueList(st).length : 0;
    if (t.id === 'review' && !(st.notebook || []).length) return `
      <button type="button" class="px-row" onclick="Practice.open('review')">
        <span class="px-ic px-ic-review" aria-hidden="true">${t.ic}</span>
        <span class="px-txt"><b>${esc(t.t)} <span class="px-new">YENİ</span></b><small>${esc(taskSub(t.id, c, d, st))}</small></span>
      </button>`;
    const right = ok ? '<span class="px-ok" aria-label="Tamamlandı">✓</span>'
      : t.id === 'review' && due ? `<span class="px-badge">${due}</span>` : `<span class="px-pts">${taskPtsLabel(t.id, d)}</span>`;
    return `
      <button type="button" class="px-row ${ok ? 'done' : ''}" onclick="Practice.open('${t.id}')">
        <span class="px-ic px-ic-${t.id}" aria-hidden="true">${t.ic}</span>
        <span class="px-txt"><b>${esc(t.t)}${t.yeni ? ' <span class="px-new">YENİ</span>' : ''}</b><small>${esc(taskSub(t.id, c, d, st))}</small></span>
        ${right}
      </button>`;
  }

  function activityHtml(id, c, d, st) {
    const t = id === 'level' ? { t: 'Mini Seviye Testi', pts: 0 } : id === 'cards' ? { t: 'Kart modu', pts: 0 } : TASK_BY_ID[id];
    if (!t) { view = null; return ''; }
    const backTo = id === 'cards' ? `Practice.open('review')` : 'Practice.back()';
    const pts = t.pts && !taskDone(id, d, st) ? `<span class="px-pts">+${t.pts} puan</span>` : '';
    let body = '';
    switch (id) {
      case 'word': body = `<section class="card pr-card" id="prWordCard">${wordHtml(c.word, d, st)}</section>`; break;
      case 'quiz': body = `<section class="card pr-card" id="prQuizCard">${quizHtml(c.questions, d)}</section>`; break;
      case 'wordle': body = `<section class="card pr-card" id="prWordleCard">${wordleHtml(c.wordle, d, st)}</section>`; break;
      case 'idiom': body = `<section class="card pr-card" id="pxCard">${idiomHtml(c.idiom, d, st)}</section>`; break;
      case 'dict': body = `<section class="card pr-card" id="pxCard">${dictHtml(c.dict, d)}</section>`; break;
      case 'match': body = `<section class="card pr-card" id="pxCard">${matchHtml(c.match, d, st)}</section>`; break;
      case 'build': body = `<section class="card pr-card" id="pxCard">${buildHtml(c.build, d)}</section>`; break;
      case 'hunt': body = `<section class="card pr-card" id="pxCard">${huntHtml(c.hunt, d)}</section>`; break;
      case 'read': body = `<section class="card pr-card" id="pxCard">${readHtml(c.reading, d)}</section>`; break;
      case 'review': body = `<section class="card pr-card" id="pxCard">${reviewHtml(st, d)}</section>${(st.notebook || []).length ? `<section class="card pr-card" id="prNotebookCard">${notebookHtml(st)}</section>` : ''}`; break;
      case 'cards': body = `<section class="card pr-card" id="pxCard">${cardsHtml(st)}</section>`; break;
      case 'level': body = `<section class="card pr-card" id="pxCard">${levelHtml(c.level, st)}</section>`; break;
    }
    return `
      <div class="px-view">
        <div class="px-top">
          <button type="button" class="btn-secondary btn-sm px-back" onclick="${backTo}">← ${id === 'cards' ? 'Defterim' : 'Görevler'}</button>
          <h2 class="px-title">${esc(t.t)}</h2>
          ${pts}
        </div>
        ${body}
      </div>`;
  }
  function redrawCard() {
    const card = document.getElementById('pxCard');
    if (!card || !view) return render();
    const st = loadState(); const key = todayKey(); const d = dayOf(st, key); const c = todayContent(key);
    const html = activityHtml(view, c, d, st);
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    const fresh = tmp.querySelector('#pxCard');
    if (fresh) card.innerHTML = fresh.innerHTML;
    afterActivityRender(view);
  }
  function afterActivityRender(id) {
    if (id === 'dict') { const ta = document.getElementById('pxDictIn'); if (ta && !ta.disabled && !isMobile) ta.focus({ preventScroll: true }); }
    if (id === 'match' && matchGame && !matchGame.over && !matchGame.timer) matchGame.timer = setInterval(matchTick, 250);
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

  function speak(text, rate) {
    try {
      if (!('speechSynthesis' in window)) return App.showToast('Bu tarayıcı sesli okumayı desteklemiyor.');
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text));
      u.lang = 'en-US'; u.rate = rate || 0.9;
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

  /* ---------- v8.3 yardımcılar ---------- */
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shuffled(arr, seed) { const r = rng(seed); const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const shortTr = t => String(t || '').split(/[,;(]/)[0].trim();
  const CONTRACTIONS = [[/\bcan't\b/g, 'can not'], [/\bcannot\b/g, 'can not'], [/\bwon't\b/g, 'will not'], [/\bshan't\b/g, 'shall not'],
    [/n't\b/g, ' not'], [/\bi'm\b/g, 'i am'], [/'re\b/g, ' are'], [/'ve\b/g, ' have'], [/'ll\b/g, ' will'], [/'d\b/g, ' would']];
  const normWords = s => {
    let t = String(s || '').toLowerCase().replace(/[’`]/g, "'");
    CONTRACTIONS.forEach(([re, rep]) => { t = t.replace(re, rep); });
    return t.replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
  };
  function resetTransient() { buildPick = []; buildChecked = null; dictResult = null; huntPending = null; readPending = null; levelPending = null; reviewShown = false; glossMsg = ''; matchGame = null; }
  let buildPick = [], buildChecked = null, dictResult = null, huntPending = null, readPending = null, levelPending = null, reviewShown = false, glossMsg = '';
  function silentAdd(st, w, t) {
    if (!w || st.notebook.some(x => x.w === w)) return false;
    st.notebook.push({ w, t, tarih: todayKey() });
    if (st.notebook.length > 300) st.notebook = st.notebook.slice(-300);
    return true;
  }

  /* ---------- 4) günün deyimi ---------- */
  function idiomHtml(it, d, st) {
    if (!it) return '<p class="ws-muted">Bugünün deyimi hazırlanıyor.</p>';
    const saved = st.notebook.some(x => x.w === it.p);
    return `
      <div class="pr-label">${esc(it.k.toUpperCase())} · ${esc(it.l)}</div>
      <div class="px-idiom">
        <div class="pr-word-row"><span class="pr-word">${esc(it.p)}</span>
          <button type="button" class="btn-secondary btn-sm" onclick="Practice.speak(${esc(JSON.stringify(it.p))})" aria-label="Dinle">🔊 Dinle</button></div>
        <div class="pr-mean">${esc(it.t)}</div>
      </div>
      ${(it.x || []).map(x => `<div class="pr-example"><i>${esc(x[0])}</i><br><span>${esc(x[1])}</span>
        <button type="button" class="pr-mini" onclick="Practice.speak(${esc(JSON.stringify(x[0]))})" aria-label="Örnek cümleyi dinle">🔊</button></div>`).join('')}
      ${it.c && it.c.length ? `<div class="px-note"><b>Karıştırma:</b> ${it.c.map(x => `<b>${esc(x[0])}</b> · ${esc(x[1])}`).join(' &nbsp;|&nbsp; ')}</div>` : ''}
      <div class="pr-actions">
        ${d.idiom ? `<span class="pr-done">✓ Öğrendin · +5 puan</span>` : `<button type="button" class="btn-primary btn-sm" onclick="Practice.learnIdiom()">Öğrendim ✓ (+5)</button>`}
        <button type="button" class="btn-secondary btn-sm" ${saved ? 'disabled' : ''} onclick="Practice.addToNotebook(${esc(JSON.stringify(it.p))}, ${esc(JSON.stringify(it.t))})">${saved ? '📒 Defterinde' : '📒 Defterime ekle'}</button>
      </div>`;
  }
  function learnIdiom() {
    const st = loadState(); const d = dayOf(st, todayKey());
    if (d.idiom) return;
    d.idiom = true; afterProgress(st);
    App.showToast('+5 puan! Günün deyimini öğrendin.');
    render();
  }

  /* ---------- 5) dinle & yaz ---------- */
  function diffWords(expected, typed) {
    const a = normWords(expected), b = normWords(typed);
    const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const hit = new Array(a.length).fill(false);
    let i = 0, j = 0;
    while (i < a.length && j < b.length) { if (a[i] === b[j]) { hit[i] = true; i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++; }
    const matched = hit.filter(Boolean).length;
    const extra = b.length - matched;
    return { hit, matched, total: a.length, extra, ok: matched === a.length && extra === 0 };
  }
  function markSentence(sentence, hit) {
    const toks = String(sentence).split(/\s+/);
    let k = 0;
    return toks.map(tok => {
      const has = normWords(tok).length > 0;
      if (!has) return esc(tok);
      const ok = hit[k]; k += normWords(tok).length;
      return ok ? `<span class="px-hit">${esc(tok)}</span>` : `<span class="px-miss">${esc(tok)}</span>`;
    }).join(' ');
  }
  function dictHtml(list, d) {
    const s = d.dict || { res: [] };
    if (s.done) {
      return `
        <div class="pr-quiz-done"><div class="pr-big">${s.score} / 5</div><div>cümleyi eksiksiz yazdın · <b>+${s.score * 2} puan</b></div></div>
        <details class="pr-review" open><summary>Cümleler</summary>
          ${list.map((x, i) => `<div class="pr-rev ${s.res[i] && s.res[i].ok ? 'ok' : 'bad'}"><div><b>${i + 1}.</b> ${esc(x.en)} <button type="button" class="pr-mini" onclick="Practice.speak(${esc(JSON.stringify(x.en))})" aria-label="Dinle">🔊</button></div><small>${esc(x.tr)}</small></div>`).join('')}
        </details>`;
    }
    const i = s.res.length;
    const cur = list[i];
    const r = dictResult;
    return `
      <div class="pr-label-row"><div class="pr-label">DİNLE &amp; YAZ</div><span class="pr-count">Cümle ${i + 1} / 5 · ${esc(cur.l || 'B1')}</span></div>
      <div class="pr-dots">${list.map((x, k) => `<span class="${k < s.res.length ? (s.res[k].ok ? 'ok' : 'bad') : k === i ? 'cur' : ''}"></span>`).join('')}</div>
      <div class="px-play">
        <button type="button" class="px-playbtn" onclick="Practice.dictPlay(0.9)" aria-label="Cümleyi dinle">🔊</button>
        <div class="pr-actions"><button type="button" class="btn-secondary btn-sm" onclick="Practice.dictPlay(0.6)">🐢 Yavaş dinle</button></div>
        <small class="ws-muted">Ses, cihazının kendi İngilizce sesiyle okunur.</small>
      </div>
      <label for="pxDictIn" class="px-lbl">Duyduğunu yaz</label>
      <textarea id="pxDictIn" class="px-input" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false" ${r ? 'disabled' : ''} placeholder="Cümleyi buraya yaz…">${r ? esc(r.typed) : ''}</textarea>
      ${r ? `
        <div class="pr-expl ${r.ok ? 'ok' : 'bad'}">
          <b>${r.ok ? 'Kusursuz! +2' : `${r.matched} / ${r.total} kelime doğru`}</b>
          <div class="px-sent">${markSentence(cur.en, r.hit)}</div>
          <small>${esc(cur.tr)}</small>
        </div>
        <button type="button" class="btn-primary btn-sm" onclick="Practice.dictNext()">${i === 4 ? 'Sonucu gör' : 'Sonraki cümle →'}</button>`
      : `<div class="pr-actions"><button type="button" class="btn-primary btn-sm" onclick="Practice.dictCheck()">Kontrol et</button></div>`}`;
  }
  function dictPlay(rate) {
    const st = loadState(); const d = dayOf(st, todayKey()); const list = todayContent(todayKey()).dict;
    const i = (d.dict && d.dict.res.length) || 0;
    if (list[i]) speak(list[i].en, rate);
  }
  function dictCheck() {
    const ta = document.getElementById('pxDictIn');
    const typed = ta ? ta.value : '';
    if (!typed.trim()) return App.showToast('Önce duyduğun cümleyi yaz.');
    const st = loadState(); const d = dayOf(st, todayKey()); const list = todayContent(todayKey()).dict;
    d.dict = d.dict || { res: [] };
    const cur = list[d.dict.res.length];
    const r = diffWords(cur.en, typed);
    dictResult = Object.assign({ typed }, r);
    redrawCard();
  }
  function dictNext() {
    if (!dictResult) return;
    const st = loadState(); const d = dayOf(st, todayKey());
    d.dict = d.dict || { res: [] };
    d.dict.res.push({ ok: dictResult.ok, m: dictResult.matched, t: dictResult.total });
    dictResult = null;
    if (d.dict.res.length >= 5) {
      d.dict.done = true; d.dict.score = d.dict.res.filter(x => x.ok).length;
      afterProgress(st);
      App.showToast(`Dinle & Yaz bitti · +${d.dict.score * 2} puan`);
      return render();
    }
    saveState(st); redrawCard();
  }

  /* ---------- 6) kelime eşleştir ---------- */
  let matchGame = null;   // { tiles, start, penalty, sel, matched:Set, wrong:[], mixed:Set, over, timer }
  const MATCH_LIMIT = 60;
  function stopMatchTimer() { if (matchGame && matchGame.timer) { clearInterval(matchGame.timer); matchGame.timer = null; } }
  function matchElapsed() { return matchGame ? Math.floor((Date.now() - matchGame.start) / 1000) + matchGame.penalty : 0; }
  function matchHtml(pairs, d, st) {
    const best = st.matchBest ? `Rekorun: ${st.matchBest} saniye` : 'Henüz rekorun yok';
    if (!matchGame) {
      return `
        <div class="pr-label-row"><div class="pr-label">KELİME EŞLEŞTİR</div><span class="pr-count">${esc(best)}</span></div>
        ${d.match && d.match.done ? `<div class="pr-expl ok"><b>Bugün ${d.match.time} saniyede bitirdin · +10 puan.</b> Rekorunu kırmak için tekrar oynayabilirsin.</div>` : ''}
        <p class="px-p">8 İngilizce kelimeyi Türkçe anlamlarıyla eşleştir. Önce bir kelimeye, sonra anlamına dokun. Süre ${MATCH_LIMIT} saniye, yanlış eşleşme 3 saniye ceza.</p>
        <div class="pr-actions"><button type="button" class="btn-primary" onclick="Practice.matchStart()">${d.match && d.match.done ? 'Tekrar oyna' : 'Başla'}</button></div>`;
    }
    const g = matchGame;
    const left = Math.max(0, MATCH_LIMIT - matchElapsed());
    if (g.over) {
      const won = g.matched.size === pairs.length;
      return `
        <div class="pr-label-row"><div class="pr-label">KELİME EŞLEŞTİR</div><span class="pr-count">${esc(best)}</span></div>
        <div class="pr-quiz-done"><div class="pr-big">${won ? g.time + ' sn' : 'Süre doldu'}</div>
          <div>${won ? (g.record ? '🎉 Yeni rekor!' : 'Tebrikler, hepsini eşleştirdin.') + (g.firstWin ? ' · <b>+10 puan</b>' : '') : `${g.matched.size} / ${pairs.length} çift eşleşti. Bir daha dene!`}</div>
          ${g.mixed.size ? `<div class="pr-sub">Karıştırdığın ${g.mixed.size} kelime defterine eklendi.</div>` : ''}</div>
        <div class="pr-actions" style="justify-content:center"><button type="button" class="btn-primary btn-sm" onclick="Practice.matchStart()">Tekrar oyna</button></div>`;
    }
    return `
      <div class="px-mstats">
        <div><small>KALAN SÜRE</small><b id="pxTimer">0:${String(left).padStart(2, '0')}</b></div>
        <div><small>EŞLEŞEN</small><b>${g.matched.size} / ${pairs.length}</b></div>
      </div>
      <div class="pr-progress px-tbar"><div id="pxTbar" style="width:${Math.round(left / MATCH_LIMIT * 100)}%"></div></div>
      <div class="px-mgrid">
        ${g.tiles.map((t, i) => {
          const cls = g.matched.has(t.k) ? 'ok' : g.wrong.includes(i) ? 'bad' : g.sel === i ? 'sel' : '';
          return `<button type="button" class="px-tile ${cls} ${t.side}" ${g.matched.has(t.k) ? 'disabled' : ''} onclick="Practice.matchTap(${i})">${esc(t.text)}</button>`;
        }).join('')}
      </div>
      <small class="ws-muted">Yanlış eşleşme 3 saniye ceza · eşleştirdiğin kelimeleri bitince dinleyebilirsin.</small>`;
  }
  function matchStart() {
    stopMatchTimer();
    const pairs = todayContent(todayKey()).match;
    const tiles = [];
    pairs.forEach((p, k) => { tiles.push({ k, side: 'en', text: p.w }); tiles.push({ k, side: 'tr', text: shortTr(p.t) }); });
    const seed = dayNum(todayKey()) * 31 + Math.floor(Math.random() * 1000);
    matchGame = { tiles: shuffled(tiles, seed), start: Date.now(), penalty: 0, sel: null, matched: new Set(), wrong: [], mixed: new Set(), over: false, timer: null };
    matchGame.timer = setInterval(matchTick, 250);
    redrawCard();
  }
  function matchTick() {
    if (!matchGame || matchGame.over) return stopMatchTimer();
    if (!isPanelActive() || view !== 'match') return stopMatchTimer();
    const left = Math.max(0, MATCH_LIMIT - matchElapsed());
    const el = document.getElementById('pxTimer'); if (el) el.textContent = `0:${String(left).padStart(2, '0')}`;
    const bar = document.getElementById('pxTbar'); if (bar) bar.style.width = Math.round(left / MATCH_LIMIT * 100) + '%';
    if (left <= 0) matchFinish(false);
  }
  function matchTap(i) {
    const g = matchGame; if (!g || g.over) return;
    const t = g.tiles[i]; if (g.matched.has(t.k)) return;
    g.wrong = [];
    if (g.sel === null || g.sel === i) { g.sel = g.sel === i ? null : i; return redrawCard(); }
    const a = g.tiles[g.sel];
    if (a.side === t.side) { g.sel = i; return redrawCard(); }
    if (a.k === t.k) {
      g.matched.add(t.k); g.sel = null;
      if (g.matched.size === g.tiles.length / 2) return matchFinish(true);
    } else {
      g.wrong = [g.sel, i]; g.penalty += 3;
      const pairs = todayContent(todayKey()).match;
      g.mixed.add(pairs[(a.side === 'en' ? a : t).k].w);
      g.sel = null;
      setTimeout(() => { if (matchGame === g) { g.wrong = []; redrawCard(); } }, 600);
    }
    redrawCard();
  }
  function matchFinish(won) {
    const g = matchGame; if (!g || g.over) return;
    stopMatchTimer();
    g.over = true; g.time = matchElapsed();
    const st = loadState(); const d = dayOf(st, todayKey());
    const pairs = todayContent(todayKey()).match;
    g.mixed.forEach(w => { const p = pairs.find(x => x.w === w); if (p) silentAdd(st, p.w, p.t); });
    if (won) {
      g.firstWin = !(d.match && d.match.done);
      g.record = !st.matchBest || g.time < st.matchBest;
      if (g.record) st.matchBest = g.time;
      d.match = { done: true, time: d.match && d.match.done ? Math.min(d.match.time, g.time) : g.time };
      afterProgress(st);
      if (g.firstWin) App.showToast('+10 puan! Hepsini eşleştirdin.');
    } else saveState(st);
    redrawCard();
  }

  /* ---------- 7) cümle kur ---------- */
  function buildTokens(item, i) {
    const words = String(item.en).split(/\s+/).map((w, k) => ({ w, k, trap: false }));
    const traps = (item.x || []).map((w, k) => ({ w, k: 100 + k, trap: true }));
    return shuffled(words.concat(traps), dayNum(todayKey()) * 7 + i * 13 + 1);
  }
  function buildHtml(list, d) {
    const s = d.build || { res: [] };
    if (s.done) {
      return `
        <div class="pr-quiz-done"><div class="pr-big">${s.score} / 5</div><div>cümleyi doğru kurdun · <b>+${s.score * 2} puan</b></div></div>
        <details class="pr-review" open><summary>Cümleler</summary>
          ${list.map((x, i) => `<div class="pr-rev ${s.res[i] ? 'ok' : 'bad'}"><div><b>${i + 1}.</b> ${esc(x.en)}</div><small>${esc(x.tr)}</small></div>`).join('')}
        </details>`;
    }
    const i = s.res.length; const cur = list[i];
    const toks = buildTokens(cur, i);
    const chk = buildChecked;
    return `
      <div class="pr-label-row"><div class="pr-label">CÜMLE KUR</div><span class="pr-count">${i + 1} / 5${cur.g ? ' · ' + esc(cur.g) : ''}</span></div>
      <div class="pr-dots">${list.map((x, k) => `<span class="${k < s.res.length ? (s.res[k] ? 'ok' : 'bad') : k === i ? 'cur' : ''}"></span>`).join('')}</div>
      <div class="px-tr"><small>TÜRKÇESİ</small><b>${esc(cur.tr)}</b></div>
      <div class="px-lbl">Senin cümlen</div>
      <div class="px-answer ${chk ? (chk.ok ? 'ok' : 'bad') : ''}">
        ${buildPick.length ? buildPick.map((ti, p) => `<button type="button" class="px-chip on" ${chk ? 'disabled' : ''} onclick="Practice.buildUnpick(${p})">${esc(toks[ti].w)}</button>`).join('') : '<span class="ws-muted">Aşağıdaki kelimelere sırayla dokun.</span>'}
      </div>
      <div class="px-lbl">Kelimeler <small class="ws-muted">· ${cur.x && cur.x.length ? cur.x.length + ' kelime tuzak, cümlede kullanılmıyor' : ''}</small></div>
      <div class="px-bank">
        ${toks.map((t, ti) => buildPick.includes(ti) ? '' : `<button type="button" class="px-chip" ${chk ? 'disabled' : ''} onclick="Practice.buildPickTok(${ti})">${esc(t.w)}</button>`).join('')}
      </div>
      ${cur.h && !chk ? `<details class="px-hint"><summary>💡 İpucu</summary>${esc(cur.h)}</details>` : ''}
      ${chk ? `
        <div class="pr-expl ${chk.ok ? 'ok' : 'bad'}"><b>${chk.ok ? 'Doğru! +2' : 'Olmadı.'}</b> ${chk.ok ? '' : 'Doğrusu:'} <div class="px-sent">${esc(cur.en)}</div>${cur.h ? `<small>${esc(cur.h)}</small>` : ''}</div>
        <button type="button" class="btn-primary btn-sm" onclick="Practice.buildNext()">${i === 4 ? 'Sonucu gör' : 'Sonraki cümle →'}</button>`
      : `<div class="pr-actions"><button type="button" class="btn-secondary btn-sm" onclick="Practice.buildClear()">Temizle</button><button type="button" class="btn-primary btn-sm" ${buildPick.length ? '' : 'disabled'} onclick="Practice.buildCheck()">Kontrol et</button></div>`}`;
  }
  function buildPickTok(ti) { if (buildChecked || buildPick.includes(ti)) return; buildPick.push(ti); redrawCard(); }
  function buildUnpick(p) { if (buildChecked) return; buildPick.splice(p, 1); redrawCard(); }
  function buildClear() { if (buildChecked) return; buildPick = []; redrawCard(); }
  function buildCheck() {
    const st = loadState(); const d = dayOf(st, todayKey()); const list = todayContent(todayKey()).build;
    const i = (d.build && d.build.res.length) || 0; const cur = list[i];
    const toks = buildTokens(cur, i);
    const built = buildPick.map(ti => toks[ti].w).join(' ');
    buildChecked = { ok: normWords(built).join(' ') === normWords(cur.en).join(' ') };
    redrawCard();
  }
  function buildNext() {
    if (!buildChecked) return;
    const st = loadState(); const d = dayOf(st, todayKey());
    d.build = d.build || { res: [] };
    d.build.res.push(buildChecked.ok);
    buildChecked = null; buildPick = [];
    if (d.build.res.length >= 5) {
      d.build.done = true; d.build.score = d.build.res.filter(Boolean).length;
      afterProgress(st); App.showToast(`Cümle Kur bitti · +${d.build.score * 2} puan`);
      return render();
    }
    saveState(st); redrawCard();
  }

  /* ---------- 8) hata avı ---------- */
  function huntHtml(list, d) {
    const s = d.hunt || { res: [] };
    if (s.done) {
      return `
        <div class="pr-quiz-done"><div class="pr-big">${s.score} / ${HUNT_N}</div><div>doğru · <b>+${Math.round(s.score * 10 / HUNT_N)} puan</b></div></div>
        <details class="pr-review" open><summary>Bugünün hataları</summary>
          ${list.map((x, i) => `<div class="pr-rev ${s.res[i] ? 'ok' : 'bad'}"><div>${x.ok ? '✓' : '✗'} ${esc(x.s)}</div>${x.ok ? '' : `<div>Doğrusu: <b>${esc(x.fix)}</b></div>`}<small>${esc(x.e)}</small></div>`).join('')}
        </details>`;
    }
    const i = s.res.length; const cur = list[i]; const p = huntPending;
    return `
      <div class="pr-label-row"><div class="pr-label">BU CÜMLE DOĞRU MU?</div><span class="pr-count">Cümle ${i + 1} / ${HUNT_N}</span></div>
      <div class="pr-dots">${list.map((x, k) => `<span class="${k < s.res.length ? (s.res[k] ? 'ok' : 'bad') : k === i ? 'cur' : ''}"></span>`).join('')}</div>
      <div class="px-hunt">${esc(cur.s)}</div>
      ${p === null ? `
        <div class="px-two">
          <button type="button" class="px-big bad" onclick="Practice.huntAnswer(false)">✗ Yanlış</button>
          <button type="button" class="px-big ok" onclick="Practice.huntAnswer(true)">✓ Doğru</button>
        </div>` : `
        <div class="pr-expl ${p.right ? 'ok' : 'bad'}"><b>${p.right ? 'Bildin!' : 'Olmadı.'}</b> ${cur.ok ? 'Bu cümle doğru.' : `Doğrusu: <b>${esc(cur.fix)}</b>`}<br><small>${esc(cur.e)}</small></div>
        <button type="button" class="btn-primary btn-sm" onclick="Practice.huntNext()">${i === HUNT_N - 1 ? 'Sonucu gör' : 'Sonraki cümle →'}</button>`}`;
  }
  function huntAnswer(saysOk) {
    if (huntPending) return;
    const st = loadState(); const d = dayOf(st, todayKey()); const list = todayContent(todayKey()).hunt;
    const i = (d.hunt && d.hunt.res.length) || 0;
    huntPending = { right: saysOk === !!list[i].ok };
    redrawCard();
  }
  function huntNext() {
    if (!huntPending) return;
    const st = loadState(); const d = dayOf(st, todayKey());
    d.hunt = d.hunt || { res: [] };
    d.hunt.res.push(huntPending.right); huntPending = null;
    if (d.hunt.res.length >= HUNT_N) {
      d.hunt.done = true; d.hunt.score = d.hunt.res.filter(Boolean).length;
      afterProgress(st); App.showToast(`Hata Avı bitti · +${Math.round(d.hunt.score * 10 / HUNT_N)} puan`);
      return render();
    }
    saveState(st); redrawCard();
  }

  /* ---------- 9) mini okuma ---------- */
  function readTextHtml(r) {
    let html = esc(r.text);
    Object.keys(r.g || {}).forEach(w => {
      const re = new RegExp(`\\b(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\b`, 'i');
      html = html.replace(re, m => `<button type="button" class="px-gl" onclick="Practice.gloss(${esc(JSON.stringify(w))})">${m}</button>`);
    });
    return html;
  }
  function readHtml(r, d) {
    if (!r) return '<p class="ws-muted">Bugünün okuma parçası hazırlanıyor.</p>';
    const s = d.read || { res: [] };
    const wc = String(r.text).split(/\s+/).length;
    const head = `
      <div class="pr-label-row"><div class="pr-label">MİNİ OKUMA · ${esc(r.l)}</div><span class="pr-count">${wc} kelime · yaklaşık 1 dakika</span></div>
      <h3 class="px-rtitle">${esc(r.title)} <button type="button" class="pr-mini" onclick="Practice.speak(${esc(JSON.stringify(r.title + '. ' + r.text))}, 0.9)" aria-label="Parçayı dinle">🔊</button></h3>
      <p class="px-rtext">${readTextHtml(r)}</p>
      <small class="ws-muted">Altı çizili kelimeye dokun: anlamı çıkar ve defterine eklenir.</small>
      <div class="px-gmsg" role="status" aria-live="polite">${glossMsg}</div>`;
    if (s.done) {
      return head + `
        <div class="pr-quiz-done"><div class="pr-big">${s.score} / 2</div><div>doğru · <b>+${s.score * 5} puan</b></div></div>
        ${r.q.map((q, i) => `<div class="pr-rev ${s.res[i] === q.a ? 'ok' : 'bad'}"><div><b>${i + 1}.</b> ${esc(q.q)}</div><div>Doğru cevap: <b>${esc(q.o[q.a])}</b></div><small>${esc(q.e)}</small></div>`).join('')}`;
    }
    const i = s.res.length; const q = r.q[i]; const p = readPending;
    return head + `
      <div class="px-qbox">
        <div class="pr-label">SORU ${i + 1} / 2</div>
        <div class="pr-q">${esc(q.q)}</div>
        <div class="pr-opts">
          ${q.o.map((o, k) => { let cls = ''; if (p !== null) cls = k === q.a ? 'ok' : k === p ? 'bad' : 'dim'; return `<button type="button" class="pr-opt ${cls}" ${p !== null ? 'disabled' : ''} onclick="Practice.readAnswer(${k})"><span>${'ABCD'[k]}</span>${esc(o)}</button>`; }).join('')}
        </div>
        ${p !== null ? `<div class="pr-expl ${p === q.a ? 'ok' : 'bad'}"><b>${p === q.a ? 'Doğru! +5' : 'Yanlış.'}</b> ${esc(q.e)}</div>
          <button type="button" class="btn-primary btn-sm" onclick="Practice.readNext()">${i === 1 ? 'Sonucu gör' : 'Sonraki soru →'}</button>` : ''}
      </div>`;
  }
  function gloss(w) {
    const r = todayContent(todayKey()).reading; const t = r && r.g && r.g[w]; if (!t) return;
    const st = loadState(); const added = silentAdd(st, w, t); saveState(st);
    glossMsg = `<b>${esc(w)}</b>: ${esc(t)}${added ? ' · 📒 defterine eklendi' : ' · 📒 zaten defterinde'}`;
    const el = document.querySelector('#pxCard .px-gmsg'); if (el) el.innerHTML = glossMsg;
  }
  function readAnswer(k) { if (readPending !== null) return; readPending = k; redrawCard(); }
  function readNext() {
    if (readPending === null) return;
    const st = loadState(); const d = dayOf(st, todayKey()); const r = todayContent(todayKey()).reading;
    d.read = d.read || { res: [] };
    d.read.res.push(readPending); readPending = null;
    if (d.read.res.length >= 2) {
      d.read.done = true; d.read.score = d.read.res.reduce((t, a, i) => t + (a === r.q[i].a ? 1 : 0), 0);
      afterProgress(st); App.showToast(`Mini Okuma bitti · +${d.read.score * 5} puan`);
      return render();
    }
    saveState(st); redrawCard();
  }

  /* ---------- 10) kelime defteri: aralıklı tekrar ---------- */
  const SRS_DAYS = [1, 3, 7, 14, 30, 60];
  function reviewHtml(st, d) {
    const due = dueList(st);
    const all = st.notebook || [];
    const counts = { yeni: all.filter(x => !x.box).length, ogr: all.filter(x => x.box >= 1 && x.box < 3).length, bil: all.filter(x => x.box >= 3).length };
    const stats = `<div class="px-nbstats"><div><b>${counts.yeni}</b><small>Yeni</small></div><div><b>${counts.ogr}</b><small>Öğreniyor</small></div><div><b>${counts.bil}</b><small>Biliyor</small></div></div>`;
    const cardsBtn = all.length ? `<button type="button" class="btn-secondary btn-sm px-cardsbtn" onclick="Practice.open('cards')">🃏 Kart moduna geç</button>` : '';
    if (!all.length) return `<div class="pr-label">KELİME DEFTERİM</div><p class="ws-muted">Defterin boş. Günün kelimesi, deyim, bilmece ve okuma parçasındaki kelimeleri "📒 Defterime ekle" ile buraya kaydet; burada aralıklı tekrarla kalıcı hale getir.</p>`;
    if (!due.length) return `<div class="pr-label-row"><div class="pr-label">KELİME DEFTERİM</div><span class="pr-count">${all.length} kelime</span></div>${stats}
      <div class="pr-expl ok"><b>Bugünlük tekrar tamam${d.reviewPts ? ' · +10 puan' : ''}.</b> Sıradaki kelimeler tekrar günü gelince burada görünecek.</div><div class="pr-actions">${cardsBtn}</div>`;
    const cur = due[0];
    return `
      <div class="pr-label-row"><div class="pr-label">BUGÜN TEKRAR</div><span class="pr-count">${due.length} kelime kaldı</span></div>
      ${stats}
      <div class="px-flash">
        <div class="pr-word-row" style="justify-content:center"><span class="pr-word">${esc(cur.w)}</span><button type="button" class="pr-mini" onclick="Practice.speak(${esc(JSON.stringify(cur.w))})" aria-label="Dinle">🔊</button></div>
        ${reviewShown ? `<div class="pr-mean">${esc(cur.t)}</div>` : `<button type="button" class="btn-secondary btn-sm" onclick="Practice.reviewShow()">Anlamını göster</button>`}
      </div>
      ${reviewShown ? `<div class="px-lbl" style="text-align:center">Bu kelimeyi ne kadar hatırladın?</div>
      <div class="px-three">
        <button type="button" class="px-big bad" onclick="Practice.reviewRate(0)">Bilemedim<small>yarın</small></button>
        <button type="button" class="px-big mid" onclick="Practice.reviewRate(1)">Zorlandım<small>3 gün sonra</small></button>
        <button type="button" class="px-big ok" onclick="Practice.reviewRate(2)">Kolaydı<small>${SRS_DAYS[Math.min((cur.box || 0) + 1, SRS_DAYS.length - 1)]} gün sonra</small></button>
      </div>` : ''}
      <div class="pr-actions">${cardsBtn}</div>`;
  }
  function reviewShow() { reviewShown = true; redrawCard(); }
  function reviewRate(r) {
    const st = loadState(); const d = dayOf(st, todayKey());
    const due = dueList(st); if (!due.length) return;
    const item = st.notebook.find(x => x.w === due[0].w);
    if (r === 0) { item.box = 0; item.due = keyOffset(1); }
    else if (r === 1) { item.box = Math.max(1, item.box || 0); item.due = keyOffset(3); }
    else { item.box = Math.min((item.box || 0) + 1, SRS_DAYS.length - 1); item.due = keyOffset(SRS_DAYS[item.box]); }
    d.review = (d.review || 0) + 1;
    reviewShown = false;
    if (!dueList(st).length && !d.reviewPts) { d.reviewPts = true; afterProgress(st); App.showToast('+10 puan! Bugünkü tekrarı bitirdin.'); return render(); }
    saveState(st); redrawCard();
  }

  /* ---------- kart modu ---------- */
  let cardsState = null;   // { order, i, dir, flipped, known, unknown }
  const AUTO_KEY = 'bil_pr_autospeak_v1';
  const autoSpeak = () => { try { return localStorage.getItem(AUTO_KEY) !== '0'; } catch (e) { return true; } };
  function cardsHtml(st) {
    const all = st.notebook || [];
    if (!all.length) return '<p class="ws-muted">Kart modu için önce defterine kelime eklemelisin.</p>';
    if (!cardsState || cardsState.n !== all.length) cardsState = { order: shuffled(all.map((x, i) => i), Date.now() % 100000), i: 0, dir: (cardsState && cardsState.dir) || 'en', flipped: false, known: 0, unknown: 0, n: all.length };
    const cs = cardsState;
    const dirs = `<div class="px-seg"><button type="button" class="${cs.dir === 'en' ? 'on' : ''}" onclick="Practice.cardsDir('en')">İngilizce → Türkçe</button><button type="button" class="${cs.dir === 'tr' ? 'on' : ''}" onclick="Practice.cardsDir('tr')">Türkçe → İngilizce</button></div>`;
    if (cs.i >= cs.order.length) {
      return `${dirs}<div class="pr-quiz-done"><div class="pr-big">${cs.known} / ${cs.order.length}</div><div>kelimeyi biliyorsun</div>${cs.unknown ? `<div class="pr-sub">Bilmediğin ${cs.unknown} kelime yarın tekrar listende olacak.</div>` : ''}</div>
        <div class="pr-actions" style="justify-content:center"><button type="button" class="btn-primary btn-sm" onclick="Practice.cardsRestart()">Baştan başla</button></div>`;
    }
    const it = all[cs.order[cs.i]];
    const front = cs.dir === 'en' ? it.w : it.t;
    const backTxt = cs.dir === 'en' ? it.t : it.w;
    return `${dirs}
      <div class="pr-count" style="text-align:center">Kart ${cs.i + 1} / ${cs.order.length}</div>
      <div class="px-card ${cs.flipped ? 'flip' : ''}" id="pxFlash" role="button" tabindex="0" aria-label="Kartı çevir" onclick="Practice.cardsFlip()" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();Practice.cardsFlip()}" ontouchstart="Practice.cardsTouch(event,0)" ontouchend="Practice.cardsTouch(event,1)">
        <div class="px-card-main">${esc(front)}</div>
        ${cs.flipped ? `<div class="px-card-back">${esc(backTxt)}</div>` : '<small>Anlamını görmek için karta dokun</small>'}
      </div>
      <div class="pr-actions" style="justify-content:center"><button type="button" class="btn-secondary btn-sm" onclick="Practice.speak(${esc(JSON.stringify(it.w))})">🔊 Dinle</button>
        <label class="px-auto"><input type="checkbox" ${autoSpeak() ? 'checked' : ''} onchange="Practice.cardsAuto(this.checked)"> Kart açılınca sesli oku</label></div>
      <div class="px-two">
        <button type="button" class="px-big bad" onclick="Practice.cardsMark(false)">Bilmiyorum</button>
        <button type="button" class="px-big ok" onclick="Practice.cardsMark(true)">Biliyorum</button>
      </div>
      <small class="ws-muted" style="text-align:center">Telefonda: sağa kaydır = biliyorum · sola kaydır = bilmiyorum</small>`;
  }
  function cardsCur() { const st = loadState(); const cs = cardsState; return cs ? st.notebook[cs.order[cs.i]] : null; }
  function cardsFlip() {
    if (!cardsState) return; cardsState.flipped = !cardsState.flipped;
    const it = cardsCur();
    if (it && autoSpeak() && (cardsState.flipped ? cardsState.dir === 'tr' : cardsState.dir === 'en')) speak(it.w);
    redrawCard();
  }
  function cardsMark(knew) {
    const cs = cardsState; if (!cs || cs.i >= cs.order.length) return;
    if (knew) cs.known++; else {
      cs.unknown++;
      const st = loadState(); const it = st.notebook[cs.order[cs.i]];
      if (it) { it.box = 0; it.due = keyOffset(1); saveState(st); }
    }
    cs.i++; cs.flipped = false;
    redrawCard();
    const it = cardsCur(); if (it && autoSpeak() && cs.dir === 'en') speak(it.w);
  }
  let touchX = null;
  function cardsTouch(e, end) {
    const x = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientX : null;
    if (!end) { touchX = x; return; }
    if (touchX === null || x === null) return;
    const dx = x - touchX; touchX = null;
    if (Math.abs(dx) > 60) { e.preventDefault(); cardsMark(dx > 0); }
  }
  function cardsDir(dir) { if (!cardsState) return; cardsState.dir = dir; cardsState.flipped = false; redrawCard(); }
  function cardsAuto(on) { try { localStorage.setItem(AUTO_KEY, on ? '1' : '0'); } catch (e) { /* yok say */ } }
  function cardsRestart() { cardsState = null; redrawCard(); }

  /* ---------- mini seviye testi ---------- */
  const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];
  const LEVEL_TIP = {
    A1: 'Temelden başlayan Genel İngilizce (A1–A2) dersi alman tavsiye edilir.',
    A2: 'A2 → B1 Genel İngilizce dersiyle temelini sağlamlaştırman tavsiye edilir.',
    B1: 'B1 → B2 Genel İngilizce dersi alman tavsiye edilir; okuma ve kelimeye ağırlık verebilirsin.',
    B2: 'B2 → C1 derslerine ya da YDS, YÖKDİL, IELTS gibi sınav hazırlığına geçebilirsin.',
    C1: 'Sınav hazırlığına (YDS, YÖKDİL, IELTS, TOEFL) hazırsın.'
  };
  function levelOf(score) { return score <= 2 ? 'A1' : score <= 4 ? 'A2' : score <= 6 ? 'B1' : score <= 8 ? 'B2' : 'C1'; }
  function levelToday(st) { return st.level && st.level.date === todayKey() ? st.level : null; }
  function levelBannerHtml(st) {
    const lv = levelToday(st);
    const last = st.level && st.level.done ? st.level : null;
    return `
      <button type="button" class="px-levelcard" onclick="Practice.open('level')">
        <small>MİNİ SEVİYE TESTİ · 10 SORU</small>
        <b>${lv && lv.done ? `Bugünkü sonucun: ${lv.lvl}` : 'Seviyeni tahmin edelim'}</b>
        <span>${lv && lv.done ? 'Yarın yeni sorularla tekrar deneyebilirsin.' : last ? `Son sonucun ${last.lvl}. Sorular her gün değişir, yeniden dene.` : 'Sorular her gün değişir. Yaklaşık seviyeni gör, sana uygun dersi önerelim.'}</span>
        <em>${lv && lv.done ? 'Sonucu gör' : 'Teste başla'} →</em>
      </button>`;
  }
  function levelHtml(qs, st) {
    let lv = levelToday(st);
    if (lv && lv.done) {
      const per = LEVELS.map((L, k) => ({ L, c: [0, 1].reduce((t, j) => t + (lv.answers[k * 2 + j] === qs[k * 2 + j].a ? 1 : 0), 0) }));
      return `
        <div class="px-lvhero"><small>Tahmini seviyen</small><b>${lv.lvl}</b><span>10 sorudan ${lv.score} doğru</span></div>
        <div class="px-lvbar">${LEVELS.map(L => `<div class="${LEVELS.indexOf(L) <= LEVELS.indexOf(lv.lvl) ? 'on' : ''}"><i></i><small>${L}</small></div>`).join('')}</div>
        <div class="px-lvper"><div class="pr-label">SEVİYELERE GÖRE</div>${per.map(p => `<div class="px-lvrow"><span>${p.L} soruları</span><div class="pr-progress"><div style="width:${p.c * 50}%"></div></div><b>${p.c} / 2</b></div>`).join('')}</div>
        <div class="px-tip"><div class="pr-label">SANA ÖNERİMİZ</div><p>${esc(LEVEL_TIP[lv.lvl])}</p>
          <small class="ws-muted">Bu 10 soruluk kısa bir tahmindir; kesin seviye için kapsamlı bir test gerekir.</small></div>
        <div class="pr-actions">
          ${isGuest() ? `<button type="button" class="btn-primary btn-sm" onclick="App.openPanel('panel-guest-premium')">Benimle iletişime geçin</button>` : ''}
          <button type="button" class="btn-secondary btn-sm" onclick="Practice.levelShare()">📤 Sonucu paylaş</button>
        </div>
        <details class="pr-review"><summary>Soruları ve cevapları gör</summary>
          ${qs.map((x, i) => `<div class="pr-rev ${lv.answers[i] === x.a ? 'ok' : 'bad'}"><div><b>${i + 1}.</b> ${esc(x.q)} <small>(${esc(x.l)})</small></div><div>Doğru cevap: <b>${esc(x.o[x.a])}</b></div><small>${esc(x.e)}</small></div>`).join('')}
        </details>`;
    }
    const answers = (lv && lv.answers) || [];
    if (!answers.length && levelPending === null && !(lv && lv.started)) {
      return `
        <div class="pr-label">MİNİ SEVİYE TESTİ</div>
        <p class="px-p">A1'den C1'e kadar her seviyeden 2 soru, toplam 10 soru. Yaklaşık 5 dakika sürer ve sorular her gün değişir. Sonunda tahmini seviyeni ve sana uygun ders önerisini görürsün.</p>
        <div class="pr-actions"><button type="button" class="btn-primary" onclick="Practice.levelBegin()">Teste başla</button></div>`;
    }
    const i = answers.length; const q = qs[i]; const p = levelPending;
    return `
      <div class="pr-label-row"><div class="pr-label">SORU ${i + 1} / 10</div><span class="pr-count">Seviye testi</span></div>
      <div class="pr-dots">${qs.map((x, k) => `<span class="${k < i ? 'ok' : k === i ? 'cur' : ''}"></span>`).join('')}</div>
      <div class="pr-q">${esc(q.q).replace('___', '<span class="pr-blank">_____</span>')}</div>
      <div class="pr-opts">
        ${q.o.map((o, k) => `<button type="button" class="pr-opt ${p === k ? 'sel' : ''}" onclick="Practice.levelPick(${k})"><span>${'ABCD'[k]}</span>${esc(o)}</button>`).join('')}
      </div>
      <div class="pr-actions"><button type="button" class="btn-primary btn-sm" ${p === null ? 'disabled' : ''} onclick="Practice.levelNext()">${i === 9 ? 'Sonucu gör' : 'Sonraki soru →'}</button></div>
      <small class="ws-muted">Seviye testinde doğru cevaplar sonunda gösterilir.</small>`;
  }
  function levelBegin() { const st = loadState(); st.level = { date: todayKey(), answers: [], started: true }; saveState(st); redrawCard(); }
  function levelPick(k) { levelPending = k; redrawCard(); }
  function levelNext() {
    if (levelPending === null) return;
    const st = loadState(); const qs = todayContent(todayKey()).level;
    if (!levelToday(st)) st.level = { date: todayKey(), answers: [], started: true };
    st.level.answers.push(levelPending); levelPending = null;
    if (st.level.answers.length >= 10) {
      st.level.done = true;
      st.level.score = st.level.answers.reduce((t, a, i) => t + (a === qs[i].a ? 1 : 0), 0);
      st.level.lvl = levelOf(st.level.score);
    }
    saveState(st); redrawCard();
  }
  async function levelShare() {
    const st = loadState(); const lv = levelToday(st); if (!lv || !lv.done) return;
    const text = `bil! Mini Seviye Testi: tahmini seviyem ${lv.lvl} (10 sorudan ${lv.score} doğru). Sen de dene:\nlms.banaingilizcelazim.com.tr`;
    try { if (navigator.share) { await navigator.share({ text }); return; } await navigator.clipboard.writeText(text); App.showToast('Sonuç kopyalandı.'); } catch (e) { /* iptal */ }
  }

  /* ---------- kelime defteri ---------- */
  function notebookHtml(st) {
    const list = st.notebook.slice().reverse();
    return `
      <div class="pr-label-row"><div class="pr-label">KELİME DEFTERİM</div><span class="pr-count">${list.length} kelime</span></div>
      ${list.length ? `<div class="pr-nb">${list.slice(0, 60).map(x => `
        <div class="pr-nb-row"><button type="button" class="pr-mini" onclick="Practice.speak('${esc(x.w)}')" aria-label="${esc(x.w)} dinle">🔊</button>
          <b>${esc(x.w)}</b><span>${esc(x.t)}</span>
          <button type="button" class="pr-mini" onclick="Practice.removeFromNotebook('${esc(x.w)}')" aria-label="${esc(x.w)} sil">✕</button></div>`).join('')}</div>`
        : `<p class="ws-muted">Günün kelimesini, deyimi ya da bilmece kelimesini "📒 Defterime ekle" ile buraya kaydedebilirsin.</p>`}`;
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
    render();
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

  function onLogout() { league = null; leagueAt = 0; wordleInput = ''; wordleMsg = ''; stopMatchTimer(); view = null; resetTransient(); cardsState = null; }

  return {
    render, summary, learnWord, speak, answer, nextQuestion, wordleKey, shareWordle,
    addToNotebook, removeFromNotebook, onLogout, scoreGuess, todayKey,
    installApp, hideInstall, openInstall,
    open, back, learnIdiom, dictPlay, dictCheck, dictNext, matchStart, matchTap,
    buildPickTok, buildUnpick, buildClear, buildCheck, buildNext, huntAnswer, huntNext,
    gloss, readAnswer, readNext, reviewShow, reviewRate,
    cardsFlip, cardsMark, cardsTouch, cardsDir, cardsAuto, cardsRestart,
    levelBegin, levelPick, levelNext, levelShare, diffWords,
    _today: () => (data ? todayContent(todayKey()) : null)
  };
})();
