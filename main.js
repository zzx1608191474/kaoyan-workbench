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
  meta: { lastSyncAt: 0, seededAt: 0 }
};

app.setAppUserModelId('com.workbench.kaoyan');

// ---------- 本地存储（离线优先） ----------
function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readStore() {
  try {
    ensureDataDir();
    if (!fs.existsSync(STORE_PATH)) return JSON.parse(JSON.stringify(EMPTY_STORE));
    const data = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    return {
      ...JSON.parse(JSON.stringify(EMPTY_STORE)),
      ...data,
      settings: {
        ...EMPTY_STORE.settings,
        ...(data.settings || {}),
        supabase: { ...EMPTY_STORE.settings.supabase, ...((data.settings || {}).supabase || {}) },
        ai: { ...EMPTY_STORE.settings.ai, ...((data.settings || {}).ai || {}) }
      },
      meta: { ...EMPTY_STORE.meta, ...(data.meta || {}) }
    };
  } catch (err) {
    console.error('readStore error:', err);
    return JSON.parse(JSON.stringify(EMPTY_STORE));
  }
}

function writeStore(store) {
  ensureDataDir();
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

// ---------- IPC ----------
ipcMain.handle('clipboard:write', (e, text) => {
  clipboard.writeText(String(text || ''));
  return true;
});

ipcMain.handle('store:get', () => readStore());

ipcMain.handle('store:save', (e, store) => {
  try { return writeStore(store); }
  catch (err) { console.error('store:save error:', err); return false; }
});

// AI 对话（OpenAI 兼容接口，默认 DeepSeek）
ipcMain.handle('ai:chat', async (e, { config, messages }) => {
  const base = (config.baseUrl || 'https://api.deepseek.com').replace(/\/+$/, '');
  const url = base.endsWith('/chat/completions') ? base : base + '/chat/completions';
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + (config.apiKey || '')
    },
    body: JSON.stringify({
      model: config.model || 'deepseek-chat',
      messages,
      temperature: 0.4,
      response_format: { type: 'json_object' }
    })
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error('AI 请求失败 ' + res.status + ': ' + text.slice(0, 300));
  }
  const json = await res.json();
  return json.choices && json.choices[0] && json.choices[0].message
    ? json.choices[0].message.content
    : '';
});

// Supabase 拉取（返回各表全部行）
ipcMain.handle('supabase:pull', async (e, config) => {
  const { url, anonKey } = config;
  if (!url || !anonKey) throw new Error('未配置 Supabase');
  const base = url.replace(/\/+$/, '');
  const headers = {
    'apikey': anonKey,
    'Authorization': 'Bearer ' + anonKey,
    'Content-Type': 'application/json'
  };
  const tables = ['profiles', 'core_tasks', 'tasks', 'day_logs', 'events', 'schedule'];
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
  const headers = {
    'apikey': anonKey,
    'Authorization': 'Bearer ' + anonKey,
    'Content-Type': 'application/json',
    'Prefer': 'resolution=merge-duplicates'
  };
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
