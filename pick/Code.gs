/**
 * 1009 Studio (พันเก้า สตูดิโอ) — ให้ลูกค้าเลือกรูป
 * วางไฟล์นี้ไฟล์เดียวใน Apps Script หน้าเว็บอยู่บน GitHub (โฟลเดอร์ pick)
 */

const VERSION = '2';
const APP_NAME = '1009 Studio';
const PICK_FOLDER = 'ภาพที่ลูกค้าเลือก';   // ← ชื่อห้องที่ย้ายรูปไปไว้
const SELF_FOLDER = 'คัดส่งลูกค้า';        // ← ชื่อห้องที่ช่างภาพคัดเอง (ต่อท้ายด้วยวันที่)
const MAX_LIMIT = 1000;
const MAX_SELF = 3500;
const BATCH = 20;
const TZ = 'Asia/Bangkok';

/* ---------- ทางเข้า ---------- */

const PAGE = 'https://samanit2519.github.io/meeting-notes/pick/';   // หน้าเว็บอยู่บน GitHub

// เปิดลิงก์นี้ในเบราว์เซอร์ = ปุ่มไปหน้าช่างภาพ
function doGet() {
  const m = String(ScriptApp.getService().getUrl()).match(/\/s\/([A-Za-z0-9_-]+)/);
  const url = PAGE + 'admin.html' + (m ? '?g=' + m[1] : '');
  return HtmlService.createHtmlOutput('<div style="font:18px sans-serif;text-align:center;padding:60px 16px"><p><b>1009 Studio</b> ลูกค้าเลือกรูป</p>' +
    '<p><a target="_top" href="' + url + '" style="display:inline-block;background:#f2b632;color:#1d1f21;padding:14px 26px;border-radius:8px;font-weight:bold;text-decoration:none">เปิดหน้าช่างภาพ</a></p>' +
    '<p style="color:#666;font-size:14px">ติดตั้งเรียบร้อย รุ่น ' + VERSION + '</p></div>')
    .setTitle('1009 Studio').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// หน้าเว็บเรียกผ่านทางนี้ เรียกได้เฉพาะชื่อในรายการ
function doPost(e) {
  const API = { adminStatus, setupPin, login, adminList, createJob, updateJob, adminJob, adminThumbs, reopenJob, removeJob, moveBatch, moveBackBatch,
    clientOpen, clientSync, clientThumbs, clientSave, clientConfirm };
  let out;
  try {
    const q = JSON.parse(e.postData.contents);
    if (!Object.prototype.hasOwnProperty.call(API, q.f)) throw new Error('ไม่รู้จักคำสั่ง');
    out = { ok: API[q.f].apply(null, q.a || []) };
  } catch (err) { out = { err: String((err && err.message) || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- ที่เก็บข้อมูล (Google Sheet ส่วนตัว สร้างให้อัตโนมัติ) ---------- */

const JOB_COLS = ['jobId', 'name', 'folderId', 'limit', 'watermark', 'created', 'expires', 'state', 'confirmedAt', 'movedAt', 'pickFolderId', 'selected', 'kind', 'selected2', 'selected3', 'selected4'];

function db_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('DB_ID');
  if (id) return SpreadsheetApp.openById(id);   // เปิดไม่ได้ให้ฟ้อง ไม่สร้างใหม่ทับ
  const ss = SpreadsheetApp.create(APP_NAME + ' - ลูกค้าเลือกรูป (ห้ามแชร์ ห้ามลบ)');
  const a = ss.getSheets()[0];
  a.setName('Jobs');
  a.appendRow(JOB_COLS);
  ss.insertSheet('Moves').appendRow(['jobId', 'fileId', 'fileName', 'fromFolderId', 'status', 'time']);
  props.setProperty('DB_ID', ss.getId());
  return ss;
}
function sheet_(n) { return db_().getSheetByName(n); }

function locked_(fn) {
  const lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (err) { throw new Error('ระบบกำลังยุ่ง ลองใหม่อีกครั้ง'); }
  try { const r = fn(); SpreadsheetApp.flush(); return r; } finally { lock.releaseLock(); }
}

function col_(n) { return JOB_COLS.indexOf(n) + 1; }
function when_(d) { return d ? Utilities.formatDate(new Date(d), TZ, 'dd/MM/yyyy HH:mm') : ''; }

function rowToJob_(r, i) {
  let sel = [];
  try { sel = JSON.parse([r[11], r[13], r[14], r[15]].map(x => x || '').join('') || '[]'); } catch (err) {}
  const exp = r[6] ? new Date(r[6]) : null;
  return { row: i + 1, id: String(r[0]), name: String(r[1]), folderId: String(r[2]), limit: Number(r[3]) || 0,
    watermark: r[4] === true || r[4] === 'TRUE', created: r[5], expires: exp, expired: !!(exp && exp.getTime() < Date.now()),
    state: String(r[7] || 'open'), confirmedAt: r[8], movedAt: r[9], pickFolderId: String(r[10] || ''), self: String(r[12] || '') === 'self', sel: sel };
}
function jobs_() {
  return sheet_('Jobs').getDataRange().getValues().map(rowToJob_).slice(1).filter(j => j.id);
}
function job_(id) {
  const j = jobs_().filter(x => x.id === String(id))[0];
  if (!j) throw new Error('ไม่พบงานนี้ ลิงก์อาจไม่ครบ หรือร้านปิดงานไปแล้ว');
  return j;
}
function set_(job, name, val) { sheet_('Jobs').getRange(job.row, col_(name)).setValue(val); }
function saveSel_(job, sel) {   // ช่องชีตจำกัดความยาว แบ่งเก็บหลายช่อง
  const t = JSON.stringify(sel), P = 40000;
  ['selected', 'selected2', 'selected3', 'selected4'].forEach((c, i) => { if (!i || t.length > P * i || job.sel.length > 900) set_(job, c, t.slice(P * i, P * (i + 1))); });
}
function text_(s, n) {
  s = String(s || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, n || 100);
  return /^[=+\-@']/.test(s) ? "'" + s : s;   // กันชีตอ่านเป็นสูตร
}

/* ---------- รหัสช่างภาพ ---------- */

function hash_(salt, pin) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pin, Utilities.Charset.UTF_8));
}
function adminStatus() { return { hasPin: !!PropertiesService.getScriptProperties().getProperty('PIN'), v: Number(VERSION) }; }

// เปิดครั้งแรก: ตั้งรหัสเอง
function setupPin(pin) {
  return locked_(() => {
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('PIN')) throw new Error('ตั้งรหัสไปแล้ว');
    if (!/^.{6,40}$/.test(String(pin))) throw new Error('รหัสต้องยาวอย่างน้อย 6 ตัว');
    const salt = Utilities.getUuid();
    props.setProperty('PIN', salt + '|' + hash_(salt, String(pin)));
    return session_();
  });
}
function login(pin) {
  const c = CacheService.getScriptCache();
  const fails = Number(c.get('fails') || 0);
  if (fails >= 8) throw new Error('ใส่รหัสผิดหลายครั้ง รอ 10 นาทีแล้วลองใหม่');
  const saved = String(PropertiesService.getScriptProperties().getProperty('PIN') || '');
  const k = saved.indexOf('|');
  if (k < 0 || hash_(saved.slice(0, k), String(pin)) !== saved.slice(k + 1)) {
    c.put('fails', String(fails + 1), 600);
    throw new Error('รหัสไม่ถูกต้อง');
  }
  c.remove('fails');
  return session_();
}
function session_() {
  const t = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('s' + t, '1', 21600);
  return { token: t, jobs: list_() };
}
function auth_(token) {
  if (!token || CacheService.getScriptCache().get('s' + String(token)) !== '1') throw new Error('LOGIN');
}
// ลืมรหัส: เลือกฟังก์ชันนี้ใน Apps Script แล้วกด "เรียกใช้" จากนั้นเปิดหน้าช่างภาพเพื่อตั้งใหม่ทันที
function resetPin() { PropertiesService.getScriptProperties().deleteProperty('PIN'); }

/* ---------- ฝั่งช่างภาพ ---------- */

function list_() {
  return jobs_().map(j => ({ id: j.id, name: j.name, self: j.self, limit: j.limit, count: j.sel.length, watermark: j.watermark, state: j.state,
    created: when_(j.created), expires: when_(j.expires), expired: j.expired, confirmedAt: when_(j.confirmedAt), movedAt: when_(j.movedAt),
    folderUrl: 'https://drive.google.com/drive/folders/' + j.folderId,
    pickUrl: j.pickFolderId ? 'https://drive.google.com/drive/folders/' + j.pickFolderId : '' })).reverse();
}
function adminList(token) { auth_(token); return list_(); }

function parseFolderId_(s) {
  s = String(s || '').trim();
  const m = s.match(/folders\/([A-Za-z0-9_-]+)/) || s.match(/[?&]id=([A-Za-z0-9_-]+)/);
  if (m) return m[1];
  if (/^[A-Za-z0-9_-]{15,}$/.test(s)) return s;
  throw new Error('ลิงก์โฟลเดอร์ไม่ถูกต้อง ให้คัดลอกลิงก์โฟลเดอร์จาก Google Drive มาวาง');
}
function limit_(n) {
  n = Math.floor(Number(n));
  if (!(n >= 1 && n <= MAX_LIMIT)) throw new Error('จำนวนรูปต้องเป็น 1 ถึง ' + MAX_LIMIT);
  return n;
}
function expiry_(days) { const d = Number(days) || 0; return d > 0 ? new Date(Date.now() + d * 86400000) : ''; }

function createJob(token, o) {
  auth_(token);
  const folderId = parseFolderId_(o.link), limit = o.self ? MAX_SELF : limit_(o.limit);
  let folder;
  try { folder = DriveApp.getFolderById(folderId); folder.getName(); }
  catch (err) { throw new Error('เปิดโฟลเดอร์นี้ไม่ได้ ต้องเป็นโฟลเดอร์ใน Drive ของบัญชีที่ติดตั้งโปรแกรม'); }
  if (jobs_().some(j => j.folderId === folderId)) throw new Error('โฟลเดอร์นี้มีงานอยู่แล้ว ดูในรายการเมนู 4 หรือเมนู 5');
  const n = files_(folderId, true).length;
  if (!n) throw new Error('ไม่พบรูปในโฟลเดอร์นี้ รออัปโหลดให้เสร็จก่อนแล้วลองใหม่');
  const warn = [];
  if (o.self && n > MAX_SELF) throw new Error('มี ' + n + ' รูป เกิน ' + MAX_SELF + ' รูป แบ่งเป็นหลายโฟลเดอร์ก่อน');
  if (!o.self && n < limit) warn.push('ในโฟลเดอร์มี ' + n + ' รูป น้อยกว่าจำนวนที่ให้เลือก (' + limit + ')');
  try {
    const a = folder.getSharingAccess();
    if (a === DriveApp.Access.ANYONE || a === DriveApp.Access.ANYONE_WITH_LINK)
      warn.push('โฟลเดอร์นี้เปิดแชร์แบบ "ทุกคนที่มีลิงก์" อยู่ ควรปิดแชร์ใน Drive ลูกค้ายังเลือกรูปได้ตามปกติ');
  } catch (err) {}
  const id = 'j' + Utilities.getUuid().replace(/-/g, '');
  locked_(() => sheet_('Jobs').appendRow([id, text_(o.name) || text_(folder.getName()), folderId, limit, !o.self && !!o.watermark, new Date(), o.self ? '' : expiry_(o.days), 'open', '', '', '', '[]', o.self ? 'self' : '']));
  return { jobs: list_(), id: id, found: n, warn: warn.join('\n') };
}

// แก้จำนวน / อายุ / ลายน้ำ
function updateJob(token, id, o) {
  auth_(token);
  return locked_(() => {
    const j = job_(id);
    if (o.limit !== undefined) {
      const n = limit_(o.limit);
      if (n < j.sel.length) throw new Error('ลูกค้าเลือกไปแล้ว ' + j.sel.length + ' รูป ตั้งน้อยกว่านี้ไม่ได้');
      set_(j, 'limit', n);
    }
    if (o.days !== undefined) set_(j, 'expires', expiry_(o.days));
    if (o.watermark !== undefined) set_(j, 'watermark', !!o.watermark);
    return list_();
  });
}

// ดูรูปที่ลูกค้าเลือก
function adminJob(token, id) {
  auth_(token);
  const j = job_(id), all = files_(j.folderId, true), by = {};
  all.forEach(f => { by[f.id] = f; });
  return { total: all.length, missing: j.sel.filter(x => !by[x]).length,
    files: all.filter(f => j.sel.indexOf(f.id) >= 0).map(f => ({ id: f.id, n: f.n })) };
}
function adminThumbs(token, id, ids, size) { auth_(token); return thumbs_(job_(id), ids, size); }

// เปิดให้ลูกค้าเลือกใหม่
function reopenJob(token, id) {
  auth_(token);
  return locked_(() => {
    const j = job_(id);
    if (moves_(id).length) throw new Error('รูปถูกย้ายไปแล้ว กด "ย้ายกลับ" ก่อน');
    set_(j, 'state', 'open'); set_(j, 'confirmedAt', '');
    return list_();
  });
}

// ลบงานออกจากโปรแกรม ไม่แตะรูปใน Drive
function removeJob(token, id) {
  auth_(token);
  return locked_(() => {
    const j = job_(id), sh = sheet_('Moves'), v = sh.getDataRange().getValues();
    for (let i = v.length - 1; i > 0; i--) if (String(v[i][0]) === id) sh.deleteRow(i + 1);
    sheet_('Jobs').deleteRow(j.row);
    return list_();
  });
}

/* ---------- ย้ายรูปที่เลือก (ทำทีละชุด หลุดกลางทางกดต่อได้) ---------- */

function moves_(id) {
  return sheet_('Moves').getDataRange().getValues()
    .map((r, i) => ({ row: i + 1, job: String(r[0]), file: String(r[1]), name: String(r[2]), from: String(r[3]), status: String(r[4]) }))
    .slice(1).filter(m => m.job === String(id) && m.status !== 'back');
}

function pickFolder_(j) {
  if (j.pickFolderId) {
    try { const f = DriveApp.getFolderById(j.pickFolderId); if (!f.isTrashed()) return f; } catch (err) {}
  }
  const now = new Date(), root = DriveApp.getFolderById(j.folderId);
  const name = j.self ? SELF_FOLDER + ' ' + Utilities.formatDate(now, TZ, 'dd-MM-') + (Number(Utilities.formatDate(now, TZ, 'yyyy')) + 543) : PICK_FOLDER;
  const it = root.getFoldersByName(name), f = it.hasNext() ? it.next() : root.createFolder(name);
  set_(j, 'pickFolderId', f.getId());
  return f;
}

// ย้ายหลายรูปพร้อมกัน รูปไหนไม่ผ่านลองใหม่ทีละรูป คืนข้อความผิดพลาด ('' = สำเร็จ)
function moveMany_(items) {
  if (!items.length) return [];
  const token = ScriptApp.getOAuthToken();
  let res = [];
  try {
    res = UrlFetchApp.fetchAll(items.map(x => ({ method: 'patch', contentType: 'application/json', payload: '{}', headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true,
      url: 'https://www.googleapis.com/drive/v3/files/' + x.file + '?addParents=' + x.to + '&removeParents=' + x.from + '&supportsAllDrives=true&fields=id' })));
  } catch (err) {}
  return items.map((x, i) => {
    if (res[i] && res[i].getResponseCode() === 200) return '';
    try {
      const f = DriveApp.getFileById(x.file);
      if (f.isTrashed()) return 'ไฟล์อยู่ในถังขยะ';
      const ps = f.getParents();
      if (!ps.hasNext() || ps.next().getId() !== x.to) f.moveTo(DriveApp.getFolderById(x.to));
      return '';
    } catch (err) { return String((err && err.message) || err); }
  });
}

function moveBatch(token, id, skip) {
  auth_(token);
  return locked_(() => {
    const j = job_(id), errors = [];
    if (j.state === 'open') throw new Error(j.self ? 'ยังคัดไม่เสร็จ' : 'ลูกค้ายังไม่ได้ยืนยัน');
    const done = {}, half = {};
    moves_(id).forEach(m => { if (m.status === 'moved') done[m.file] = 1; else half[m.file] = m; });
    (skip || []).forEach(x => { done[x] = done[x] || 2; });
    const todo = j.sel.filter(x => !done[x]).slice(0, BATCH);
    if (todo.length) {
      const destId = pickFolder_(j).getId(), sh = sheet_('Moves'), by = {};
      files_(j.folderId, false).forEach(f => { by[f.id] = f; });
      if (todo.some(x => !by[x])) files_(j.folderId, true).forEach(f => { by[f.id] = f; });
      const items = [], rows = [], next = sh.getLastRow() + 1;
      todo.forEach(fid => {
        const f = by[fid];
        if (!f) { errors.push({ id: fid, name: '', msg: 'หาไฟล์ไม่เจอในโฟลเดอร์งาน อาจถูกลบหรือย้ายไปแล้ว' }); done[fid] = 2; return; }
        const h = half[fid], from = h ? h.from : (f.p && f.p !== destId ? f.p : j.folderId);
        if (!h) rows.push([id, fid, text_(f.n, 200), from, 'moving', new Date()]);
        items.push({ file: fid, name: f.n, from: from, to: destId, row: h ? h.row : next + rows.length - 1 });
      });
      if (rows.length) { sh.getRange(next, 1, rows.length, 6).setValues(rows); SpreadsheetApp.flush(); }   // จดที่เดิมไว้ก่อนย้าย
      moveMany_(items).forEach((msg, i) => {
        const x = items[i];
        if (msg) { errors.push({ id: x.file, name: x.name, msg: msg }); done[x.file] = 2; }
        else { sh.getRange(x.row, 5).setValue('moved'); done[x.file] = 1; }
      });
    }
    const ok = j.sel.filter(x => done[x] === 1).length, left = j.sel.filter(x => !done[x]).length;
    if (!left) {
      files_(j.folderId, true);
      if (ok === j.sel.length) { set_(j, 'state', 'moved'); set_(j, 'movedAt', new Date()); }
    }
    return { ok: ok, total: j.sel.length, left: left, errors: errors, jobs: left ? null : list_() };
  });
}

function moveBackBatch(token, id, skip) {
  auth_(token);
  return locked_(() => {
    const j = job_(id), errors = [], sh = sheet_('Moves');
    if (j.pickFolderId && jobs_().some(x => x.folderId === j.pickFolderId)) throw new Error('ห้องนี้มีงานให้ลูกค้าเลือกอยู่ในเมนู 4 ต้องลบงานนั้นก่อน จึงจะย้ายกลับได้');
    const all = moves_(id).filter(m => (skip || []).indexOf(m.file) < 0), rows = all.slice(0, BATCH);
    moveMany_(rows.map(m => ({ file: m.file, from: j.pickFolderId, to: m.from }))).forEach((msg, i) => {
      if (msg) errors.push({ id: rows[i].file, name: rows[i].name, msg: msg });
      else sh.getRange(rows[i].row, 5).setValue('back');
    });
    const left = all.length - rows.length;
    if (!left) {
      files_(j.folderId, true);
      if (!errors.length && !(skip || []).length) { set_(j, 'state', 'locked'); set_(j, 'movedAt', ''); }
    }
    return { left: left, errors: errors, jobs: left ? null : list_() };
  });
}

/* ---------- ฝั่งลูกค้า ---------- */

function clientJob_(id) {
  const j = job_(id);
  if (j.expired) throw new Error('ลิงก์นี้หมดอายุแล้ว ติดต่อร้านเพื่อเปิดใหม่');
  return j;
}
function clientView_(j) { return { name: j.name, limit: j.limit, sel: j.sel, state: j.state === 'open' ? 'open' : 'locked', watermark: j.watermark, self: j.self }; }

function clientOpen(id) {
  const j = clientJob_(id), r = clientView_(j);
  r.files = files_(j.folderId, j.self).map(f => f.id);
  return r;
}
function clientSync(id) { return clientView_(clientJob_(id)); }
function clientThumbs(id, ids, size) { return thumbs_(clientJob_(id), ids, size); }

// ops = [[fileId, 1 หรือ 0], ...] ส่งเฉพาะที่เปลี่ยน เปิดพร้อมกันสองเครื่องก็ไม่ทับกัน
function clientSave(id, ops) {
  return locked_(() => { const j = clientJob_(id); apply_(j, ops); return clientView_(j); });
}
function apply_(j, ops) {
  if (j.state !== 'open') return;
  const ok = {}, sel = j.sel.slice();
  files_(j.folderId, false).forEach(f => { ok[f.id] = 1; });
  (ops || []).slice(0, 5000).forEach(o => { if (!o[1]) { const k = sel.indexOf(o[0]); if (k >= 0) sel.splice(k, 1); } });
  (ops || []).slice(0, 5000).forEach(o => { if (o[1] && ok[o[0]] && sel.indexOf(o[0]) < 0 && sel.length < j.limit) sel.push(o[0]); });
  saveSel_(j, sel);
  j.sel = sel;
}
function clientConfirm(id, ops, expect) {
  return locked_(() => {
    const j = clientJob_(id);
    if (j.state !== 'open') return clientView_(j);
    apply_(j, ops);
    if (!j.sel.length) throw new Error('ยังไม่ได้เลือกรูป');
    const r = clientView_(j);
    if (j.sel.length !== Number(expect)) { r.changed = true; return r; }   // อีกเครื่องเพิ่งแก้ ให้ดูก่อนยืนยัน
    set_(j, 'state', 'locked'); set_(j, 'confirmedAt', new Date());
    r.state = 'locked';
    return r;
  });
}

/* ---------- รูปใน Drive (ส่งให้ลูกค้าแค่ภาพย่อ ไม่ต้องเปิดแชร์โฟลเดอร์) ---------- */

function files_(folderId, fresh) {
  const c = CacheService.getScriptCache(), key = 'f_' + folderId;
  if (!fresh) {
    const n = Number(c.get(key) || 0);
    if (n) {
      const keys = [];
      for (let i = 0; i < n; i++) keys.push(key + '_' + i);
      const got = c.getAll(keys);
      if (keys.every(k => got[k])) return JSON.parse(keys.map(k => got[k]).join(''));
    }
  }
  const out = scan_(folderId);
  const byTime = out.every(f => f.s);
  out.sort((a, b) => (byTime && a.s !== b.s) ? (a.s < b.s ? -1 : 1) : a.n.localeCompare(b.n, 'en', { numeric: true }));
  const txt = JSON.stringify(out), put = {};
  let k = 0;
  for (let i = 0; i < txt.length; i += 30000) put[key + '_' + (k++)] = txt.slice(i, i + 30000);
  try { c.putAll(put, 1500); c.put(key, String(k), 1200); } catch (err) {}
  return out;
}

function scan_(folderId) {
  const FOLDER = 'application/vnd.google-apps.folder', token = ScriptApp.getOAuthToken();
  try {
    const out = [], queue = [folderId], seen = {};
    while (queue.length) {
      const fid = queue.shift();
      if (seen[fid]) continue;
      seen[fid] = 1;
      let page = '';
      do {
        const q = encodeURIComponent("'" + fid + "' in parents and trashed=false and (mimeType contains 'image/' or mimeType='" + FOLDER + "')");
        const resp = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files?q=' + q + '&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true' +
          '&fields=nextPageToken,files(id,name,mimeType,thumbnailLink,parents,imageMediaMetadata(time))' + (page ? '&pageToken=' + page : ''),
          { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
        if (resp.getResponseCode() !== 200) throw new Error('drive api ' + resp.getResponseCode());
        const res = JSON.parse(resp.getContentText());
        (res.files || []).forEach(f => {
          if (f.mimeType === FOLDER) queue.push(f.id);
          else out.push({ id: f.id, n: f.name, p: fid, t: f.thumbnailLink || '', s: (f.imageMediaMetadata && f.imageMediaMetadata.time) || '' });
        });
        page = res.nextPageToken || '';
      } while (page);
    }
    return out;
  } catch (err) {   // สำรอง ถ้ายังไม่ได้เพิ่มบริการ Drive API
    const out = [];
    const walk = d => {
      const it = d.getFiles();
      while (it.hasNext()) { const f = it.next(); if (String(f.getMimeType()).indexOf('image/') === 0 && !f.isTrashed()) out.push({ id: f.getId(), n: f.getName(), p: d.getId(), t: '', s: '' }); }
      const sub = d.getFolders();
      while (sub.hasNext()) walk(sub.next());
    };
    walk(DriveApp.getFolderById(folderId));
    return out;
  }
}

function thumbs_(j, ids, size) {
  size = Number(size) > 600 ? 1200 : 400;
  const by = {};
  files_(j.folderId, false).forEach(f => { by[f.id] = f; });
  const fs = (ids || []).slice(0, size > 600 ? 2 : 16).filter(x => by[x]).map(x => by[x]);   // เฉพาะรูปของงานนี้
  if (!fs.length) return [];
  const opt = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  const alt = f => 'https://drive.google.com/thumbnail?id=' + f.id + '&sz=w' + size;
  const safe = /^https:\/\/([a-z0-9-]+\.)*(googleusercontent\.com|googleapis\.com)\//;
  const get = urls => UrlFetchApp.fetchAll(urls.map(u => ({ url: u, headers: opt, muteHttpExceptions: true })));
  const good = r => r.getResponseCode() === 200 && String(r.getBlob().getContentType()).indexOf('image/') === 0;
  const res = get(fs.map(f => safe.test(f.t) ? f.t.replace(/=s\d+[^/]*$/, '=s' + size) : alt(f)));
  const bad = [];
  res.forEach((r, i) => { if (!good(r)) bad.push(i); });
  if (bad.length) get(bad.map(i => alt(fs[i]))).forEach((r, k) => { res[bad[k]] = r; });
  return fs.map((f, i) => {
    if (!good(res[i])) return { id: f.id, err: true };
    const b = res[i].getBlob();
    return { id: f.id, data: 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes()) };
  });
}
