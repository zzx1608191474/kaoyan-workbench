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
  const study = WB.engine.study;
  const base = WB.state.profile?.dailyMinutes || 120;
  if (study.isLight(date)) return study.settings().lightMinutes || 60;
  return WB.state.study?.weekBudgets?.[study.weekStart(date)] ?? Math.max(60, base);
};

// 是否休息日（每周固定一天，默认周日 weekday=7）
WB.isRestDay = function (date) {
  const rest = (WB.state.profile && WB.state.profile.restDay) || 7;
  return date !== WB.engine.study.settings().startDate && WB.weekday(date) === rest;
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
WB.markSyncStamp = function (key) {
  if (!WB.state) return;
  WB.state.meta = WB.state.meta || {};
  WB.state.meta.syncStamps = WB.state.meta.syncStamps || {};
  WB.state.meta.syncStamps[key] = WB.now();
};

WB.trackDeletedIds = function (metaKey, ids) {
  if (!WB.state) return;
  WB.state.meta = WB.state.meta || {};
  const list = Array.isArray(WB.state.meta[metaKey]) ? WB.state.meta[metaKey] : [];
  const next = new Set(list);
  let added = false;
  for (const id of (Array.isArray(ids) ? ids : [ids])) {
    if (id && !next.has(id)) { next.add(id); added = true; }
  }
  if (!added) return;
  // 保留最近 500 条删除记录，防止 app_state 无限膨胀
  WB.state.meta[metaKey] = [...next].slice(-500);
  WB.markSyncStamp(metaKey);
};

WB.trackDeletedEvent = function (ids) { WB.trackDeletedIds('deletedEventIds', ids); };
WB.trackDeletedSchedule = function (ids) { WB.trackDeletedIds('deletedScheduleIds', ids); };

WB.normalizeIds = function () {
  const st = WB.state;
  const now = WB.now();
  let fixed = false;
  const taskIds = new Set();
  for (const t of st.tasks) {
    if (!t.id || taskIds.has(t.id)) {
      t.id = WB.uid();
      t.updatedAt = t.updatedAt || now;
      fixed = true;
    }
    taskIds.add(t.id);
    if (!t.updatedAt) { t.updatedAt = now; fixed = true; }
  }
  const eventIds = new Set();
  for (const e of st.events) {
    if (!e.id || eventIds.has(e.id)) {
      e.id = WB.uid();
      e.updatedAt = e.updatedAt || now;
      fixed = true;
    }
    eventIds.add(e.id);
    if (!e.updatedAt) { e.updatedAt = now; fixed = true; }
  }
  return fixed;
};

WB.cleanupInactivePolitics = function () {
  const today = WB.today();
  const isInactivePolitics = date => !WB.engine.tasks.activeSubjects(WB.engine.tasks.phaseFor(date), date).includes('政治');
  const politics = new Set(WB.state.tasks
    .filter(task => task.category === '政治' && task.date >= today && isInactivePolitics(task.date))
    .map(task => task.title));
  WB.state.tasks.forEach(task => {
    if (task.category === '政治' && task.date >= today && isInactivePolitics(task.date)) {
      task.dropped = true;
      task.updatedAt = WB.now();
    }
  });
  const removedEventIds = [];
  WB.state.events = WB.state.events.filter(event => {
    const keep = event.date < today || event.type !== 'task'
      || !isInactivePolitics(event.date)
      || (!politics.has(event.title) && !/政治/.test(event.title));
    if (!keep && event.id) removedEventIds.push(event.id);
    return keep;
  });
  if (removedEventIds.length) WB.trackDeletedEvent(removedEventIds);
};

WB.syncTaskEventDone = function (source, item) {
  const now = WB.now();
  if (source === 'task') {
    WB.state.events.forEach(ev => {
      if (ev.date !== item.date || ev.type !== 'task') return;
      const match = ev.taskId ? ev.taskId === item.id : ev.title === item.title;
      if (match && ev.done !== item.done) {
        ev.done = item.done;
        ev.updatedAt = now;
      }
    });
  } else if (source === 'event' && item.type === 'task') {
    const task = item.taskId
      ? WB.state.tasks.find(t => t.id === item.taskId && !t.dropped)
      : WB.state.tasks.find(t => t.date === item.date && t.title === item.title && !t.dropped);
    if (task && task.done !== item.done) {
      // 若同一任务被拆成多个时间块，全部完成才将任务标为完成；任一取消则标为未完成
      const siblings = WB.state.events.filter(ev => ev.date === item.date && ev.type === 'task'
        && (ev.taskId ? ev.taskId === task.id : ev.title === task.title));
      const nextDone = item.done ? siblings.every(ev => ev.done) : false;
      if (task.done !== nextDone) {
        task.done = nextDone;
        task.updatedAt = now;
      }
    }
  }
};

WB.load = async function () {
  WB.state = await window.api.storeGet();
  WB.state.tasks = WB.state.tasks || [];
  WB.state.dayLogs = WB.state.dayLogs || [];
  WB.state.events = WB.state.events || [];
  WB.state.coreTasks = WB.state.coreTasks || [];
  WB.state.schedule = WB.state.schedule || [];
  WB.state.planningChat = Array.isArray(WB.state.planningChat) ? WB.state.planningChat : [];
  WB.state.meta = WB.state.meta || {};
  WB.state.meta.plannedDates = WB.state.meta.plannedDates || {};
  WB.engine.study.ensureDefaults();
  const fixedIds = WB.normalizeIds();
  WB.cleanupInactivePolitics();
  if (fixedIds) WB.save();
};

WB.save = function (immediate) {
  if (!WB.state) return;
  if (immediate) {
    return window.api.storeSave(JSON.parse(JSON.stringify(WB.state)));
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

WB.updateBrandSub = function () {
  const el = document.getElementById('brand-sub');
  if (!el) return;
  const p = WB.state && WB.state.profile;
  const phase = WB.engine.tasks.phaseFor(WB.today());
  el.textContent = (p ? (p.targetSchool || p.name || '备考中') : '考研工作台') + ' · ' + phase + '阶段';
};

WB.examTrackBarHTML = function () {
  const sub = (WB.state && WB.state.profile && WB.state.profile.subjects) || {};
  const math = sub.math || '数学一';
  const eng = sub.english || '英语一';
  return `<div class="exam-track-bar">
    <label class="track-field"><span>数学</span>
      <select class="select" data-track-math aria-label="选择数学科目">
        ${['数学一', '数学二', '数学三', '不考'].map(v => `<option value="${v}" ${math === v ? 'selected' : ''}>${v}</option>`).join('')}
      </select>
    </label>
    <label class="track-field"><span>英语</span>
      <select class="select" data-track-english aria-label="选择英语科目">
        ${['英语一', '英语二'].map(v => `<option value="${v}" ${eng === v ? 'selected' : ''}>${v}</option>`).join('')}
      </select>
    </label>
  </div>`;
};

WB.bindExamTrackBar = function (root, onChange) {
  if (!root) return;
  const mathSel = root.querySelector('[data-track-math]');
  const engSel = root.querySelector('[data-track-english]');
  const apply = (key, value) => {
    const p = WB.state.profile || (WB.state.profile = {});
    p.subjects = p.subjects || {};
    p.subjects[key] = value;
    p.updatedAt = WB.now();
    WB.updateBrandSub();
    WB.save();
    WB.toast('已切换为「' + value + '」');
    if (onChange) onChange(key, value);
    else WB.refresh();
  };
  if (mathSel) mathSel.onchange = () => apply('math', mathSel.value);
  if (engSel) engSel.onchange = () => apply('english', engSel.value);
};

WB.renderView = function (view) {
  if (_currentView === 'photo' && view !== 'photo' && WB.views.photo && WB.views.photo.stop) {
    WB.views.photo.stop();
  }
  _currentView = view;
  document.querySelectorAll('.nav-item').forEach(b => {
    b.classList.toggle('active', b.dataset.view === view);
  });
  document.querySelectorAll('.view').forEach(s => s.classList.remove('active'));
  const sec = document.getElementById('view-' + view);
  if (sec) sec.classList.add('active');
  const renderers = {
    today: WB.views.today, plans: WB.views.plans, timetable: WB.views.timetable, review: WB.views.review,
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
