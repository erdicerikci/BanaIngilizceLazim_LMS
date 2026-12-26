/* ==========================================================================
   Bana İngilizce Lazım LMS — Sınav Öncesi Kontrol (precheck.js)
   - Sınav özeti ve kurallar (yabancı sınavlarda İngilizce)
   - Kulaklık / hoparlör testi (test sesi)
   - Mikrofon testi (canlı ses göstergesi + 4 sn kayıt ve dinleme)
   - Sınavdaki Drive seslerini önceden yükleme (sınavda bekleme olmasın)
   Süre, öğrenci "Sınava Başla"ya bastığında başlar. Yarım kalan sınava dönülürken gösterilmez.
   ========================================================================== */

const PreCheck = (() => {
  const TXT = {
    tr: {
      title: 'Sınav Öncesi Kontrol',
      titlePlain: 'Sınav Bilgileri',
      introPlain: 'Başlamadan önce sınav bilgilerini ve kuralları okuyun. Süre, "Sınava Başla" düğmesine bastığınızda başlar.',
      intro: 'Başlamadan önce sınav bilgilerini okuyun ve cihazınızı kontrol edin. Süre, "Sınava Başla" düğmesine bastığınızda başlar.',
      overview: 'Sınav bilgileri', questions: n => `${n} soru`, minutes: n => `${n} dakika`,
      rules: 'Kurallar',
      ruleTimer: 'Süre başladıktan sonra durmaz. Sayfa kapanırsa kaldığınız yerden devam edersiniz, ancak süre işlemeye devam eder.',
      ruleListen: m => (isFinite(m) ? `Her ses kaydını en fazla ${m} kez dinleyebilirsiniz. Kaydı durdurabilirsiniz ama geri saramazsınız.` : 'Ses kayıtlarını istediğiniz kadar dinleyebilirsiniz.'),
      ruleShared: 'Bazı kayıtlar birden fazla soru içindir. Kayıt çalarken bu sorular arasında geçebilirsiniz.',
      ruleSpeak: 'Konuşma sorularında cevabınızı mikrofonla kaydedersiniz.',
      ruleSubmit: 'Teslim ettikten sonra cevaplarınızı değiştiremezsiniz.',
      spkTitle: '1 · Kulaklık / Hoparlör', spkDesc: 'Kulaklığınızı takın ve test sesini çalın. Sesi rahat duyacağınız seviyeye ayarlayın.',
      play: '▶ Test sesini çal', heard: '✓ Duydum', notHeard: '✗ Duyamadım',
      spkTips: 'Bilgisayarın ses düzeyini ve sessiz modunu kontrol edin, kulaklık kablosunu çıkarıp takın, Bluetooth kulaklıksa bağlı olduğundan emin olun, sonra tekrar deneyin.',
      micTitle: n => `${n} · Mikrofon`, micDesc: 'Mikrofonu açın ve konuşun: çubuk hareket etmeli. Ardından 4 saniyelik bir deneme kaydı yapıp dinleyin.',
      micStart: '🎤 Mikrofonu aç', micRec: '⏺ 4 saniye kaydet', micRecording: s => `Kaydediliyor… ${s}`, micListen: 'Kaydınızı dinleyin:',
      micOk: '✓ Sesimi duydum', micBad: '✗ Sorun var',
      micTips: 'Başka bir uygulama mikrofonu kullanıyor olabilir (Zoom, Teams vb.); kapatın. Tarayıcının mikrofon iznini kontrol edin ve doğru mikrofonun seçili olduğundan emin olun.',
      micDenied: 'Mikrofon izni verilmedi. Adres çubuğundaki kilit / mikrofon simgesine tıklayıp izin verin, sonra sayfayı yenilemeden tekrar deneyin.',
      micNone: 'Mikrofon bulunamadı. Bir mikrofon veya mikrofonlu kulaklık bağlayın.',
      micUnsupported: 'Bu tarayıcı mikrofon kaydını desteklemiyor. Chrome, Edge veya Safari\'nin güncel sürümünü kullanın.',
      level: 'Ses düzeyi',
      loadTitle: n => `${n} · Ses dosyaları`, loadDesc: 'Sınavdaki ses kayıtları önceden hazırlanıyor; böylece sınav sırasında bekleme olmaz.',
      loading: (d, n) => `Hazırlanıyor: ${d} / ${n}`, loaded: n => `✓ ${n} ses dosyası hazır.`, noAudio: 'Bu sınavda önceden yüklenecek ses dosyası yok.',
      loadFail: n => `⚠ ${n} ses dosyası hazırlanamadı. Sınav sırasında yeniden denenecek; internet bağlantınızı kontrol edin.`, retry: 'Tekrar dene',
      continueAnyway: 'Yine de devam et',
      start: '▶ Sınava Başla', startWait: 'Önce yukarıdaki kontrolleri tamamlayın', exit: 'Çıkış',
      help: ''
    },
    en: {
      title: 'Before You Begin',
      titlePlain: 'Test Information',
      introPlain: 'Read the test information and rules before you begin. The timer starts when you press "Start Test".',
      intro: 'Read the test information and check your equipment. The timer starts when you press "Start Test".',
      overview: 'Test information', questions: n => `${n} questions`, minutes: n => `${n} minutes`,
      rules: 'Rules',
      ruleTimer: 'Once the timer starts, it does not stop. If the page closes, you can continue where you left off, but the timer keeps running.',
      ruleListen: m => (isFinite(m) ? `You can play each recording ${m === 1 ? 'only once' : `up to ${m} times`}. You can pause a recording, but you cannot rewind it.` : 'You can play the recordings as many times as you like.'),
      ruleShared: 'Some recordings are for more than one question. You can move between these questions while the recording plays.',
      ruleSpeak: 'In speaking questions, you will record your answer with your microphone.',
      ruleSubmit: 'You cannot change your answers after you submit.',
      spkTitle: '1 · Headphones / Speakers', spkDesc: 'Put on your headphones and play the test sound. Adjust the volume so you can hear it clearly.',
      play: '▶ Play test sound', heard: '✓ I can hear it', notHeard: '✗ I can\'t hear it',
      spkTips: 'Check your computer\'s volume and mute settings, reconnect your headphones, and make sure Bluetooth headphones are connected. Then try again.',
      micTitle: n => `${n} · Microphone`, micDesc: 'Turn on your microphone and speak: the bar should move. Then make a 4-second test recording and listen to it.',
      micStart: '🎤 Turn on microphone', micRec: '⏺ Record 4 seconds', micRecording: s => `Recording… ${s}`, micListen: 'Listen to your recording:',
      micOk: '✓ I can hear myself', micBad: '✗ There is a problem',
      micTips: 'Another app (Zoom, Teams, etc.) may be using the microphone; close it. Check your browser\'s microphone permission and make sure the correct microphone is selected.',
      micDenied: 'Microphone access was blocked. Click the lock or microphone icon in the address bar, allow access, and try again.',
      micNone: 'No microphone was found. Connect a microphone or a headset with a microphone.',
      micUnsupported: 'This browser does not support microphone recording. Please use an up-to-date version of Chrome, Edge, or Safari.',
      level: 'Input level',
      loadTitle: n => `${n} · Audio files`, loadDesc: 'The recordings in this test are being prepared so you will not have to wait during the test.',
      loading: (d, n) => `Preparing: ${d} / ${n}`, loaded: n => `✓ ${n} audio files are ready.`, noAudio: 'There are no audio files to prepare for this test.',
      loadFail: n => `⚠ ${n} audio file(s) could not be prepared. They will be tried again during the test. Check your internet connection.`, retry: 'Try again',
      continueAnyway: 'Continue anyway',
      start: '▶ Start Test', startWait: 'Complete the checks above first', exit: 'Exit',
      // Teknik sorunlarda öğrenci takılmasın diye kısa Türkçe yardım satırları
      help: {
        spk: 'Türkçe: Bilgisayarın sesini ve kulaklık bağlantısını kontrol edip tekrar deneyin.',
        mic: 'Türkçe: Mikrofon iznini tarayıcının adres çubuğundaki kilit simgesinden verin; mikrofonu kullanan başka uygulamaları kapatın.',
        load: 'Türkçe: İnternet bağlantınızı kontrol edip "Try again" düğmesine basın.'
      }
    }
  };

  let st = null;   // açık kontrol ekranının durumu

  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (k, ...a) => { const v = TXT[st.lang][k]; return typeof v === 'function' ? v(...a) : v; };
  const helpLine = k => (st.lang === 'en' && TXT.en.help[k] ? `<div class="pc-help">${esc(TXT.en.help[k])}</div>` : '');

  function isSpeakingQ(q) {
    const s = `${q.beceri || ''} ${q.soru_tipi || ''}`.toLowerCase();
    return s.includes('speaking') || s.includes('konuşma') || s.includes('konusma');
  }
  function audioPartOf(q) {
    return App.splitMedia(q.ust_metin_veya_ses).find(p => App.mediaTypeOf(p) === 'audio') || '';
  }

  /** Bu sınav için hangi kontroller gerekli? */
  function needs(questions) {
    const audioParts = questions.map(audioPartOf).filter(Boolean);
    const driveIds = Array.from(new Set(audioParts.map(p => App.extractDriveFileId(App.mediaContentOf(p))).filter(Boolean)));
    const listening = questions.some(q => /listening|dinleme/i.test(`${q.beceri} ${q.soru_tipi}`));
    const speaker = audioParts.length > 0 || listening;
    const optCount = q => { try { const v = JSON.parse(q.secenekler_json || '[]'); return Array.isArray(v) ? v.length : 0; } catch (e) { return 0; } };
    const mic = questions.some(q => isSpeakingQ(q) && !optCount(q));
    const shared = audioParts.length !== new Set(audioParts).size;
    return { speaker, mic, driveIds, shared, any: true };
  }

  // ---------------------------------------------------------------
  function open(opts) {
    close(true);
    const n = needs(opts.questions);
    st = {
      lang: opts.lang === 'en' ? 'en' : 'tr', opts, n,
      spk: n.speaker ? '' : 'na', mic: n.mic ? '' : 'na', load: n.driveIds.length ? 'loading' : 'na',
      loadDone: 0, loadFailed: 0, stream: null, ctx: null, raf: 0, recUrl: ''
    };

    const runner = document.getElementById('stuActiveRunner');
    if (runner) { runner.style.display = 'block'; runner.setAttribute('lang', st.lang); }
    const title = document.getElementById('runnerTitle');
    if (title) title.textContent = opts.assignment.baslik || 'Test';
    const timer = document.getElementById('runnerTimer');
    if (timer) { timer.textContent = `⏱ ${opts.limitMin}:00`; timer.classList.remove('timer-warn', 'timer-danger'); }
    const sub = document.getElementById('runnerSubmitBtn');
    if (sub) sub.style.display = 'none';
    const res = document.getElementById('runnerResultBox');
    if (res) res.innerHTML = '';

    render();
    runner?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (n.driveIds.length) startPreload();
  }

  function render() {
    const body = document.getElementById('runnerQuestionsBody');
    if (!body || !st) return;
    const { opts, n } = st;
    const bySkill = {};
    opts.questions.forEach(q => { const k = q.beceri || '—'; bySkill[k] = (bySkill[k] || 0) + 1; });
    let step = 0;
    const stepNo = () => ++step;

    const spkHtml = n.speaker ? `
      <div class="pc-step ${st.spk === 'ok' ? 'done' : ''}">
        <h4>${esc(TXT[st.lang].spkTitle.replace(/^1/, String(stepNo())))}</h4>
        <p>${esc(T('spkDesc'))}</p>
        <div class="row-flex">
          <button type="button" class="btn-secondary btn-sm" onclick="PreCheck.playTone()">${esc(T('play'))}</button>
          <button type="button" class="btn-primary btn-sm" onclick="PreCheck.setSpk('ok')">${esc(T('heard'))}</button>
          <button type="button" class="btn-secondary btn-sm" onclick="PreCheck.setSpk('bad')">${esc(T('notHeard'))}</button>
        </div>
        ${st.spk === 'bad' || st.spk === 'skip' ? `<div class="pc-tip">${esc(T('spkTips'))}${helpLine('spk')}
          ${st.spk === 'bad' ? `<button type="button" class="pc-link" onclick="PreCheck.setSpk('skip')">${esc(T('continueAnyway'))}</button>` : ''}</div>` : ''}
      </div>` : '';

    const micHtml = n.mic ? `
      <div class="pc-step ${st.mic === 'ok' ? 'done' : ''}">
        <h4>${esc(T('micTitle', stepNo()))}</h4>
        <p>${esc(T('micDesc'))}</p>
        <div class="row-flex">
          <button type="button" class="btn-secondary btn-sm" id="pcMicBtn" onclick="PreCheck.micStart()">${esc(T('micStart'))}</button>
          <button type="button" class="btn-secondary btn-sm" id="pcRecBtn" onclick="PreCheck.micRecord()" ${st.stream ? '' : 'disabled'}>${esc(T('micRec'))}</button>
        </div>
        <div class="pc-meter-row"><small>${esc(T('level'))}</small><div class="pc-meter"><div id="pcMeter"></div></div></div>
        <div id="pcMicMsg"></div>
        <div id="pcRecOut">${st.recUrl ? `<small>${esc(T('micListen'))}</small><audio controls src="${st.recUrl}" style="width:100%;"></audio>` : ''}</div>
        ${st.recUrl ? `<div class="row-flex" style="margin-top:6px;">
          <button type="button" class="btn-primary btn-sm" onclick="PreCheck.setMic('ok')">${esc(T('micOk'))}</button>
          <button type="button" class="btn-secondary btn-sm" onclick="PreCheck.setMic('bad')">${esc(T('micBad'))}</button></div>` : ''}
        ${st.mic === 'bad' || st.mic === 'skip' ? `<div class="pc-tip">${esc(T('micTips'))}${helpLine('mic')}
          ${st.mic === 'bad' ? `<button type="button" class="pc-link" onclick="PreCheck.setMic('skip')">${esc(T('continueAnyway'))}</button>` : ''}</div>` : ''}
      </div>` : '';

    const loadHtml = n.driveIds.length ? `
      <div class="pc-step ${st.load === 'ok' || st.load === 'na' ? 'done' : ''}">
        <h4>${esc(T('loadTitle', stepNo()))}</h4>
        <p>${esc(T('loadDesc'))}</p>
        <div id="pcLoad">${loadStatusHtml()}</div>
      </div>` : '';

    const ready = readyToStart();
    // v6.7: dinleme / konuşma / ses yoksa cihaz kontrolü metni gösterilmez
    const plain = !n.speaker && !n.mic && !n.driveIds.length;
    body.innerHTML = `
      <div class="pc-wrap">
        <h3 class="pc-title">${esc(T(plain ? 'titlePlain' : 'title'))}</h3>
        <p class="pc-intro">${esc(T(plain ? 'introPlain' : 'intro'))}</p>
        <div class="pc-overview">
          <div class="pc-ov-head">${esc(T('overview'))}</div>
          <div class="pc-ov-stats"><span class="badge">${esc(T('questions', opts.questions.length))}</span><span class="badge">⏱ ${esc(T('minutes', opts.limitMin))}</span>
            ${Object.keys(bySkill).map(k => `<span class="badge">${esc(k)}: ${bySkill[k]}</span>`).join('')}</div>
          <div class="pc-ov-head" style="margin-top:10px;">${esc(T('rules'))}</div>
          <ul class="pc-rules">
            <li>${esc(T('ruleTimer'))}</li>
            ${n.speaker ? `<li>${esc(T('ruleListen', opts.listenMax))}</li>` : ''}
            ${n.shared ? `<li>${esc(T('ruleShared'))}</li>` : ''}
            ${n.mic ? `<li>${esc(T('ruleSpeak'))}</li>` : ''}
            <li>${esc(T('ruleSubmit'))}</li>
          </ul>
        </div>
        ${spkHtml}${micHtml}${loadHtml}
        <div class="row-flex pc-actions">
          <button type="button" class="btn-secondary" onclick="PreCheck.exit()">${esc(T('exit'))}</button>
          <button type="button" class="btn-primary" id="pcStartBtn" onclick="PreCheck.start()" ${ready ? '' : 'disabled'}>${esc(ready ? T('start') : T('startWait'))}</button>
        </div>
      </div>`;
  }

  function loadStatusHtml() {
    if (st.load === 'na') return `<small class="pc-ok">${esc(T('noAudio'))}</small>`;
    const total = st.n.driveIds.length;
    const pct = total ? Math.round((st.loadDone / total) * 100) : 100;
    if (st.load === 'loading') {
      return `<div class="pc-bar"><div style="width:${pct}%"></div></div><small>${esc(T('loading', st.loadDone, total))}</small>`;
    }
    if (st.loadFailed) {
      return `<div class="pc-tip">${esc(T('loadFail', st.loadFailed))}${helpLine('load')}
        <button type="button" class="btn-secondary btn-sm" onclick="PreCheck.retryLoad()">${esc(T('retry'))}</button></div>`;
    }
    return `<small class="pc-ok">${esc(T('loaded', total))}</small>`;
  }

  function readyToStart() {
    if (!st) return false;
    const okSpk = ['ok', 'skip', 'na'].includes(st.spk);
    const okMic = ['ok', 'skip', 'na'].includes(st.mic);
    const okLoad = st.load !== 'loading';   // hata olsa da başlanabilir (sınavda yeniden denenir)
    return okSpk && okMic && okLoad;
  }

  // Mikrofon göstergesi her karede #pcMeter'ı yeniden bulduğu için ekranı yeniden çizmek güvenli
  function refresh() { render(); }

  // ---------- hoparlör ----------
  function playTone() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        const t0 = ctx.currentTime + i * 0.35;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
        o.connect(g).connect(ctx.destination);
        o.start(t0);
        o.stop(t0 + 0.34);
      });
      setTimeout(() => ctx.close().catch(() => {}), 2000);
    } catch (e) { /* ses çalınamadı: öğrenci "Duyamadım" diyebilir */ }
  }
  function setSpk(v) { st.spk = v; refresh(); }

  // ---------- mikrofon ----------
  function micMsg(html) { const el = document.getElementById('pcMicMsg'); if (el) el.innerHTML = html; }

  async function micStart() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      st.mic = 'bad';
      refresh();
      return micMsg(`<div class="pc-tip">${esc(T('micUnsupported'))}${helpLine('mic')}</div>`);
    }
    try {
      if (!st.stream) st.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const Ctx = window.AudioContext || window.webkitAudioContext;
      st.ctx = st.ctx || new Ctx();
      const src = st.ctx.createMediaStreamSource(st.stream);
      const an = st.ctx.createAnalyser();
      an.fftSize = 512;
      src.connect(an);
      const buf = new Uint8Array(an.fftSize);
      cancelAnimationFrame(st.raf);
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
        const lvl = Math.min(100, Math.round(Math.sqrt(sum / buf.length) * 400));
        const m = document.getElementById('pcMeter');
        if (m) m.style.width = lvl + '%';
        st.raf = requestAnimationFrame(tick);
      };
      tick();
      const rb = document.getElementById('pcRecBtn');
      if (rb) rb.disabled = false;
      micMsg('');
    } catch (err) {
      const name = err && err.name;
      const msg = name === 'NotAllowedError' || name === 'SecurityError' ? T('micDenied')
        : (name === 'NotFoundError' || name === 'OverconstrainedError' ? T('micNone') : T('micTips'));
      st.mic = 'bad';
      refresh();
      micMsg(`<div class="pc-tip">${esc(msg)}${helpLine('mic')}</div>`);
    }
  }

  function micRecord() {
    if (!st.stream) return;
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    const mime = (MediaRecorder.isTypeSupported && types.find(t => MediaRecorder.isTypeSupported(t))) || '';
    let rec;
    try { rec = new MediaRecorder(st.stream, mime ? { mimeType: mime } : undefined); } catch (e) { rec = new MediaRecorder(st.stream); }
    const chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      if (st.recUrl) URL.revokeObjectURL(st.recUrl);
      st.recUrl = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' }));
      refresh();
    };
    rec.start();
    const btn = document.getElementById('pcRecBtn');
    let left = 4;
    if (btn) { btn.disabled = true; btn.textContent = T('micRecording', left); }
    const iv = setInterval(() => {
      left--;
      if (btn) btn.textContent = T('micRecording', Math.max(0, left));
      if (left <= 0) { clearInterval(iv); if (rec.state === 'recording') rec.stop(); }
    }, 1000);
  }

  function setMic(v) {
    st.mic = v;
    refresh();
  }

  // ---------- ses önyükleme ----------
  async function startPreload() {
    st.load = 'loading';
    st.loadDone = 0;
    st.loadFailed = 0;
    const res = await App.preloadDriveAudio(st.n.driveIds, (d, total, f) => {
      if (!st) return;
      st.loadDone = d;
      st.loadFailed = f;
      const el = document.getElementById('pcLoad');
      if (el) el.innerHTML = loadStatusHtml();
    });
    if (!st) return;
    st.loadFailed = res.failed.length;
    st.load = res.failed.length ? 'fail' : 'ok';
    refresh();
  }
  function retryLoad() { startPreload(); refresh(); }

  // ---------- başlat / çık ----------
  function release() {
    if (!st) return;
    cancelAnimationFrame(st.raf);
    if (st.stream) st.stream.getTracks().forEach(t => t.stop());
    if (st.ctx) st.ctx.close().catch(() => {});
    if (st.recUrl) URL.revokeObjectURL(st.recUrl);
  }

  function result() {
    const label = v => ({ ok: 'ok', skip: 'sorunlu (atlandı)', bad: 'sorunlu', na: '-' }[v] || '-');
    return {
      hoparlor: label(st.spk),
      mikrofon: label(st.mic),
      sesler: st.load === 'na' ? '-' : `${st.n.driveIds.length - st.loadFailed}/${st.n.driveIds.length}`
    };
  }

  function start() {
    if (!st || !readyToStart()) return;
    const cb = st.opts.onStart;
    const r = result();
    release();
    st = null;
    const sub = document.getElementById('runnerSubmitBtn');
    if (sub) sub.style.display = '';
    cb(r);
  }

  function close(silent) {
    release();
    st = null;
    if (!silent) {
      const runner = document.getElementById('stuActiveRunner');
      if (runner) runner.style.display = 'none';
      const sub = document.getElementById('runnerSubmitBtn');
      if (sub) sub.style.display = '';
    }
  }
  function exit() { close(false); }
  function isOpen() { return Boolean(st); }

  return { needs, open, isOpen, exit, start, playTone, setSpk, micStart, micRecord, setMic, retryLoad };
})();
