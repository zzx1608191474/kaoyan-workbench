// 学习工作台 · 全局命名空间 + 状态管理 + 工具函数（第一个加载）
const WB = {};

WB.state = null;            // 内存中的完整数据
let _saveTimer = null;
let _currentView = 'today';

// ---------- 工具函数 ----------
WB.uid = function () {
  try { return crypto.randomUUID(); } catch (e) { /* fallthrough */ }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

WB.today = function () { return WB.dateStr(new Date()); };

WB.dateStr = function (d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
};

WB.addDays = function (dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return WB.dateStr(new Date(y, m - 1, d + n));
};

WB.now = function () { return Date.now(); };

WB.weekdayCN = function (dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(y, m - 1, d).getDay()];
};

// 1=周一 .. 7=周日
WB.weekday = function (dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const w = new Date(y, m - 1, d).getDay();
  return w === 0 ? 7 : w;
};

WB.toMin = function (t) {
  const [h, m] = String(t || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
WB.toHHMM = function (min) {
  return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
};

// 某天课表（按 weekday 匹配）
WB.classesFor = function (date) {
  const wd = WB.weekday(date);
  return (WB.state.schedule || []).filter(c => c.weekday === wd);
};

// 某天可用于自习的分钟数（用户设定的每日目标时长，默认 120 分钟 = 2 小时，轻量）
WB.availableMinutes = function (date) {
  const daily = (WB.state.profile && WB.state.profile.dailyMinutes) || 120;
  return Math.max(60, daily);
};

// 是否休息日（每周固定一天，默认周日 weekday=7）
WB.isRestDay = function (date) {
  const rest = (WB.state.profile && WB.state.profile.restDay) || 7;
  return WB.weekday(date) === rest;
};

WB.escape = function (s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
};

// ---------- 状态读取便捷方法 ----------
WB.getTasks = function (date) { return (WB.state.tasks || []).filter(t => t.date === date); };
WB.getActiveTasks = function (date) { return (WB.state.tasks || []).filter(t => t.date === date && !t.dropped); };
WB.getEvents = function (date) { return (WB.state.events || []).filter(e => e.date === date); };
WB.getLog = function (date) { return (WB.state.dayLogs || []).find(l => l.date === date); };

// 当日完成率（0-100）
WB.completion = function (date) {
  const tasks = WB.getActiveTasks(date);
  if (tasks.length === 0) return 0;
  const done = tasks.filter(t => t.done).length;
  return Math.round(done / tasks.length * 100);
};

// ---------- 持久化 ----------
WB.load = async function () {
  WB.state = await window.api.storeGet();
  WB.state.tasks = WB.state.tasks || [];
  WB.state.dayLogs = WB.state.dayLogs || [];
  WB.state.events = WB.state.events || [];
  WB.state.coreTasks = WB.state.coreTasks || [];
  WB.state.schedule = WB.state.schedule || [];
};

WB.save = function (immediate) {
  if (!WB.state) return;
  if (immediate) {
    window.api.storeSave(JSON.parse(JSON.stringify(WB.state)));
    return;
  }
  clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => {
    window.api.storeSave(JSON.parse(JSON.stringify(WB.state)));
  }, 400);
};

// 数据变更后统一调用：持久化 + 刷新当前视图
WB.commit = function () {
  WB.save();
  WB.refresh();
};

// ---------- UI 辅助 ----------
WB.refresh = function () {
  WB.renderView(_currentView);
};

WB.renderView = function (view) {
  _currentView = view;
  document.querySelectorAll('.nav-item').forEach(b => {
    b.classList.toggle('active', b.dataset.view === view);
  });
  document.querySelectorAll('.view').forEach(s => s.classList.remove('active'));
  const sec = document.getElementById('view-' + view);
  if (sec) sec.classList.add('active');
  const renderers = {
    today: WB.views.today, timetable: WB.views.timetable, review: WB.views.review,
    roadmap: WB.views.roadmap, goals: WB.views.goals, settings: WB.views.settings,
    photo: WB.views.photo, profile: WB.views.profile
  };
  if (renderers[view]) renderers[view].render(WB.state);
  WB.updateSyncStatus();
};

let _toastTimer = null;
WB.toast = function (msg, isError) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.borderColor = isError ? 'rgba(239,68,68,0.5)' : 'var(--border)';
  el.hidden = false;
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { el.hidden = true; }, 3000);
};

WB.openModal = function (html) {
  const backdrop = document.getElementById('modal-backdrop');
  document.getElementById('modal').innerHTML = html;
  backdrop.hidden = false;
};

WB.closeModal = function () {
  document.getElementById('modal-backdrop').hidden = true;
  document.getElementById('modal').innerHTML = '';
};

document.addEventListener('click', (e) => {
  if (e.target && e.target.id === 'modal-backdrop') WB.closeModal();
});

// ---------- 同步状态 UI ----------
WB.updateSyncStatus = function () {
  const s = WB.state && WB.state.settings && WB.state.settings.supabase;
  const el = document.getElementById('sync-status');
  const txt = document.getElementById('sync-text');
  if (!el) return;
  const configured = s && s.url && s.anonKey;
  el.className = 'sync-status ' + (WB._syncState || 'offline');
  if (WB._syncState === 'online') txt.textContent = '已同步到云端';
  else if (WB._syncState === 'syncing') txt.textContent = '同步中…';
  else if (WB._syncState === 'error') txt.textContent = '同步失败（可离线用）';
  else if (configured) txt.textContent = '已配置云端 · 待同步';
  else txt.textContent = '本地模式 · 未配置云端';
};

WB.views = {};
