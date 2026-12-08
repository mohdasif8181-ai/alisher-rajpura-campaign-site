/**
 * राजपुरा पंचायत – वेबसाइट समस्या फॉर्म (Google Apps Script वेब ऐप)
 * ------------------------------------------------------------------
 * वेबसाइट का फॉर्म JSON (text/plain) में यहाँ POST करता है:
 *   {name, mobile, ward, village, type, desc, photo?(base64), mime?, filename?}
 * - फोटो Drive फ़ोल्डर "राजपुरा समस्या फोटो" में सहेजी जाती है (फ़ाइल PRIVATE रहती है,
 *   सिर्फ़ शीट के मालिक/एडिटर लिंक खोल सकते हैं)।
 * - शीट के टैब "वेबसाइट समस्याएँ" में एक पंक्ति जुड़ती है (टैब न हो तो बन जाता है)।
 *
 * डिप्लॉय: Extensions/Apps Script में पेस्ट करें → Deploy → New deployment →
 *   Type: Web app · Execute as: Me · Who has access: Anyone → Deploy → URL कॉपी करें
 *   और वेबसाइट के CONFIG.WEBAPP_URL में डालें।
 * GET ?contacts=1 → 'संपर्क' टैब, GET ?people=1 → 'प्रसिद्ध हस्तियाँ' टैब (JSON, 5 मिनट कैश)।
 * GET ?redeem=<कोड> → एक-बार वाला लिंक (OTL): कोड 'unused' हो तो 'used' करके {ok:true,path} लौटाता है, वरना {ok:false}।
 *   नया लिंक: एडिटर में createOneTimeCode चुनकर Run ▶ → Execution log में लिंक दिखेगा। सूची: listOneTimeCodes।
 * कोड बदलने पर: Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy (URL वही रहेगा)।
 */
var SHEET_ID   = 'YOUR_GOOGLE_SHEET_ID';
var TAB_NAME   = 'वेबसाइट समस्याएँ';
var CONTACT_TAB = 'संपर्क';
var PEOPLE_TAB  = 'प्रसिद्ध हस्तियाँ';
// कॉलम: नाम | फोटो लिंक | क्षेत्र | उपलब्धियाँ (नई लाइन या ;) | उनका कथन | गाँव के लिए योगदान / प्रेरणा | वर्ष या समय | और फोटो (गैलरी)
var FOLDER     = 'राजपुरा समस्या फोटो';
var MAX_BYTES  = 5 * 1024 * 1024;
var HEADERS    = ['समय (IST)', 'नाम', 'मोबाइल', 'वार्ड', 'गाँव / ढाणी', 'समस्या का प्रकार', 'विवरण', 'फोटो लिंक', 'स्थिति'];
var ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var name = clean_(d.name, 80), mobile = String(d.mobile || '').replace(/\D/g, '').slice(-10),
        ward = clean_(d.ward, 30), village = clean_(d.village, 80),
        type = clean_(d.type, 60), desc = clean_(d.desc, 2000);
    if (d.website) return json_({ ok: true });                         // honeypot (bot)
    if (!name || !ward || !type || !desc) return json_({ ok: false, error: 'missing_fields' });
    if (!/^[6-9]\d{9}$/.test(mobile)) return json_({ ok: false, error: 'bad_mobile' });

    var link = '';
    if (d.photo) {
      var mime = String(d.mime || 'image/jpeg').toLowerCase();
      if (ALLOWED_MIME.indexOf(mime) < 0) return json_({ ok: false, error: 'bad_type' });
      var bytes = Utilities.base64Decode(String(d.photo).replace(/^data:[^,]+,/, ''));
      if (bytes.length > MAX_BYTES) return json_({ ok: false, error: 'too_big' });
      var ts = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyyMMdd-HHmmss');
      var fname = ts + '_' + ward.replace(/\s+/g, '') + '_' + mobile.slice(-4) + '_' + clean_(d.filename || 'photo.jpg', 60).replace(/[^\w.\-]/g, '_');
      var file = folder_().createFile(Utilities.newBlob(bytes, mime, fname));   // डिफ़ॉल्ट: प्राइवेट
      link = file.getUrl();
    }

    var sh = tab_();
    sh.appendRow([
      Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd-MM-yyyy HH:mm:ss'),
      name, "'" + mobile, ward, village, type, desc, link, 'नई'
    ]);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/**
 * GET:  …/exec               → स्वास्थ्य जाँच {ok:true}
 *       …/exec?contacts=1    → शीट के 'संपर्क' टैब की पंक्तियाँ JSON में (बिना नंबर वाली छोड़ दी जाती हैं)
 *       …/exec?stats=1       → लाइव डैशबोर्ड: सिर्फ़ गिनती (कुल, वार्ड-वार, प्रकार-वार, स्थिति) – नाम/मोबाइल/फोटो कभी नहीं
 * नया संपर्क जोड़ना: बस 'संपर्क' टैब में पंक्ति लिखें (श्रेणी | पद/नाम | नंबर | नोट) – वेबसाइट अपने-आप दिखा देगी।
 * शीट पब्लिक करने की ज़रूरत नहीं; सिर्फ़ यही 4 कॉलम बाहर जाते हैं (Form Responses का डेटा कभी नहीं)।
 */
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.redeem) {
    try { return json_(redeem_(p.redeem)); }
    catch (err) { return json_({ ok: false, error: 'server' }); }
  }
  if (p.contacts) return serve_('contacts', 300, buildContacts_, function (d) { return { ok: true, contacts: d }; });
  if (p.stats)    return serve_('stats', 60, stats_, function (d) { return d; });
  if (p.people)   return serve_('people', 300, buildPeople_, function (d) { return { ok: true, people: d }; });
  return json_({ ok: true, service: 'rajpura-samasya' });
}


/* ---------- भीड़ में भी तेज़: कैश + बासी प्रति + एक ही अपडेटर ----------
 * ताज़ा कॉपी (fresh सेकंड) + 6 घंटे की बैकअप कॉपी। कैश ख़त्म होने पर सिर्फ़ एक अनुरोध शीट पढ़ता है,
 * बाकी सबको बैकअप कॉपी मिलती है – इससे "Too many simultaneous invocations" नहीं आता। */
function serve_(key, fresh, build, wrap) {
  var c = CacheService.getScriptCache();
  var hit = c.get(key);
  if (hit) return json_(wrap(JSON.parse(hit)));
  var stale = c.get(key + '_bk');
  var lock = LockService.getScriptLock();
  if (stale && !lock.tryLock(0)) return json_(wrap(JSON.parse(stale)));
  if (!stale) { try { lock.waitLock(15000); } catch (_) {} }
  try {
    hit = c.get(key);
    if (hit) return json_(wrap(JSON.parse(hit)));
    var d = build(), t = JSON.stringify(d);
    c.put(key, t, fresh); c.put(key + '_bk', t, 21600);
    return json_(wrap(d));
  } catch (err) {
    stale = stale || c.get(key + '_bk');
    if (stale) return json_(wrap(JSON.parse(stale)));
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally { try { lock.releaseLock(); } catch (_) {} }
}
function buildContacts_() {
      var sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName(CONTACT_TAB);
      if (!sh || sh.getLastRow() < 2) return [];
var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getDisplayValues(), out = [];
      rows.forEach(function (r) {
        var name = String(r[1] || '').trim(), num = String(r[2] || '').replace(/[^\d+]/g, '');
        if (!name || num.replace(/\D/g, '').length < 3) return;             // बिना नंबर – छोड़ें
        out.push({ cat: String(r[0] || '').trim().slice(0, 40), name: name.slice(0, 120), num: num.slice(0, 16), note: String(r[3] || '').trim().slice(0, 160) });
      });
      return out;
}
function buildPeople_() {
      var ps = SpreadsheetApp.openById(SHEET_ID).getSheetByName(PEOPLE_TAB);
      if (!ps || ps.getLastRow() < 2) return [];
      var pr = ps.getRange(2, 1, ps.getLastRow() - 1, 8).getDisplayValues(), list = [];
      var okUrl = function (u) { u = String(u || '').trim(); return (/^https:\/\/[^\s"'<>]+$/.test(u) || /^img\/[\w.\-\/]+$/.test(u)) ? u.slice(0, 400) : ''; };
      var split = function (v, re) { return String(v || '').split(re).map(function (x) { return x.replace(/^[\s•\-–·]+/, '').trim(); }).filter(String); };
      pr.forEach(function (r) {
        var nm = String(r[0] || '').trim();
        if (!nm) return;                                                       // बिना नाम – छोड़ें
        list.push({
          name: nm.slice(0, 100),
          photo: okUrl(r[1]),
          field: String(r[2] || '').trim().slice(0, 60),
          achievements: split(r[3], /\r?\n|;/).slice(0, 20).map(function (x) { return x.slice(0, 220); }),
          quote: String(r[4] || '').trim().slice(0, 400),
          contribution: String(r[5] || '').trim().slice(0, 1200),
          year: String(r[6] || '').trim().slice(0, 40),
          gallery: split(r[7], /\r?\n|;|,\s*(?=https?:|img\/)/).map(okUrl).filter(String).slice(0, 12)
        });
      });
      return list;
}
/* हर मिनट कैश को गर्म रखें – setupWarm() एक बार चलाएँ */
function warmCache() {
  var c = CacheService.getScriptCache();
  [['contacts', 300, buildContacts_], ['stats', 60, stats_], ['people', 300, buildPeople_]].forEach(function (x) {
    try { var t = JSON.stringify(x[2]()); c.put(x[0], t, x[1] + 60); c.put(x[0] + '_bk', t, 21600); } catch (_) {}
  });
}
function setupWarm() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'warmCache') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('warmCache').timeBased().everyMinutes(1).create();
  warmCache();
}

/* ---------- लाइव डैशबोर्ड: सिर्फ़ जोड़ (aggregate) – कोई निजी जानकारी बाहर नहीं जाती ---------- */
var STATS_TABS = [TAB_NAME, 'Form Responses 1'];     // दोनों टैब की समस्याएँ जोड़ी जाती हैं
var STAT_TYPES = ['पानी', 'सड़क / रास्ता', 'बिजली', 'सफाई / नाली', 'पेंशन', 'राशन', 'स्वास्थ्य', 'शिक्षा', 'आवास', 'अन्य'];
function stats_() {
  var ss = SpreadsheetApp.openById(SHEET_ID), tz = 'Asia/Kolkata';
  var wards = {}, types = {}, status = { resolved: 0, progress: 0, pending: 0 }, total = 0, last = 0, hasStatus = false;
  for (var w = 1; w <= 17; w++) wards[w] = 0;
  STAT_TYPES.forEach(function (t) { types[t] = 0; });
  var find = function (hdr, re) { for (var i = 0; i < hdr.length; i++) if (re.test(String(hdr[i]))) return i; return -1; };
  var typeOf = function (v) {
    v = String(v || '').trim(); if (!v) return 'अन्य';
    for (var i = 0; i < STAT_TYPES.length; i++) { var k = STAT_TYPES[i].split(/\s*\/\s*/)[0]; if (v.indexOf(k) > -1) return STAT_TYPES[i]; }
    var en = { water: 'पानी', road: 'सड़क / रास्ता', electric: 'बिजली', clean: 'सफाई / नाली', drain: 'सफाई / नाली', sanit: 'सफाई / नाली', pension: 'पेंशन', ration: 'राशन', health: 'स्वास्थ्य', educat: 'शिक्षा', school: 'शिक्षा', hous: 'आवास' };
    var lv = v.toLowerCase(); for (var e2 in en) if (lv.indexOf(e2) > -1) return en[e2];
    return 'अन्य';
  };
  var toTime = function (raw, disp) {
    if (raw instanceof Date) return raw.getTime();
    var m = String(disp || raw || '').match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +(m[6] || 0)) - 330 * 60000).getTime();  // IST
    var t = Date.parse(String(disp || raw)); return isNaN(t) ? 0 : t;
  };
  STATS_TABS.forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh || sh.getLastRow() < 2) return;
    var rng = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()), vals = rng.getValues(), disp = rng.getDisplayValues(), hdr = disp[0];
    var cT = find(hdr, /समय|timestamp/i), cN = find(hdr, /नाम|name/i), cW = find(hdr, /वार्ड|ward/i),
        cY = find(hdr, /प्रकार|type/i), cS = find(hdr, /स्थिति|status/i);
    if (cW < 0 && cY < 0) return;                                              // अनजान ढाँचा – छोड़ें
    if (cS > -1) hasStatus = true;
    for (var r = 1; r < disp.length; r++) {
      var row = disp[r];
      if (!row.join('').trim()) continue;                                      // खाली पंक्ति
      if (cN > -1 && /^\s*(TEST|EXAMPLE)\b/i.test(row[cN])) continue;          // टेस्ट/उदाहरण पंक्ति
      total++;
      var wn = cW > -1 ? parseInt(String(row[cW]).replace(/[^\d]/g, ''), 10) : NaN;
      if (wn >= 1 && wn <= 17) wards[wn]++;
      types[typeOf(cY > -1 ? row[cY] : '')]++;
      var sv = cS > -1 ? String(row[cS]).trim() : '';
      if (/हल|सुलझ|पूर्ण|पूरा|निपट|बंद|resolv|done|closed|fixed/i.test(sv)) status.resolved++;
      else if (/प्रगति|चालू|काम\s*जारी|जारी|progress|working|assigned/i.test(sv)) status.progress++;
      else status.pending++;
      var t = cT > -1 ? toTime(vals[r][cT], row[cT]) : 0;
      if (t > last) last = t;
    }
  });
  var now = new Date();
  return {
    ok: true, total: total, wards: wards, types: types, status: status, hasStatus: hasStatus,
    lastEntry: last ? Utilities.formatDate(new Date(last), tz, 'dd-MM-yyyy HH:mm') : '',
    updated: Utilities.formatDate(now, tz, 'dd-MM-yyyy HH:mm'), updatedISO: now.toISOString()
  };
}

function tab_() {
  var ss = SpreadsheetApp.openById(SHEET_ID), sh = ss.getSheetByName(TAB_NAME);
  if (!sh) {
    sh = ss.insertSheet(TAB_NAME);
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#0B1F1A').setFontColor('#F6E9C9');
    sh.setFrozenRows(1);
    sh.setColumnWidths(1, HEADERS.length, 160); sh.setColumnWidth(7, 360);
  }
  return sh;
}
function folder_() {
  var it = DriveApp.getFoldersByName(FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER);
}
function clean_(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').replace(/^[=+\-@]/, "'$&").trim().slice(0, n); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** एक बार चलाएँ (Run ▶) ताकि अनुमति मिल जाए और टैब/फ़ोल्डर बन जाएँ */
function setup() { tab_(); folder_(); }

/* ---------- एक-बार वाला लिंक (One-Time Link) ----------
 * Script Properties में key 'otl_<कोड>' = JSON {status:'unused'|'used'|'revoked', created, usedAt, note}
 * SEED_CODES में लिखा कोड पहली बार इस्तेमाल होते ही अपने-आप 'unused' मानकर बनता है (फिर 'used' हो जाता है)।
 * OTL_TARGET = छिपी हुई पूरी साइट का पथ – यह सिर्फ़ सही कोड पर ही बताया जाता है (वेबसाइट के कोड में नहीं लिखा)।
 */
var SEED_CODES = [];  // seeded one-time codes removed before publishing
var OTL_TARGET = '/preview-REPLACE_WITH_HIDDEN_PATH/';
var OTL_LINK   = 'https://alisher-rajpura.netlify.app/v/?k=';
var OTL_ALPHA  = 'abcdefghjkmnpqrstuvwxyz23456789';     // 0/o/1/l/i हटाए – पढ़ने में गलती न हो

function redeem_(raw) {
  var code = String(raw || '').trim().toLowerCase();
  if (!/^[a-z0-9]{6,32}$/.test(code)) return { ok: false, error: 'invalid' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(10000); } catch (e) { return { ok: false, error: 'busy' }; }
  try {
    var props = PropertiesService.getScriptProperties(), key = 'otl_' + code, rec = props.getProperty(key), o = null;
    if (rec) { try { o = JSON.parse(rec); } catch (_) { o = null; } }
    else if (SEED_CODES.indexOf(code) > -1) o = { status: 'unused', created: nowIst_(), usedAt: '', note: 'seed' };
    if (!o) return { ok: false, error: 'invalid' };
    if (o.status !== 'unused') return { ok: false, error: 'used' };
    o.status = 'used'; o.usedAt = nowIst_();
    props.setProperty(key, JSON.stringify(o));                      // lock के अंदर – दो लोग एक साथ खोलें तो भी सिर्फ़ एक को मिलेगा
    return { ok: true, path: OTL_TARGET };
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/** एडिटर से चलाएँ: नया 10 अक्षर का एक-बार वाला कोड बनाता है और लिंक Execution log में लिखता है */
function createOneTimeCode(note) {
  var props = PropertiesService.getScriptProperties(), code = '';
  do {
    var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Date.now() + Math.random());
    code = '';
    for (var i = 0; i < 10; i++) code += OTL_ALPHA.charAt(((bytes[i] + 256) % 256) % OTL_ALPHA.length);
  } while (props.getProperty('otl_' + code) || SEED_CODES.indexOf(code) > -1);
  var o = { status: 'unused', created: nowIst_(), usedAt: '', note: String(typeof note === 'string' ? note : '').slice(0, 120) };
  props.setProperty('otl_' + code, JSON.stringify(o));
  Logger.log('नया एक-बार वाला लिंक: ' + OTL_LINK + code + (o.note ? '   (' + o.note + ')' : ''));
  return code;
}

/** एडिटर से चलाएँ: सभी कोड और उनकी स्थिति Execution log में */
function listOneTimeCodes() {
  var all = PropertiesService.getScriptProperties().getProperties(), out = [];
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('otl_') !== 0) return;
    var o = {}; try { o = JSON.parse(all[k]); } catch (_) {}
    out.push({ code: k.slice(4), status: o.status || '?', created: o.created || '', usedAt: o.usedAt || '', note: o.note || '' });
  });
  SEED_CODES.forEach(function (c) { if (!all['otl_' + c]) out.push({ code: c, status: 'unused', created: '(seed)', usedAt: '', note: 'seed' }); });
  out.forEach(function (r) { Logger.log(r.status + '  ' + OTL_LINK + r.code + '  बना: ' + r.created + (r.usedAt ? '  खुला: ' + r.usedAt : '') + (r.note ? '  नोट: ' + r.note : '')); });
  if (!out.length) Logger.log('कोई कोड नहीं।');
  return out;
}

/** किसी कोड को बंद करना हो: revokeOneTimeCode('abcd234xyz') – एडिटर में एक लाइन से चलाएँ */
function revokeOneTimeCode(code) {
  code = String(code || '').trim().toLowerCase();
  if (!code) { Logger.log('कोड दें'); return; }
  var props = PropertiesService.getScriptProperties(), rec = props.getProperty('otl_' + code), o = {};
  try { o = rec ? JSON.parse(rec) : { created: '(seed)', note: 'seed' }; } catch (_) {}
  o.status = 'revoked'; o.usedAt = o.usedAt || '';
  props.setProperty('otl_' + code, JSON.stringify(o));
  Logger.log('बंद किया: ' + code);
}
function nowIst_() { return Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd-MM-yyyy HH:mm:ss'); }
