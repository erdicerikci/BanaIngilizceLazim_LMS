/* ==========================================================================
   Bana İngilizce Lazım LMS — Öğrenci Paneli (student.js)
   Çalışma Masam · Testler · Hata Defterim · Flash Kartlar (aralıklı tekrar) ·
   Ödevler (yazı editörü, ses kaydı, dosya ekleme) · Ders Notları
   ========================================================================== */

const StudentModule = (() => {
  let vocabFlipped = false;
  let vocabMode = 'due';          // due | all
  let vocabShuffle = true;
  let vocabSession = null;        // { queue:[term...], pos, stats:{ok,again}, items:{term:item} }
  let activeAskRefId = '';
  let errFilter = { topic: '', skill: '', onlyOpen: true };
  let errPractice = {};           // key -> { picked, revealed }
  const hw = {};                  // odev_id -> { audio, files, uploading }
  let hwRecorder = null, hwRecStream = null, hwRecChunks = [], hwRecStart = 0, hwRecTimer = null, hwRecId = '';
  const HW_MAX_REC = 300;
  const blobStore = {};

  // ---------- yardımcılar ----------
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const escAttr = s => esc(s).replace(/`/g, '&#96;');
  const lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  const parse = (raw, fb) => {
    if (raw && typeof raw === 'object') return raw;
    try { const v = JSON.parse(raw || ''); return v === null || v === undefined ? fb : v; } catch { return fb; }
  };
  const uname = () => lc(App.getEffectiveUser()?.kullanici_adi) || 'guest';
  const mmss = sec => { const s = Math.max(0, Math.round(sec)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  const wordCount = t => String(t || '').trim().split(/\s+/).filter(Boolean).length;
  const pad = n => String(n).padStart(2, '0');
  const dayStr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayStr = () => dayStr(new Date());
  const addDays = (str, n) => { const d = new Date(str + 'T12:00:00'); d.setDate(d.getDate() + n); return dayStr(d); };
  const lsGet = (k, fb) => parse(localStorage.getItem(k), fb);
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* dolu */ } };
  const toDate = v => {
    if (!v) return null;
    const str = String(v).trim();
    const d = new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(str) ? str.replace(' ', 'T') : str);
    return isNaN(d.getTime()) ? null : d;
  };

  let sessionInit = false;
  function renderAll() {
    if (!sessionInit) { sessionInit = true; autoSubmitExpiredRuns(); }
    renderWorkspace();
    renderTestsList();
    renderErrors();
    renderVocabFlashcards();
    renderAssignments();
    renderNotes();
    if (typeof Documents !== 'undefined') Documents.renderStudent();
  }

  function onLogout() {
    sessionInit = false;
    vocabSession = null;
    if (typeof TestRunner !== 'undefined') TestRunner.onLogout();
  }

  // ---------- veri seçicileri ----------
  function isPlacementAssignment(a) {
    const meta = parse(a?.soru_veya_icerik_json, {});
    if (meta.test_category === 'practice') return false;
    if (meta.test_category === 'placement') return true;
    const mod = lc(a?.modul), title = lc(a?.baslik);
    return mod.includes('seviye tespit') || title.includes('seviye tespit') || title.includes('placement');
  }

  function isTestAssignment(a) {
    const meta = parse(a?.soru_veya_icerik_json, {});
    return Array.isArray(meta.question_ids) && meta.question_ids.length > 0;
  }

  function getMyAssignments() {
    const eff = App.getEffectiveUser();
    if (!eff) return [];
    const u = lc(eff.kullanici_adi), g = lc(eff.grup_sinif);
    return App.state.assignments.filter(a => {
      const target = lc(a.hedef_kullanici_veya_grup);
      return target === 'tumu' || target === u || (g && target === g);
    });
  }

  function getMyNotes() {
    const eff = App.getEffectiveUser();
    if (!eff) return [];
    const u = lc(eff.kullanici_adi), g = lc(eff.grup_sinif);
    return App.state.notes.filter(n => {
      const stu = lc(n.ogrenci_kullanici_adi), grp = lc(n.grup_sinif);
      return grp === 'tumu' || stu === u || (g && grp === g);
    });
  }

  function isDone(a) { return lc(a.durum) === 'tamamlandi'; }

  /** Öğrencinin tamamladığı testlerin cevapları (soru bazında zenginleştirilmiş). */
  function completedAttempts(includePlacement) {
    const u = uname();
    return getMyAssignments()
      .filter(a => lc(a.hedef_kullanici_veya_grup) === u && isDone(a) && isTestAssignment(a))
      .filter(a => includePlacement || !isPlacementAssignment(a))
      .map(a => {
        const p = parse(a.ogrenci_cevabi_json, {});
        const answers = (Array.isArray(p.answers) ? p.answers : []).map(it => {
          const q = App.state.questions.find(x => x.soru_id === it.soru_id) || {};
          return Object.assign({}, it, {
            konu: it.konu || String(q.seviye_konu || '').split(' - ').slice(1).join(' - ').trim() || q.kazanim || '',
            tip: it.tip || (q.soru_id ? App.questionTypeOf(q) : ''),
            aciklama: q.aciklama || '',
            options: parse(q.secenekler_json, [])
          });
        });
        const graded = answers.filter(x => x.is_correct === true || x.is_correct === false);
        const ok = answers.filter(x => x.is_correct === true).length;
        return {
          a, answers, graded: graded.length, ok,
          pct: graded.length ? Math.round(ok / graded.length * 100) : null,
          date: toDate(p.submitted_at) || toDate(a.guncelleme_tarihi) || new Date(0)
        };
      })
      .sort((x, y) => x.date - y.date);
  }

  // ---------- çalışma günleri / seri ----------
  function markActive() {
    const k = `bil_days_${uname()}`;
    const days = new Set(lsGet(k, []));
    days.add(todayStr());
    lsSet(k, [...days].sort().slice(-400));
  }

  function activeDays() {
    const set = new Set(lsGet(`bil_days_${uname()}`, []));
    const u = uname();
    App.state.assignments.forEach(a => {
      if (lc(a.hedef_kullanici_veya_grup) === u && isDone(a)) {
        const d = toDate(a.guncelleme_tarihi);
        if (d) set.add(dayStr(d));
      }
    });
    return set;
  }

  function computeStreak() {
    const days = activeDays();
    let cursor = todayStr();
    const activeToday = days.has(cursor);
    if (!activeToday) cursor = addDays(cursor, -1);
    let n = 0;
    while (days.has(cursor)) { n++; cursor = addDays(cursor, -1); }
    return { n, activeToday };
  }

  // ---------- ÇALIŞMA MASAM ----------
  function srsStats() {
    const items = extractVocabItems();
    const srs = lsGet(`bil_srs_${uname()}`, {});
    migrateLearned(items, srs);
    const today = todayStr();
    let fresh = 0, due = 0, learned = 0;
    items.forEach(it => {
      const r = srs[lc(it.term)];
      if (!r) fresh++;
      else if (r.d <= today) due++;
      if (r && r.b >= 4) learned++;
    });
    return { total: items.length, fresh, due, learned };
  }

  function errorItems() {
    const prog = lsGet(`bil_err_${uname()}`, {});
    const items = [];
    completedAttempts(false).forEach(att => {
      att.answers.forEach(it => {
        if (it.is_correct !== false) return;
        const key = `${att.a.odev_id}:${it.soru_id}`;
        if (items.some(x => x.key === key)) return;   // v6.8: çoklu seçimde tek kart
        items.push({
          key, topic: it.konu || 'Genel', skill: it.beceri || 'Genel', stem: it.soru_kok || '',
          mine: it.grup_secim || it.cevap || '', correct: it.grup_dogru || it.dogru_cevap || '', explanation: it.aciklama || '',
          options: it.options || [], testTitle: att.a.baslik, date: att.date,
          mastered: Boolean(prog[key]?.mastered), okCount: prog[key]?.ok || 0
        });
      });
    });
    return items;
  }

  /** Tüm bitmiş testlerden soru tipi bazında başarı (en zayıf önce). */
  function typeStats() {
    const map = new Map();
    completedAttempts(false).forEach(att => att.answers.forEach(it => {
      if (it.is_correct !== true && it.is_correct !== false) return;
      const k = it.tip || '';
      if (!k) return;
      if (!map.has(k)) map.set(k, { tip: k, ok: 0, total: 0 });
      const g = map.get(k); g.total++; if (it.is_correct) g.ok++;
    }));
    return [...map.values()].map(g => Object.assign(g, { pct: Math.round(g.ok / g.total * 100) }))
      .sort((a, b) => a.pct - b.pct || b.total - a.total);
  }

  function weakTopics() {
    const map = new Map();
    completedAttempts(false).forEach(att => att.answers.forEach(it => {
      if (it.is_correct !== true && it.is_correct !== false) return;
      const k = it.konu || '';
      if (!k) return;
      if (!map.has(k)) map.set(k, { topic: k, ok: 0, total: 0 });
      const g = map.get(k);
      g.total++;
      if (it.is_correct) g.ok++;
    }));
    return [...map.values()].map(g => Object.assign(g, { pct: Math.round(g.ok / g.total * 100) }))
      .filter(g => g.pct < 80).sort((a, b) => a.pct - b.pct).slice(0, 4);
  }

  function renderWorkspace() {
    const eff = App.getEffectiveUser();
    const mine = getMyAssignments();
    const tests = mine.filter(isTestAssignment);
    const hws = mine.filter(a => !isTestAssignment(a));
    const doneAll = mine.filter(isDone).length;
    const streak = computeStreak();
    const sv = srsStats();
    const attempts = completedAttempts(false);
    const avg = attempts.filter(x => x.pct !== null);
    const avgPct = avg.length ? Math.round(avg.reduce((t, x) => t + x.pct, 0) / avg.length) : null;
    const progPct = mine.length ? Math.round(doneAll / mine.length * 100) : 0;

    const hero = document.getElementById('stuWorkspaceKpis');
    if (hero) {
      const hour = new Date().getHours();
      const greet = hour < 6 ? 'İyi geceler' : hour < 12 ? 'Günaydın' : hour < 18 ? 'İyi günler' : 'İyi akşamlar';
      const first = String(eff?.ad_soyad || '').split(' ')[0] || '';
      hero.className = '';
      hero.innerHTML = `
        <div class="ws-hero">
          <div>
            <div class="ws-hello">${esc(greet)}${first ? ', ' + esc(first) : ''} 👋</div>
            <div class="ws-sub">${esc(eff?.hedef_sinav || '')} · @${esc(eff?.kullanici_adi || '')}</div>
          </div>
          <div class="ws-stats">
            <div class="ws-stat"><div class="ws-num">🔥 ${streak.n}</div><div class="ws-lbl">${streak.n ? 'günlük seri' : 'seri başlat'}</div></div>
            <div class="ws-stat"><div class="ws-num">${progPct}%</div><div class="ws-lbl">görev ilerlemesi (${doneAll}/${mine.length})</div></div>
            <div class="ws-stat"><div class="ws-num">${avgPct === null ? '—' : '%' + avgPct}</div><div class="ws-lbl">test ortalaması</div></div>
            <div class="ws-stat"><div class="ws-num">${sv.learned}/${sv.total}</div><div class="ws-lbl">öğrenilen kelime</div></div>
          </div>
          <div class="ws-progress"><div style="width:${progPct}%"></div></div>
          ${streak.activeToday ? '' : `<div class="ws-nudge">${streak.n ? `Serini korumak için bugün bir şey çalış — ${streak.n} gündür devam ediyorsun!` : 'Bugün ilk adımı at: bir flash kart turu bile seri başlatır.'}</div>`}
        </div>`;
    }

    // Bugün ne yapmalıyım
    const todo = [];
    tests.filter(a => !isDone(a)).forEach(a => {
      const info = TestRunner.savedInfo(a.odev_id);
      const meta = parse(a.soru_veya_icerik_json, {});
      const win = testWindow(meta);
      if (!info && win.state === 'closed') return;
      if (!info && win.state === 'before') {
        todo.push({ icon: '📅', title: a.baslik, sub: `Açılış: ${fmtWin(win.open)}`, btn: 'Ayrıntı', act: `App.openPanel('panel-stu-tests')` });
        return;
      }
      if (info) {
        todo.push({ icon: '⏳', title: `Yarım kalan test: ${a.baslik}`, sub: info.expired ? 'Süre doldu — cevaplarınız teslim edilecek' : `Kalan süre ${mmss(info.remaining)} · ${info.answered} soru cevaplı`, btn: info.expired ? 'Teslim Et' : 'Devam Et', act: `StudentModule.startAssignedTest('${escAttr(a.odev_id)}')`, hot: true });
      } else {
        todo.push({ icon: '📝', title: a.baslik, sub: `${(meta.question_ids || []).length} soru · ${Number(meta.duration_min) || 30} dk`, btn: 'Başla', act: `StudentModule.startAssignedTest('${escAttr(a.odev_id)}')` });
      }
    });
    hws.filter(a => !isDone(a)).slice(0, 3).forEach(a => {
      todo.push({ icon: '✍️', title: a.baslik, sub: `${a.modul || 'Ödev'} · teslim bekliyor`, btn: 'Aç', act: `App.openPanel('panel-stu-assignments')` });
    });
    // v7.6: günlük pratik görevleri (kelime, 5 soru, bilmece)
    if (typeof Practice !== 'undefined') {
      const ps = Practice.summary();
      if (ps.done < ps.total) {
        todo.unshift({ icon: '🎯', title: `Günlük pratik: ${ps.done}/${ps.total} görev`, sub: ps.streak ? `🔥 ${ps.streak} günlük serin var, bozma! · Bu hafta ${ps.week} puan` : 'Kelime, 5 soru, bilmece, dinleme, okuma ve daha fazlası · puan topla, ligde yüksel', btn: ps.done ? 'Devam Et' : 'Başla', act: `App.openPanel('panel-practice')` });
      }
    }
    if (sv.due + Math.min(sv.fresh, 10) > 0) {
      todo.push({ icon: '🃏', title: `Flash kart tekrarı: ${sv.due} tekrar${sv.fresh ? ` + ${Math.min(sv.fresh, 10)} yeni` : ''} kelime`, sub: 'Aralıklı tekrar ile kalıcı öğren', btn: 'Çalış', act: `StudentModule.openVocab()` });
    }
    const errOpen = errorItems().filter(x => !x.mastered).length;
    if (errOpen) {
      todo.push({ icon: '📓', title: `Hata defterinde ${errOpen} soru seni bekliyor`, sub: 'Yanlışlarını tekrar çözerek kalıcı hale getir', btn: 'Tekrar Et', act: `StudentModule.openErrors('')` });
    }
    const unreadFb = App.state.notifications.filter(n => n.tip === 'geri_bildirim' && lc(n.okundu_mu) !== 'evet').length;
    if (unreadFb) {
      todo.push({ icon: '💬', title: `${unreadFb} yeni öğretmen yorumu`, sub: 'Hocanın notlarını oku', btn: 'Gör', act: `App.openPanel('panel-stu-assignments')`, hot: true });
    }

    const tasksBox = document.getElementById('stuNextTasks');
    if (tasksBox) {
      tasksBox.innerHTML = todo.length ? todo.map(t => `
        <div class="ws-todo ${t.hot ? 'hot' : ''}">
          <div class="ws-todo-icon">${t.icon}</div>
          <div class="ws-todo-main"><strong>${esc(t.title)}</strong><small>${esc(t.sub)}</small></div>
          <button type="button" class="btn-primary btn-sm" onclick="${t.act}">${esc(t.btn)}</button>
        </div>`).join('')
        : `<div class="ws-empty">🎉 Bugünlük yapılacak işin kalmadı. Yine de bir flash kart turu hiç fena olmaz!</div>`;
    }

    // Hocadan mesajlar
    const msgBox = document.getElementById('stuTeacherMsgs');
    if (msgBox) {
      const msgs = App.state.notifications.filter(n => ['hocaya_soru', 'geri_bildirim', 'yeni_odev', 'ders_notu'].includes(n.tip))
        .slice().reverse().slice(0, 5);
      const fbs = mine.filter(a => lc(a.onay_durumu) === 'onaylandi' && a.ogretmen_geri_bildirim).slice(-2).reverse();
      const iconOf = { hocaya_soru: '💬', geri_bildirim: '📝', yeni_odev: '📌', ders_notu: '📚' };
      msgBox.innerHTML = (fbs.length || msgs.length) ? `
        ${fbs.map(a => `<div class="ws-msg fb"><div class="ws-msg-h">📝 ${esc(a.baslik)} — hocanın yorumu</div><div>${esc(String(a.ogretmen_geri_bildirim).slice(0, 220))}${String(a.ogretmen_geri_bildirim).length > 220 ? '…' : ''}</div></div>`).join('')}
        ${msgs.map(n => `<div class="ws-msg ${lc(n.okundu_mu) !== 'evet' ? 'unread' : ''}"><div class="ws-msg-h">${iconOf[n.tip] || '🔔'} ${esc(n.baslik)} <small>${esc(n.tarih || '')}</small></div><div>${esc(String(n.mesaj || '').slice(0, 160))}</div></div>`).join('')}`
        : `<p class="ws-muted">Henüz hocandan bir mesaj yok. Takıldığın yerde "💬 Hocaya Sor" ile yazabilirsin.</p>`;
    }

    // Zayıf konular
    const weakBox = document.getElementById('stuWeakTopics');
    if (weakBox) {
      const weak = weakTopics();
      weakBox.innerHTML = weak.length ? weak.map(w => `
        <div class="ws-weak">
          <div class="ws-weak-top"><strong>${esc(w.topic)}</strong><span>${w.ok}/${w.total} doğru · %${w.pct}</span></div>
          <div class="ws-bar"><div style="width:${Math.max(4, w.pct)}%"></div></div>
          <div class="ws-weak-tip">${w.pct < 50 ? 'Önce ders notlarında bu konuyu tekrar et, sonra hatalarını çöz.' : 'Hata defterindeki sorulara bir daha göz at.'}
            <button type="button" class="btn-secondary btn-sm" onclick="StudentModule.openErrors('${escAttr(w.topic)}')">Bu konuyu tekrar et →</button></div>
        </div>`).join('')
        : `<p class="ws-muted">${attempts.length ? 'Harika! Şu an belirgin bir zayıf konun görünmüyor.' : 'İlk testini bitirdiğinde zayıf konuların burada görünecek.'}</p>`;
    }

    // Soru tipine göre başarı
    const typeBox = document.getElementById('stuTypeStats');
    if (typeBox) {
      const ts = typeStats();
      typeBox.innerHTML = ts.length ? ts.map(w => `
        <div class="ws-weak">
          <div class="ws-weak-top"><strong>${esc(w.tip)}</strong><span>${w.ok}/${w.total} doğru · %${w.pct}${w.total < 5 ? ' <small>(az veri)</small>' : ''}</span></div>
          <div class="ws-bar"><div style="width:${Math.max(4, w.pct)}%"></div></div>
        </div>`).join('')
        : `<p class="ws-muted">Test çözdükçe soru tiplerine göre başarın (çeviri, cloze, paragraf…) burada görünecek.</p>`;
    }

    const notesBox = document.getElementById('stuLatestNotes');
    if (notesBox) {
      const myNotes = getMyNotes();
      notesBox.innerHTML = myNotes.length
        ? myNotes.slice(-3).reverse().map(n => `
            <div style="padding:9px 0; border-bottom:1px solid var(--border);">
              <strong>${esc(n.konu_basligi)}</strong>
              <small style="color:var(--muted); display:block;">${esc(n.ders_tarihi || '')}</small>
            </div>`).join('')
        : `<p class="ws-muted">Henüz paylaşılan ders notu yok.</p>`;
    }
  }

  // ---------- TESTLER ----------
  const fmtWin = ms => new Date(ms).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  /** Sınavın açılış/kapanış penceresi: none | before | open | closed */
  function testWindow(meta) {
    const o = Number(meta.acilis_ms) || 0;
    const c = Number(meta.kapanis_ms) || 0;
    const now = Date.now();
    const state = !o && !c ? 'none' : (o && now < o ? 'before' : (c && now >= c ? 'closed' : 'open'));
    return { state, open: o, close: c,
      text: o || c ? `${o ? fmtWin(o) : 'Şimdi'} – ${c ? fmtWin(c) : 'süresiz'}` : '' };
  }
  let windowTimer = null;
  /** Bir sınavın açılış/kapanış anı gelince listeyi yeniden çiz (sayfa yenilemeden düğme açılsın). */
  function scheduleWindowRefresh(assigned) {
    clearTimeout(windowTimer);
    const now = Date.now();
    const next = assigned.map(t => parse(t.soru_veya_icerik_json, {}))
      .flatMap(m => [Number(m.acilis_ms) || 0, Number(m.kapanis_ms) || 0])
      .filter(ms => ms > now).sort((a, b) => a - b)[0];
    if (next && next - now < 24 * 3600 * 1000) {
      windowTimer = setTimeout(() => { renderTestsList(); renderWorkspace(); }, next - now + 1000);
    }
  }

  function renderTestsList() {
    const box = document.getElementById('stuTestList');
    if (!box) return;
    const assigned = getMyAssignments().filter(isTestAssignment);
    if (!assigned.length) {
      box.innerHTML = `<div class="card"><h3>Seviye Tespit & Practice Testler</h3>
        <p style="color:var(--muted); margin:0;">Size atanmış aktif bir çevrimiçi test veya seviye tespit sınavı bulunmuyor.</p></div>`;
      return;
    }

    scheduleWindowRefresh(assigned);
    box.innerHTML = assigned.map(t => {
      const meta = parse(t.soru_veya_icerik_json, {});
      const win = testWindow(meta);
      const duration = Number(meta.duration_min) || 30;
      const qCount = (meta.question_ids || []).length;
      const done = isDone(t);
      const placement = isPlacementAssignment(t);
      const info = !done ? TestRunner.savedInfo(t.odev_id) : null;
      const p = done ? parse(t.ogrenci_cevabi_json, {}) : {};
      const score = done && !placement ? t.puan : '';

      let action;
      if (done) {
        action = placement
          ? `<button type="button" class="btn-secondary btn-sm" disabled>🔒 Sınav Tamamlandı</button>`
          : `<button type="button" class="btn-accent btn-sm" onclick="StudentModule.showSavedPracticeReport('${escAttr(t.odev_id)}')">📊 Detaylı Rapor</button>`;
      } else if (info) {
        action = `<button type="button" class="btn-primary btn-sm" onclick="StudentModule.startAssignedTest('${escAttr(t.odev_id)}')">${info.expired ? 'Süresi Doldu — Teslim Et' : `▶ Devam Et (${mmss(info.remaining)})`}</button>`;
      } else if (win.state === 'before') {
        action = `<button type="button" class="btn-secondary btn-sm" disabled>🕒 Açılış: ${esc(fmtWin(win.open))}</button>`;
      } else if (win.state === 'closed') {
        action = `<button type="button" class="btn-secondary btn-sm" disabled>⛔ Sınav kapandı</button>`;
      } else {
        action = `<button type="button" class="btn-primary btn-sm" onclick="StudentModule.startAssignedTest('${escAttr(t.odev_id)}')">${placement ? 'Seviye Tespite Başla' : 'Practice Teste Başla'}</button>`;
      }

      return `
        <div class="card">
          <div class="row-flex" style="justify-content:space-between;">
            <div class="row-flex">
              <strong>${esc(t.baslik)}</strong>
              <span class="badge">${placement ? 'Seviye Tespit' : (String(t.modul || '') === 'Ödev Testi' ? 'Ödev Testi' : 'Practice Test')}</span>
              <span class="badge">${esc(t.sinav_turu)}</span>
              <span class="badge">${qCount} Soru</span>
              <span class="badge">${duration} Dakika</span>
              ${win.text ? `<span class="badge">📅 ${esc(win.text)}</span>` : ''}
              <span class="badge">${done ? 'Bitirildi' : (info ? 'Devam Ediyor' : (win.state === 'closed' ? 'Kapandı' : (win.state === 'before' ? 'Yakında' : 'Bekliyor')))}</span>
              ${score ? `<span class="badge">Skor: ${esc(score)}</span>` : ''}
            </div>
            <div class="row-flex">
              <button type="button" class="btn-secondary btn-sm" onclick="StudentModule.openAskTeacherModal('${escAttr(t.baslik)}', '${escAttr(t.odev_id)}')">💬 Hocaya Sor</button>
              ${action}
            </div>
          </div>
          ${meta.prompt ? `<p style="margin:8px 0 0; color:var(--muted);">${esc(String(meta.prompt).replace(/\s*Sınav aralığı:.*$/, ''))}</p>` : ''}
          ${!done && !info && win.state === 'before' ? `<div class="ws-resume">📅 Açılış: <strong>${esc(fmtWin(win.open))}</strong>${win.close ? ` · Kapanış: <strong>${esc(fmtWin(win.close))}</strong>` : ''}. Açılış saati geldiğinde bu sayfada "Başla" düğmesi kendiliğinden etkinleşir.</div>` : ''}
          ${!done && !info && win.state === 'open' && win.close ? `<div class="ws-resume">⏰ Son başlama zamanı: <strong>${esc(fmtWin(win.close))}</strong>. Başladıktan sonra ${duration} dakikalık sürenizin tamamını kullanabilirsiniz.</div>` : ''}
          ${!done && !info && win.state === 'closed' ? `<div class="ws-resume">⛔ Bu sınavın başlama süresi sona erdi (kapanış: <strong>${esc(fmtWin(win.close))}</strong>). Yeni bir tarih için eğitmeninize yazabilirsiniz.</div>` : ''}
          ${info ? `<div class="ws-resume">Bu testi yarıda bıraktınız. Cevaplarınız saklandı; süre bitiş saatine göre işliyor.</div>` : ''}
          ${done && placement ? `<div class="ws-resume">✅ Seviye tespit sınavınız tamamlandı ve değerlendirilmek üzere eğitmeninize iletildi.${p.time_up ? ' (Süre dolduğu için otomatik teslim edildi.)' : ''}</div>` : ''}
        </div>`;
    }).join('');
  }

  function startAssignedTest(odevId) {
    const assignment = App.state.assignments.find(a => a.odev_id === odevId);
    if (!assignment) return;
    if (isDone(assignment)) return App.showToast('Bu sınav zaten tamamlanmış.');
    if (TestRunner.isActive()) return App.showToast('Devam eden bir testiniz var.');
    // Yarım kalan sınava her zaman dönülebilir; yeni başlangıç yalnızca pencere içinde
    if (!TestRunner.savedInfo(odevId)) {
      const win = testWindow(parse(assignment.soru_veya_icerik_json, {}));
      if (win.state === 'before') return App.showToast(`Bu sınav henüz açılmadı (açılış: ${fmtWin(win.open)}).`);
      if (win.state === 'closed') return App.showToast('Bu sınavın başlama süresi sona erdi.');
    }
    App.openPanel('panel-stu-tests');
    markActive();
    TestRunner.start(assignment, isPlacementAssignment(assignment));
  }

  /** Giriş yapıldığında süresi dolmuş yarım testler kayıtlı cevaplarla teslim edilir. */
  function autoSubmitExpiredRuns() {
    if (App.isEffectiveAdmin()) return;
    const expired = getMyAssignments().filter(a => isTestAssignment(a) && !isDone(a))
      .find(a => { const i = TestRunner.savedInfo(a.odev_id); return i && i.expired; });
    if (expired && !TestRunner.isActive()) {
      App.openPanel('panel-stu-tests');
      TestRunner.start(expired, isPlacementAssignment(expired));
    }
  }

  function comparisonHtml(odevId) {
    const atts = completedAttempts(false).filter(x => x.pct !== null);
    const idx = atts.findIndex(x => String(x.a.odev_id) === String(odevId));
    if (idx < 1) return '';
    const cur = atts[idx], prev = atts[idx - 1];
    const d = cur.pct - prev.pct;
    const skillMap = att => {
      const m = new Map();
      att.answers.forEach(it => {
        if (it.is_correct !== true && it.is_correct !== false) return;
        const k = it.beceri || 'Genel';
        if (!m.has(k)) m.set(k, { ok: 0, n: 0 });
        const g = m.get(k); g.n++; if (it.is_correct) g.ok++;
      });
      return m;
    };
    const cm = skillMap(cur), pm = skillMap(prev);
    const rows = [...cm.entries()].filter(([k]) => pm.has(k)).map(([k, v]) => {
      const a = Math.round(v.ok / v.n * 100), b = Math.round(pm.get(k).ok / pm.get(k).n * 100);
      const dd = a - b;
      return `<span class="cmp-chip ${dd > 0 ? 'up' : dd < 0 ? 'down' : ''}">${esc(k)}: %${b} → %${a} ${dd > 0 ? '▲' : dd < 0 ? '▼' : '＝'}</span>`;
    }).join('');
    return `
      <div class="cmp-box">
        <strong>Önceki testle karşılaştırma</strong>
        <div>${esc(prev.a.baslik)}: <b>%${prev.pct}</b> → ${esc(cur.a.baslik)}: <b>%${cur.pct}</b>
          <span class="cmp-delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '▲ +' + d : d < 0 ? '▼ ' + d : '＝ değişmedi'} puan</span></div>
        <div class="row-flex" style="margin-top:6px;">${rows}</div>
      </div>`;
  }

  function showSavedPracticeReport(odevId) {
    const t = App.state.assignments.find(a => a.odev_id === odevId);
    if (!t || isPlacementAssignment(t)) return;
    App.openPanel('panel-stu-tests');
    const ok = ReportModule.renderInline(odevId, 'runnerResultBox', 'student');
    if (!ok) return;
    markActive();
    const cmp = comparisonHtml(odevId);
    const box = document.getElementById('runnerResultBox');
    if (cmp && box) box.insertAdjacentHTML('afterbegin', cmp);
    const wrong = parse(t.ogrenci_cevabi_json, {}).answers?.filter(a => a.is_correct === false).length || 0;
    if (wrong && box) {
      box.insertAdjacentHTML('afterbegin', `<div class="cmp-box" style="border-color:#c7d2fe; background:#eef2ff;">📓 <strong>${wrong} yanlış</strong> sorun otomatik olarak <b>Hata Defterim</b>'e eklendi.
        <button type="button" class="btn-primary btn-sm" onclick="StudentModule.openErrors('')">Hata Defterini Aç</button></div>`);
    }
  }

  // ---------- HATA DEFTERİM ----------
  function openErrors(topic) {
    errFilter = { topic: topic || '', skill: '', onlyOpen: true };
    App.openPanel('panel-stu-errors');
    renderErrors();
  }

  function setErrFilter(key, val) {
    errFilter[key] = key === 'onlyOpen' ? Boolean(val) : val;
    renderErrors();
  }

  function saveErrProg(key, fn) {
    const k = `bil_err_${uname()}`;
    const prog = lsGet(k, {});
    prog[key] = fn(prog[key] || { ok: 0, mastered: false });
    lsSet(k, prog);
  }

  function errPick(key, optIdx) {
    const it = errorItems().find(x => x.key === key);
    if (!it) return;
    const val = it.options[optIdx];
    const right = lc(val) === lc(it.correct.split(' | ')[0]) || it.correct.split(' | ').some(c => lc(c) === lc(val));
    errPractice[key] = { picked: val, right };
    saveErrProg(key, p => { const ok = right ? (p.ok || 0) + 1 : 0; return { ok, mastered: p.mastered || ok >= 2 }; });
    markActive();
    renderErrors();
  }

  function errReveal(key) {
    errPractice[key] = { revealed: true };
    renderErrors();
  }

  function errMark(key, mastered) {
    saveErrProg(key, p => ({ ok: p.ok || 0, mastered }));
    markActive();
    delete errPractice[key];
    renderErrors();
    renderWorkspace();
  }

  function errReset(key) {
    delete errPractice[key];
    renderErrors();
  }


  // ---------- Hocadan gelen okunur kartlar (v6) ----------
  const cardReadKey = () => `bil_cards_read_${uname()}`;
  function toggleCardRead(id) {
    const set = new Set(lsGet(cardReadKey(), []));
    if (set.has(id)) set.delete(id); else set.add(id);
    localStorage.setItem(cardReadKey(), JSON.stringify([...set]));
    renderErrors();
  }

  function teacherCardsHtml() {
    const cards = (App.state.myCards || []).slice().sort((a, b) => String(b.olusturma_tarihi).localeCompare(String(a.olusturma_tarihi)));
    if (!cards.length) return '';
    const read = new Set(lsGet(cardReadKey(), []));
    const body = cards.map(c => {
      const ic = parse(c.icerik_json, {});
      const isRead = read.has(c.kart_id);
      const correct = (ic.dogru_cevap || []).map(x => String(x).trim().toLowerCase());
      return `<div class="card err-card tcard ${isRead ? 'mastered' : ''}">
        <div class="row-flex" style="justify-content:space-between;">
          <div class="row-flex"><span class="badge">👩‍🏫 Hocamdan</span>${ic.konu ? `<span class="badge">${esc(ic.konu)}</span>` : ''}${isRead ? '<span class="badge">✅ Okudum</span>' : ''}</div>
          <small class="ws-muted">${esc(c.baslik || '')} · ${esc(String(c.olusturma_tarihi || '').slice(0, 10))}</small>
        </div>
        ${ic.ust_metin ? `<p class="tcard-passage">${esc(ic.ust_metin)}</p>` : ''}
        <p class="quiz-question-stem" style="margin:10px 0;">${esc(ic.soru_kok || '')}</p>
        ${(ic.secenekler || []).length ? `<div class="options-list">${ic.secenekler.map((o, i) => `
          <div class="option-item tcard-opt ${correct.includes(String(o).trim().toLowerCase()) ? 'is-correct' : ''}"><span class="option-letter">${String.fromCharCode(65 + i)}</span><span class="option-text">${esc(o)}</span>${correct.includes(String(o).trim().toLowerCase()) ? '<em class="tcard-tick">✓</em>' : ''}</div>`).join('')}</div>` : ''}
        ${!(ic.secenekler || []).length && (ic.dogru_cevap || []).length ? `<div class="err-correct"><b>Cevap:</b> ${esc(ic.dogru_cevap.join(' | '))}</div>` : ''}
        ${ic.aciklama ? `<div class="err-expl"><b>Açıklama:</b> ${esc(ic.aciklama)}</div>` : ''}
        <div class="err-expl tcard-note">${esc(ic.not || 'Derste birlikte çalıştığımız soru — bilgin olsun, bir göz at.')}</div>
        <div class="row-flex" style="margin-top:8px;"><button type="button" class="btn-secondary btn-sm" onclick="StudentModule.toggleCardRead('${escAttr(c.kart_id)}')">${isRead ? 'Tekrar oku listesine al' : 'Okudum ✓'}</button></div>
      </div>`;
    }).join('');
    const unread = cards.filter(c => !read.has(c.kart_id)).length;
    return `<div class="card"><div class="row-flex" style="justify-content:space-between;">
        <h3 style="margin:0;">👩‍🏫 Hocamdan gelen kartlar</h3><span class="badge">${unread} okunmadı · ${cards.length} kart</span></div>
        <p class="ws-muted" style="margin:6px 0 0;">Derste birlikte çalıştığınız sorular. Çözmen gerekmez; doğru cevabı ve açıklamayı oku.</p></div>${body}`;
  }

  function renderErrors() {
    const root = document.getElementById('stuErrorsRoot');
    if (!root) return;
    const all = errorItems();
    const tcards = teacherCardsHtml();
    if (!all.length) {
      root.innerHTML = tcards + (tcards ? '' : `<div class="card"><h3>📓 Hata Defterim</h3>
        <p class="ws-muted" style="margin:0;">Practice testlerde yanlış yaptığın sorular burada otomatik toplanır. Henüz kayıtlı bir hatan yok — harika!</p></div>`);
      return;
    }
    const topics = [...new Set(all.map(x => x.topic))].sort();
    const skills = [...new Set(all.map(x => x.skill))].sort();
    let list = all.filter(x => (!errFilter.topic || x.topic === errFilter.topic) && (!errFilter.skill || x.skill === errFilter.skill) && (!errFilter.onlyOpen || !x.mastered));
    const open = all.filter(x => !x.mastered).length;

    root.innerHTML = tcards + `
      <div class="card">
        <div class="row-flex" style="justify-content:space-between;">
          <h3 style="margin:0;">📓 Hata Defterim</h3>
          <span class="badge">${open} açık · ${all.length - open} öğrenildi</span>
        </div>
        <p class="ws-muted">Yanlış yaptığın sorular. Önce kendin çöz, sonra cevabı gör. Bir soruyu 2 kez doğru yaparsan "öğrenildi" sayılır.</p>
        <div class="row-flex" style="margin-top:10px;">
          <select onchange="StudentModule.setErrFilter('topic', this.value)" style="width:auto;">
            <option value="">Tüm konular</option>${topics.map(t => `<option value="${escAttr(t)}" ${errFilter.topic === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
          </select>
          <select onchange="StudentModule.setErrFilter('skill', this.value)" style="width:auto;">
            <option value="">Tüm beceriler</option>${skills.map(t => `<option value="${escAttr(t)}" ${errFilter.skill === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
          </select>
          <label class="check-line" style="margin:0;"><input type="checkbox" ${errFilter.onlyOpen ? 'checked' : ''} onchange="StudentModule.setErrFilter('onlyOpen', this.checked)" /> Yalnızca öğrenilmemişler</label>
        </div>
      </div>
      ${list.length ? list.map(errCardHtml).join('') : `<div class="card"><p class="ws-muted" style="margin:0;">Bu filtreye uyan açık hata yok. 🎉</p></div>`}`;
  }

  function errCardHtml(it) {
    const st = errPractice[it.key];
    const k = escAttr(it.key);
    let body;
    if (st && (st.picked !== undefined || st.revealed)) {
      body = `
        ${st.picked !== undefined ? `<div class="err-result ${st.right ? 'ok' : 'bad'}">${st.right ? '✅ Doğru!' : '❌ Yanlış'} — Seçtiğin: ${esc(st.picked)}</div>` : ''}
        <div class="err-correct"><b>Doğru cevap:</b> ${esc(it.correct)}</div>
        ${it.explanation ? `<div class="err-expl"><b>Açıklama:</b> ${esc(it.explanation)}</div>` : ''}
        <div class="row-flex" style="margin-top:8px;">
          ${st.picked === undefined ? `<button type="button" class="btn-primary btn-sm" onclick="StudentModule.errMark('${k}', true)">Biliyordum ✓</button><button type="button" class="btn-secondary btn-sm" onclick="StudentModule.errReset('${k}')">Bilmiyordum</button>` : `<button type="button" class="btn-secondary btn-sm" onclick="StudentModule.errReset('${k}')">Tekrar dene</button>`}
          <button type="button" class="btn-secondary btn-sm" onclick="StudentModule.errMark('${k}', ${!it.mastered})">${it.mastered ? 'Tekrar listesine al' : 'Öğrendim olarak işaretle'}</button>
        </div>`;
    } else if (it.options.length) {
      body = `<div class="options-list">${it.options.map((o, i) => `
        <button type="button" class="option-item err-opt" onclick="StudentModule.errPick('${k}', ${i})"><span class="option-letter">${String.fromCharCode(65 + i)}</span><span class="option-text">${esc(o)}</span></button>`).join('')}</div>
        <button type="button" class="btn-secondary btn-sm" style="margin-top:8px;" onclick="StudentModule.errReveal('${k}')">Cevabı göster</button>`;
    } else {
      body = `<div class="err-mine">Önceki cevabın: ${esc(it.mine)}</div><button type="button" class="btn-primary btn-sm" onclick="StudentModule.errReveal('${k}')">Cevabı göster</button>`;
    }
    return `
      <div class="card err-card ${it.mastered ? 'mastered' : ''}">
        <div class="row-flex" style="justify-content:space-between;">
          <div class="row-flex"><span class="badge">${esc(it.skill)}</span><span class="badge">${esc(it.topic)}</span>${it.mastered ? '<span class="badge">✅ Öğrenildi</span>' : ''}</div>
          <small class="ws-muted">${esc(it.testTitle)}</small>
        </div>
        <p class="quiz-question-stem" style="margin:10px 0;">${esc(it.stem)}</p>
        ${body}
      </div>`;
  }

  // ---------- FLASH KARTLAR (aralıklı tekrar) ----------
  const BOX_DAYS = [0, 1, 2, 4, 8, 16];

  function extractVocabItems() {
    const items = [], seen = new Set();
    getMyNotes().forEach(n => {
      let arr = parse(n.ek_kelimeler_json, null);
      if (!Array.isArray(arr)) arr = String(n.ek_kelimeler_json || '').split(',').map(s => s.trim()).filter(Boolean);
      arr.forEach(raw => {
        const clean = String(raw || '').trim();
        if (!clean) return;
        const parts = clean.split(':');
        const term = parts[0].trim();
        const meaning = parts.slice(1).join(':').trim();
        const key = lc(term);
        if (!term || seen.has(key)) return;
        seen.add(key);
        items.push({ term, meaning: meaning || 'Anlamını hatırlamaya çalış ve bir cümle içinde kullan.', noteTitle: n.konu_basligi || 'Ders Notu' });
      });
    });
    return items;
  }

  function loadSrs() { return lsGet(`bil_srs_${uname()}`, {}); }
  function saveSrs(s) { lsSet(`bil_srs_${uname()}`, s); }

  /** Eski "öğrendim" listesindeki kelimeleri 3. kutuya taşır. */
  function migrateLearned(items, srs) {
    const legacy = lsGet(`bil_learned_vocab_${uname()}`, []);
    if (!Array.isArray(legacy) || !legacy.length || srs.__migrated) return;
    legacy.forEach(k => { if (!srs[k]) srs[k] = { b: 3, d: addDays(todayStr(), 4), n: 1 }; });
    srs.__migrated = true;
    saveSrs(srs);
  }

  function openVocab() {
    vocabSession = null;
    App.openPanel('panel-stu-vocab');
    renderVocabFlashcards();
  }

  function buildSession() {
    const items = extractVocabItems();
    const srs = loadSrs();
    migrateLearned(items, srs);
    const today = todayStr();
    const byTerm = {};
    items.forEach(i => { byTerm[lc(i.term)] = i; });
    let queue;
    if (vocabMode === 'all') {
      queue = items.map(i => lc(i.term));
    } else {
      const due = items.filter(i => srs[lc(i.term)] && srs[lc(i.term)].d <= today).map(i => lc(i.term));
      const fresh = items.filter(i => !srs[lc(i.term)]).slice(0, 10).map(i => lc(i.term));
      queue = due.concat(fresh);
    }
    if (vocabShuffle) queue.sort(() => Math.random() - 0.5);
    vocabSession = { queue, pos: 0, ok: 0, again: 0, items: byTerm, total: queue.length };
    vocabFlipped = false;
  }

  function setVocabMode(mode) { vocabMode = mode; vocabSession = null; renderVocabFlashcards(); }
  function toggleVocabShuffle() { vocabShuffle = !vocabShuffle; vocabSession = null; renderVocabFlashcards(); }
  function restartVocab() { vocabSession = null; renderVocabFlashcards(); }

  function speakTerm(term) {
    if (!('speechSynthesis' in window)) return App.showToast('Tarayıcınız sesli okumayı desteklemiyor.');
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(term);
    u.lang = 'en-US'; u.rate = 0.9;
    window.speechSynthesis.speak(u);
  }

  function flipVocabCard() { vocabFlipped = !vocabFlipped; renderVocabFlashcards(); }

  function gradeVocab(known) {
    if (!vocabSession || vocabSession.pos >= vocabSession.queue.length) return;
    const key = vocabSession.queue[vocabSession.pos];
    const srs = loadSrs();
    const r = srs[key] || { b: 0, d: todayStr(), n: 0 };
    r.n = (r.n || 0) + 1;
    if (known) {
      r.b = Math.min(5, (r.b || 0) + 1);
      r.d = addDays(todayStr(), BOX_DAYS[r.b]);
      vocabSession.ok++;
    } else {
      r.b = 1;
      r.d = todayStr();
      vocabSession.again++;
      // Yanlış bilinen kart aynı oturumda 4 kart sonra tekrar gelir
      vocabSession.queue.splice(Math.min(vocabSession.queue.length, vocabSession.pos + 5), 0, key);
    }
    srs[key] = r;
    saveSrs(srs);
    markActive();
    vocabSession.pos++;
    vocabFlipped = false;
    renderVocabFlashcards();
  }

  function renderVocabFlashcards() {
    const box = document.getElementById('stuVocabCard');
    const badge = document.getElementById('stuVocabProgressBadge');
    if (!box) return;
    const items = extractVocabItems();
    if (!items.length) {
      if (badge) badge.textContent = '0 / 0 Öğrenildi';
      box.innerHTML = `<p class="ws-muted" style="margin:0;">Henüz ders notlarından eklenmiş kelime kartı bulunmuyor.</p>`;
      return;
    }
    const st = srsStats();
    if (badge) badge.textContent = `${st.learned} / ${st.total} Öğrenildi`;
    if (!vocabSession) buildSession();
    const s = vocabSession;

    const toolbar = `
      <div class="fc-bar">
        <div class="fc-stats"><span>🆕 ${st.fresh} yeni</span><span>🔁 ${st.due} tekrar</span><span>✅ ${st.learned} öğrenildi</span></div>
        <div class="row-flex">
          <button type="button" class="${vocabMode === 'due' ? 'btn-primary' : 'btn-secondary'} btn-sm" onclick="StudentModule.setVocabMode('due')">Bugünkü tekrar</button>
          <button type="button" class="${vocabMode === 'all' ? 'btn-primary' : 'btn-secondary'} btn-sm" onclick="StudentModule.setVocabMode('all')">Tüm kartlar</button>
          <button type="button" class="${vocabShuffle ? 'btn-accent' : 'btn-secondary'} btn-sm" onclick="StudentModule.toggleVocabShuffle()">🔀 Karıştır</button>
        </div>
      </div>`;

    if (!s.queue.length) {
      box.innerHTML = `${toolbar}<div class="fc-done"><div style="font-size:2rem;">🎉</div><strong>Bugünlük tekrar edecek kart yok!</strong>
        <p class="ws-muted">Yeni kart eklenince veya tekrar zamanı gelince burada görünür. Dilersen tüm kartları çalışabilirsin.</p>
        <button type="button" class="btn-primary btn-sm" onclick="StudentModule.setVocabMode('all')">Tüm kartları çalış</button></div>`;
      return;
    }
    if (s.pos >= s.queue.length) {
      box.innerHTML = `${toolbar}<div class="fc-done"><div style="font-size:2rem;">🏁</div><strong>Tur tamamlandı!</strong>
        <p>✓ ${s.ok} bildin · ✕ ${s.again} tekrar gerekecek</p>
        <button type="button" class="btn-primary btn-sm" onclick="StudentModule.restartVocab()">Yeni tur</button></div>`;
      return;
    }

    const key = s.queue[s.pos];
    const cur = s.items[key];
    const rec = loadSrs()[key];
    const pct = Math.round((s.pos / s.queue.length) * 100);
    box.innerHTML = `
      ${toolbar}
      <div class="fc-progress"><div style="width:${pct}%"></div></div>
      <div class="fc-meta"><span>Kart ${s.pos + 1} / ${s.queue.length}</span><span>${rec ? `Kutu ${rec.b}/5` : 'Yeni kart'} · ${esc(cur.noteTitle)}</span></div>
      <div class="flashcard-box fc-card ${vocabFlipped ? 'flipped' : ''}" onclick="StudentModule.flipVocabCard()">
        <div class="flashcard-word">${esc(cur.term)}</div>
        <button type="button" class="fc-speak" title="Sesli oku" onclick="event.stopPropagation(); StudentModule.speakTerm('${escAttr(cur.term)}')">🔊</button>
        ${vocabFlipped ? `<div class="flashcard-meaning">${esc(cur.meaning)}</div>` : `<div class="fc-hint">Anlamı görmek için karta dokun (Boşluk tuşu)</div>`}
      </div>
      ${vocabFlipped ? `
        <div class="row-flex" style="justify-content:center; margin-top:14px;">
          <button type="button" class="btn-secondary" onclick="StudentModule.gradeVocab(false)">✕ Bilmiyordum <small>(←)</small></button>
          <button type="button" class="btn-primary" onclick="StudentModule.gradeVocab(true)">✓ Biliyordum <small>(→)</small></button>
        </div>` : `
        <div class="row-flex" style="justify-content:center; margin-top:14px;">
          <button type="button" class="btn-accent" onclick="StudentModule.flipVocabCard()">🔄 Kartı Çevir</button>
        </div>`}`;
  }

  document.addEventListener('keydown', e => {
    const panel = document.getElementById('panel-stu-vocab');
    if (!panel || !panel.classList.contains('active')) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (!vocabSession || vocabSession.pos >= vocabSession.queue.length) return;
    if (e.code === 'Space') { e.preventDefault(); flipVocabCard(); }
    else if (vocabFlipped && e.key === 'ArrowRight') gradeVocab(true);
    else if (vocabFlipped && e.key === 'ArrowLeft') gradeVocab(false);
  });

  // ---------- ÖDEVLER ----------
  const draftKey = id => `bil_draft_${uname()}_${id}`;

  function hwState(id) {
    if (!hw[id]) {
      hw[id] = { audio: null, files: [] };
      const a = App.state.assignments.find(x => x.odev_id === id);
      const p = parse(a?.ogrenci_cevabi_json, {});
      if (p.audio_file_id) hw[id].audio = { file_id: p.audio_file_id, dur: p.audio_sure_sn || 0, label: p.audio_label || 'Önceki kaydınız' };
      if (Array.isArray(p.ekler)) hw[id].files = p.ekler.map(x => Object.assign({}, x));
    }
    return hw[id];
  }

  function motivation(a) {
    const s = String(a.puan || '');
    const m = s.match(/(\d+(?:[.,]\d+)?)/);
    if (!m) return { icon: '💬', text: 'Öğretmenin değerlendirmesi hazır. Notları dikkatle oku ve sorun olursa hocana yaz.' };
    const n = Number(m[1].replace(',', '.'));
    const pct = /%/.test(s) || n > 10 ? n : n * 10;
    if (pct >= 85) return { icon: '🎉', text: 'Harika iş çıkardın! Böyle devam et.' };
    if (pct >= 60) return { icon: '💪', text: 'İyi gidiyorsun. Küçük düzeltmelerle çok daha iyi olacak.' };
    return { icon: '🌱', text: 'Zorlandığın yerler gelişimin başladığı yerdir. Notlara bak ve tekrar dene.' };
  }

  function feedbackHtml(a) {
    const approved = lc(a.onay_durumu) === 'onaylandi';
    const submitted = isDone(a);
    const steps = [
      ['Teslim edildi', submitted],
      ['Hoca inceliyor', submitted && !approved],
      ['Geri bildirim geldi', approved]
    ];
    const stepper = `<div class="fb-steps">${steps.map(([l, on], i) => `<span class="fb-step ${on ? 'on' : ''} ${i === 0 && submitted ? 'done' : ''} ${i === 1 && approved ? 'done' : ''}">${i + 1}. ${l}</span>`).join('')}</div>`;
    if (!submitted) return '';
    if (!(approved && (a.ogretmen_geri_bildirim || a.puan))) return stepper;
    const mo = motivation(a);
    return `
      ${stepper}
      <div class="fb-card">
        <div class="fb-top"><div class="fb-icon">${mo.icon}</div><div><strong>${esc(mo.text)}</strong>${a.puan ? `<div class="fb-score">Puan: ${esc(String(a.puan))}</div>` : ''}</div></div>
        ${a.ogretmen_geri_bildirim ? `<div class="fb-text"><b>Öğretmenin yorumu</b><div>${esc(a.ogretmen_geri_bildirim).replace(/\n/g, '<br>')}</div></div>` : ''}
        ${renderTeacherQuestionNotes(a)}
      </div>`;
  }

  function renderAssignments(force) {
    const box = document.getElementById('stuAssignmentsList');
    if (!box) return;
    const ae = document.activeElement;
    if (!force && ae && box.contains(ae) && (ae.tagName === 'TEXTAREA' || ae.tagName === 'INPUT')) return;

    const list = getMyAssignments().filter(a => !isTestAssignment(a));
    if (!list.length) {
      box.innerHTML = `<div class="card"><p class="ws-muted" style="margin:0;">Henüz ödeviniz bulunmuyor.</p></div>`;
      return;
    }

    box.innerHTML = list.slice().reverse().map(a => {
      const meta = parse(a.soru_veya_icerik_json, null);
      const promptText = meta && typeof meta === 'object' ? (meta.prompt || '') : String(a.soru_veya_icerik_json || '');
      const prev = parse(a.ogrenci_cevabi_json, {});
      const draft = localStorage.getItem(draftKey(a.odev_id));
      const text = draft !== null ? draft : (prev.response_text || '');
      const Y = meta && meta.yanit && typeof meta.yanit === 'object' ? meta.yanit : null;
      // Eski ödevler: yazı + dosya; Speaking ise ses de
      const speaking = Y ? !!Y.ses : (lc(a.modul).includes('speaking') || (meta && meta.audio === true));
      const wantText = Y ? !!Y.metin : true;
      const wantFile = Y ? !!Y.dosya : true;
      const doneOnly = !!(Y && Y.sadece_onay);
      const st = hwState(a.odev_id);
      const id = escAttr(a.odev_id);
      const done = isDone(a);
      const mats = meta && Array.isArray(meta.materyaller) ? meta.materyaller : [];
      const due = meta && Number(meta.son_tarih_ms) ? Number(meta.son_tarih_ms) : 0;
      const overdue = due && !done && Date.now() > due;
      const dueHtml = due ? `<span class="badge ${overdue ? 'badge-warn' : ''}">⏰ Son teslim: ${esc(new Date(due).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }))}${overdue ? ' (süre geçti)' : ''}</span>` : '';

      const audioBlock = speaking ? `
        <div class="rec-box">
          <div class="row-flex">
            <button type="button" id="hwRecBtn-${id}" class="btn-accent btn-sm" onclick="StudentModule.hwToggleRecord('${id}')">${st.audio ? '🔁 Yeniden Kaydet' : '🎙️ Kaydı Başlat'}</button>
            <span id="hwRecTimer-${id}" class="rec-timer">00:00</span>
            <label class="btn-secondary btn-sm" style="cursor:pointer; margin:0;">📁 Ses Dosyası Ekle
              <input type="file" accept="audio/*" style="display:none;" onchange="StudentModule.hwAttachAudio(event, '${id}')" />
            </label>
          </div>
          <div id="hwAudio-${id}" style="margin-top:8px;">${hwAudioHtml(a.odev_id)}</div>
        </div>` : '';

      const textBlock = wantText ? `
          <label>Yanıtınız</label>
          <textarea id="stu-ans-${id}" rows="${speaking ? 3 : 8}" placeholder="${speaking ? 'İsterseniz kısa not / transkript yazın...' : 'Yanıtınızı buraya yazın...'}" oninput="StudentModule.hwTyped('${id}', this)">${esc(text)}</textarea>
          <div class="hw-foot"><span id="hwWc-${id}">${wordCount(text)} kelime</span><span id="hwDraft-${id}" class="ws-muted">${draft !== null ? 'Taslak saklandı' : ''}</span></div>` : '';

      const fileBlock = wantFile ? `
          <div class="hw-files" id="hwFiles-${id}">${hwFilesHtml(a.odev_id)}</div>
          <div class="row-flex" style="margin-top:10px;">
            <label class="btn-secondary btn-sm" style="cursor:pointer; margin:0;">📎 Fotoğraf / PDF Ekle
              <input type="file" accept="image/*,application/pdf" style="display:none;" onchange="StudentModule.hwAttachFile(event, '${id}')" />
            </label>
          </div>
          ${mats.some(m => m.mime === 'application/pdf') ? '<small class="ws-muted">PDF’yi indirip çıktısını alabilir, çözüp fotoğrafını çekerek buraya yükleyebilirsiniz.</small>' : ''}` : '';

      const submitLabel = doneOnly ? (done ? '✓ Tamamlandı' : '✅ Tamamladım') : (done ? 'Tekrar Teslim Et' : 'Teslim Et');

      return `
        <div class="card hw-card" data-hw="${id}">
          <div class="row-flex" style="justify-content:space-between;">
            <div class="row-flex">
              <strong>${esc(a.baslik)}</strong>
              <span class="badge">${esc(a.modul)}</span>
              <span class="badge">${done ? (doneOnly ? 'Tamamlandı' : 'Teslim edildi') : 'Bekliyor'}</span>
              ${dueHtml}
            </div>
            <button type="button" class="btn-secondary btn-sm" onclick="StudentModule.openAskTeacherModal('${escAttr(a.baslik)}', '${id}')">💬 Hocaya Sor</button>
          </div>
          ${promptText ? `<div class="hw-prompt">${esc(promptText)}</div>` : ''}
          ${mats.length ? `<div class="hw-mats"><b>📎 Materyaller</b>${App.renderMaterialsHtml(mats)}</div>` : ''}
          ${audioBlock}
          ${textBlock}
          ${fileBlock}
          <div class="row-flex" style="margin-top:10px;">
            <button type="button" class="btn-primary btn-sm" onclick="StudentModule.submitAssignment('${id}')">${submitLabel}</button>
          </div>
          ${feedbackHtml(a)}
        </div>`;
    }).join('');
  }

  function hwAudioHtml(id) {
    const st = hwState(id);
    const au = st.audio;
    if (!au) return '<small class="ws-muted">Henüz ses kaydı eklenmedi. Kaydettikten sonra dinleyip beğenmezsen yeniden kaydedebilirsin.</small>';
    const player = au.local ? `<audio controls src="${escAttr(au.local)}" style="width:100%;"></audio>` : App.renderUploadedFileHtml(au.file_id, 'audio', 'Kaydınız');
    let status = '';
    if (au.uploading) status = '<span class="rec-status up">☁ Yükleniyor…</span>';
    else if (au.file_id) status = '<span class="rec-status ok">☁ Kaydedildi</span>';
    else if (au.error) status = `<span class="rec-status err">⚠ Yüklenemedi <button type="button" class="btn-secondary btn-sm" onclick="StudentModule.hwRetry('${escAttr(id)}')">Tekrar dene</button></span>`;
    return `${player}<div class="rec-meta">${status}<span>⏱ ${mmss(au.dur || 0)}</span><span>${esc(au.label || '')}</span></div>`;
  }

  function hwFilesHtml(id) {
    const st = hwState(id);
    if (!st.files.length) return '';
    return st.files.map((f, i) => `
      <div class="hw-file">
        <span>${f.mime === 'application/pdf' ? '📄' : '🖼'} ${esc(f.ad || 'dosya')}${f.uploading ? ' — yükleniyor…' : ''}${f.error ? ' — ⚠ yüklenemedi' : ''}</span>
        ${f.file_id ? App.renderUploadedFileHtml(f.file_id, f.mime === 'application/pdf' ? 'pdf' : 'image', f.ad) : ''}
        <button type="button" class="btn-secondary btn-sm" onclick="StudentModule.hwRemoveFile('${escAttr(id)}', ${i})">Kaldır</button>
      </div>`).join('');
  }

  function hwRefresh(id) {
    const a = document.getElementById(`hwAudio-${id}`);
    if (a) { a.innerHTML = hwAudioHtml(id); App.hydrateDriveAudioPlayers(a); }
    const f = document.getElementById(`hwFiles-${id}`);
    if (f) f.innerHTML = hwFilesHtml(id);
    const b = document.getElementById(`hwRecBtn-${id}`);
    if (b && !(hwRecorder && hwRecorder.state === 'recording' && hwRecId === id)) b.textContent = hwState(id).audio ? '🔁 Yeniden Kaydet' : '🎙️ Kaydı Başlat';
  }

  let draftTimers = {};
  function hwTyped(id, el) {
    const wc = document.getElementById(`hwWc-${id}`);
    if (wc) wc.textContent = `${wordCount(el.value)} kelime`;
    clearTimeout(draftTimers[id]);
    draftTimers[id] = setTimeout(() => {
      try { localStorage.setItem(draftKey(id), el.value); } catch { /* dolu */ }
      const lbl = document.getElementById(`hwDraft-${id}`);
      const d = new Date();
      if (lbl) lbl.textContent = `Taslak otomatik saklandı ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }, 500);
  }

  async function hwToggleRecord(id) {
    if (hwRecorder && hwRecorder.state === 'recording') return hwStopRec();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      return App.showToast('Tarayıcınız ses kaydını desteklemiyor; "Ses Dosyası Ekle" ile yükleyebilirsiniz.');
    }
    try { hwRecStream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { return App.showToast('Mikrofon izni verilmedi. Tarayıcı ayarlarından izin verin.'); }
    hwRecId = id; hwRecChunks = [];
    const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
    const mime = (MediaRecorder.isTypeSupported && list.find(t => MediaRecorder.isTypeSupported(t))) || '';
    hwRecorder = mime ? new MediaRecorder(hwRecStream, { mimeType: mime }) : new MediaRecorder(hwRecStream);
    hwRecorder.ondataavailable = e => { if (e.data && e.data.size) hwRecChunks.push(e.data); };
    hwRecorder.onstop = hwOnStopped;
    hwRecorder.start(1000);
    hwRecStart = Date.now();
    const btn = document.getElementById(`hwRecBtn-${id}`);
    if (btn) btn.textContent = '⏹ Kaydı Bitir';
    hwRecTimer = setInterval(() => {
      const sec = (Date.now() - hwRecStart) / 1000;
      const t = document.getElementById(`hwRecTimer-${id}`);
      if (t) t.textContent = mmss(sec);
      if (sec >= HW_MAX_REC) hwStopRec();
    }, 250);
  }

  function hwStopRec() { if (hwRecorder && hwRecorder.state === 'recording') hwRecorder.stop(); }

  function hwOnStopped() {
    clearInterval(hwRecTimer);
    if (hwRecStream) hwRecStream.getTracks().forEach(t => t.stop());
    const dur = Math.round((Date.now() - hwRecStart) / 1000);
    const blob = new Blob(hwRecChunks, { type: (hwRecorder && hwRecorder.mimeType) || 'audio/webm' });
    const id = hwRecId;
    hwRecorder = null; hwRecStream = null;
    const t = document.getElementById(`hwRecTimer-${id}`);
    if (t) t.textContent = '00:00';
    if (blob.size < 1200) { App.showToast('Kayıt çok kısa, tekrar deneyin.'); return hwRefresh(id); }
    hwAcceptAudio(id, blob, dur, 'Mikrofon kaydı');
  }

  function hwAttachAudio(ev, id) {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (f.size > 9 * 1024 * 1024) return App.showToast('Ses dosyası 9 MB altında olmalıdır.');
    const probe = new Audio();
    probe.preload = 'metadata';
    const url = URL.createObjectURL(f);
    probe.onloadedmetadata = () => hwAcceptAudio(id, f, isFinite(probe.duration) ? Math.round(probe.duration) : 0, f.name);
    probe.onerror = () => hwAcceptAudio(id, f, 0, f.name);
    probe.src = url;
  }

  function hwAcceptAudio(id, blob, dur, label) {
    const st = hwState(id);
    if (st.audio?.local) { try { URL.revokeObjectURL(st.audio.local); } catch { /* */ } }
    blobStore[id] = blob;
    st.audio = { local: URL.createObjectURL(blob), dur, label, mime: blob.type, uploading: true, file_id: '' };
    hwRefresh(id);
    hwUpload(id);
  }

  async function hwUpload(id) {
    const st = hwState(id);
    const au = st.audio, blob = blobStore[id];
    if (!au || !blob) return;
    au.uploading = true; au.error = false;
    const res = await App.uploadBlob(blob, `odev-${id}`);
    if (!st.audio || st.audio.local !== au.local) return;
    au.uploading = false;
    if (res.ok) { au.file_id = res.file_id; au.mime = res.mime || au.mime; delete blobStore[id]; }
    else { au.error = true; App.showToast(res.error || 'Ses kaydı yüklenemedi.'); }
    hwRefresh(id);
  }

  function hwRetry(id) { hwUpload(id); hwRefresh(id); }

  async function hwAttachFile(ev, id) {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    if (f.size > 9 * 1024 * 1024) return App.showToast('Dosya 9 MB altında olmalıdır.');
    const st = hwState(id);
    if (st.files.length >= 5) return App.showToast('En fazla 5 dosya ekleyebilirsiniz.');
    const entry = { ad: f.name, mime: f.type, uploading: true, file_id: '' };
    st.files.push(entry);
    hwRefresh(id);
    const res = await App.uploadBlob(f, `odev-${id}`);
    entry.uploading = false;
    if (res.ok) { entry.file_id = res.file_id; entry.mime = res.mime || entry.mime; }
    else { entry.error = true; App.showToast(res.error || 'Dosya yüklenemedi.'); }
    hwRefresh(id);
  }

  function hwRemoveFile(id, idx) {
    hwState(id).files.splice(idx, 1);
    hwRefresh(id);
  }

  function renderTeacherQuestionNotes(a) {
    const notes = parse(a.ogretmen_soru_notlari_json, {});
    const scores = parse(a.ogretmen_soru_puanlari_json, {});
    const ids = [...new Set(Object.keys(notes).concat(Object.keys(scores)))];
    if (!ids.length) return '';
    const answers = parse(a.ogrenci_cevabi_json, {}).answers || [];
    const rows = ids.map(id => {
      const item = answers.find(x => x.soru_id === id) || {};
      const label = item.soru_no ? `Soru ${item.soru_no}` : 'Soru';
      return `
        <div class="fb-q">
          <div class="fb-q-h">${esc(label)}${item.soru_kok ? ' · ' + esc(String(item.soru_kok).slice(0, 70)) : ''}${scores[id] ? ` <span class="fb-q-score">Puan: ${esc(scores[id])}</span>` : ''}</div>
          ${notes[id] ? `<div style="white-space:pre-wrap;">${esc(notes[id])}</div>` : ''}
        </div>`;
    }).join('');
    return `<div style="margin-top:10px;"><b>Soru Notları</b>${rows}</div>`;
  }

  async function submitAssignment(odevId) {
    const eff = App.getEffectiveUser();
    const text = document.getElementById(`stu-ans-${odevId}`)?.value.trim() || '';
    const st = hwState(odevId);
    const au = st.audio;

    if (au && au.uploading) return App.showToast('Ses kaydınız hâlâ yükleniyor, birkaç saniye bekleyin.');
    if (au && !au.file_id && au.error) return App.showToast('Ses kaydı yüklenemedi. "Tekrar dene" ile yeniden gönderin.');
    if (st.files.some(f => f.uploading)) return App.showToast('Ekler yükleniyor, lütfen bekleyin.');
    const files = st.files.filter(f => f.file_id).map(f => ({ file_id: f.file_id, ad: f.ad, mime: f.mime }));

    const asg = App.state.assignments.find(x => x.odev_id === odevId);
    const ameta = parse(asg?.soru_veya_icerik_json, {});
    const doneOnly = !!(ameta && ameta.yanit && ameta.yanit.sadece_onay);
    if (!doneOnly && !text && !(au && au.file_id) && !files.length) {
      return App.showToast('Lütfen bir yanıt yazın, ses kaydedin veya dosya ekleyin.');
    }

    const res = await App.apiCall({
      action: 'submitAssignment',
      odev_id: odevId,
      ogrenci_kullanici_adi: eff.kullanici_adi,
      ogrenci_cevabi_json: {
        response_text: text,
        tamamlandi_isareti: doneOnly || undefined,
        kelime: wordCount(text),
        audio_file_id: au?.file_id || '',
        audio_sure_sn: au?.dur || 0,
        audio_label: au?.label || '',
        ekler: files,
        submitted_at: new Date().toISOString()
      }
    });

    if (!res.ok) return App.showToast(res.error || 'Teslim gönderilemedi.');
    try { localStorage.removeItem(draftKey(odevId)); } catch { /* */ }
    markActive();
    App.showToast('Ödeviniz öğretmen incelemesine gönderildi. 👍');
    delete hw[odevId];
    await App.refreshAll();
    renderAssignments(true);
  }

  // ---------- NOTLAR ----------
  function renderNotes() {
    const box = document.getElementById('stuNotesList');
    if (!box) return;
    const notes = getMyNotes();
    if (!notes.length) {
      box.innerHTML = `<div class="card"><p class="ws-muted" style="margin:0;">Henüz ders notu bulunmuyor.</p></div>`;
      return;
    }
    box.innerHTML = notes.slice().reverse().map(n => `
      <div class="card">
        <div class="row-flex" style="justify-content:space-between;">
          <div class="row-flex"><strong>${esc(n.konu_basligi)}</strong><span class="badge">${esc(n.ders_tarihi || '')}</span></div>
          <button type="button" class="btn-secondary btn-sm" onclick="StudentModule.openAskTeacherModal('Ders Notu: ${escAttr(n.konu_basligi)}', '${escAttr(n.not_id)}')">💬 Hocaya Sor</button>
        </div>
        <p style="margin:8px 0 0; white-space:pre-wrap;">${esc(n.not_icerigi)}</p>
      </div>`).join('');
  }

  // ---------- HOCAYA SOR ----------
  function openAskTeacherModal(topic = '', refId = '') {
    activeAskRefId = refId || '';
    const t = document.getElementById('askTeacherTopic');
    const m = document.getElementById('askTeacherMessage');
    if (t) t.value = topic || '';
    if (m) m.value = '';
    const modal = document.getElementById('askTeacherModal');
    if (modal) modal.style.display = 'flex';
  }

  function closeAskTeacherModal() {
    const modal = document.getElementById('askTeacherModal');
    if (modal) modal.style.display = 'none';
  }

  async function submitAskTeacherQuestion() {
    const eff = App.getEffectiveUser();
    if (!eff) return;
    const topic = document.getElementById('askTeacherTopic')?.value.trim() || 'Genel Soru';
    const message = document.getElementById('askTeacherMessage')?.value.trim() || '';
    if (!message) return App.showToast('Lütfen sormak istediğiniz soruyu yazın.');

    const res = await App.apiCall({
      action: 'askTeacherQuestion',
      ogrenci_kullanici_adi: eff.kullanici_adi,
      ogrenci_ad_soyad: eff.ad_soyad,
      konu: topic,
      soru_metni: message,
      ilgili_id: activeAskRefId
    });
    if (!res.ok) return App.showToast(res.error || 'Soru gönderilemedi.');
    closeAskTeacherModal();
    App.showToast('Sorunuz eğitmenin bildirim çanına iletildi.');
  }

  return {
    renderAll, onLogout, markActive,
    startAssignedTest, showSavedPracticeReport,
    openErrors, setErrFilter, errPick, errReveal, errMark, errReset, toggleCardRead,
    openVocab, flipVocabCard, gradeVocab, setVocabMode, toggleVocabShuffle, restartVocab, speakTerm,
    hwTyped, hwToggleRecord, hwAttachAudio, hwRetry, hwAttachFile, hwRemoveFile, submitAssignment,
    openAskTeacherModal, closeAskTeacherModal, submitAskTeacherQuestion
  };
})();
