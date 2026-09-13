// 本地 ↔ Supabase 同步（离线优先，last-write-wins）
WB.engine.sync = {
  isConfigured() {
    const s = WB.state && WB.state.settings && WB.state.settings.supabase;
    return !!(s && s.url && s.anonKey);
  },

  async syncNow() {
    const cfg = WB.state.settings.supabase;
    if (!this.isConfigured()) { WB._syncState = 'offline'; WB.updateSyncStatus(); return; }
    WB._syncState = 'syncing';
    WB.updateSyncStatus();
    try {
      const remote = await window.api.supabasePull(cfg);
      const firstSync = !WB.state.meta.lastSyncAt;
      if (firstSync && this._remoteHasData(remote)) {
        this._adoptRemote(remote);
      } else {
        const toPush = this._merge(remote);
        await this._push(cfg, toPush);
      }
      WB.state.meta.lastSyncAt = WB.now();
      WB._syncState = 'online';
    } catch (err) {
      WB._syncState = 'error';
      console.error('sync error:', err && err.message);
    }
    WB.updateSyncStatus();
    WB.commit();
  },

  _remoteHasData(remote) {
    return !!(remote && (
      (remote.tasks && remote.tasks.length) ||
      (remote.day_logs && remote.day_logs.length) ||
      (remote.events && remote.events.length) ||
      (remote.core_tasks && remote.core_tasks.length)
    ));
  },

  // 首次同步且云端已有数据：以云端为准（避免两台设备各自种子数据重复）
  _adoptRemote(remote) {
    const st = WB.state;
    if (remote.profiles && remote.profiles.length) st.profile = MAPS.profiles.toLocal(remote.profiles[0]);
    if (remote.core_tasks) st.coreTasks = remote.core_tasks.map(MAPS.coreTasks.toLocal);
    if (remote.tasks) st.tasks = remote.tasks.map(MAPS.tasks.toLocal);
    if (remote.day_logs) st.dayLogs = remote.day_logs.map(MAPS.dayLogs.toLocal);
    if (remote.events) st.events = remote.events.map(MAPS.events.toLocal);
    if (remote.schedule) st.schedule = remote.schedule.map(MAPS.schedule.toLocal);
  },

  // 常规合并：返回需要推送的行集合
  _merge(remote) {
    const st = WB.state;
    const toPush = {};

    const pr = this._mergeProfile(remote.profiles || []);
    st.profile = pr.profile;
    toPush.profiles = pr.toPush.map(MAPS.profiles.toRemote);

    const ct = this._mergeList(st.coreTasks, remote.core_tasks || [], MAPS.coreTasks);
    st.coreTasks = ct.local;
    toPush.core_tasks = ct.toPush;

    const t = this._mergeById(st.tasks, remote.tasks || [], MAPS.tasks);
    st.tasks = t.local; toPush.tasks = t.toPush;

    const l = this._mergeById(st.dayLogs, remote.day_logs || [], MAPS.dayLogs);
    st.dayLogs = l.local; toPush.day_logs = l.toPush;

    const e = this._mergeById(st.events, remote.events || [], MAPS.events);
    st.events = e.local; toPush.events = e.toPush;

    const sc = this._mergeById(st.schedule, remote.schedule || [], MAPS.schedule);
    st.schedule = sc.local; toPush.schedule = sc.toPush;

    return toPush;
  },

  _mergeProfile(remotes) {
    const st = WB.state;
    const sorted = remotes.filter(p => p && p.id).sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0));
    const local = st.profile;
    if (sorted.length === 0) return { profile: local, toPush: local ? [local] : [] };
    if (!local) return { profile: MAPS.profiles.toLocal(sorted[0]), toPush: [] };
    const same = sorted.find(r => r.id === local.id);
    if (same) {
      if ((same.updated_at || 0) > (local.updatedAt || 0)) return { profile: MAPS.profiles.toLocal(same), toPush: [] };
      return { profile: local, toPush: [local] };
    }
    return { profile: MAPS.profiles.toLocal(sorted[0]), toPush: [] };
  },

  // 列表级合并（核心任务）：比较双方最新 updatedAt
  _mergeList(localArr, remoteArr, map) {
    const localMax = localArr.reduce((m, x) => Math.max(m, x.updatedAt || 0), 0);
    const remoteMax = remoteArr.reduce((m, x) => Math.max(m, x.updated_at || 0), 0);
    if (remoteMax > localMax) return { local: remoteArr.map(map.toLocal), toPush: [] };
    return { local: localArr, toPush: localArr };
  },

  // id 级 last-write-wins 合并
  _mergeById(localArr, remoteArr, map) {
    const remoteMap = new Map(remoteArr.map(r => [r.id, r]));
    const local = [];
    const toPush = [];
    for (const item of localArr) {
      const r = remoteMap.get(item.id);
      if (!r) { local.push(item); toPush.push(item); }
      else if ((item.updatedAt || 0) >= (r.updated_at || 0)) { local.push(item); toPush.push(item); }
      else { local.push(map.toLocal(r)); }
      remoteMap.delete(item.id);
    }
    for (const r of remoteMap.values()) local.push(map.toLocal(r));
    return { local, toPush };
  },

  async _push(cfg, toPush) {
    const pid = WB.state.profile && WB.state.profile.id;
    const rows = {
      profiles: toPush.profiles || [],
      core_tasks: (toPush.core_tasks || []).map(c => MAPS.coreTasks.toRemote(c, pid)),
      tasks: (toPush.tasks || []).map(t => MAPS.tasks.toRemote(t, pid)),
      day_logs: (toPush.day_logs || []).map(l => MAPS.dayLogs.toRemote(l, pid)),
      events: (toPush.events || []).map(e => MAPS.events.toRemote(e, pid)),
      schedule: (toPush.schedule || []).map(s => MAPS.schedule.toRemote(s, pid))
    };
    await window.api.supabasePush(cfg, rows);
  }
};

// ---------- 本地(camelCase) ↔ Supabase(snake_case) 映射 ----------
const MAPS = {
  profiles: {
    toRemote: p => ({ id: p.id, name: p.name, target_school: p.targetSchool || '', target_major: p.targetMajor || '', target_score: p.targetScore || 0, subjects: p.subjects || {}, scores: p.scores || {}, weak_points: p.weakPoints || [], daily_minutes: p.dailyMinutes || 180, exam_date: p.examDate || '', rest_day: p.restDay || 7, updated_at: p.updatedAt || 0 }),
    toLocal: r => ({ id: r.id, name: r.name, targetSchool: r.target_school || '', targetMajor: r.target_major || '', targetScore: r.target_score || 0, subjects: r.subjects || {}, scores: r.scores || {}, weakPoints: r.weak_points || [], dailyMinutes: r.daily_minutes || 180, examDate: r.exam_date || '', restDay: r.rest_day || 7, updatedAt: r.updated_at || 0 })
  },
  coreTasks: {
    toRemote: (t, pid) => ({ id: t.id, profile_id: pid, title: t.title, category: t.category, est_min: t.estMin, priority: t.priority, updated_at: t.updatedAt || 0 }),
    toLocal: r => ({ id: r.id, title: r.title, category: r.category, estMin: r.est_min, priority: r.priority, updatedAt: r.updated_at || 0 })
  },
  tasks: {
    toRemote: (t, pid) => ({ id: t.id, profile_id: pid, date: t.date, title: t.title, category: t.category, priority: t.priority, core_id: t.coreId, est_min: t.estMin, done: t.done, dropped: !!t.dropped, order: t.order || 0, updated_at: t.updatedAt || 0 }),
    toLocal: r => ({ id: r.id, date: r.date, title: r.title, category: r.category, priority: r.priority, coreId: r.core_id, estMin: r.est_min, done: r.done, dropped: !!r.dropped, order: r.order || 0, updatedAt: r.updated_at || 0 })
  },
  dayLogs: {
    toRemote: (l, pid) => ({ id: l.id, profile_id: pid, date: l.date, summary: l.summary, rating: l.rating || 0, stats: l.stats || {}, updated_at: l.updatedAt || 0 }),
    toLocal: r => ({ id: r.id, date: r.date, summary: r.summary, rating: r.rating || 0, stats: r.stats || {}, updatedAt: r.updated_at || 0 })
  },
  events: {
    toRemote: (e, pid) => ({ id: e.id, profile_id: pid, date: e.date, start: e.start, end: e.end, title: e.title, type: e.type, color: e.color, done: !!e.done, updated_at: e.updatedAt || 0 }),
    toLocal: r => ({ id: r.id, date: r.date, start: r.start, end: r.end, title: r.title, type: r.type, color: r.color, done: !!r.done, updatedAt: r.updated_at || 0 })
  },
  schedule: {
    toRemote: (s, pid) => ({ id: s.id, profile_id: pid, weekday: s.weekday, start: s.start, end: s.end, name: s.name, updated_at: s.updatedAt || 0 }),
    toLocal: r => ({ id: r.id, weekday: r.weekday, start: r.start, end: r.end, name: r.name, updatedAt: r.updated_at || 0 })
  }
};
