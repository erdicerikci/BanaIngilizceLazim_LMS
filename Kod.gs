/* ==========================================================================
   Bana İngilizce Lazım LMS — Google Apps Script Arka Ucu (Kod.gs) — v5.5
   --------------------------------------------------------------------------
   v5.5: Öğretmen materyali (PDF/görsel) yükleme: uploadFile + materyal:true → '_materyal' klasörü;
         tüm giriş yapmış öğrenciler bu klasördeki dosyaları açabilir. Ödev bildirimi son tarihi yazar.
   v5.3: clearNotifications — kişinin kendi bildirimlerini siler (birikmesin);
         eski tek seferlik cleanOptionLetters aracı kaldırıldı (otomatik temizlik sürüyor).
   v5.2: Sınav zaman penceresi (bildirimde aralık, geç teslim işareti).
   v5.1: Şık harfi temizliği — cleanOptionLetters (önizleme + uygula);
         soru ekleme/toplu aktarma/güncellemede "A) " gibi önekler otomatik silinir.
   v5: GÜVENLİK — girişte imzalı oturum jetonu; yönetici işlemleri jeton ister;
       öğrenci yalnızca kendi verisine erişir; 5 yanlış denemede 10 dk kilit;
       changePassword; ilk girişte zorunlu şifre değişimi (admin123 dahil).
       Ses/dosya yükleme Drive'a (uploadFile / getUploadedFile), Sheets'te yalnızca kimlik.
   v3.1: updateQuestionsMedia (sorulara toplu medya ekleme/değiştirme).
   v3: Öğrenci profili için saveTeacherComments (soru bazlı + genel öğretmen yorumu).
   v2 değişiklikleri:
   - Grup/sınıfa atanan ödev, sınav ve notlar için bildirimler artık öğrenciye ulaşır.
   - Grup/tümü ödevlerinde her öğrenci kendi teslim satırını alır (cevaplar ezilmez).
   - "Bireysel" gruptaki öğrenciler artık birbirinin notlarını görmez.
   - setupSheets her istekte değil, yalnızca şema sürümü değişince çalışır.
   - Okuma işlemleri kilit beklemez; kilit zaman aşımı JSON hata olarak döner.
   - updateUser yalnızca izinli alanları değiştirir (rol yükseltme kapatıldı).
   - Drive ses akışı yalnızca ses dosyalarını ve 15 MB altını okur.
   - Gemini API anahtarı Script Properties içinde saklanır (Sheets'te değil).
   - Grup/tümü bildirimleri öğrenci başına ayrı satır olur (okundu durumu bağımsız).
   - Tüm bildirimleri okundu yapma: toplu yazma + doğru satır eşleşmesi.
   - Tarih hücreleri okunurken "yyyy-MM-dd HH:mm" metnine çevrilir.
   ========================================================================== */

const SCHEMA_VERSION = '4';
const SESSION_HOURS = 12;
const MAX_FAILED_LOGIN = 5;
const LOCK_MINUTES = 10;
const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const UPLOAD_ROOT_NAME = 'BIL_LMS_Yuklemeler';
const MAX_CELL_CHARS = 49000;
// Bir soruda birden fazla medya bu ayraçla saklanır (ön yüzle aynı olmalı)
const MEDIA_SEP = '\n<<<MEDYA>>>\n';
const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
const CELL_LIMIT_MSG = 'Kayıt boyutu Google Sheets hücre sınırını (50.000 karakter) aşıyor. Ses kaydı süresini kısaltın veya dosya bağlantısı kullanın.';

const SHEETS_SCHEMA = {
  Users: ['id', 'ad_soyad', 'kullanici_adi', 'sifre_hash', 'rol', 'hedef_sinav', 'grup_sinif', 'durum', 'kayit_tarihi', 'sifre_degistir', 'yanlis_giris', 'kilit_bitis_ms', 'son_giris'],
  InviteCodes: ['kod_id', 'kod', 'ad_soyad', 'uretilen_kullanici_adi', 'hedef_sinav', 'grup_sinif', 'durum', 'olusturma_tarihi'],
  Questions: ['soru_id', 'sinav_turu', 'beceri', 'soru_tipi', 'seviye_konu', 'kazanim', 'ust_metin_veya_ses', 'soru_kok', 'secenekler_json', 'dogru_cevap_json', 'aciklama', 'olusturma_tarihi'],
  Assignments: ['odev_id', 'baslik', 'sinav_turu', 'modul', 'hedef_kullanici_veya_grup', 'soru_veya_icerik_json', 'ogrenci_cevabi_json', 'ai_taslak_geri_bildirim', 'ogretmen_geri_bildirim', 'puan', 'durum', 'onay_durumu', 'guncelleme_tarihi', 'kaynak_odev_id', 'ogretmen_soru_notlari_json', 'ogretmen_soru_puanlari_json'],
  Notes: ['not_id', 'ogrenci_kullanici_adi', 'grup_sinif', 'konu_basligi', 'not_icerigi', 'ek_kelimeler_json', 'paylasim_durumu', 'ders_tarihi'],
  PlacementSets: ['set_id', 'baslik', 'sinav_turu', 'aciklama', 'soru_idler_json', 'sure_dakika'],
  Notifications: ['bildirim_id', 'hedef_rol', 'hedef_kullanici_adi', 'tip', 'baslik', 'mesaj', 'ilgili_id', 'okundu_mu', 'tarih'],
  Settings: ['anahtar', 'deger']
};

// Öğrencinin/yöneticinin güncelleyebileceği kullanıcı alanları (rol, id, şifre vb. kapalı)
const USER_EDITABLE_FIELDS = ['ad_soyad', 'hedef_sinav', 'grup_sinif', 'durum'];

// Settings sayfasına yazılabilen anahtarlar (gemini_api_key ayrıca Script Properties'e gider)
const SETTING_KEYS = ['github_repo_base_url', 'questions_json_url', 'materials_json_url'];

// Kilit gerektirmeyen (yalnızca okuyan veya kendi kilidini yöneten) işlemler
const NO_LOCK_ACTIONS = new Set([
  'getInviteCodes', 'getUsers', 'getQuestions', 'getAssignments',
  'getNotes', 'getPlacementSets', 'getNotifications', 'getPublicSettings',
  'getDriveAudioStream', 'getUploadedFile', 'generateAiDraft'
]);

// Oturum gerektirmeyen işlemler
const PUBLIC_ACTIONS = new Set(['login', 'registerWithCode', 'getPublicSettings']);
// Yalnızca yönetici jetonuyla çalışan işlemler
const ADMIN_ACTIONS = new Set([
  'generateInviteCode', 'getInviteCodes', 'deleteInviteCode', 'getUsers', 'updateUser',
  'deleteUser', 'resetStudentPassword', 'addQuestion', 'bulkAddQuestions', 'updateQuestion',
  'deleteQuestion', 'updateQuestionsMedia', 'createAssignment', 'deleteAssignment',
  'reviewAssignment', 'saveTeacherComments', 'generateAiDraft', 'addNote',
  'replyToStudentQuestion', 'updateSettings', 'testDriveUpload'
]);

const ACTIONS = {
  login: handleLogin,
  changePassword: handleChangePassword,
  uploadFile: handleUploadFile,
  getUploadedFile: handleGetUploadedFile,
  registerWithCode: handleRegisterWithCode,
  generateInviteCode: handleGenerateInviteCode,
  getInviteCodes: handleGetInviteCodes,
  deleteInviteCode: handleDeleteInviteCode,
  getUsers: handleGetUsers,
  updateUser: handleUpdateUser,
  deleteUser: handleDeleteUser,
  resetStudentPassword: handleResetStudentPassword,
  getQuestions: handleGetQuestions,
  addQuestion: handleAddQuestion,
  bulkAddQuestions: handleBulkAddQuestions,
  updateQuestion: handleUpdateQuestion,
  deleteQuestion: handleDeleteQuestion,
  updateQuestionsMedia: handleUpdateQuestionsMedia,
  getAssignments: handleGetAssignments,
  createAssignment: handleCreateAssignment,
  deleteAssignment: handleDeleteAssignment,
  submitAssignment: handleSubmitAssignment,
  reviewAssignment: handleReviewAssignment,
  saveTeacherComments: handleSaveTeacherComments,
  generateAiDraft: handleGenerateAiDraft,
  getNotes: handleGetNotes,
  addNote: handleAddNote,
  getPlacementSets: handleGetPlacementSets,
  getNotifications: handleGetNotifications,
  markNotificationRead: handleMarkNotificationRead,
  markAllNotificationsRead: handleMarkAllNotificationsRead,
  clearNotifications: handleClearNotifications,
  askTeacherQuestion: handleAskTeacherQuestion,
  replyToStudentQuestion: handleReplyToStudentQuestion,
  getPublicSettings: handleGetPublicSettings,
  updateSettings: handleUpdateSettings,
  testDriveUpload: handleTestDriveUpload,
  getDriveAudioStream: handleGetDriveAudioStream
};

// ==================== KURULUM ====================
function getSpreadsheet() {
  const props = PropertiesService.getScriptProperties();
  const sheetId = props.getProperty('SPREADSHEET_ID');
  if (sheetId) {
    return SpreadsheetApp.openById(sheetId);
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty('SPREADSHEET_ID', active.getId());
    return active;
  }
  const created = SpreadsheetApp.create('Bana Ingilizce Lazim LMS DB');
  props.setProperty('SPREADSHEET_ID', created.getId());
  return created;
}

/**
 * Tabloları oluşturur, eksik sütun başlıklarını ekler, admin hesabını ve
 * varsayılan ayarları hazırlar. Elle (editörden) çalıştırılabilir.
 */
function setupSheets() {
  const ss = getSpreadsheet();
  Object.keys(SHEETS_SCHEMA).forEach(name => {
    const schema = SHEETS_SCHEMA[name];
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);

    if (sh.getLastRow() === 0 || sh.getLastColumn() === 0) {
      sh.getRange(1, 1, 1, schema.length).setValues([schema]);
    } else {
      // Eski sürümden gelen tablolara eksik sütunları sona ekle
      const existing = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(h => String(h).trim());
      const missing = schema.filter(h => existing.indexOf(h) === -1);
      if (missing.length) {
        sh.getRange(1, existing.length + 1, 1, missing.length).setValues([missing]);
      }
    }
  });

  const usersSh = ss.getSheetByName('Users');
  const usersData = readTable(usersSh);
  const hasAdmin = usersData.some(u => String(u.kullanici_adi).toLowerCase() === 'admin');
  if (!hasAdmin) {
    const initialPass = PropertiesService.getScriptProperties().getProperty('ADMIN_INITIAL_PASSWORD') || 'admin123';
    appendRowBySchema(usersSh, {
      id: uid('USR'),
      ad_soyad: 'Eğitmen Yönetici',
      kullanici_adi: 'admin',
      sifre_hash: sha256Hex(initialPass),
      rol: 'admin',
      hedef_sinav: 'Genel İngilizce (A1-C1)',
      grup_sinif: 'Yönetim',
      durum: 'aktif',
      kayit_tarihi: nowIso()
    });
  }

  const setSh = ss.getSheetByName('Settings');
  const existingSet = new Set(readTable(setSh).map(r => r.anahtar));
  SETTING_KEYS.forEach(k => {
    if (!existingSet.has(k)) setSh.appendRow([k, '']);
  });

  return 'Kurulum tamamlandı.';
}

/** Editörden çalıştırın: yönetici şifresini değiştirir. Örn: setAdminPassword('YeniGucluSifre1') */
function setAdminPassword(newPassword) {
  if (!newPassword || String(newPassword).length < 8) {
    throw new Error('Şifre en az 8 karakter olmalı.');
  }
  const ok = updateRowByField(getSheet('Users'), 'kullanici_adi', 'admin', {
    sifre_hash: sha256Hex(String(newPassword))
  });
  return ok ? 'Yönetici şifresi güncellendi.' : 'admin kullanıcısı bulunamadı.';
}

/** Editörden çalıştırın: Gemini anahtarını güvenli şekilde kaydeder. */
function setGeminiApiKey(key) {
  PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', String(key || '').trim());
  return 'Gemini anahtarı kaydedildi.';
}

function ensureSetup() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('SCHEMA_VERSION') === SCHEMA_VERSION) return;
  withLock(() => {
    if (props.getProperty('SCHEMA_VERSION') === SCHEMA_VERSION) return;
    setupSheets();
    props.setProperty('SCHEMA_VERSION', SCHEMA_VERSION);
  });
}

function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

// ==================== GİRİŞ NOKTALARI ====================
function doGet() {
  // Güvenlik: GET üzerinden dosya/ses verilmez; yalnızca durum bilgisi
  return jsonOut({ ok: true, status: 'Bana Ingilizce Lazim LMS API aktif' });
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '');

    const handler = ACTIONS[action];
    if (!handler) {
      return jsonOut({ ok: false, error: 'Bilinmeyen işlem: ' + action });
    }

    // ---- Yetkilendirme ----
    if (!PUBLIC_ACTIONS.has(action)) {
      const sess = verifyToken(body.token);
      if (!sess) {
        return jsonOut({ ok: false, error: 'Oturumunuz sona erdi, lütfen yeniden giriş yapın.', oturum_gecersiz: true });
      }
      if (ADMIN_ACTIONS.has(action) && sess.r !== 'admin') {
        return jsonOut({ ok: false, error: 'Bu işlem için yönetici yetkisi gerekir.', yetki_yok: true });
      }
      body._sess = sess;
      if (sess.r !== 'admin') applyStudentScope(action, body, sess);
    }

    ensureSetup();
    const result = NO_LOCK_ACTIONS.has(action)
      ? handler(body)
      : withLock(() => handler(body));
    return jsonOut(result);
  } catch (err) {
    const msg = String(err && err.message || err);
    if (/lock/i.test(msg)) {
      return jsonOut({ ok: false, error: 'Sistem şu anda meşgul, lütfen birkaç saniye sonra tekrar deneyin.' });
    }
    return jsonOut({ ok: false, error: 'Sunucu hatası: ' + msg });
  }
}

// ==================== OTURUM JETONU ====================
function getSessionSecret() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('SESSION_SECRET');
  if (!secret) {
    secret = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid();
    props.setProperty('SESSION_SECRET', secret);
  }
  return secret;
}

function hmacB64(text) {
  return Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(text, getSessionSecret())
  );
}

/** Jeton biçimi: base64url(kullanıcı|rol|bitiş_ms) . imza */
function signToken(username, role) {
  const exp = Date.now() + SESSION_HOURS * 3600 * 1000;
  const payload = Utilities.base64EncodeWebSafe([username, role, exp].join('|'));
  return payload + '.' + hmacB64(payload);
}

function verifyToken(token) {
  const t = String(token || '');
  const dot = t.indexOf('.');
  if (dot < 1) return null;
  const payload = t.slice(0, dot);
  const sig = t.slice(dot + 1);
  const expected = hmacB64(payload);
  if (sig.length !== expected.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  if (diff !== 0) return null;

  let decoded;
  try {
    decoded = Utilities.newBlob(Utilities.base64DecodeWebSafe(payload)).getDataAsString();
  } catch (err) {
    return null;
  }
  const parts = decoded.split('|');
  if (parts.length !== 3) return null;
  const exp = Number(parts[2]);
  if (!exp || exp < Date.now()) return null;
  return { u: parts[0], r: parts[1], exp: exp };
}

/** Öğrenci jetonu: istekteki kimlikleri oturum sahibine sabitler. */
function applyStudentScope(action, body, sess) {
  const me = sess.u;
  if (['getAssignments', 'getNotes', 'getNotifications', 'markAllNotificationsRead', 'clearNotifications'].indexOf(action) !== -1) {
    body.kullanici_adi = me;
    if (action === 'getNotifications' || action === 'markAllNotificationsRead' || action === 'clearNotifications') body.rol = 'ogrenci';
  }
  if (action === 'submitAssignment' || action === 'askTeacherQuestion' || action === 'uploadFile') {
    body.ogrenci_kullanici_adi = me;
  }
}

// ==================== DRIVE SES AKIŞI ====================
function getDriveAudioPayload(fileId) {
  try {
    const file = DriveApp.getFileById(fileId);
    if (file.getSize() > MAX_AUDIO_BYTES) {
      return { ok: false, error: 'Ses dosyası 15 MB sınırını aşıyor.' };
    }
    const blob = file.getBlob();
    const name = String(file.getName() || '').toLowerCase();
    let mime = String(blob.getContentType() || '');

    // Drive bazen MP3'leri "application/octet-stream" diye etiketler; uzantıya da bakılır.
    const extMatch = name.match(/\.(mp3|m4a|wav|ogg|oga|opus|aac|flac|webm|mp4)$/);
    const isAudioMime = /^(audio\/|application\/ogg|video\/(mp4|webm))/i.test(mime);
    if (!isAudioMime && !extMatch) {
      // Yalnızca ses dosyaları: script sahibinin Drive'ındaki başka dosyalar sızdırılamasın
      return { ok: false, error: 'Bu dosya bir ses dosyası değil.' };
    }

    // <audio> öğesi için tutarlı bir ses MIME türü ver
    const extMime = {
      mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', wav: 'audio/wav',
      ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', aac: 'audio/aac',
      flac: 'audio/flac', webm: 'audio/webm'
    };
    if (!/^audio\//i.test(mime)) {
      mime = (extMatch && extMime[extMatch[1]]) || 'audio/mpeg';
    }

    return {
      ok: true,
      mimeType: mime,
      base64: Utilities.base64Encode(blob.getBytes())
    };
  } catch (err) {
    return { ok: false, error: 'Drive ses dosyası okunamadı: ' + err.message };
  }
}

function handleGetDriveAudioStream(body) {
  const fileId = String(body.file_id || '').trim();
  if (!fileId) return { ok: false, error: 'Drive dosya kimliği eksik.' };
  return getDriveAudioPayload(fileId);
}

// ==================== DOSYA YÜKLEME (Drive) ====================
const UPLOAD_MIME_OK = /^(audio\/[a-z0-9.+-]+|image\/(png|jpe?g|webp|gif|heic)|application\/pdf)$/i;
const UPLOAD_EXT = {
  'audio/webm': '.webm', 'audio/mp4': '.m4a', 'audio/mpeg': '.mp3', 'audio/wav': '.wav',
  'audio/ogg': '.ogg', 'audio/x-m4a': '.m4a', 'audio/aac': '.aac',
  'image/png': '.png', 'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/webp': '.webp',
  'image/gif': '.gif', 'image/heic': '.heic', 'application/pdf': '.pdf'
};

function getUploadRoot() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('UPLOAD_ROOT_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* yeniden oluştur */ }
  }
  const folder = DriveApp.createFolder(UPLOAD_ROOT_NAME);
  props.setProperty('UPLOAD_ROOT_ID', folder.getId());
  return folder;
}

function getStudentUploadFolder(root, username) {
  const it = root.getFoldersByName(username);
  return it.hasNext() ? it.next() : root.createFolder(username);
}

/** Öğrenci ses kaydı / fotoğraf / PDF yükler. Sheets'e yalnızca file_id yazılır. */
function handleUploadFile(body) {
  let username = lc(body.ogrenci_kullanici_adi || (body._sess && body._sess.u));
  // Öğretmen materyali: yalnızca yönetici, ortak '_materyal' klasörüne
  const isMaterial = body.materyal === true && body._sess && body._sess.r === 'admin';
  if (isMaterial) username = '_materyal';
  if (!username || !/^[a-z0-9_.-]+$/.test(username)) {
    return { ok: false, error: 'Geçersiz kullanıcı.' };
  }

  const base64 = String(body.base64 || '').replace(/^data:[^,]*,/, '');
  const mime = String(body.mime || '').split(';')[0].trim().toLowerCase();
  if (!base64) return { ok: false, error: 'Dosya içeriği boş.' };
  if (!UPLOAD_MIME_OK.test(mime)) {
    return { ok: false, error: 'Yalnızca ses, resim (PNG/JPG/WEBP) ve PDF yüklenebilir.' };
  }
  if (base64.length * 0.75 > MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'Dosya 12 MB sınırını aşıyor.' };
  }

  const label = String(body.etiket || (isMaterial ? 'materyal' : 'dosya')).replace(/[^A-Za-z0-9_-]+/g, '').slice(0, 30) || 'dosya';
  const stamp = Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyyyMMdd-HHmmss');
  const name = `${username}_${stamp}_${label}${UPLOAD_EXT[mime] || ''}`;

  const blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, name);
  const file = getStudentUploadFolder(getUploadRoot(), username).createFile(blob);

  return { ok: true, file_id: file.getId(), ad: name, mime: mime, boyut: blob.getBytes().length };
}

/** Yönetici tanılaması: Drive yetkisi ve yükleme klasörü çalışıyor mu? */
function handleTestDriveUpload() {
  try {
    const folder = getStudentUploadFolder(getUploadRoot(), '_test');
    const f = folder.createFile(Utilities.newBlob('test', 'text/plain', 'baglanti_testi.txt'));
    const id = f.getId();
    f.setTrashed(true);
    return { ok: true, mesaj: 'Drive yetkisi ve yükleme klasörü çalışıyor.', klasor: UPLOAD_ROOT_NAME, id: id };
  } catch (err) {
    return { ok: false, error: 'Drive erişimi başarısız: ' + err.message + ' — Apps Script düzenleyicisinde herhangi bir fonksiyonu (ör. setupSheets) bir kez çalıştırıp Drive iznini onaylayın, sonra yeni sürüm dağıtın.' };
  }
}

/** Yüklenen dosyayı base64 verir. Yalnızca yükleme klasörü içindeki dosyalar; öğrenci yalnızca kendininkini alır. */
function handleGetUploadedFile(body) {
  const fileId = String(body.file_id || '').trim();
  if (!fileId) return { ok: false, error: 'Dosya kimliği eksik.' };
  const sess = body._sess;
  try {
    const file = DriveApp.getFileById(fileId);
    const parents = file.getParents();
    if (!parents.hasNext()) return { ok: false, error: 'Dosya bulunamadı.' };
    const owner = parents.next();
    const rootId = PropertiesService.getScriptProperties().getProperty('UPLOAD_ROOT_ID');
    const up = owner.getParents();
    if (!rootId || !up.hasNext() || up.next().getId() !== rootId) {
      return { ok: false, error: 'Bu dosyaya erişim yok.' };
    }
    if (sess && sess.r !== 'admin' && lc(owner.getName()) !== lc(sess.u) && owner.getName() !== '_materyal') {
      return { ok: false, error: 'Bu dosyaya erişim yok.' };
    }
    if (file.getSize() > MAX_AUDIO_BYTES) return { ok: false, error: 'Dosya çok büyük.' };
    const blob = file.getBlob();
    return {
      ok: true,
      mimeType: String(blob.getContentType() || 'application/octet-stream'),
      base64: Utilities.base64Encode(blob.getBytes()),
      ad: file.getName()
    };
  } catch (err) {
    return { ok: false, error: 'Dosya okunamadı: ' + err.message };
  }
}

// ==================== KULLANICI & DAVET KODU ====================
function handleLogin(body) {
  const username = String(body.kullanici_adi || '').trim().toLowerCase();
  const passHash = String(body.sifre_hash || '').trim();
  const expectedRole = String(body.beklenen_rol || '').trim();

  if (!username || !passHash) {
    return { ok: false, error: 'Kullanıcı adı ve şifre gerekli.' };
  }

  const sh = getSheet('Users');
  const users = readTable(sh);
  const account = users.find(u => String(u.kullanici_adi || '').trim().toLowerCase() === username);

  if (!account) {
    return { ok: false, error: 'Kullanıcı adı veya şifre hatalı.' };
  }

  // Geçici kilit
  const lockUntil = Number(account.kilit_bitis_ms) || 0;
  if (lockUntil > Date.now()) {
    const mins = Math.max(1, Math.ceil((lockUntil - Date.now()) / 60000));
    return { ok: false, error: `Çok fazla hatalı deneme. Hesap ${mins} dakika boyunca kilitli.`, kilitli: true };
  }

  if (String(account.sifre_hash || '').trim() !== passHash) {
    const fails = (Number(account.yanlis_giris) || 0) + 1;
    const upd = { yanlis_giris: fails };
    let msg = 'Kullanıcı adı veya şifre hatalı.';
    if (fails >= MAX_FAILED_LOGIN) {
      upd.yanlis_giris = 0;
      upd.kilit_bitis_ms = Date.now() + LOCK_MINUTES * 60000;
      msg = `Çok fazla hatalı deneme. Hesap ${LOCK_MINUTES} dakika boyunca kilitlendi.`;
    } else {
      msg += ` (${MAX_FAILED_LOGIN - fails} deneme hakkınız kaldı)`;
    }
    updateRowByField(sh, 'id', account.id, upd);
    return { ok: false, error: msg };
  }

  if (expectedRole && account.rol !== expectedRole) {
    return { ok: false, error: 'Bu sekme seçtiğiniz hesap türüyle uyuşmuyor.' };
  }
  if (String(account.durum || 'aktif') !== 'aktif') {
    return { ok: false, error: 'Hesabınız aktif değil.' };
  }

  updateRowByField(sh, 'id', account.id, { yanlis_giris: 0, kilit_bitis_ms: '', son_giris: nowIso() });

  const mustChange = lc(account.sifre_degistir) === 'evet' ||
    String(account.sifre_hash || '').trim() === sha256Hex('admin123');

  return {
    ok: true,
    user: sanitizeUser(account),
    token: signToken(String(account.kullanici_adi).toLowerCase(), account.rol),
    sifre_degistirmeli: mustChange,
    oturum_saat: SESSION_HOURS
  };
}

function handleChangePassword(body) {
  const sess = body._sess;
  const oldHash = String(body.eski_sifre_hash || '').trim();
  const newHash = String(body.yeni_sifre_hash || '').trim();
  if (!oldHash || !newHash) return { ok: false, error: 'Eski ve yeni şifre gerekli.' };
  if (oldHash === newHash) return { ok: false, error: 'Yeni şifre eskisiyle aynı olamaz.' };
  if (newHash === sha256Hex('admin123')) return { ok: false, error: 'Bu şifre kullanılamaz.' };

  const sh = getSheet('Users');
  const me = readTable(sh).find(u => lc(u.kullanici_adi) === lc(sess.u));
  if (!me) return { ok: false, error: 'Hesap bulunamadı.' };
  if (String(me.sifre_hash || '').trim() !== oldHash) {
    return { ok: false, error: 'Mevcut şifre hatalı.' };
  }
  updateRowByField(sh, 'id', me.id, { sifre_hash: newHash, sifre_degistir: 'hayir' });
  return { ok: true };
}

function handleGenerateInviteCode(body) {
  const adSoyad = String(body.ad_soyad || '').trim();
  const hedefSinav = String(body.hedef_sinav || 'Genel İngilizce (A1-C1)').trim();
  const grupSinif = String(body.grup_sinif || 'Bireysel').trim();

  if (!adSoyad) {
    return { ok: false, error: 'Ad soyad zorunludur.' };
  }

  const usersSh = getSheet('Users');
  const codesSh = getSheet('InviteCodes');
  const existingUsers = readTable(usersSh);
  const existingCodes = readTable(codesSh);

  const takenUsernames = new Set([
    ...existingUsers.map(u => String(u.kullanici_adi || '').toLowerCase()),
    ...existingCodes.map(c => String(c.uretilen_kullanici_adi || '').toLowerCase())
  ]);

  const base = transliterateAscii(adSoyad) || 'ogrenci';
  let candidate = base;
  let counter = 2;
  while (takenUsernames.has(candidate)) {
    candidate = `${base}_${counter}`;
    counter++;
  }

  const takenCodeSet = new Set(existingCodes.map(c => String(c.kod)));
  let code = String(Math.floor(100000 + Math.random() * 900000));
  while (takenCodeSet.has(code)) {
    code = String(Math.floor(100000 + Math.random() * 900000));
  }

  const rowObj = {
    kod_id: uid('KOD'),
    kod: code,
    ad_soyad: adSoyad,
    uretilen_kullanici_adi: candidate,
    hedef_sinav: hedefSinav,
    grup_sinif: grupSinif,
    durum: 'bekliyor',
    olusturma_tarihi: nowIso()
  };

  appendRowBySchema(codesSh, rowObj);
  return { ok: true, data: rowObj };
}

function handleGetInviteCodes() {
  return { ok: true, data: readTable(getSheet('InviteCodes')) };
}

function handleDeleteInviteCode(body) {
  const kodId = String(body.kod_id || '').trim();
  const deleted = deleteRowByField(getSheet('InviteCodes'), 'kod_id', kodId);
  if (!deleted) return { ok: false, error: 'Kod bulunamadı.' };
  return { ok: true };
}

function handleRegisterWithCode(body) {
  const codeVal = String(body.kod || '').trim();
  const passHash = String(body.sifre_hash || '').trim();

  if (!codeVal || !passHash) {
    return { ok: false, error: 'Davet kodu ve şifre zorunludur.' };
  }

  const codesSh = getSheet('InviteCodes');
  const codeRows = readTable(codesSh);
  const matchIndex = codeRows.findIndex(c => String(c.kod).trim() === codeVal);
  if (matchIndex === -1) {
    return { ok: false, error: 'Geçersiz davet kodu.' };
  }

  const invite = codeRows[matchIndex];
  if (String(invite.durum) === 'kullanildi') {
    return { ok: false, error: 'Bu davet kodu daha önce kullanılmış.' };
  }

  const usersSh = getSheet('Users');
  const users = readTable(usersSh);
  const finalUsername = String(invite.uretilen_kullanici_adi || transliterateAscii(invite.ad_soyad) || 'ogrenci').toLowerCase();

  let userRec = users.find(u => String(u.kullanici_adi).toLowerCase() === finalUsername);
  if (!userRec) {
    userRec = {
      id: uid('USR'),
      ad_soyad: invite.ad_soyad,
      kullanici_adi: finalUsername,
      sifre_hash: passHash,
      rol: 'ogrenci',
      hedef_sinav: invite.hedef_sinav || 'Genel İngilizce (A1-C1)',
      grup_sinif: invite.grup_sinif || 'Bireysel',
      durum: 'aktif',
      kayit_tarihi: nowIso()
    };
    appendRowBySchema(usersSh, userRec);
  } else {
    if (String(userRec.rol).toLowerCase() === 'admin') {
      return { ok: false, error: 'Bu davet kodu kullanılamaz.' };
    }
    updateRowByField(usersSh, 'id', userRec.id, { sifre_hash: passHash, durum: 'aktif' });
    userRec.sifre_hash = passHash;
    userRec.durum = 'aktif';
  }

  updateRowByField(codesSh, 'kod_id', invite.kod_id, { durum: 'kullanildi' });

  addNotification({
    hedef_rol: 'admin',
    hedef_kullanici_adi: 'admin',
    tip: 'yeni_kayit',
    baslik: `Yeni Öğrenci Kaydı (${finalUsername})`,
    mesaj: `${invite.ad_soyad} davet kodu ile kaydını tamamladı.`,
    ilgili_id: userRec.id
  });

  return {
    ok: true,
    user: sanitizeUser(userRec),
    token: signToken(String(userRec.kullanici_adi).toLowerCase(), userRec.rol),
    oturum_saat: SESSION_HOURS
  };
}

function handleGetUsers() {
  const users = readTable(getSheet('Users')).map(sanitizeUser);
  return { ok: true, data: users };
}

function handleUpdateUser(body) {
  const id = String(body.id || '').trim();
  const raw = body.updates || {};
  if (!id) return { ok: false, error: 'Kullanıcı kimliği eksik.' };

  // Yalnızca izinli alanlar: rol, id, kullanici_adi ve sifre_hash bu yoldan değişemez
  const updates = {};
  USER_EDITABLE_FIELDS.forEach(f => {
    if (raw[f] !== undefined) updates[f] = String(raw[f]);
  });
  if (!Object.keys(updates).length) {
    return { ok: false, error: 'Güncellenecek geçerli bir alan yok.' };
  }

  const target = readTable(getSheet('Users')).find(u => String(u.id).trim() === id);
  if (!target) return { ok: false, error: 'Kullanıcı bulunamadı.' };
  if (String(target.rol).toLowerCase() === 'admin' && updates.durum && updates.durum !== 'aktif') {
    return { ok: false, error: 'Yönetici hesabı pasif yapılamaz.' };
  }

  updateRowByField(getSheet('Users'), 'id', id, updates);
  return { ok: true };
}

function handleDeleteUser(body) {
  const id = String(body.id || '').trim();
  if (!id) return { ok: false, error: 'Kullanıcı kimliği eksik.' };

  const usersSh = getSheet('Users');
  const users = readTable(usersSh);
  const target = users.find(u => String(u.id).trim() === id);
  if (!target) return { ok: false, error: 'Öğrenci bulunamadı.' };
  if (String(target.rol).toLowerCase() === 'admin') {
    return { ok: false, error: 'Yönetici hesabı silinemez.' };
  }

  const deleted = deleteRowByField(usersSh, 'id', id);
  if (!deleted) return { ok: false, error: 'Öğrenci silinemedi.' };

  const uname = String(target.kullanici_adi || '').trim().toLowerCase();
  if (uname) {
    deleteRowByField(getSheet('InviteCodes'), 'uretilen_kullanici_adi', uname);
  }

  return { ok: true };
}

function handleResetStudentPassword(body) {
  const id = String(body.id || '').trim();
  const newHash = String(body.yeni_sifre_hash || '').trim();
  if (!id || !newHash) return { ok: false, error: 'Eksik parametre.' };
  const ok = updateRowByField(getSheet('Users'), 'id', id, { sifre_hash: newHash, sifre_degistir: 'evet', yanlis_giris: 0, kilit_bitis_ms: '' });
  if (!ok) return { ok: false, error: 'Öğrenci bulunamadı.' };
  return { ok: true };
}

// ==================== SORU HAVUZU ====================
function handleGetQuestions() {
  return { ok: true, data: readTable(getSheet('Questions')) };
}

// ==================== ŞIK HARFİ TEMİZLİĞİ ====================
// Harfler veride tutulmaz, ekranda eklenir. "A) drink", "B. drinks" gibi önekler silinir.
const OPTION_PREFIX_RE = /^\s*\(?([A-Ea-e])\s*[).:]\s*/;

function parseJsonArray_(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const v = JSON.parse(String(raw || '[]'));
    return Array.isArray(v) ? v : null;
  } catch (e) {
    return null;
  }
}

/**
 * Yalnızca TÜM şıklar sırayla A, B, C... ile başlıyorsa önekleri siler
 * (yanlışlıkla "A. Smith" gibi metinleri bozmamak için).
 * Doğru cevaptaki önek de, temizlenmiş bir şıkla eşleşirse silinir.
 */
function stripOptionLetters_(optsRaw, ansRaw) {
  const opts = parseJsonArray_(optsRaw);
  const ans = parseJsonArray_(ansRaw);
  const res = { changed: false, opts: opts, ans: ans };
  if (!opts || opts.length < 2) return res;

  const allPrefixed = opts.every((o, i) => {
    const m = String(o).match(OPTION_PREFIX_RE);
    return m && m[1].toUpperCase() === String.fromCharCode(65 + i);
  });
  if (!allPrefixed) return res;

  const cleanOpts = opts.map(o => String(o).replace(OPTION_PREFIX_RE, '').trim());
  const lowerClean = cleanOpts.map(o => o.toLowerCase());
  const cleanAns = (ans || []).map(a => {
    const s = String(a).trim();
    const stripped = s.replace(OPTION_PREFIX_RE, '').trim();
    const idx = lowerClean.indexOf(stripped.toLowerCase());
    return idx !== -1 ? cleanOpts[idx] : s;
  });
  return { changed: true, opts: cleanOpts, ans: ans ? cleanAns : ans };
}

/** Kayıttaki şık/cevap alanlarını (JSON metni) harf öneklerinden arındırır. */
function cleanRecordOptions_(rec) {
  // Şık ile doğru cevap birlikte gelmezse dokunma: biri temizlenip diğeri kalırsa eşleşme bozulur
  if (rec.secenekler_json === undefined || rec.dogru_cevap_json === undefined) return rec;
  const r = stripOptionLetters_(rec.secenekler_json, rec.dogru_cevap_json);
  if (r.changed) {
    rec.secenekler_json = JSON.stringify(r.opts);
    if (r.ans && rec.dogru_cevap_json !== undefined) rec.dogru_cevap_json = JSON.stringify(r.ans);
  }
  return rec;
}

function buildQuestionRecord(q) {
  return cleanRecordOptions_({
    soru_id: q.soru_id || uid('SRU'),
    sinav_turu: String(q.sinav_turu || 'Genel İngilizce (A1-C1)').trim(),
    beceri: String(q.beceri || 'Grammar & Vocabulary').trim(),
    soru_tipi: String(q.soru_tipi || 'Çoktan Seçmeli (Tek Cevap)').trim(),
    seviye_konu: String(q.seviye_konu || q.seviye || 'B1').trim(),
    kazanim: String(q.kazanim || '').trim(),
    ust_metin_veya_ses: String(q.ust_metin_veya_ses || '').trim(),
    soru_kok: String(q.soru_kok || '').trim(),
    secenekler_json: typeof q.secenekler_json === 'string'
      ? q.secenekler_json
      : JSON.stringify(q.secenekler_json || q.secenekler || []),
    dogru_cevap_json: typeof q.dogru_cevap_json === 'string'
      ? q.dogru_cevap_json
      : JSON.stringify(q.dogru_cevap_json || q.dogru_cevap || []),
    aciklama: String(q.aciklama || '').trim(),
    olusturma_tarihi: q.olusturma_tarihi || nowIso()
  });
}

function handleAddQuestion(body) {
  const sh = getSheet('Questions');
  const rec = buildQuestionRecord(body.question || {});
  appendRowBySchema(sh, rec);
  return { ok: true, data: rec };
}

function handleBulkAddQuestions(body) {
  const list = Array.isArray(body.questions) ? body.questions : [];
  if (!list.length) return { ok: false, error: 'Soru listesi boş.' };
  const sh = getSheet('Questions');
  const records = list.map(buildQuestionRecord);
  records.forEach(rec => appendRowBySchema(sh, rec));
  return { ok: true, count: records.length };
}

function handleUpdateQuestion(body) {
  const soruId = String(body.soru_id || '').trim();
  const raw = body.updates || {};
  // soru_id ve olusturma_tarihi bu yoldan değişmez
  const allowed = SHEETS_SCHEMA.Questions.filter(f => f !== 'soru_id' && f !== 'olusturma_tarihi');
  const updates = {};
  allowed.forEach(f => { if (raw[f] !== undefined) updates[f] = raw[f]; });
  if (!Object.keys(updates).length) return { ok: false, error: 'Güncellenecek geçerli bir alan yok.' };
  cleanRecordOptions_(updates);
  const ok = updateRowByField(getSheet('Questions'), 'soru_id', soruId, updates);
  if (!ok) return { ok: false, error: 'Soru bulunamadı.' };
  return { ok: true };
}

/**
 * Seçili sorulara medya ekler veya mevcut medyanın yerine koyar. Tek istekle çalışır.
 * body: { soru_idler: [...], mod: 'ekle' | 'degistir', medya: '<[Tür] içerik> parçaları MEDIA_SEP ile' }
 */
function handleUpdateQuestionsMedia(body) {
  const ids = (Array.isArray(body.soru_idler) ? body.soru_idler : [])
    .map(x => String(x || '').trim()).filter(Boolean);
  const mode = body.mod === 'ekle' ? 'ekle' : 'degistir';
  const media = String(body.medya === undefined || body.medya === null ? '' : body.medya).trim();

  if (!ids.length) return { ok: false, error: 'Soru seçilmedi.' };
  if (mode === 'ekle' && !media) return { ok: false, error: 'Eklenecek medya boş.' };

  const sh = getSheet('Questions');
  const byId = {};
  readTable(sh).forEach(q => { byId[String(q.soru_id).trim()] = q; });

  const newParts = media ? media.split(MEDIA_SEP).map(x => x.trim()).filter(Boolean) : [];
  const plan = [];
  const missing = [];
  let tooBigId = '';

  ids.forEach(id => {
    const q = byId[id];
    if (!q) { missing.push(id); return; }
    let next;
    if (mode === 'ekle') {
      const cur = String(q.ust_metin_veya_ses || '').split(MEDIA_SEP).map(x => x.trim()).filter(Boolean);
      newParts.forEach(p => { if (cur.indexOf(p) === -1) cur.push(p); });   // aynı medya iki kez eklenmez
      next = cur.join(MEDIA_SEP);
    } else {
      next = newParts.join(MEDIA_SEP);
    }
    if (next.length > MAX_CELL_CHARS && !tooBigId) tooBigId = id;
    plan.push({ id, next });
  });

  // Hiçbir şey yazmadan önce doğrula: yarım güncelleme kalmasın
  if (tooBigId) {
    return { ok: false, error: `Soru ${tooBigId} için medya Google Sheets hücre sınırını (50.000 karakter) aşıyor.` };
  }
  if (!plan.length) return { ok: false, error: 'Seçilen sorular bulunamadı.' };

  plan.forEach(item => updateRowByField(sh, 'soru_id', item.id, { ust_metin_veya_ses: item.next }));
  return { ok: true, guncellenen: plan.length, bulunamayan: missing };
}

function handleDeleteQuestion(body) {
  const soruId = String(body.soru_id || '').trim();
  const ok = deleteRowByField(getSheet('Questions'), 'soru_id', soruId);
  if (!ok) return { ok: false, error: 'Soru bulunamadı.' };
  return { ok: true };
}

// ==================== ÖDEVLER, SINAVLAR & AI TASLAK ====================
function handleGetAssignments(body) {
  const all = readTable(getSheet('Assignments'));
  const username = lc(body.kullanici_adi);

  if (!username) {
    return { ok: true, data: all };
  }

  const group = resolveGroup(username, body.grup_sinif);

  // Bu öğrencinin teslim ettiği grup/tümü görevlerinin kaynak kimlikleri:
  // kaynak (şablon) satır gizlenir, öğrenci yalnızca kendi satırını görür.
  const copiedSources = new Set(
    all.filter(a => a.kaynak_odev_id && lc(a.hedef_kullanici_veya_grup) === username)
      .map(a => String(a.kaynak_odev_id))
  );

  const filtered = all.filter(a => {
    const target = lc(a.hedef_kullanici_veya_grup);
    if (!matchStudentTarget(target, username, group)) return false;
    if (target !== username && copiedSources.has(String(a.odev_id))) return false;
    return true;
  });

  return { ok: true, data: filtered };
}

function handleCreateAssignment(body) {
  const a = body.assignment || {};
  const baslik = String(a.baslik || '').trim();
  if (!baslik) return { ok: false, error: 'Görev başlığı zorunludur.' };

  const target = String(a.hedef_kullanici_veya_grup || 'tumu').trim();
  const rec = {
    odev_id: uid('ODV'),
    baslik: baslik,
    sinav_turu: String(a.sinav_turu || 'Genel İngilizce (A1-C1)').trim(),
    modul: String(a.modul || 'Writing').trim(),
    hedef_kullanici_veya_grup: target,
    soru_veya_icerik_json: typeof a.soru_veya_icerik_json === 'string'
      ? a.soru_veya_icerik_json
      : JSON.stringify(a.soru_veya_icerik_json || {}),
    ogrenci_cevabi_json: '',
    ai_taslak_geri_bildirim: '',
    ogretmen_geri_bildirim: '',
    puan: '',
    durum: 'bekliyor',
    onay_durumu: 'bekliyor',
    guncelleme_tarihi: nowIso(),
    kaynak_odev_id: '',
    ogretmen_soru_notlari_json: '',
    ogretmen_soru_puanlari_json: ''
  };

  appendRowBySchema(getSheet('Assignments'), rec);

  // Zaman penceresi varsa bildirimde göster
  let winText = '';
  try {
    const m = JSON.parse(rec.soru_veya_icerik_json || '{}');
    const f = ms => Utilities.formatDate(new Date(Number(ms)), 'Europe/Istanbul', 'dd.MM.yyyy HH:mm');
    if (m.son_tarih_ms) winText += ` Son teslim: ${f(m.son_tarih_ms)}.`;
    if (m.acilis_ms || m.kapanis_ms) {
      winText += ` Sınav aralığı: ${m.acilis_ms ? f(m.acilis_ms) : 'şimdi'} – ${m.kapanis_ms ? f(m.kapanis_ms) : 'süresiz'}.`;
    }
  } catch (e) { /* düz metin içerik */ }

  addNotification({
    hedef_rol: 'ogrenci',
    hedef_kullanici_adi: target,
    tip: 'yeni_odev',
    baslik: `Yeni Görev: ${baslik}`,
    mesaj: `${rec.modul} modülünde yeni bir görev/sınav atandı.${winText}`,
    ilgili_id: rec.odev_id
  });

  return { ok: true, data: rec };
}

function handleDeleteAssignment(body) {
  const odevId = String(body.odev_id || '').trim();
  const sh = getSheet('Assignments');
  const ok = deleteRowByField(sh, 'odev_id', odevId);
  if (!ok) return { ok: false, error: 'Görev bulunamadı.' };

  // Şablon silinirse ondan türeyen öğrenci teslim satırları da silinir
  let guard = 0;
  while (guard++ < 500 && deleteRowByField(sh, 'kaynak_odev_id', odevId)) { /* tekrar */ }

  return { ok: true };
}

function handleSubmitAssignment(body) {
  const odevId = String(body.odev_id || '').trim();
  const studentUsername = String(body.ogrenci_kullanici_adi || '').trim();
  const uname = studentUsername.toLowerCase();
  const ansJson = typeof body.ogrenci_cevabi_json === 'string'
    ? body.ogrenci_cevabi_json
    : JSON.stringify(body.ogrenci_cevabi_json || {});

  if (!odevId || !studentUsername) {
    return { ok: false, error: 'Ödev ve öğrenci bilgisi zorunludur.' };
  }
  if (ansJson.length > MAX_CELL_CHARS) {
    return { ok: false, error: CELL_LIMIT_MSG };
  }

  const sh = getSheet('Assignments');
  const rows = readTable(sh);
  const src = rows.find(r => String(r.odev_id).trim() === odevId);
  if (!src) return { ok: false, error: 'Ödev kaydı bulunamadı.' };

  const target = lc(src.hedef_kullanici_veya_grup);
  let targetId = odevId;

  if (target !== uname) {
    // Grup veya "tümü" görevi: erişim kontrolü, ardından öğrenciye özel satır
    const group = resolveGroup(uname, '');
    if (!matchStudentTarget(target, uname, group)) {
      return { ok: false, error: 'Bu görev size atanmamış.' };
    }

    const existing = rows.find(r =>
      String(r.kaynak_odev_id).trim() === odevId && lc(r.hedef_kullanici_veya_grup) === uname
    );

    if (existing) {
      targetId = existing.odev_id;
    } else {
      const copy = {
        odev_id: uid('ODV'),
        baslik: src.baslik,
        sinav_turu: src.sinav_turu,
        modul: src.modul,
        hedef_kullanici_veya_grup: studentUsername,
        soru_veya_icerik_json: src.soru_veya_icerik_json,
        ogrenci_cevabi_json: '',
        ai_taslak_geri_bildirim: '',
        ogretmen_geri_bildirim: '',
        puan: '',
        durum: 'bekliyor',
        onay_durumu: 'bekliyor',
        guncelleme_tarihi: nowIso(),
        kaynak_odev_id: odevId,
        ogretmen_soru_notlari_json: '',
        ogretmen_soru_puanlari_json: ''
      };
      appendRowBySchema(sh, copy);
      targetId = copy.odev_id;
    }
  }

  // Sınav (soru listeli) bir kez teslim edilir; öğrenci tekrar gönderemez
  const tgtRow = rows.find(r => String(r.odev_id).trim() === String(targetId));
  const sess = body._sess;
  if (tgtRow && lc(tgtRow.durum) === 'tamamlandi' && sess && sess.r !== 'admin') {
    let tmeta = {};
    try { tmeta = JSON.parse(src.soru_veya_icerik_json || '{}'); } catch (e) { tmeta = {}; }
    if (Array.isArray(tmeta.question_ids) && tmeta.question_ids.length) {
      return { ok: false, error: 'Bu sınav zaten teslim edilmiş.' };
    }
  }

  // Sunucu teslim zamanı (öğrencinin saatinden bağımsız) rapora eklenir
  let finalJson = ansJson;
  try {
    const parsedAns = JSON.parse(ansJson);
    if (parsedAns && typeof parsedAns === 'object' && !Array.isArray(parsedAns)) {
      parsedAns.server_received_at = new Date().toISOString();
      // Zaman penceresi: kapanış + sınav süresi + 15 dk tolerans sonrası gelen teslim işaretlenir
      try {
        const wm = JSON.parse(src.soru_veya_icerik_json || '{}');
        const closeMs = Number(wm.kapanis_ms) || 0;
        const durMs = (Number(wm.duration_min) || 30) * 60000;
        if (closeMs && Date.now() > closeMs + durMs + 15 * 60000) parsedAns.gec_teslim = true;
      } catch (e) { /* yok say */ }
      finalJson = JSON.stringify(parsedAns);
    }
  } catch (e) { /* düz metin ise olduğu gibi bırak */ }
  if (finalJson.length > MAX_CELL_CHARS) finalJson = ansJson;

  const updates = {
    ogrenci_cevabi_json: finalJson,
    durum: 'tamamlandi',
    onay_durumu: 'inceleme_bekliyor',
    guncelleme_tarihi: nowIso()
  };
  if (body.puan !== undefined && body.puan !== '') {
    updates.puan = String(body.puan);
  }

  const ok = updateRowByField(sh, 'odev_id', targetId, updates);
  if (!ok) return { ok: false, error: 'Ödev kaydı bulunamadı.' };

  addNotification({
    hedef_rol: 'admin',
    hedef_kullanici_adi: 'admin',
    tip: 'teslim',
    baslik: `Yeni Teslim (${studentUsername})`,
    mesaj: `${studentUsername} adlı öğrenci görev/sınav teslimi yaptı.`,
    ilgili_id: targetId
  });

  return { ok: true, odev_id: targetId };
}

function handleReviewAssignment(body) {
  const odevId = String(body.odev_id || '').trim();
  const feedback = String(body.ogretmen_geri_bildirim || '').trim();
  const score = String(body.puan || '').trim();

  const sh = getSheet('Assignments');
  const row = readTable(sh).find(r => String(r.odev_id).trim() === odevId);
  if (!row) return { ok: false, error: 'Ödev bulunamadı.' };

  // Bildirim, ödevin gerçek hedefine (öğrenci / grup / tümü) gider
  const notifyTarget = String(row.hedef_kullanici_veya_grup || body.ogretmen_kullanici_adi || 'tumu').trim();

  updateRowByField(sh, 'odev_id', odevId, {
    ogretmen_geri_bildirim: feedback,
    puan: score,
    onay_durumu: 'onaylandi',
    durum: 'tamamlandi',
    guncelleme_tarihi: nowIso()
  });

  addNotification({
    hedef_rol: 'ogrenci',
    hedef_kullanici_adi: notifyTarget,
    tip: 'geri_bildirim',
    baslik: 'Öğretmen Geri Bildirimi',
    mesaj: score ? `Geri bildiriminiz onaylandı. Puan: ${score}` : 'Geri bildiriminiz öğretmen tarafından onaylandı.',
    ilgili_id: odevId
  });

  return { ok: true };
}

function handleSaveTeacherComments(body) {
  const odevId = String(body.odev_id || '').trim();
  if (!odevId) return { ok: false, error: 'Ödev kimliği eksik.' };

  const sh = getSheet('Assignments');
  const row = readTable(sh).find(r => String(r.odev_id).trim() === odevId);
  if (!row) return { ok: false, error: 'Ödev bulunamadı.' };

  // Soru bazlı notlar: { soru_id: 'metin' } — boş olanlar atılır
  const rawNotes = body.soru_notlari && typeof body.soru_notlari === 'object' ? body.soru_notlari : {};
  const notes = {};
  Object.keys(rawNotes).forEach(k => {
    const v = String(rawNotes[k] === undefined || rawNotes[k] === null ? '' : rawNotes[k]).trim();
    if (k && v) notes[String(k)] = v.slice(0, 1500);
  });
  const notesJson = JSON.stringify(notes);
  const general = String(body.genel_yorum === undefined || body.genel_yorum === null ? '' : body.genel_yorum).trim();

  // Not: guncelleme_tarihi değiştirilmez; yorum eklemek teslim sırasını bozmasın.
  const updates = {
    ogretmen_soru_notlari_json: notesJson,
    ogretmen_geri_bildirim: general
  };
  // Soru bazlı puan (Writing / Speaking için öğretmen puanı): { soru_id: '7.5' }
  if (body.soru_puanlari && typeof body.soru_puanlari === 'object') {
    const scores = {};
    Object.keys(body.soru_puanlari).forEach(k => {
      const v = String(body.soru_puanlari[k] === undefined || body.soru_puanlari[k] === null ? '' : body.soru_puanlari[k]).trim().replace(',', '.');
      if (k && /^\d{1,3}(\.\d{1,2})?$/.test(v)) scores[String(k)] = v;
    });
    updates.ogretmen_soru_puanlari_json = JSON.stringify(scores);
  }
  const share = body.paylas === true;
  if (share) updates.onay_durumu = 'onaylandi';

  updateRowByField(sh, 'odev_id', odevId, updates);

  if (share && (general || Object.keys(notes).length)) {
    addNotification({
      hedef_rol: 'ogrenci',
      hedef_kullanici_adi: String(row.hedef_kullanici_veya_grup || 'tumu').trim(),
      tip: 'geri_bildirim',
      baslik: 'Öğretmen Yorumu',
      mesaj: `${row.baslik || 'Testiniz'} için öğretmeniniz yorum ekledi.`,
      ilgili_id: odevId
    });
  }

  return { ok: true, soru_notu_sayisi: Object.keys(notes).length, paylasildi: share };
}

function handleGenerateAiDraft(body) {
  const odevId = String(body.odev_id || '').trim();
  const examType = String(body.sinav_turu || 'Genel İngilizce').trim();
  const promptText = String(body.gorev || '').trim();
  const studentText = String(body.ogrenci_metni || '').trim();
  const apiKey = getSettingValue('gemini_api_key');

  let draftText = '';

  if (apiKey) {
    try {
      const prompt = [
        `Sen deneyimli bir İngilizce öğretmenisin. ${examType} standartlarına göre kısa ve yapıcı bir öğretmen değerlendirme taslağı hazırla (Türkçe açıklama + İngilizce örnek düzeltme).`,
        `Görev: ${promptText}`,
        `Öğrenci Yanıtı: ${studentText}`
      ].join('\n');

      const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
      const resp = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        headers: { 'x-goog-api-key': apiKey },
        payload: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        muteHttpExceptions: true
      });
      if (resp.getResponseCode() === 200) {
        const json = JSON.parse(resp.getContentText() || '{}');
        draftText = (json.candidates && json.candidates[0] && json.candidates[0].content &&
          json.candidates[0].content.parts && json.candidates[0].content.parts[0] &&
          json.candidates[0].content.parts[0].text) || '';
      } else {
        Logger.log('Gemini hata ' + resp.getResponseCode() + ': ' + resp.getContentText().slice(0, 300));
      }
    } catch (e) {
      Logger.log('Gemini istisna: ' + e.message);
      draftText = '';
    }
  }

  if (!draftText) {
    draftText = [
      `[${examType} AI Değerlendirme Taslağı]`,
      `- Görev Uyumu: Yanıt görev yönergesiyle ilişkilendirilmiş.`,
      `- Güçlü Yön: Ana fikir anlaşılır biçimde aktarılmış.`,
      `- Gelişim Alanı: Bağlaç çeşitliliği ve dilbilgisi doğruluğu gözden geçirilebilir.`
    ].join('\n');
  }

  // Yavaş dış çağrı kilit dışında yapıldı; yalnızca yazma kilitli
  const saved = withLock(() => updateRowByField(getSheet('Assignments'), 'odev_id', odevId, {
    ai_taslak_geri_bildirim: draftText,
    guncelleme_tarihi: nowIso()
  }));
  if (!saved) return { ok: false, error: 'Ödev kaydı bulunamadı.' };

  return { ok: true, draft: draftText };
}

// ==================== DERS NOTLARI & KELİME KARTLARI ====================
function handleGetNotes(body) {
  const all = readTable(getSheet('Notes'));
  const username = lc(body.kullanici_adi);

  if (!username) return { ok: true, data: all };

  const group = resolveGroup(username, body.grup_sinif);

  const filtered = all.filter(n => {
    const targetStu = lc(n.ogrenci_kullanici_adi);
    const targetGrp = lc(n.grup_sinif);
    // Not belirli bir öğrenciye yazıldıysa yalnızca o öğrenci görür
    // ("Bireysel" grubundaki diğer öğrenciler dahil kimse göremez)
    if (targetStu) return targetStu === username;
    return targetGrp === 'tumu' || (isShareableGroup(group) && targetGrp === group);
  });

  return { ok: true, data: filtered };
}

function handleAddNote(body) {
  const n = body.note || {};
  const title = String(n.konu_basligi || '').trim();
  const content = String(n.not_icerigi || '').trim();
  if (!title || !content) return { ok: false, error: 'Konu başlığı ve not içeriği zorunludur.' };

  const targetStu = String(n.ogrenci_kullanici_adi || '').trim();
  const targetGrp = String(n.grup_sinif || 'Bireysel').trim();

  const rec = {
    not_id: uid('NOT'),
    ogrenci_kullanici_adi: targetStu,
    grup_sinif: targetGrp,
    konu_basligi: title,
    not_icerigi: content,
    ek_kelimeler_json: typeof n.ek_kelimeler_json === 'string'
      ? n.ek_kelimeler_json
      : JSON.stringify(n.ek_kelimeler_json || []),
    paylasim_durumu: String(n.paylasim_durumu || 'paylasildi'),
    ders_tarihi: nowIso()
  };

  appendRowBySchema(getSheet('Notes'), rec);

  addNotification({
    hedef_rol: 'ogrenci',
    hedef_kullanici_adi: targetStu || targetGrp || 'tumu',
    tip: 'ders_notu',
    baslik: `Yeni Ders Notu: ${title}`,
    mesaj: 'Yeni ders notu ve kelime kartları paylaşıldı.',
    ilgili_id: rec.not_id
  });

  return { ok: true, data: rec };
}

function handleGetPlacementSets() {
  return { ok: true, data: readTable(getSheet('PlacementSets')) };
}

// ==================== BİLDİRİMLER ====================
function addNotification(notif) {
  const sh = getSheet('Notifications');
  const role = String(notif.hedef_rol || 'ogrenci');
  const target = String(notif.hedef_kullanici_adi || 'tumu');

  const base = {
    hedef_rol: role,
    tip: String(notif.tip || 'genel'),
    baslik: String(notif.baslik || ''),
    mesaj: String(notif.mesaj || ''),
    ilgili_id: String(notif.ilgili_id || ''),
    okundu_mu: 'hayir',
    tarih: nowIso()
  };

  // "tumu" veya grup hedefli öğrenci bildirimlerini öğrenci başına ayrı satıra aç:
  // böylece bir öğrencinin "okundu" işareti diğerlerini etkilemez.
  let recipients = [target];
  if (role === 'ogrenci') {
    const t = target.trim().toLowerCase();
    const students = readTable(getSheet('Users')).filter(u => lc(u.rol) !== 'admin' && lc(u.durum || 'aktif') === 'aktif');
    const isUser = students.some(u => lc(u.kullanici_adi) === t);
    if (!isUser) {
      let list = [];
      if (t === 'tumu') list = students;
      else if (isShareableGroup(t)) list = students.filter(u => lc(u.grup_sinif) === t);
      if (list.length) recipients = list.map(u => String(u.kullanici_adi));
    }
  }

  recipients.forEach(r => {
    appendRowBySchema(sh, Object.assign({ bildirim_id: uid('BLD'), hedef_kullanici_adi: r }, base));
  });
}

function notificationMatches(n, role, username, group) {
  const nRole = lc(n.hedef_rol);
  const nTarget = lc(n.hedef_kullanici_adi);
  if (role === 'admin') return nRole === 'admin';
  return nRole === 'ogrenci' && matchStudentTarget(nTarget, username, group);
}

function handleGetNotifications(body) {
  const role = lc(body.rol || 'ogrenci');
  const username = lc(body.kullanici_adi);
  const group = role === 'admin' ? '' : resolveGroup(username, body.grup_sinif);
  const all = readTable(getSheet('Notifications'));

  return { ok: true, data: all.filter(n => notificationMatches(n, role, username, group)) };
}

function handleMarkNotificationRead(body) {
  const id = String(body.bildirim_id || '').trim();
  const sess = body._sess;
  if (sess && sess.r !== 'admin') {
    const n = readTable(getSheet('Notifications')).find(x => String(x.bildirim_id).trim() === id);
    if (!n) return { ok: true };
    if (lc(n.hedef_kullanici_adi) !== lc(sess.u) && !notificationMatches(n, 'ogrenci', lc(sess.u), resolveGroup(lc(sess.u), ''))) {
      return { ok: false, error: 'Bu bildirim size ait değil.' };
    }
  }
  updateRowByField(getSheet('Notifications'), 'bildirim_id', id, { okundu_mu: 'evet' });
  return { ok: true };
}

function handleMarkAllNotificationsRead(body) {
  const role = lc(body.rol || 'ogrenci');
  const username = lc(body.kullanici_adi);
  const group = role === 'admin' ? '' : resolveGroup(username, body.grup_sinif);

  const sh = getSheet('Notifications');
  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  if (lastRow < 2) return { ok: true };

  const headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
  const readIdx = headers.indexOf('okundu_mu');
  if (readIdx === -1) return { ok: true };

  const values = sh.getRange(2, 1, lastRow - 1, lastCol).getValues();
  let changed = false;

  const readCol = values.map(row => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = row[i]; });
    if (notificationMatches(obj, role, username, group) && lc(obj.okundu_mu) !== 'evet') {
      changed = true;
      return ['evet'];
    }
    return [row[readIdx]];
  });

  // Tek seferde yaz: satır sırası boş satırlardan etkilenmez
  if (changed) {
    sh.getRange(2, readIdx + 1, readCol.length, 1).setValues(readCol);
  }
  return { ok: true };
}

/**
 * Bildirimleri temizler (siler). Yönetici: tüm yönetici bildirimleri.
 * Öğrenci: yalnızca kendi adına açılmış satırlar; başkasının bildirimine dokunulmaz.
 * Satırlar tek seferde yeniden yazılır (satır satır silmekten çok daha hızlı).
 */
function handleClearNotifications(body) {
  const role = lc(body.rol || 'ogrenci');
  const username = lc(body.kullanici_adi);
  if (role !== 'admin' && !username) return { ok: false, error: 'Kullanıcı bulunamadı.' };

  const sh = getSheet('Notifications');
  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  if (lastRow < 2) return { ok: true, silinen: 0 };

  const headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
  const roleIdx = headers.indexOf('hedef_rol');
  const targetIdx = headers.indexOf('hedef_kullanici_adi');
  if (roleIdx === -1 || targetIdx === -1) return { ok: false, error: 'Bildirim sütunları bulunamadı.' };

  const values = sh.getRange(2, 1, lastRow - 1, lastCol).getValues();
  const keep = values.filter(row => {
    const nRole = lc(row[roleIdx]);
    if (role === 'admin') return nRole !== 'admin';
    return !(nRole === 'ogrenci' && lc(row[targetIdx]) === username);
  });
  const removed = values.length - keep.length;
  if (!removed) return { ok: true, silinen: 0 };

  sh.getRange(2, 1, values.length, lastCol).clearContent();
  if (keep.length) sh.getRange(2, 1, keep.length, lastCol).setValues(keep);
  const extra = lastRow - 1 - keep.length;
  if (extra > 0) {
    try { sh.deleteRows(keep.length + 2, extra); } catch (e) { /* boş satırlar kalabilir, sorun değil */ }
  }
  return { ok: true, silinen: removed };
}

function handleAskTeacherQuestion(body) {
  const studentUsername = String(body.ogrenci_kullanici_adi || '').trim();
  const studentName = String(body.ogrenci_ad_soyad || studentUsername).trim();
  const topic = String(body.konu || 'Genel Soru').trim();
  const questionText = String(body.soru_metni || '').trim();
  const refId = String(body.ilgili_id || '').trim();

  if (!studentUsername || !questionText) {
    return { ok: false, error: 'Öğrenci bilgisi ve soru metni zorunludur.' };
  }

  addNotification({
    hedef_rol: 'admin',
    hedef_kullanici_adi: 'admin',
    tip: 'hocaya_soru',
    baslik: `Öğrenci Sorusu (${studentUsername}) — ${topic}`,
    mesaj: `${studentName}: ${questionText}`,
    ilgili_id: refId
  });

  return { ok: true };
}

function handleReplyToStudentQuestion(body) {
  const studentUsername = String(body.ogrenci_kullanici_adi || '').trim();
  const refId = String(body.ilgili_id || '').trim();
  const replyText = String(body.yanit_metni || '').trim();

  if (!studentUsername || !replyText) {
    return { ok: false, error: 'Öğrenci ve yanıt metni gerekli.' };
  }

  addNotification({
    hedef_rol: 'ogrenci',
    hedef_kullanici_adi: studentUsername,
    tip: 'hocaya_soru',
    baslik: 'Eğitmenden Yanıt',
    mesaj: replyText,
    ilgili_id: refId
  });

  return { ok: true };
}

// ==================== AYARLAR ====================
function getSettingValue(key) {
  if (key === 'gemini_api_key') {
    const props = PropertiesService.getScriptProperties();
    const fromProps = props.getProperty('GEMINI_API_KEY');
    if (fromProps) return fromProps;

    // Eski sürümden kalan anahtarı Sheets'ten Script Properties'e taşı
    const legacy = readTable(getSheet('Settings')).find(r => String(r.anahtar) === 'gemini_api_key');
    const legacyVal = legacy ? String(legacy.deger || '').trim() : '';
    if (legacyVal) {
      props.setProperty('GEMINI_API_KEY', legacyVal);
      try {
        withLock(() => updateRowByField(getSheet('Settings'), 'anahtar', 'gemini_api_key', { deger: '' }));
      } catch (e) { /* taşıma yine de başarılı, temizlik sonra */ }
      return legacyVal;
    }
    return '';
  }
  const rows = readTable(getSheet('Settings'));
  const found = rows.find(r => String(r.anahtar) === String(key));
  return found ? String(found.deger || '') : '';
}

function handleGetPublicSettings() {
  const rows = readTable(getSheet('Settings'));
  const obj = {};
  rows.forEach(r => {
    if (r.anahtar && r.anahtar !== 'gemini_api_key') {
      obj[r.anahtar] = r.deger || '';
    }
  });
  return { ok: true, data: obj };
}

function handleUpdateSettings(body) {
  const settings = body.settings || {};
  const sh = getSheet('Settings');

  Object.keys(settings).forEach(k => {
    const val = String(settings[k] === undefined || settings[k] === null ? '' : settings[k]);

    if (k === 'gemini_api_key') {
      // Anahtar Sheets'e değil, Script Properties'e yazılır; boş değer mevcut anahtarı silmez
      if (val.trim()) {
        PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', val.trim());
        updateRowByField(sh, 'anahtar', 'gemini_api_key', { deger: '' });
      }
      return;
    }

    if (SETTING_KEYS.indexOf(k) === -1) return;
    const updated = updateRowByField(sh, 'anahtar', k, { deger: val });
    if (!updated) sh.appendRow([k, val]);
  });
  return { ok: true };
}

// ==================== YARDIMCI FONKSİYONLAR ====================
function lc(v) {
  return String(v === undefined || v === null ? '' : v).trim().toLowerCase();
}

function isShareableGroup(group) {
  // "Bireysel" ortak bir sınıf değildir; o gruptaki öğrenciler birbirinin içeriğini görmemeli
  return !!group && group !== 'bireysel';
}

function matchStudentTarget(target, username, group) {
  return target === 'tumu' || target === username || (isShareableGroup(group) && target === group);
}

/** Öğrencinin grubunu Users tablosundan bulur (istemciye güvenmez); bulamazsa yedek değeri kullanır. */
function resolveGroup(username, fallback) {
  if (username) {
    const u = readTable(getSheet('Users')).find(x => lc(x.kullanici_adi) === username);
    if (u) return lc(u.grup_sinif);
  }
  return lc(fallback);
}

function getSheet(name) {
  const ss = getSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    setupSheets();
    sh = ss.getSheetByName(name);
  }
  return sh;
}

function formatCell(cell) {
  if (cell instanceof Date) {
    return Utilities.formatDate(cell, Session.getScriptTimeZone() || 'Europe/Istanbul', 'yyyy-MM-dd HH:mm');
  }
  return cell;
}

function readTable(sh) {
  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];

  const headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
  const values = sh.getRange(2, 1, lastRow - 1, lastCol).getValues();

  return values
    .filter(row => row.some(cell => String(cell).trim() !== ''))
    .map(row => {
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = formatCell(row[idx]);
      });
      return obj;
    });
}

function appendRowBySchema(sh, obj) {
  const name = sh.getName();
  const lastCol = sh.getLastColumn();
  // Önce sayfadaki gerçek başlıklar, yoksa şema
  let headers = lastCol > 0
    ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim())
    : [];
  if (!headers.length || !headers[0]) headers = SHEETS_SCHEMA[name] || [];

  const row = headers.map(h => {
    const val = obj[h] !== undefined ? obj[h] : '';
    if (typeof val === 'string' && val.length > MAX_CELL_CHARS) {
      throw new Error(CELL_LIMIT_MSG);
    }
    return val;
  });
  sh.appendRow(row);
}

function updateRowByField(sh, fieldName, fieldVal, updates) {
  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  if (lastRow < 2) return false;

  // Yazmadan önce doğrula: yarım güncelleme kalmasın
  Object.keys(updates).forEach(k => {
    const v = updates[k];
    if (typeof v === 'string' && v.length > MAX_CELL_CHARS) {
      throw new Error(CELL_LIMIT_MSG);
    }
  });

  const headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
  const fieldColIdx = headers.indexOf(fieldName);
  if (fieldColIdx === -1) return false;

  const colVals = sh.getRange(2, fieldColIdx + 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < colVals.length; i++) {
    if (String(colVals[i][0]).trim() === String(fieldVal).trim()) {
      const targetRow = i + 2;
      Object.keys(updates).forEach(k => {
        const cIdx = headers.indexOf(k);
        if (cIdx !== -1) {
          sh.getRange(targetRow, cIdx + 1).setValue(updates[k]);
        }
      });
      return true;
    }
  }
  return false;
}

function deleteRowByField(sh, fieldName, fieldVal) {
  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  if (lastRow < 2) return false;

  const headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
  const fieldColIdx = headers.indexOf(fieldName);
  if (fieldColIdx === -1) return false;

  const colVals = sh.getRange(2, fieldColIdx + 1, lastRow - 1, 1).getValues();
  for (let i = colVals.length - 1; i >= 0; i--) {
    if (String(colVals[i][0]).trim() === String(fieldVal).trim()) {
      sh.deleteRow(i + 2);
      return true;
    }
  }
  return false;
}

function sanitizeUser(u) {
  return {
    id: u.id,
    ad_soyad: u.ad_soyad,
    kullanici_adi: u.kullanici_adi,
    rol: u.rol,
    hedef_sinav: u.hedef_sinav,
    grup_sinif: u.grup_sinif,
    durum: u.durum,
    kayit_tarihi: u.kayit_tarihi,
    son_giris: u.son_giris
  };
}

function uid(prefix) {
  return `${prefix}_${Utilities.getUuid().slice(0, 8)}`;
}

function nowIso() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Europe/Istanbul', 'yyyy-MM-dd HH:mm');
}

function sha256Hex(str) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, str, Utilities.Charset.UTF_8);
  return bytes.map(b => (b < 0 ? b + 256 : b).toString(16).padStart(2, '0')).join('');
}

function transliterateAscii(str) {
  const map = {
    'ç': 'c', 'Ç': 'c', 'ğ': 'g', 'Ğ': 'g',
    'ı': 'i', 'İ': 'i', 'ö': 'o', 'Ö': 'o',
    'ş': 's', 'Ş': 's', 'ü': 'u', 'Ü': 'u'
  };
  return String(str || '')
    .split('')
    .map(ch => map[ch] || ch)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}