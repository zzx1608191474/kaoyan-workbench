// 考研工作台 · Electron 主进程
// 职责：窗口管理、本地 JSON 存储（离线优先）、DeepSeek 调用、Supabase 同步
const { app, BrowserWindow, ipcMain, Notification, shell, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');

// Windows 上禁用 GPU 加速，避免黑屏
app.disableHardwareAcceleration();

let mainWindow = null;
let _ocrWorker = null;   // tesseract 识别 worker（懒加载）
let _ocrBusy = false;    // 防止并发识别

const ICON_PATH = path.join(__dirname, 'assets', 'icon.png');
const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const MAX_BACKUPS = 7;

let _lastLoadWarning = '';

// 空状态（首次运行时返回，也是字段兜底）
const EMPTY_STORE = {
  profile: null,
  settings: {
    supabase: { url: '', anonKey: '' },
    ai: { baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat', apiKey: '' }
  },
  coreTasks: [],
  tasks: [],
  dayLogs: [],
  events: [],
  schedule: [],
  planningChat: [],
  study: {},
  meta: { lastSyncAt: 0, seededAt: 0, plannedDates: {} }
};

app.setAppUserModelId('com.workbench.kaoyan');

// ---------- 本地存储（离线优先） ----------
function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function normalizeStore(data) {
  const base = JSON.parse(JSON.stringify(EMPTY_STORE));
  const raw = data && typeof data === 'object' ? data : {};
  return {
    ...base,
    ...raw,
    settings: {
      ...base.settings,
      ...(raw.settings || {}),
      supabase: { ...base.settings.supabase, ...((raw.settings || {}).supabase || {}) },
      ai: { ...base.settings.ai, ...((raw.settings || {}).ai || {}) }
    },
    coreTasks: Array.isArray(raw.coreTasks) ? raw.coreTasks : [],
    tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
    dayLogs: Array.isArray(raw.dayLogs) ? raw.dayLogs : [],
    events: Array.isArray(raw.events) ? raw.events : [],
    schedule: Array.isArray(raw.schedule) ? raw.schedule : [],
    planningChat: Array.isArray(raw.planningChat) ? raw.planningChat : [],
    study: raw.study && typeof raw.study === 'object' ? raw.study : {},
    meta: {
      ...base.meta,
      ...(raw.meta || {}),
      plannedDates: raw.meta && raw.meta.plannedDates && typeof raw.meta.plannedDates === 'object'
        ? raw.meta.plannedDates : {}
    }
  };
}

function backupDailyStore() {
  try {
    if (!fs.existsSync(STORE_PATH)) return;
    if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const now = new Date();
    const day = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    const dailyPath = path.join(BACKUP_DIR, `store-${day}.json`);
    if (!fs.existsSync(dailyPath)) {
      fs.copyFileSync(STORE_PATH, dailyPath);
    }
    const files = fs.readdirSync(BACKUP_DIR)
      .filter(name => /^store-\d{4}-\d{2}-\d{2}\.json$/.test(name))
      .sort();
    while (files.length > MAX_BACKUPS) {
      const oldest = files.shift();
      try { fs.unlinkSync(path.join(BACKUP_DIR, oldest)); } catch (_) {}
    }
  } catch (err) {
    console.error('backupDailyStore error:', err);
  }
}

function tryRestoreLatestBackup() {
  try {
    if (!fs.existsSync(BACKUP_DIR)) return null;
    const files = fs.readdirSync(BACKUP_DIR)
      .filter(name => /^store-\d{4}-\d{2}-\d{2}\.json$/.test(name))
      .sort()
      .reverse();
    for (const name of files) {
      try {
        const parsed = JSON.parse(fs.readFileSync(path.join(BACKUP_DIR, name), 'utf8'));
        return { data: parsed, name };
      } catch (_) {}
    }
  } catch (_) {}
  return null;
}

function readStore() {
  try {
    ensureDataDir();
    if (!fs.existsSync(STORE_PATH)) return normalizeStore(null);
    const data = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    return normalizeStore(data);
  } catch (err) {
    console.error('readStore error:', err);
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const corruptPath = path.join(DATA_DIR, `store.corrupt-${stamp}.json`);
      if (fs.existsSync(STORE_PATH)) fs.renameSync(STORE_PATH, corruptPath);
      const restored = tryRestoreLatestBackup();
      if (restored) {
        _lastLoadWarning = `本地数据文件损坏，已备份至 ${path.basename(corruptPath)}，并从 ${restored.name} 恢复。`;
        return normalizeStore(restored.data);
      }
      _lastLoadWarning = `本地数据文件损坏，已备份至 ${path.basename(corruptPath)}，当前使用空状态启动，请尽快从导出备份恢复。`;
    } catch (backupErr) {
      console.error('corrupt backup error:', backupErr);
      _lastLoadWarning = '本地数据文件损坏且无法自动备份，请手动检查 data/store.json。';
    }
    return normalizeStore(null);
  }
}

function writeStore(store) {
  ensureDataDir();
  backupDailyStore();
  const tmp = STORE_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, STORE_PATH);
  return true;
}

// ---------- 窗口 ----------
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 960,
    minHeight: 620,
    backgroundColor: '#f5f7fb',
    title: '考研工作台',
    icon: ICON_PATH,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  // 允许摄像头（拍照识别用）
  mainWindow.webContents.session.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'media' || permission === 'videoCapture');
  });

  // Electron 30+ 的 console-message 事件签名变为 (event, details)，兼容新旧两种
  mainWindow.webContents.on('console-message', (e, ...args) => {
    let level = '', message = '';
    if (args.length === 1 && args[0] && typeof args[0] === 'object') {
      level = args[0].level; message = args[0].message;
    } else {
      level = args[0]; message = args[1];
    }
    console.log('[renderer]', level, message);
  });
  mainWindow.webContents.on('render-process-gone', (e, details) => {
    console.error('[render-process-gone]', JSON.stringify(details));
  });
  mainWindow.webContents.on('did-fail-load', (e, code, desc, url) => {
    console.error('[did-fail-load]', code, desc, url);
  });

  // 外链一律用系统浏览器打开
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) { mainWindow.show(); mainWindow.focus(); }
  });

  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  if (_ocrWorker) {
    const worker = _ocrWorker;
    _ocrWorker = null;
    try { worker.terminate().catch(() => {}); } catch (_) {}
  }
});

// ---------- IPC ----------
ipcMain.handle('clipboard:write', (e, text) => {
  clipboard.writeText(String(text || ''));
  return true;
});

ipcMain.handle('store:get', () => readStore());

ipcMain.handle('store:lastWarning', () => {
  const msg = _lastLoadWarning;
  _lastLoadWarning = '';
  return msg;
});

ipcMain.handle('store:save', (e, store) => {
  try { return writeStore(store); }
  catch (err) { console.error('store:save error:', err); return false; }
});

// AI 对话（OpenAI 兼容接口，默认 DeepSeek）
ipcMain.handle('ai:chat', async (_event, { config, messages, format }) => {
  const base = (config.baseUrl || 'https://api.deepseek.com').replace(/\/+$/, '');
  const url = base.endsWith('/chat/completions') ? base : base + '/chat/completions';
  const structured = format !== 'text';
  const body = {
    model: config.model || 'deepseek-chat',
    messages,
    temperature: 0.4,
    max_tokens: structured ? 4096 : 1200
  };
  if (structured) body.response_format = { type: 'json_object' };

  // JSON mode can return an empty completion even when the HTTP request succeeds.
  // 每次尝试独立创建超时信号，避免第一次耗时过长导致重试立刻超时
  for (let attempt = 0; attempt < (structured ? 2 : 1); attempt++) {
    const signal = AbortSignal.timeout(60000);
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + (config.apiKey || '')
      },
      body: JSON.stringify(body),
      signal
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error('AI 请求失败 ' + res.status + ': ' + detail.slice(0, 300));
    }
    const json = await res.json();
    const choice = json.choices?.[0];
    if (choice?.finish_reason === 'length') throw new Error('AI 回复过长，被接口截断');
    const content = choice?.message?.content;
    if (typeof content === 'string' && content.trim()) return content.trim();
  }
  throw new Error('AI 接口没有返回内容');
});

function supabaseHeaders(anonKey, extra = {}) {
  const headers = {
    'apikey': anonKey,
    'Content-Type': 'application/json',
    ...extra
  };
  // 新版 sb_publishable_ / sb_secret_ 不是 JWT，不能放进 Authorization: Bearer
  if (!String(anonKey || '').startsWith('sb_')) {
    headers['Authorization'] = 'Bearer ' + anonKey;
  }
  return headers;
}

// Supabase 拉取（返回各表全部行）
ipcMain.handle('supabase:pull', async (e, config) => {
  const { url, anonKey } = config;
  if (!url || !anonKey) throw new Error('未配置 Supabase');
  const base = url.replace(/\/+$/, '');
  const headers = supabaseHeaders(anonKey);
  const tables = ['profiles', 'core_tasks', 'tasks', 'day_logs', 'events', 'schedule', 'app_state'];
  const result = {};
  for (const t of tables) {
    const res = await fetch(base + '/rest/v1/' + t + '?select=*', { headers });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error('拉取 ' + t + ' 失败 ' + res.status + ': ' + text.slice(0, 200));
    }
    result[t] = await res.json();
  }
  return result;
});

// Supabase 写入（按主键 upsert）
ipcMain.handle('supabase:push', async (e, { config, rows }) => {
  const { url, anonKey } = config;
  if (!url || !anonKey) throw new Error('未配置 Supabase');
  const base = url.replace(/\/+$/, '');
  const headers = supabaseHeaders(anonKey, { 'Prefer': 'resolution=merge-duplicates' });
  for (const [table, list] of Object.entries(rows)) {
    if (!list || list.length === 0) continue;
    const res = await fetch(base + '/rest/v1/' + table, {
      method: 'POST',
      headers,
      body: JSON.stringify(list)
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error('写入 ' + table + ' 失败 ' + res.status + ': ' + text.slice(0, 200));
    }
  }
  return true;
});

// Supabase 删除（按主键批量删除，用于清除已被替换或移除的 events / schedule）
ipcMain.handle('supabase:delete', async (e, { config, table, ids }) => {
  const { url, anonKey } = config;
  if (!url || !anonKey) throw new Error('未配置 Supabase');
  if (!['events', 'schedule'].includes(table)) throw new Error('不支持删除该表：' + table);
  const cleanIds = (Array.isArray(ids) ? ids : []).filter(id => /^[0-9a-f-]{36}$/i.test(String(id || '')));
  if (!cleanIds.length) return true;
  const base = url.replace(/\/+$/, '');
  const headers = supabaseHeaders(anonKey);
  for (let i = 0; i < cleanIds.length; i += 50) {
    const chunk = cleanIds.slice(i, i + 50);
    const res = await fetch(base + '/rest/v1/' + table + '?id=in.(' + chunk.join(',') + ')', {
      method: 'DELETE',
      headers
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error('删除 ' + table + ' 失败 ' + res.status + ': ' + text.slice(0, 200));
    }
  }
  return true;
});

// 系统通知
ipcMain.on('notify', (e, { title, body }) => {
  if (Notification.isSupported()) {
    new Notification({ title, body, icon: ICON_PATH, silent: true }).show();
  }
});

// ---------- OCR 拍照识别（tesseract.js，主进程内跑） ----------
// 懒加载中文+英文识别 worker；首次会联网下载 traineddata（约十几 MB），之后走缓存
async function getOcrWorker(send) {
  if (_ocrWorker) return _ocrWorker;
  const { createWorker } = require('tesseract.js');
  // 模型缓存放到 data/ 下，避免污染项目根目录（data/ 已加入 .gitignore）
  const cachePath = path.join(DATA_DIR, 'ocr-cache');
  fs.mkdirSync(cachePath, { recursive: true });
  _ocrWorker = await createWorker('chi_sim+eng', 1, {
    cachePath,
    logger: (m) => { if (send) send({ status: m.status || '', progress: m.progress || 0 }); }
  });
  return _ocrWorker;
}

ipcMain.handle('ocr:recognize', async (e, imageDataUrl) => {
  if (_ocrBusy) throw new Error('正在识别中，请稍候');
  _ocrBusy = true;
  const send = (p) => { try { e.sender.send('ocr:progress', p); } catch (_) {} };
  try {
    const worker = await getOcrWorker(send);
    send({ status: 'recognizing text' });
    const { data } = await worker.recognize(imageDataUrl);
    return (data && data.text) || '';
  } finally {
    _ocrBusy = false;
  }
});
