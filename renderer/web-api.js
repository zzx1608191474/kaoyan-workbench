// 浏览器 / Android PWA 适配层：当不在 Electron（window.api 未注入）时提供等价能力
// 离线优先存入 localStorage，通过 Supabase REST 同步，直连 DeepSeek 兼容接口
(function () {
  if (window.api) return;

  const STORE_KEY = 'kaoyan_workbench_store_v1';
  const BACKUP_KEY = 'kaoyan_workbench_backup_latest';
  let _lastLoadWarning = '';
  let _ocrWorker = null;
  let _ocrBusy = false;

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

  function readLocalStore() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return normalizeStore(null);
      return normalizeStore(JSON.parse(raw));
    } catch (err) {
      console.error('web storeGet error:', err);
      try {
        const bad = localStorage.getItem(STORE_KEY);
        if (bad) localStorage.setItem('kaoyan_workbench_corrupt_' + Date.now(), bad);
        const backup = localStorage.getItem(BACKUP_KEY);
        if (backup) {
          _lastLoadWarning = '本地缓存数据损坏，已尝试从最近备份恢复。';
          return normalizeStore(JSON.parse(backup));
        }
        _lastLoadWarning = '本地缓存数据损坏，已备份并使用空状态启动，请从云端同步或导入备份。';
      } catch (_) {
        _lastLoadWarning = '本地缓存读取失败，请检查浏览器存储空间或从云端同步。';
      }
      return normalizeStore(null);
    }
  }

  function writeLocalStore(store) {
    try {
      const prev = localStorage.getItem(STORE_KEY);
      const serialized = JSON.stringify(store);
      localStorage.setItem(STORE_KEY, serialized);
      if (prev) {
        try { localStorage.setItem(BACKUP_KEY, prev); } catch (_) { /* 空间紧张时忽略冗余备份 */ }
      }
      return true;
    } catch (err) {
      console.error('web storeSave error:', err);
      return false;
    }
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        if (window.Tesseract) return resolve();
        existing.addEventListener('load', resolve, { once: true });
        existing.addEventListener('error', () => reject(new Error('OCR 组件加载失败')), { once: true });
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = resolve;
      s.onerror = () => reject(new Error('无法加载 OCR 组件，请检查网络或直接粘贴文字'));
      document.head.appendChild(s);
    });
  }

  window.api = {
    isWeb: true,

    async clipboardWrite(text) {
      const str = String(text || '');
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(str);
          return true;
        }
      } catch (_) { /* fallback below */ }
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } finally { ta.remove(); }
      return true;
    },

    async storeGet() {
      return readLocalStore();
    },

    async storeLastWarning() {
      const msg = _lastLoadWarning;
      _lastLoadWarning = '';
      return msg;
    },

    async storeSave(store) {
      return writeLocalStore(store);
    },

    async aiChat(config, messages, format) {
      const base = ((config && config.baseUrl) || 'https://api.deepseek.com').replace(/\/+$/, '');
      const url = base.endsWith('/chat/completions') ? base : base + '/chat/completions';
      const structured = format !== 'text';
      const body = {
        model: (config && config.model) || 'deepseek-chat',
        messages,
        temperature: 0.4,
        max_tokens: structured ? 4096 : 1200
      };
      if (structured) body.response_format = { type: 'json_object' };

      for (let attempt = 0; attempt < (structured ? 2 : 1); attempt++) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 60000);
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer ' + ((config && config.apiKey) || '')
            },
            body: JSON.stringify(body),
            signal: controller.signal
          });
          if (!res.ok) {
            const detail = await res.text().catch(() => '');
            throw new Error('AI 请求失败 ' + res.status + ': ' + detail.slice(0, 300));
          }
          const json = await res.json();
          const choice = json.choices && json.choices[0];
          if (choice && choice.finish_reason === 'length') throw new Error('AI 回复过长，被接口截断');
          const content = choice && choice.message && choice.message.content;
          if (typeof content === 'string' && content.trim()) return content.trim();
        } finally {
          clearTimeout(timer);
        }
      }
      throw new Error('AI 接口没有返回内容');
    },

    async supabasePull(config) {
      const { url, anonKey } = config || {};
      if (!url || !anonKey) throw new Error('未配置 Supabase');
      const base = url.replace(/\/+$/, '');
      const headers = { 'apikey': anonKey, 'Content-Type': 'application/json' };
      if (!String(anonKey).startsWith('sb_')) headers['Authorization'] = 'Bearer ' + anonKey;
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
    },

    async supabasePush(config, rows) {
      const { url, anonKey } = config || {};
      if (!url || !anonKey) throw new Error('未配置 Supabase');
      const base = url.replace(/\/+$/, '');
      const headers = {
        'apikey': anonKey,
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates'
      };
      if (!String(anonKey).startsWith('sb_')) headers['Authorization'] = 'Bearer ' + anonKey;
      for (const [table, list] of Object.entries(rows || {})) {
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
    },

    async supabaseDelete(config, table, ids) {
      const { url, anonKey } = config || {};
      if (!url || !anonKey) throw new Error('未配置 Supabase');
      if (!['events', 'schedule'].includes(table)) throw new Error('不支持删除该表：' + table);
      const cleanIds = (Array.isArray(ids) ? ids : []).filter(id => /^[0-9a-f-]{36}$/i.test(String(id || '')));
      if (!cleanIds.length) return true;
      const base = url.replace(/\/+$/, '');
      const headers = { 'apikey': anonKey, 'Content-Type': 'application/json' };
      if (!String(anonKey).startsWith('sb_')) headers['Authorization'] = 'Bearer ' + anonKey;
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
    },

    notify(title, body) {
      try {
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification(title, { body, icon: 'assets/icon-192.png' });
        }
      } catch (_) {}
    },

    async ocrRecognize(imageDataUrl, onProgress) {
      if (_ocrBusy) throw new Error('正在识别中，请稍候');
      _ocrBusy = true;
      try {
        if (!navigator.onLine && !_ocrWorker) {
          throw new Error('当前处于离线状态，首次识别需联网加载 OCR 模型，可先手动粘贴文字');
        }
        if (!_ocrWorker) {
          if (onProgress) onProgress({ status: '正在加载 OCR 引擎…', progress: 0.05 });
          await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
          _ocrWorker = await window.Tesseract.createWorker('chi_sim+eng', 1, {
            logger: (m) => { if (onProgress) onProgress({ status: m.status || '', progress: m.progress || 0 }); }
          });
        }
        if (onProgress) onProgress({ status: 'recognizing text', progress: 0.5 });
        const { data } = await _ocrWorker.recognize(imageDataUrl);
        return (data && data.text) || '';
      } finally {
        _ocrBusy = false;
      }
    }
  };
})();
