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
    if (isUnlimited()) return '🎧 Bu testte dinleme hakkı sınırsız.';
    const left = Math.max(0, run.listenMax - playsOf(q));
    return `🎧 Dinleme hakkı: <strong>${left}</strong> / ${run.listenMax} · Oynat'a bastığınızda bir hak kullanılır. Durdurabilirsiniz ama geri saramazsınız.`;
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
      qTime: run.qTime,
      visits: run.visits,
      changes: run.changes,
      transitions: run.transitions,
      plays: run.plays,
      pos: run.pos,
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
    run.qTime[q.soru_id] = (run.qTime[q.soru_id] || 0) + (now - run.curEnterAt) / 1000;
    run.curEnterAt = now;
  }

  function enterQuestion(newIdx, isFirst) {
    stopRecordingIfAny();
    flushCurrent();
    if (run.dockKey) rememberDockPos();
    run.idx = Math.max(0, Math.min(run.questions.length - 1, newIdx));
    const q = curQ();
    run.curEnterAt = Date.now();
    run.visits[q.soru_id] = (run.visits[q.soru_id] || 0) + 1;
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
  function start(assignment, isPlacement) {
    const meta = parse(assignment.soru_veya_icerik_json, {});
    const qIds = meta.question_ids || [];
    const questions = qIds.map(id => App.state.questions.find(q => q.soru_id === id)).filter(Boolean);
    if (!questions.length) return App.showToast('Bu teste ait soru bulunamadı.');

    const limitMin = Number(meta.duration_min) || 30;
    const saved = readSaved(assignment.odev_id);

    run = {
      assignment, questions, isPlacement: Boolean(isPlacement), meta,
      limitMin,
      // audio_max_plays: 0 = sınırsız, >0 = hak sayısı, yoksa (eski ödevler) varsayılan
      listenMax: String(meta.audio_max_plays) === '0' ? Infinity
        : (Number(meta.audio_max_plays) > 0 ? Number(meta.audio_max_plays) : DEFAULT_LISTEN_PLAYS),
      startedAt: saved?.startedAt || Date.now(),
      deadline: saved?.deadline || (Date.now() + limitMin * 60000),
      idx: 0,
      answers: saved?.answers || {},
      flags: saved?.flags || {},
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

    if (run.deadline <= Date.now()) {
      // Süre biz yokken dolmuş: kayıtlı cevaplarla teslim et
      showRunnerShell();
      App.showToast('Test süresi dolmuştu; kayıtlı cevaplarınız teslim ediliyor.');
      return submit(true);
    }

    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('visibilitychange', onVisibility);
    showRunnerShell();
    buildShell();
    enterQuestion(Math.min(saved?.idx || 0, questions.length - 1), true);
    startTick();
    if (saved) App.showToast('Kaldığınız yerden devam ediyorsunuz. Süre geçen zamandan düşülür.');
  }

  function showRunnerShell() {
    document.getElementById('stuActiveRunner').style.display = 'block';
    document.getElementById('runnerTitle').textContent = run.assignment.baslik;
    document.getElementById('runnerResultBox').innerHTML = '';
    const runner = document.getElementById('stuActiveRunner');
    runner.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function beforeUnload(e) {
    if (run && !run.submitting) { saveNow(); e.preventDefault(); e.returnValue = ''; }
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
          <div class="run-map-title">Soru Haritası</div>
          <div id="runMap" class="run-map"></div>
          <div class="run-legend">
            <span><i class="lg lg-ans"></i>Cevaplı</span>
            <span><i class="lg lg-blank"></i>Boş</span>
            <span><i class="lg lg-flag"></i>İşaretli</span>
          </div>
          <div id="runProgress" class="run-progress"></div>
        </aside>
        <section class="run-main">
          <div id="runAudioDock" class="run-audio-dock" style="display:none;"></div>
          <div id="runQuestion"></div>
          <div class="run-nav">
            <button type="button" id="runPrev" class="btn-secondary" onclick="TestRunner.prev()">← Önceki</button>
            <button type="button" id="runFlagBtn" class="btn-secondary" onclick="TestRunner.toggleFlag()">🚩 Sonra Bak</button>
            <button type="button" id="runNext" class="btn-primary" onclick="TestRunner.next()">Sonraki →</button>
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
      submitBtn.disabled = false;
      submitBtn.textContent = 'Testi Bitir ve Gönder';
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
      const cls = ['run-dot'];
      if (isAnswered(q)) cls.push('ans');
      if (run.flags[q.soru_id]) cls.push('flag');
      if (i === run.idx) cls.push('cur');
      return `<button type="button" class="${cls.join(' ')}" onclick="TestRunner.go(${i})" title="Soru ${i + 1}">${i + 1}${run.flags[q.soru_id] ? '<span class="fl">⚑</span>' : ''}</button>`;
    }).join('');

    const answered = run.questions.filter(isAnswered).length;
    const flagged = run.questions.filter(q => run.flags[q.soru_id]).length;
    const prog = document.getElementById('runProgress');
    if (prog) {
      const pct = Math.round((answered / run.questions.length) * 100);
      prog.innerHTML = `
        <div class="run-bar"><div style="width:${pct}%"></div></div>
        <div><strong>${answered}</strong> / ${run.questions.length} cevaplandı${flagged ? ` · <strong>${flagged}</strong> işaretli` : ''}</div>`;
    }

    const prev = document.getElementById('runPrev');
    const next = document.getElementById('runNext');
    if (prev) prev.disabled = run.idx === 0;
    if (next) {
      const last = run.idx === run.questions.length - 1;
      next.textContent = last ? 'Bitir ✓' : 'Sonraki →';
      next.setAttribute('onclick', last ? 'TestRunner.askFinish()' : 'TestRunner.next()');
    }
    const fb = document.getElementById('runFlagBtn');
    const q = curQ();
    if (fb && q) {
      const on = Boolean(run.flags[q.soru_id]);
      fb.textContent = on ? '🚩 İşareti Kaldır' : '🚩 Sonra Bak';
      fb.className = on ? 'btn-accent' : 'btn-secondary';
    }
  }

  function renderQuestion() {
    const box = document.getElementById('runQuestion');
    const q = curQ();
    if (!box || !q) return;
    const opts = optionsOf(q);
    const speaking = isSpeakingQ(q);
    const cur = run.answers[q.soru_id] || '';
    const total = run.questions.length;

    let input = '';
    if (opts.length) {
      input = `<div class="options-list">${opts.map((o, i) => `
        <label class="option-item ${cur === o ? 'selected' : ''}">
          <input type="radio" name="run_opt" value="${i}" ${cur === o ? 'checked' : ''} onchange="TestRunner.pick(${i})" />
          <span class="option-letter">${String.fromCharCode(65 + i)}</span>
          <span class="option-text">${esc(o)}</span>
        </label>`).join('')}</div>`;
    } else if (speaking) {
      input = recordingBoxHtml(q);
    } else {
      input = `
        <textarea id="runText" rows="${/writing|yazma/i.test(q.beceri || '') ? 10 : 4}" placeholder="Yanıtınızı buraya yazın..." oninput="TestRunner.typed(this.value)">${esc(cur)}</textarea>
        <div class="run-wc" id="runWc">${wordCount(cur)} kelime</div>`;
    }

    const listening = isLimitedAudioQ(q);
    const media = splitAudioMedia(q);
    const useDock = listening && Boolean(media.audio);

    box.innerHTML = `
      <div class="quiz-question-card run-q">
        <div class="row-flex" style="justify-content:space-between; margin-bottom:6px;">
          <div class="row-flex">
            <strong>Soru ${run.idx + 1} / ${total}</strong>
            ${q.beceri ? `<span class="badge">${esc(q.beceri)}</span>` : ''}
          </div>
          <button type="button" class="btn-secondary btn-sm" onclick="StudentModule.openAskTeacherModal('Soru ${run.idx + 1} (${escAttr(run.assignment.baslik)})', '${escAttr(q.soru_id)}')">💬 Hocaya Sor</button>
        </div>
        ${listening && !useDock ? `<div class="run-audio-rule">${listenRuleHtml(q)}</div>` : ''}
        ${App.renderMediaPlayerHtml(useDock ? media.rest : q.ust_metin_veya_ses, false)}
        <p class="quiz-question-stem">${esc(q.soru_kok || '')}</p>
        ${input}
      </div>`;

    App.hydrateDriveAudioPlayers(box);
    if (useDock) showDock(q, media.audio);
    else hideDock();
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
        ${App.renderMediaPlayerHtml(audioPart, false)}`;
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
        ? `🔗 Bu kayıt <strong>Soru ${rangeText(shared)}</strong> için ortaktır. ${inProgress
          ? 'Kayıt kaldığı yerden devam eder; sorular arasında geçerken kesilmez.'
          : 'Dinlemeden önce bu soruları okuyun; kayıt çalarken sorular arasında geçebilirsiniz.'}`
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
    renderMap();
    scheduleSave();
  }

  function typed(val) {
    const q = curQ();
    if (!q) return;
    // yazarken her tuş "değişiklik" sayılmasın: yalnızca ilk metin girildiğinde kaydedilir
    run.answers[q.soru_id] = val;
    const wc = document.getElementById('runWc');
    if (wc) wc.textContent = `${wordCount(val)} kelime`;
    renderMap();
    scheduleSave();
  }

  function toggleFlag() {
    const q = curQ();
    run.flags[q.soru_id] = !run.flags[q.soru_id];
    if (!run.flags[q.soru_id]) delete run.flags[q.soru_id];
    renderMap();
    scheduleSave();
  }

  function go(i) { if (run && i !== run.idx) enterQuestion(i); }
  function next() { if (run && run.idx < run.questions.length - 1) enterQuestion(run.idx + 1); }
  function prev() { if (run && run.idx > 0) enterQuestion(run.idx - 1); }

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
      if (grp && grp.style.display !== 'none') grp.innerHTML = '🔗 Bu ortak kaydın dinlenmesi tamamlandı. Kalan soruları cevaplayabilirsiniz.';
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
        a.insertAdjacentHTML('afterend', '<div class="run-audio-locked">🔒 Bu kayıt için dinleme hakkınız doldu.</div>');
      }
    });
    document.querySelectorAll('#runAudioDock iframe').forEach(f => { f.style.display = 'none'; });
  }

  // ---------- ses kaydı ----------
  function recordingBoxHtml(q) {
    const au = run.audio[q.soru_id];
    const txt = run.answers[q.soru_id] || '';
    let preview = '<small class="run-muted">Henüz ses kaydı eklenmedi.</small>';
    if (au && (au.local || au.file_id)) {
      const player = au.local
        ? `<audio controls src="${escAttr(au.local)}" style="width:100%;"></audio>`
        : App.renderUploadedFileHtml(au.file_id, 'audio', 'Kaydınız');
      let status = '';
      if (au.uploading) status = '<span class="rec-status up">☁ Yükleniyor…</span>';
      else if (au.file_id) status = '<span class="rec-status ok">☁ Kaydedildi</span>';
      else if (au.error) status = '<span class="rec-status err">⚠ Yüklenemedi <button type="button" class="btn-secondary btn-sm" onclick="TestRunner.retryUpload()">Tekrar dene</button></span>';
      preview = `${player}<div class="rec-meta">${status}<span>⏱ ${mmss(au.dur || 0)}</span><span>${esc(au.label || '')}</span></div>`;
    }
    return `
      <div class="rec-box">
        <div class="row-flex">
          <button type="button" id="recBtn" class="btn-accent btn-sm" onclick="TestRunner.toggleRecord()">${au && (au.local || au.file_id) ? '🔁 Yeniden Kaydet' : '🎙️ Kaydı Başlat'}</button>
          <span id="recTimer" class="rec-timer">00:00</span>
          <label class="btn-secondary btn-sm" style="cursor:pointer; margin:0;">📁 Ses Dosyası Ekle
            <input type="file" accept="audio/*" style="display:none;" onchange="TestRunner.attachFile(event)" />
          </label>
        </div>
        <div id="recPreview" style="margin-top:8px;">${preview}</div>
        <textarea id="runText" rows="2" placeholder="İsterseniz kısa not / transkript ekleyebilirsiniz..." oninput="TestRunner.typed(this.value)" style="margin-top:8px;">${esc(txt)}</textarea>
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
    if (btn && !(recorder && recorder.state === 'recording')) btn.textContent = au && (au.local || au.file_id) ? '🔁 Yeniden Kaydet' : '🎙️ Kaydı Başlat';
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
      return App.showToast('Tarayıcınız ses kaydını desteklemiyor; "Ses Dosyası Ekle" ile telefonunuzdaki kaydı yükleyebilirsiniz.');
    }
    const q = curQ();
    try {
      recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return App.showToast('Mikrofon izni verilmedi. Tarayıcı ayarlarından izin verin veya ses dosyası ekleyin.');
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
    if (btn) btn.textContent = '⏹ Kaydı Bitir';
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
    if (blob.size < 1200) { App.showToast('Kayıt çok kısa, tekrar deneyin.'); return refreshRecPreview(); }
    acceptAudio(qid, blob, dur, `Mikrofon kaydı`);
  }

  function attachFile(ev) {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (f.size > 9 * 1024 * 1024) return App.showToast('Ses dosyası 9 MB altında olmalıdır.');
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
      App.showToast(res.error || 'Ses kaydı yüklenemedi. "Tekrar dene" ile yeniden gönderin.');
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
      banner('⏳ Son 5 dakika kaldı. Boş soruları kontrol edin.', 'warn');
    }
    if (rem <= 60 && !run.warned1) {
      run.warned1 = true;
      banner('⚠ Son 1 dakika! Süre dolunca testiniz otomatik teslim edilecek.', 'danger');
    }
    if (rem <= 0 && !run.submitting) {
      clearInterval(tickTimer);
      App.showToast('Süre doldu, testiniz teslim ediliyor.');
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
    const blank = run.questions.map((q, i) => ({ q, i })).filter(x => !isAnswered(x.q));
    const flagged = run.questions.map((q, i) => ({ q, i })).filter(x => run.flags[x.q.soru_id]);
    const uploading = Object.values(run.audio).some(a => a.uploading);
    const box = document.getElementById('runConfirm');
    if (!box) return submit(false);
    const chips = list => list.map(x => `<button type="button" class="run-dot" onclick="TestRunner.closeConfirm(); TestRunner.go(${x.i})">${x.i + 1}</button>`).join('');
    box.innerHTML = `
      <div class="run-confirm-card">
        <h3 style="margin-top:0;">Testi teslim etmek üzeresiniz</h3>
        <p style="margin:0 0 8px;">Kalan süre: <strong>${mmss(remainingSec())}</strong> · Cevaplanan: <strong>${run.questions.length - blank.length}</strong> / ${run.questions.length}</p>
        ${blank.length ? `<div class="run-confirm-row"><strong>Boş sorular (${blank.length}):</strong> <div class="run-map">${chips(blank)}</div></div>` : ''}
        ${flagged.length ? `<div class="run-confirm-row"><strong>İşaretli sorular (${flagged.length}):</strong> <div class="run-map">${chips(flagged)}</div></div>` : ''}
        ${Object.values(run.audio).some(a => a.error) ? '<p class="rec-status err" style="color:#b91c1c;font-weight:700;">⚠ Bir ses kaydınız yüklenemedi! Geri dönüp “Tekrar dene”ye basın; aksi halde hocanız kaydınızı göremez.</p>' : ''}
        ${uploading ? '<p class="rec-status up">☁ Ses kaydınız hâlâ yükleniyor; teslim sırasında beklenecek.</p>' : ''}
        <p style="color:var(--muted); font-size:0.85rem;">Teslimden sonra cevaplarınızı değiştiremezsiniz.</p>
        <div class="row-flex" style="justify-content:flex-end;">
          <button type="button" class="btn-secondary" onclick="TestRunner.closeConfirm()">Geri Dön</button>
          <button type="button" class="btn-primary" onclick="TestRunner.submit(false)">Evet, Teslim Et</button>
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

  function buildPayload(auto) {
    flushCurrent();
    const eff = user();
    let correctCount = 0;
    let gradable = 0;
    const answers = run.questions.map((q, qIdx) => {
      const correctList = parse(q.dogru_cevap_json, []);
      const val = String(run.answers[q.soru_id] || '').trim();
      const au = run.audio[q.soru_id];
      let isCorrect = null;
      if (correctList.length > 0) {
        gradable++;
        isCorrect = Boolean(val && correctList.some(c => String(c).trim().toLowerCase() === val.toLowerCase()));
        if (isCorrect) correctCount++;
      }
      const lt = String(q.seviye_konu || '').split(' - ');
      const hasAudio = Boolean(au && au.file_id);
      const item = {
        soru_no: qIdx + 1,
        soru_id: q.soru_id,
        beceri: q.beceri,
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
      return item;
    });

    const payload = {
      response_text: `${answers.length} soru yanıtlandı.`,
      answers,
      started_at: new Date(run.startedAt).toISOString(),
      submitted_at: new Date().toISOString(),
      duration_sec: Math.max(0, Math.round((Date.now() - run.startedAt) / 1000)),
      time_limit_min: run.limitMin,
      time_up: Boolean(auto),
      gecisler: run.transitions,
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
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Kaydediliyor...'; }

    await waitUploads(25000);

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
      run.submitting = false;
      saveNow();
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Tekrar Gönder'; }
      if (!res.oturum_gecersiz) banner(`⚠ Teslim edilemedi: ${res.error || 'bağlantı sorunu'}. Cevaplarınız cihazınızda saklandı; "Tekrar Gönder" ile deneyin.`, 'danger');
      if (!auto || !(remainingSec() > 0)) {
        // süre dolduysa tick durdu; kullanıcı butonla tekrar deneyebilir
      }
      if (submitBtn) submitBtn.setAttribute('onclick', 'TestRunner.submit(false)');
      return;
    }

    cleanup();
    clearSaved(odevId);
    document.getElementById('stuActiveRunner').style.display = 'none';
    run = null;

    await App.refreshAll();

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

  function isActive() { return Boolean(run); }

  return {
    start, savedInfo, clearSaved, isActive, onLogout,
    pick, typed, toggleFlag, go, next, prev,
    toggleRecord, attachFile, retryUpload,
    askFinish, closeConfirm, submit
  };
})();
