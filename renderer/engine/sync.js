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
      let changed = false;
      const sameProfile = !!(WB.state.profile && remote.profiles && remote.profiles.some(p => p && p.id === WB.state.profile.id));
      if (firstSync && this._remoteHasData(remote) && !sameProfile) {
        this._adoptRemote(remote);
        changed = true;
      } else {
        const before = JSON.stringify({
          profile: WB.state.profile, coreTasks: WB.state.coreTasks, tasks: WB.state.tasks,
          dayLogs: WB.state.dayLogs, events: WB.state.events, schedule: WB.state.schedule,
          study: WB.state.study, planningChat: WB.state.planningChat, plannedDates: WB.state.meta.plannedDates
        });
        const toPush = this._merge(remote);
        const after = JSON.stringify({
          profile: WB.state.profile, coreTasks: WB.state.coreTasks, tasks: WB.state.tasks,
          dayLogs: WB.state.dayLogs, events: WB.state.events, schedule: WB.state.schedule,
          study: WB.state.study, planningChat: WB.state.planningChat, plannedDates: WB.state.meta.plannedDates
        });
        changed = before !== after;
        await this._push(cfg, toPush);
        if (window.api.supabaseDelete) {
          const delEvents = Array.isArray(WB.state.meta.deletedEventIds) ? WB.state.meta.deletedEventIds : [];
          const delSchedule = Array.isArray(WB.state.meta.deletedScheduleIds) ? WB.state.meta.deletedScheduleIds : [];
          if (delEvents.length) await window.api.supabaseDelete(cfg, 'events', delEvents);
          if (delSchedule.length) await window.api.supabaseDelete(cfg, 'schedule', delSchedule);
        }
      }
      WB.state.meta.lastSyncAt = WB.now();
      WB._syncState = 'online';
      WB._lastSyncError = '';
      WB.updateSyncStatus();
      // 避免后台同步打断正在输入文本框/总结/OCR 的用户
      const activeTag = document.activeElement && document.activeElement.tagName;
      const typing = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
      if (changed && !typing) WB.commit();
      else WB.save();
    } catch (err) {
      WB._syncState = 'error';
      WB._lastSyncError = (err && err.message) || String(err || '未知错误');
      console.error('sync error:', WB._lastSyncError);
      WB.updateSyncStatus();
    }
  },

  _remoteHasData(remote) {
    return !!(remote && (
      (remote.tasks && remote.tasks.length) ||
      (remote.day_logs && remote.day_logs.length) ||
      (remote.events && remote.events.length) ||
      (remote.core_tasks && remote.core_tasks.length) ||
      (remote.app_state && remote.app_state.length)
    ));
  },

  // 首次同步且云端已有数据：以云端为准（但绝不用空数组覆盖本地已有数据）
  _adoptRemote(remote) {
    const st = WB.state;
    if (remote.profiles && remote.profiles.length) st.profile = MAPS.profiles.toLocal(remote.profiles[0]);
    if (remote.core_tasks && remote.core_tasks.length) st.coreTasks = remote.core_tasks.map(MAPS.coreTasks.toLocal);
    if (remote.tasks && remote.tasks.length) st.tasks = remote.tasks.map(MAPS.tasks.toLocal);
    if (remote.day_logs && remote.day_logs.length) st.dayLogs = remote.day_logs.map(MAPS.dayLogs.toLocal);
    if (remote.events && remote.events.length) st.events = remote.events.map(MAPS.events.toLocal);
    if (remote.schedule && remote.schedule.length) st.schedule = remote.schedule.map(MAPS.schedule.toLocal);
    if (Array.isArray(remote.app_state)) {
      for (const row of remote.app_state) this._applyAppStateRow(row);
    }
    WB.engine.study.ensureDefaults();
  },

  _applyAppStateRow(row) {
    if (!row || !row.key) return;
    if (row.key === 'study' && row.value && typeof row.value === 'object') WB.state.study = row.value;
    else if (row.key === 'planningChat' && Array.isArray(row.value)) WB.state.planningChat = row.value;
    else if (row.key === 'plannedDates' && row.value && typeof row.value === 'object') {
      WB.state.meta.plannedDates = row.value;
    }
    else if (row.key === 'planningSummary' && typeof row.value === 'string') {
      WB.state.meta.planningSummary = row.value;
    }
    else if (row.key === 'deletedEventIds' && Array.isArray(row.value)) {
      const merged = new Set([...(WB.state.meta.deletedEventIds || []), ...row.value]);
      WB.state.meta.deletedEventIds = [...merged].slice(-500);
    }
    else if (row.key === 'deletedScheduleIds' && Array.isArray(row.value)) {
      const merged = new Set([...(WB.state.meta.deletedScheduleIds || []), ...row.value]);
      WB.state.meta.deletedScheduleIds = [...merged].slice(-500);
    }
  },

  _localAppStateRows() {
    const st = WB.state;
    const stamps = st.meta.syncStamps || {};
    return [
      { key: 'study', value: st.study || {}, updatedAt: stamps.study || 0 },
      { key: 'planningChat', value: Array.isArray(st.planningChat) ? st.planningChat : [], updatedAt: stamps.planningChat || 0 },
      { key: 'plannedDates', value: st.meta.plannedDates || {}, updatedAt: stamps.plannedDates || 0 },
      { key: 'planningSummary', value: st.meta.planningSummary || '', updatedAt: stamps.planningSummary || 0 },
      { key: 'deletedEventIds', value: Array.isArray(st.meta.deletedEventIds) ? st.meta.deletedEventIds : [], updatedAt: stamps.deletedEventIds || 0 },
      { key: 'deletedScheduleIds', value: Array.isArray(st.meta.deletedScheduleIds) ? st.meta.deletedScheduleIds : [], updatedAt: stamps.deletedScheduleIds || 0 }
    ];
  },

  // 常规合并：返回需要推送的行集合
  _merge(remote) {
    const st = WB.state;
    const toPush = {};

    // 先合并 app_state，确保远端删除墓碑在合并 events/schedule 前已生效
    const remoteAppState = new Map((remote.app_state || []).filter(r => r && r.key).map(r => [r.key, r]));
    const appPush = [];
    for (const localRow of this._localAppStateRows()) {
      const r = remoteAppState.get(localRow.key);
      if (localRow.key === 'deletedEventIds' || localRow.key === 'deletedScheduleIds') {
        const union = [...new Set([...(Array.isArray(localRow.value) ? localRow.value : []), ...(r && Array.isArray(r.value) ? r.value : [])])].slice(-500);
        st.meta[localRow.key] = union;
        if (!r || union.length !== (r.value || []).length || localRow.updatedAt > (r.updated_at || 0)) {
          appPush.push({ key: localRow.key, value: union, updatedAt: Math.max(localRow.updatedAt, r?.updated_at || 0) });
        }
        continue;
      }
      if (!r || localRow.updatedAt >= (r.updated_at || 0)) {
        appPush.push(localRow);
      } else {
        this._applyAppStateRow(r);
        st.meta.syncStamps = { ...(st.meta.syncStamps || {}), [localRow.key]: r.updated_at || 0 };
      }
    }
    toPush.app_state = appPush;

    const deletedEvents = new Set(st.meta.deletedEventIds || []);
    const deletedSchedule = new Set(st.meta.deletedScheduleIds || []);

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

    const e = this._mergeById(st.events, remote.events || [], MAPS.events, deletedEvents);
    st.events = e.local; toPush.events = e.toPush;

    const sc = this._mergeById(st.schedule, remote.schedule || [], MAPS.schedule, deletedSchedule);
    st.schedule = sc.local; toPush.schedule = sc.toPush;

    WB.engine.study.ensureDefaults();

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

  // id 级 last-write-wins 合并（跳过已被明确删除的墓碑 ID）
  _mergeById(localArr, remoteArr, map, deletedSet) {
    const isDeleted = id => !!(deletedSet && deletedSet.has(id));
    const remoteMap = new Map(remoteArr.filter(r => r && !isDeleted(r.id)).map(r => [r.id, r]));
    const local = [];
    const toPush = [];
    for (const item of localArr) {
      if (isDeleted(item.id)) continue;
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
      schedule: (toPush.schedule || []).map(s => MAPS.schedule.toRemote(s, pid)),
      app_state: (toPush.app_state || []).map(a => MAPS.appState.toRemote(a, pid))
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
    toRemote: (t, pid) => ({ id: t.id, profile_id: pid, date: t.date, title: t.title, category: t.category, priority: t.priority, core_id: t.coreId || null, chapter_id: t.chapterId || null, chapter_stage: t.chapterStage || null, q_type: t.qType || null, difficulty: t.difficulty || null, est_min: t.estMin, actual_min: t.actualMin || 0, done: t.done, dropped: !!t.dropped, order: t.order || 0, updated_at: t.updatedAt || 0 }),
    toLocal: r => ({ id: r.id, date: r.date, title: r.title, category: r.category, priority: r.priority, coreId: r.core_id || null, chapterId: r.chapter_id || undefined, chapterStage: r.chapter_stage || undefined, qType: r.q_type || undefined, difficulty: r.difficulty || undefined, estMin: r.est_min, actualMin: r.actual_min || 0, done: r.done, dropped: !!r.dropped, order: r.order || 0, updatedAt: r.updated_at || 0 })
  },
  dayLogs: {
    toRemote: (l, pid) => ({ id: l.id, profile_id: pid, date: l.date, summary: l.summary, rating: l.rating || 0, stats: l.stats || {}, updated_at: l.updatedAt || 0 }),
    toLocal: r => ({ id: r.id, date: r.date, summary: r.summary, rating: r.rating || 0, stats: r.stats || {}, updatedAt: r.updated_at || 0 })
  },
  events: {
    toRemote: (e, pid) => ({ id: e.id, profile_id: pid, date: e.date, start: e.start, end: e.end, title: e.title, type: e.type, task_id: e.taskId || null, color: e.color, done: !!e.done, updated_at: e.updatedAt || 0 }),
    toLocal: r => ({ id: r.id, date: r.date, start: r.start, end: r.end, title: r.title, type: r.type, taskId: r.task_id || undefined, color: r.color, done: !!r.done, updatedAt: r.updated_at || 0 })
  },
  schedule: {
    toRemote: (s, pid) => ({ id: s.id, profile_id: pid, weekday: s.weekday, start: s.start, end: s.end, name: s.name, updated_at: s.updatedAt || 0 }),
    toLocal: r => ({ id: r.id, weekday: r.weekday, start: r.start, end: r.end, name: r.name, updatedAt: r.updated_at || 0 })
  },
  appState: {
    toRemote: (a, pid) => ({ key: a.key, profile_id: pid, value: a.value, updated_at: a.updatedAt || 0 }),
    toLocal: r => ({ key: r.key, value: r.value, updatedAt: r.updated_at || 0 })
  }
};
