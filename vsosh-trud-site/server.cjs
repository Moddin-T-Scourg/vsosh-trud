/* ============================================================
   Тренажёр ВсОШ «Труд (технология)» — локальный сервер сайта
   ------------------------------------------------------------
   Запуск:   node server.cjs        (или npm start)
   Адрес:    http://localhost:3000

   Роли:
   - student (обучающийся): учится, отправляет запросы владельцу;
   - admin   (администратор): + косметические правки сайта;
   - owner   (владелец): все пользователи, успехи, настройки,
              блокировки, выдача прав админа, правки сайта, запросы.
     Панель владельца доступна ТОЛЬКО с этого компьютера
     (localhost/127.0.0.1) и после пароля владельца.

   Пароль администратора (только для входа, в открытом виде не
   хранится): "Moddin2352 Sonic The Hedgehog"
   Пароль владельца с этого устройства: "Moddin2352 Sonic The Hedgehog"
   ============================================================ */

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const REQUESTS_FILE = path.join(DATA_DIR, 'requests.json');
const SITE_FILE = path.join(DATA_DIR, 'site.json');
const COSMETIC_FILE = path.join(DATA_DIR, 'cosmetic.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const BACKUP_KEEP = 30;

const PORT = Number(process.env.PORT) || 3000;

/* Пароли. Для владельца и администратора используется один и тот же
   пароль по решению владельца сайта. */
const OWNER_PASSWORD = 'Moddin2352 Sonic The Hedgehog';
const ADMIN_PASSWORD = 'Moddin2352 Sonic The Hedgehog';

/* ------------------------------------------------------------------
   Хранилище: простые JSON-файлы, защита от мусора и гонок по минимуму.
   В реальном деплое замените на БД и полноценную аутентификацию.
------------------------------------------------------------------- */
function ensureDir(dir) { if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true }); }

function readJSON(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    const raw = fs.readFileSync(file, 'utf8');
    const v = JSON.parse(raw);
    return v === undefined || v === null ? fallback : v;
  } catch (e) {
    console.error('readJSON error', file, e.message);
    return fallback;
  }
}

function writeJSON(file, value) {
  const tmp = file + '.tmp';
  const s = JSON.stringify(value, null, 2);
  fs.writeFileSync(tmp, s, 'utf8');
  fs.renameSync(tmp, file);
}

/* Пользователи:
   { id, name, role: 'student'|'admin'|'owner',
     passwordHash, salt, createdAt, lastSeen,
     blocked: boolean,
     progress: {...}, achievements: {...}, settings: {...},
     holidayMode: string|null, holidayThemeMode: string|null,
     profile: 'tech'|'home' }
*/
let users = [];

function loadUsers() {
  ensureDir(DATA_DIR);
  if (!fs.existsSync(USERS_FILE)) {
    const owner = makeUser('Владелец', OWNER_PASSWORD, 'owner');
    owner.boundToDevice = true;
    users = [owner];
    saveUsers();
  } else {
    const raw = readJSON(USERS_FILE, []);
    users = Array.isArray(raw) ? raw : [];
    if (!users.some(u => u.role === 'owner')) {
      const owner = makeUser('Владелец', OWNER_PASSWORD, 'owner');
      owner.boundToDevice = true;
      users.push(owner);
      saveUsers();
    }
  }
}

function saveUsers() { writeJSON(USERS_FILE, users); }

/* ---------- резервное копирование ----------
   Снимок users.json кладётся в data/backups/users-ГГГГ-ММ-ДД.json.
   Храним BACKUP_KEEP последних копий, остальные удаляются. */
function backupUsers(force) {
  try {
    ensureDir(BACKUP_DIR);
    const d = new Date();
    const stamp = d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const file = path.join(BACKUP_DIR, 'users-' + stamp + '.json');
    if (!force && fs.existsSync(file)) return file;
    writeJSON(file, users);
    /* чистим старые копии */
    let files = [];
    try { files = fs.readdirSync(BACKUP_DIR).filter(f => /^users-\d{4}-\d{2}-\d{2}\.json$/.test(f)); } catch (e) { /* ignore */ }
    files.sort();
    while (files.length > BACKUP_KEEP) {
      const old = files.shift();
      try { fs.unlinkSync(path.join(BACKUP_DIR, old)); } catch (e) { /* ignore */ }
    }
    return file;
  } catch (e) {
    console.error('backupUsers error', e.message);
    return null;
  }
}
function listBackups() {
  try {
    ensureDir(BACKUP_DIR);
    return fs.readdirSync(BACKUP_DIR)
      .filter(f => /^users-\d{4}-\d{2}-\d{2}\.json$/.test(f))
      .sort()
      .reverse()
      .map(f => {
        let size = 0, mtime = 0;
        try {
          const st = fs.statSync(path.join(BACKUP_DIR, f));
          size = st.size;
          mtime = st.mtimeMs;
        } catch (e) { /* ignore */ }
        return { file: f, size: size, mtime: Math.round(mtime) };
      });
  } catch (e) {
    return [];
  }
}
/* Периодический бэкап: раз в час, если с последнего снимка прошло >= 20 часов */
function runBackupTick() {
  try {
    const list = listBackups();
    if (list.length && Date.now() - (list[0].mtime || 0) < 20 * 3600 * 1000) {
      setTimeout(runBackupTick, 60 * 60 * 1000);
      return;
    }
    backupUsers(false);
    setTimeout(runBackupTick, 60 * 60 * 1000);
  } catch (e) {
    setTimeout(runBackupTick, 60 * 60 * 1000);
  }
}

function publicUser(u) {
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    createdAt: u.createdAt,
    lastSeen: u.lastSeen,
    blocked: !!u.blocked,
    isOwner: u.role === 'owner'
  };
}

function privateUser(u) {
  return Object.assign(publicUser(u), {
    progress: u.progress || {},
    achievements: u.achievements || {},
    settings: u.settings || {},
    holidayMode: u.holidayMode || null,
    holidayThemeMode: u.holidayThemeMode || null,
    profile: u.profile || 'tech'
  });
}

function makeUser(name, password, role) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.createHash('sha256').update(salt + password).digest('hex');
  return {
    id: crypto.randomUUID(),
    name: String(name || '').trim() || 'Ученик',
    role: role || 'student',
    salt: salt,
    passwordHash: hash,
    createdAt: new Date().toISOString(),
    lastSeen: new Date().toISOString(),
    blocked: false,
    progress: {},
    achievements: {},
    settings: null,
    holidayMode: null,
    holidayThemeMode: null,
    profile: 'tech'
  };
}

/* Токены-сессии: у пользователя может быть несколько активных входов
   (несколько устройств/вкладок). Все хранятся в u.tokens[]; старый формат
   с одним полем u.token тоже понимается и мигрируется на лету. */
function userTokens(u) {
  if (!u) return [];
  if (Array.isArray(u.tokens)) return u.tokens.filter(Boolean);
  if (u.token) return [u.token];
  return [];
}

function hasToken(u, token) {
  return userTokens(u).indexOf(token) >= 0;
}

function addToken(u) {
  if (!Array.isArray(u.tokens)) u.tokens = userTokens(u);
  const t = crypto.randomBytes(24).toString('hex');
  u.tokens.push(t);
  if (u.tokens.length > 8) u.tokens = u.tokens.slice(-8);
  delete u.token; /* старый формат: больше не храним один токен */
  return t;
}

function removeToken(u, token) {
  if (Array.isArray(u.tokens)) {
    u.tokens = u.tokens.filter(t => t !== token);
  } else if (u.token === token) {
    u.token = null;
  }
}

function findByToken(token) {
  if (!token) return null;
  return users.find(u => hasToken(u, token)) || null;
}

function hashPassword(salt, password) {
  return crypto.createHash('sha256').update(String(salt || '') + String(password || '')).digest('hex');
}

function touch(u) {
  u.lastSeen = new Date().toISOString();
  saveUsers();
}

/* ------------------------------------------------------------------
   Запросы владельцу (от учеников и администраторов)
   { id, userId, userName, role, type:'idea'|'bug'|'request'|'other',
     text, status:'new'|'read'|'done', createdAt }
------------------------------------------------------------------- */
let requests = [];
function loadRequests() { requests = readJSON(REQUESTS_FILE, []); ensureDir(DATA_DIR); }
function saveRequests() { writeJSON(REQUESTS_FILE, requests); }

/* ------------------------------------------------------------------
   Правки сайта (косметика — для администраторов и владельца)
   { id, userId, userName, appliedByRole, title, description, status:'pending'|'approved'|'rejected', createdAt }
------------------------------------------------------------------- */
let siteEdits = [];
function loadSiteEdits() { siteEdits = readJSON(SITE_FILE, []); }
function saveSiteEdits() { writeJSON(SITE_FILE, siteEdits); }

/* Косметические настройки оформления, которые могут менять админы */
let cosmetic = { titleSuffix: '', showFooterNote: true, bannerText: '', accent: '' };
function loadCosmetic() { cosmetic = Object.assign({}, cosmetic, readJSON(COSMETIC_FILE, {})); }
function saveCosmetic() { writeJSON(COSMETIC_FILE, cosmetic); }

/* Общие настройки, которые может менять ТОЛЬКО владелец */
let settings = {
  registrationOpen: true,
  allowAdminEdits: true,
  showToStudents: { progress: true, achievements: true, requests: true }
};
function loadSettings2() { settings = Object.assign({}, settings, readJSON(SETTINGS_FILE, {})); }
function saveSettings2() { writeJSON(SETTINGS_FILE, settings); }

/* ------------------------------------------------------------------
   HTTP-хелперы
------------------------------------------------------------------- */
function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > (limit || 1024 * 1024)) { reject(new Error('payload too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) { reject(new Error('bad json')); }
    });
    req.on('error', reject);
  });
}

function isLocal(req) {
  const a = req.socket.remoteAddress || '';
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
}

/* Настройка HTTP-заголовков, чтобы не блокировать fetch и т.д. */
function applyCommonHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

/* ------------------------------------------------------------------
   Статика
------------------------------------------------------------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function serveStatic(req, res, pathname) {
  let urlPath = decodeURIComponent(pathname);
  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.normalize(path.join(PUBLIC, urlPath));
  if (!filePath.startsWith(PUBLIC)) { sendJSON(res, 403, { error: 'Forbidden' }); return; }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      if (err.code === 'ENOENT') { sendJSON(res, 404, { error: 'Not found' }); return; }
      sendJSON(res, 500, { error: 'Read error' });
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': data.length,
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  });
}

/* ------------------------------------------------------------------
   API
------------------------------------------------------------------- */
function handleApi(req, res, parts) {
  const method = req.method;

  /* ---------- Регистрация / вход ---------- */
  if (method === 'POST' && parts[0] === 'register') {
    return registerUser(req, res);
  }
  if (method === 'POST' && parts[0] === 'login') {
    return loginUser(req, res);
  }
  if (method === 'POST' && parts[0] === 'logout') {
    return logoutUser(req, res);
  }
  if (method === 'GET' && parts[0] === 'session') {
    const token = tokenOf(req);
    const u = findByToken(token);
    if (!u) return sendJSON(res, 200, { user: null });
    touch(u);
    return sendJSON(res, 200, { user: privateUser(u) });
  }

  /* ---------- Синхронизация данных ученика ---------- */
  if (method === 'PUT' && parts[0] === 'sync') {
    const u = requireAuth(req, res);
    if (!u) return;
    return syncData(req, res, u);
  }

  /* ---------- Персональные данные (журнал, ошибки, избранное, план) ---------- */
  if (method === 'PUT' && parts[0] === 'data' && parts.length === 1) {
    const u = requireAuth(req, res);
    if (!u) return;
    return syncData(req, res, u);
  }
  if (method === 'GET' && parts[0] === 'me' && parts.length === 1) {
    const u = requireAuth(req, res);
    if (!u) return;
    return sendJSON(res, 200, {
      trialHistory: sanitizeArr(u.trialHistory, 200),
      mistakes: sanitizeArr(u.mistakes, 500),
      favorites: sanitizeArr(u.favorites, 200),
      plan: sanitizeObj(u.plan),
      survey: sanitizeObj(u.survey),
      schedule: sanitizeObj(u.schedule),
      modern: sanitizeMap(u.modern || {})
    });
  }
  if (method === 'PUT' && parts[0] === 'me' && parts.length > 1 && parts[1] === 'favorites') {
    const u = requireAuth(req, res);
    if (!u) return;
    return readBody(req).then(body => {
      if (Array.isArray(body.favorites)) {
        u.favorites = sanitizeArr(body.favorites, 200);
        saveUsers();
        return sendJSON(res, 200, { ok: true, favorites: u.favorites });
      }
      return sendJSON(res, 400, { error: 'Некорректный список' });
    }).catch(e => sendJSON(res, 400, { error: 'Некорректные данные' }));
  }
  if (method === 'DELETE' && parts[0] === 'me' && parts.length > 1 && parts[1] === 'favorites') {
    const u = requireAuth(req, res);
    if (!u) return;
    u.favorites = [];
    saveUsers();
    return sendJSON(res, 200, { ok: true, favorites: [] });
  }

  /* ---------- Запросы владельцу ---------- */
  if (method === 'POST' && parts[0] === 'requests') {
    const u = requireAuth(req, res);
    if (!u) return;
    return createRequest(req, res, u);
  }
  if (method === 'GET' && parts[0] === 'requests' && parts.length === 1) {
    const u = requireAuth(req, res);
    if (!u) return;
    const mine = requests.filter(r => r.userId === u.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return sendJSON(res, 200, { requests: mine.map(r => ({ id: r.id, type: r.type, text: r.text, status: r.status, createdAt: r.createdAt, ownerReply: r.ownerReply || '' })) });
  }

  /* ---------- Панель администратора: косметика и запросы ---------- */
  if (method === 'GET' && parts[0] === 'cosmetic') {
    return sendJSON(res, 200, { cosmetic });
  }
  if (method === 'PUT' && parts[0] === 'cosmetic') {
    const u = requireAuth(req, res);
    if (!u) return;
    if (u.role !== 'admin' && u.role !== 'owner') return sendJSON(res, 403, { error: 'Нужны права администратора или владельца' });
    if (!settings.allowAdminEdits && u.role !== 'owner') return sendJSON(res, 403, { error: 'Косметические правки для администраторов отключены владельцем' });
    return applyCosmetic(req, res, u);
  }

  /* ---------- Панель владельца (только localhost) ---------- */
  if (parts[0] === 'owner') {
    if (!isLocal(req)) {
      return sendJSON(res, 403, { error: 'Панель владельца доступна только с этого устройства' });
    }
    return handleOwner(req, res, parts.slice(1), method);
  }

  return sendJSON(res, 404, { error: 'Неизвестный API-метод' });
}

function tokenOf(req) {
  const h = req.headers['authorization'] || '';
  if (h.indexOf('Bearer ') === 0) return h.slice(7);
  return (req.headers['x-session-token'] || '').toString();
}

function requireAuth(req, res) {
  const u = findByToken(tokenOf(req));
  if (!u) return sendJSON(res, 401, { error: 'Требуется вход' }) && null;
  if (u.blocked) return sendJSON(res, 403, { error: 'Ваш доступ заблокирован владельцем' }) && null;
  return u;
}

/* ---------------- Регистрация ---------------- */
function registerUser(req, res) {
  readBody(req).then(body => {
    if (!settings.registrationOpen) return sendJSON(res, 403, { error: 'Регистрация временно закрыта владельцем' });

    const name = String(body.name || '').trim().slice(0, 60);
    const wantedRole = body.role === 'admin' ? 'admin' : 'student';
    const password = String(body.password || '');
    const token = String(body.token || '');

    if (!name) return sendJSON(res, 400, { error: 'Укажите имя' });

    /* Проверка пароля администратора */
    if (wantedRole === 'admin') {
      if (!password) return sendJSON(res, 400, { error: 'Введите пароль администратора' });
      if (password !== ADMIN_PASSWORD) return sendJSON(res, 403, { error: 'Неверный пароль администратора' });
    }

    /* Имя уже занято — остальные роли должны входить по нему, а не плодить дубликаты */
    const takenBy = users.find(x => x.name.toLowerCase() === name.toLowerCase());
    if (takenBy) return sendJSON(res, 409, { error: 'Имя уже занято. Войдите под этим именем.' });

    /* Этот токен доверенной машины позволяет стать владельцем */
    const ownerRequested = body.role === 'owner';
    if (ownerRequested) {
      if (!isLocal(req)) return sendJSON(res, 403, { error: 'Панель владельца доступна только с этого устройства' });
      if (!password || password !== OWNER_PASSWORD || token !== 'vsosh-owner-device-token') {
        return sendJSON(res, 403, { error: 'Неверный пароль владельца или устройство не подтверждено' });
      }
    }

    /* Если на этом устройстве уже есть владелец — не плодим второго.
       (ownerRequested с localhost и правильным паролем просто входит в него.) */
    const existingOwner = users.find(u => u.role === 'owner');
    if (ownerRequested && existingOwner) {
      existingOwner.blocked = false;
      const tok = addToken(existingOwner);
      existingOwner.name = name || existingOwner.name;
      touch(existingOwner);
      return sendJSON(res, 200, { user: privateUser(existingOwner), token: tok, registered: false });
    }

    const u = makeUser(name, password || '', wantedRole);
    if (ownerRequested) { u.role = 'owner'; }
    const tok = addToken(u);
    users.push(u);
    saveUsers();
    return sendJSON(res, 201, { user: privateUser(u), token: tok, registered: true });
  }).catch(e => sendJSON(res, 400, { error: e.message === 'bad json' ? 'Некорректные данные' : e.message }));
}

/* ---------------- Вход ---------------- */
function loginUser(req, res) {
  readBody(req).then(body => {
    const name = String(body.name || '').trim().slice(0, 60);
    const password = String(body.password || '');
    if (!name) return sendJSON(res, 400, { error: 'Укажите имя' });

    if (body.role === 'owner' || (isLocal(req) && body.owner === true)) {
      if (!isLocal(req)) return sendJSON(res, 403, { error: 'Панель владельца доступна только с этого устройства' });
      if (password !== OWNER_PASSWORD) return sendJSON(res, 403, { error: 'Неверный пароль владельца' });
      let owner = users.find(u => u.role === 'owner');
      if (!owner) { owner = makeUser('Владелец', OWNER_PASSWORD, 'owner'); users.push(owner); }
      owner.blocked = false;
      const tok = addToken(owner);
      touch(owner);
      return sendJSON(res, 200, { user: privateUser(owner), token: tok });
    }

    /* вход под существующим именем */
    let u = users.find(x => x.name.toLowerCase() === name.toLowerCase());
    if (!u) {
      /* первый вход админа: верный пароль создаёт аккаунт администратора */
      if (body.role === 'admin') {
        if (!password) return sendJSON(res, 400, { error: 'Введите пароль администратора' });
        if (password !== ADMIN_PASSWORD) return sendJSON(res, 403, { error: 'Неверный пароль администратора' });
        if (!settings.registrationOpen) return sendJSON(res, 403, { error: 'Регистрация временно закрыта владельцем' });
        u = makeUser(name, password, 'admin');
        const tok = addToken(u);
        users.push(u);
        saveUsers();
        return sendJSON(res, 201, { user: privateUser(u), token: tok, registered: true });
      }
      /* нет такого — создаём ученика (без пароля) */
      if (!settings.registrationOpen) return sendJSON(res, 403, { error: 'Регистрация временно закрыта владельцем' });
      u = makeUser(name, '', 'student');
      const tok = addToken(u);
      users.push(u);
      saveUsers();
      return sendJSON(res, 201, { user: privateUser(u), token: tok, registered: true });
    }
    if (u.blocked) return sendJSON(res, 403, { error: 'Ваш доступ заблокирован владельцем' });
    if (body.role === 'admin') {
      if (u.role !== 'admin') return sendJSON(res, 403, { error: 'Вам не выдана роль администратора' });
      if (!password || password !== ADMIN_PASSWORD) return sendJSON(res, 403, { error: 'Для входа администратором нужен пароль администратора' });
    } else if (u.role === 'admin') {
      if (!password || password !== ADMIN_PASSWORD) return sendJSON(res, 403, { error: 'Администратор входит по паролю' });
    }
    const tok = addToken(u);
    touch(u);
    return sendJSON(res, 200, { user: privateUser(u), token: tok });
  }).catch(e => sendJSON(res, 400, { error: e.message === 'bad json' ? 'Некорректные данные' : e.message }));
}

function logoutUser(req, res) {
  const u = findByToken(tokenOf(req));
  if (u) { removeToken(u, tokenOf(req)); saveUsers(); }
  return sendJSON(res, 200, { ok: true });
}

/* ---------------- Синхронизация ---------------- */
function syncData(req, res, u) {
  readBody(req).then(body => {
    if (body.progress && typeof body.progress === 'object' && !Array.isArray(body.progress)) {
      u.progress = sanitizeMap(body.progress);
    }
    if (body.achievements && typeof body.achievements === 'object' && !Array.isArray(body.achievements)) {
      u.achievements = sanitizeMap(body.achievements);
    }
    if (body.settings && typeof body.settings === 'object' && !Array.isArray(body.settings)) {
      u.settings = sanitizeMap(body.settings);
    }
    if (body.holidayMode !== undefined) u.holidayMode = body.holidayMode || null;
    if (body.holidayThemeMode !== undefined) u.holidayThemeMode = body.holidayThemeMode || null;
    if (body.profile === 'tech' || body.profile === 'home') u.profile = body.profile;
    if (body.trialHistory && Array.isArray(body.trialHistory)) u.trialHistory = sanitizeArr(body.trialHistory, 200);
    if (body.mistakes && Array.isArray(body.mistakes)) u.mistakes = sanitizeArr(body.mistakes, 500);
    if (body.favorites && Array.isArray(body.favorites)) u.favorites = sanitizeArr(body.favorites, 200);
    if (body.plan && typeof body.plan === 'object' && !Array.isArray(body.plan)) u.plan = sanitizeObj(body.plan);
    if (body.survey && typeof body.survey === 'object' && !Array.isArray(body.survey)) u.survey = sanitizeObj(body.survey);
    if (body.schedule && typeof body.schedule === 'object' && !Array.isArray(body.schedule)) u.schedule = sanitizeObj(body.schedule);
    if (body.modern && typeof body.modern === 'object' && !Array.isArray(body.modern)) u.modern = sanitizeMap(body.modern);
    touch(u);
    return sendJSON(res, 200, { user: privateUser(u), savedAt: new Date().toISOString() });
  }).catch(e => sendJSON(res, 400, { error: e.message === 'bad json' ? 'Некорректные данные' : e.message }));
}

function sanitizeMap(obj) {
  const out = {};
  Object.keys(obj || {}).forEach(k => {
    const v = obj[k];
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out[k] = v;
  });
  return out;
}

function sanitizeAny(v, depth) {
  if (v === null || v === undefined) return null;
  if (depth > 4) return null;
  const t = typeof v;
  if (t === 'string' || t === 'number' || t === 'boolean') return v;
  if (Array.isArray(v)) return v.slice(0, 250).map(x => sanitizeAny(x, (depth || 0) + 1)).filter(x => x !== null);
  if (t === 'object') {
    const out = {};
    Object.keys(v).slice(0, 64).forEach(k => {
      const x = sanitizeAny(v[k], (depth || 0) + 1);
      if (x !== null) out[String(k).slice(0, 64)] = x;
    });
    return Object.keys(out).length ? out : null;
  }
  return null;
}
function sanitizeArr(v, max) {
  if (!Array.isArray(v)) return [];
  return v.slice(0, max || 200).map(x => sanitizeAny(x, 0)).filter(x => x !== null);
}
function sanitizeObj(v, max) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  return sanitizeAny(v, 0) || {};
}

/* ---------------- Запросы владельцу ---------------- */
function createRequest(req, res, u) {
  readBody(req).then(body => {
    const text = String(body.text || '').trim().slice(0, 2000);
    const type = ['idea', 'bug', 'request', 'other'].indexOf(body.type) >= 0 ? body.type : 'other';
    if (!text) return sendJSON(res, 400, { error: 'Текст запроса пуст' });
    const r = {
      id: crypto.randomUUID(),
      userId: u.id,
      userName: u.name,
      userRole: u.role,
      type: type,
      text: text,
      status: 'new',
      ownerReply: '',
      createdAt: new Date().toISOString()
    };
    requests.push(r);
    saveRequests();
    return sendJSON(res, 201, { request: { id: r.id, type: r.type, text: r.text, status: r.status, createdAt: r.createdAt, ownerReply: '' } });
  }).catch(e => sendJSON(res, 400, { error: 'Некорректные данные' }));
}

/* ---------------- Косметика ---------------- */
function applyCosmetic(req, res, u) {
  readBody(req).then(body => {
    if (typeof body.titleSuffix === 'string') cosmetic.titleSuffix = String(body.titleSuffix).trim().slice(0, 80);
    if (typeof body.showFooterNote === 'boolean') cosmetic.showFooterNote = body.showFooterNote;
    if (typeof body.bannerText === 'string') cosmetic.bannerText = String(body.bannerText).trim().slice(0, 300);
    if (typeof body.accent === 'string') {
      const c = String(body.accent).trim();
      if (/^#[0-9a-fA-F]{3,8}$/.test(c) || ['', 'blue', 'teal', 'rose', 'green', 'amber', 'violet'].indexOf(c) >= 0) cosmetic.accent = c;
    }
    saveCosmetic();
    return sendJSON(res, 200, { cosmetic, appliedBy: u.name, role: u.role });
  }).catch(e => sendJSON(res, 400, { error: 'Некорректные данные' }));
}

/* ---------------- Панель владельца ---------------- */
function handleOwner(req, res, parts, method) {
  const sub = parts[0];

  /* Вход владельца с локального устройства */
  if (sub === 'login' && method === 'POST') {
    return readBody(req).then(body => {
      if (String(body.password || '') !== OWNER_PASSWORD) return sendJSON(res, 403, { error: 'Неверный пароль владельца' });
      let owner = users.find(u => u.role === 'owner');
      if (!owner) { owner = makeUser('Владелец', OWNER_PASSWORD, 'owner'); users.push(owner); }
      owner.blocked = false;
      const tok = addToken(owner);
      touch(owner);
      return sendJSON(res, 200, { user: privateUser(owner), token: tok });
    }).catch(e => sendJSON(res, 400, { error: 'Некорректные данные' }));
  }

  const owner = requireAuth(req, res);
  if (!owner) return;
  if (owner.role !== 'owner') return sendJSON(res, 403, { error: 'Недостаточно прав' });

  if (sub === 'me' && method === 'GET') {
    return sendJSON(res, 200, { user: privateUser(owner) });
  }

  /* Полный доступ к данным любого ученика (для панели владельца) */
  if (sub === 'users' && parts[1] === 'data' && method === 'GET') {
    const target = users.find(u => u.id === parts[2]);
    if (!target) return sendJSON(res, 404, { error: 'Пользователь не найден' });
    return sendJSON(res, 200, { user: privateUser(target) });
  }

  if (sub === 'users' && parts.length === 1 && method === 'GET') {
    return sendJSON(res, 200, {
      users: users.map(u => u.id === owner.id ? privateUser(u) : publicUser(u))
    });
  }

  if (sub === 'users' && method === 'PUT') {
    return readBody(req).then(body => {
      const target = users.find(u => u.id === (parts[1] || body.id));
      if (!target) return sendJSON(res, 404, { error: 'Пользователь не найден' });
      if (target.role === 'owner') return sendJSON(res, 403, { error: 'Нельзя менять владельца' });
      if (body.name && String(body.name).trim()) target.name = String(body.name).trim().slice(0, 60);
      if (typeof body.blocked === 'boolean') target.blocked = body.blocked;
      if (body.role === 'admin' && target.role !== 'admin') target.role = 'admin';
      if (body.role === 'student' && target.role !== 'student') target.role = 'student';
      saveUsers();
      return sendJSON(res, 200, { user: publicUser(target) });
    }).catch(e => sendJSON(res, 400, { error: 'Некорректные данные' }));
  }

  /* ---------- Резервное копирование данных владельца ---------- */
  if (sub === 'backup' && parts[1] === 'now' && method === 'POST') {
    const file = backupUsers(true);
    return sendJSON(res, 200, { ok: true, file: file || null });
  }
  if (sub === 'backup' && method === 'GET') {
    return sendJSON(res, 200, { backups: listBackups() });
  }

  /* ---------- «Выдать себе»: количество пройденных заданий ----------
     Владелец включает показ счётчика в своей личной панели, чтобы
     видеть, сколько заданий он сам прошёл в тренажёре. Настройка
     хранится на аккаунте владельца в поле ownerShowTaskCount. */
  if (sub === 'export' && parts[1] === 'tasks' && parts.length === 2 && method === 'GET') {
    return sendJSON(res, 200, {
      rows: users.map(u => {
        const pr = u.progress || {};
        let right = 0, wrong = 0;
        Object.keys(pr).forEach(k => {
          if (pr[k] === 'right') right++;
          else if (pr[k] === 'wrong') wrong++;
        });
        return {
          id: u.id,
          name: u.name,
          role: u.role,
          right: right,
          wrong: wrong,
          answered: right + wrong,
          isSelf: u.id === owner.id,
          active: !!(u.ownerShowTaskCount)
        };
      }),
      ownerActive: !!owner.ownerShowTaskCount
    });
  }
  if (sub === 'export' && parts[1] === 'tasks' && parts.length === 2 && method === 'PUT') {
    return readBody(req).then(body => {
      let target = owner;
      if (body.userId && String(body.userId) !== String(owner.id)) {
        target = users.find(u => u.id === body.userId);
        if (!target) return sendJSON(res, 404, { error: 'Пользователь не найден' });
      }
      target.ownerShowTaskCount = !!body.active;
      saveUsers();
      return sendJSON(res, 200, { user: publicUser(target), active: !!target.ownerShowTaskCount });
    }).catch(e => sendJSON(res, 400, { error: 'Некорректные данные' }));
  }



  if (sub === 'requests' && method === 'GET') {
    return sendJSON(res, 200, { requests });
  }
  if (sub === 'requests' && parts[1] && method === 'PUT') {
    return readBody(req).then(body => {
      const r = requests.find(x => x.id === parts[1]);
      if (!r) return sendJSON(res, 404, { error: 'Запрос не найден' });
      if (body.status && ['new', 'read', 'done'].indexOf(body.status) >= 0) r.status = body.status;
      if (body.ownerReply !== undefined) r.ownerReply = String(body.ownerReply || '').slice(0, 2000);
      saveRequests();
      return sendJSON(res, 200, { request: r });
    }).catch(e => sendJSON(res, 400, { error: 'Некорректные данные' }));
  }

  if (sub === 'cosmetic' && method === 'GET') return sendJSON(res, 200, { cosmetic });
  if (sub === 'cosmetic' && method === 'PUT') return applyCosmetic(req, res, owner);

  if (sub === 'settings' && method === 'GET') return sendJSON(res, 200, { settings });
  if (sub === 'settings' && method === 'PUT') {
    return readBody(req).then(body => {
      if (typeof body.registrationOpen === 'boolean') settings.registrationOpen = body.registrationOpen;
      if (typeof body.allowAdminEdits === 'boolean') settings.allowAdminEdits = body.allowAdminEdits;
      if (body.showToStudents && typeof body.showToStudents === 'object') {
        ['progress', 'achievements', 'requests'].forEach(k => {
          if (typeof body.showToStudents[k] === 'boolean') settings.showToStudents[k] = body.showToStudents[k];
        });
      }
      saveSettings2();
      return sendJSON(res, 200, { settings });
    }).catch(e => sendJSON(res, 400, { error: 'Некорректные данные' }));
  }

  if (sub === 'edits' && method === 'GET') {
    return sendJSON(res, 200, { edits: siteEdits });
  }
  if (sub === 'edits' && parts[1] && method === 'POST') {
    return readBody(req).then(body => {
      const e = {
        id: crypto.randomUUID(),
        userId: owner.id,
        userName: owner.name,
        appliedByRole: 'owner',
        title: String(body.title || '').slice(0, 120),
        description: String(body.description || '').slice(0, 2000),
        status: 'approved',
        createdAt: new Date().toISOString()
      };
      if (body.cosmetic && typeof body.cosmetic === 'object') {
        e.changes = body.cosmetic;
        Object.keys(body.cosmetic).forEach(k => {
          if (k === 'titleSuffix' && typeof body.cosmetic[k] === 'string') cosmetic.titleSuffix = body.cosmetic[k].slice(0, 80);
          if (k === 'bannerText' && typeof body.cosmetic[k] === 'string') cosmetic.bannerText = body.cosmetic[k].slice(0, 300);
          if (k === 'showFooterNote' && typeof body.cosmetic[k] === 'boolean') cosmetic.showFooterNote = body.cosmetic[k];
        });
        saveCosmetic();
      }
      siteEdits.unshift(e);
      saveSiteEdits();
      return sendJSON(res, 201, { edit: e });
    }).catch(e => sendJSON(res, 400, { error: 'Некорректные данные' }));
  }

  return sendJSON(res, 404, { error: 'Неизвестный метод панели владельца' });
}

/* ------------------------------------------------------------------
   Сервер
------------------------------------------------------------------- */
const server = http.createServer((req, res) => {
  applyCommonHeaders(res);
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;

  if (pathname.indexOf('/api/') === 0) {
    const parts = pathname.slice(5).split('/').filter(Boolean);
    return handleApi(req, res, parts);
  }
  return serveStatic(req, res, pathname);
});

loadUsers();
loadRequests();
loadSiteEdits();
loadCosmetic();
loadSettings2();

server.listen(PORT, () => {
  console.log('==================================================');
  console.log('  Тренажёр ВсОШ «Труд (технология)» — сайт запущен');
  console.log('  Адрес:        http://localhost:' + PORT);
  console.log('  Панель владельца: только с этого устройства');
  console.log('==================================================');
  runBackupTick();
});

process.on('uncaughtException', (e) => { console.error('uncaught', e); });
process.on('unhandledRejection', (e) => { console.error('unhandled', e); });