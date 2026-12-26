// 任务引擎（考研版）：根据「科目 + 备考阶段」自动生成每日任务
// 设计原则：轻量 —— 每天几项、总时长贴近用户设定，核心科目不可抛弃，机动任务可顺延/放弃
WB.engine = WB.engine || {};

// 备考阶段（依据距考试月数划分）
// 基础 >10 个月 / 强化 4-10 个月 / 冲刺 <4 个月
const PHASES = { FOUNDATION: '基础', STRENGTHEN: '强化', SPRINT: '冲刺' };

// 每个科目在不同阶段的每日核心任务模板（estMin 分钟）
const CORE = {
  数学: {
    基础: { title: '数学基础：看课 1 节 + 配套基础题', estMin: 60 },
    强化: { title: '数学强化：专题课 + 刷题（错题弄懂）', estMin: 60 },
    冲刺: { title: '数学真题：限时做 + 逐题订正', estMin: 90 }
  },
  英语: {
    基础: { title: '英语：背单词 50 个 + 长难句 1 句', estMin: 40 },
    强化: { title: '英语：精读阅读 1 篇 + 背单词', estMin: 50 },
    冲刺: { title: '英语：真题 1 套 + 作文模板整理', estMin: 60 }
  },
  政治: {
    基础: { title: '政治基础：梳理考查模块 + 做 3 道基础选择题', estMin: 25 },
    强化: { title: '政治：强化课 1 节 + 1000题对应章节', estMin: 50 },
    冲刺: { title: '政治：背诵肖四/肖八 + 时政', estMin: 60 }
  },
  专业课: {
    基础: { title: '专业课：教材 1 章 + 课后题', estMin: 60 },
    强化: { title: '专业课：专题强化 + 目标院校真题', estMin: 60 },
    冲刺: { title: '专业课：真题模拟 + 查漏补缺', estMin: 60 }
  }
};

// 机动任务池（轻量、15-20 分钟，每天最多补 1-2 项）
const EXTRA_POOL = [
  { title: '背单词 30 个（碎片时间）', category: '英语', estMin: 15 },
  { title: '数学错题本整理', category: '数学', estMin: 20 },
  { title: '专业课名词解释 / 背诵', category: '专业课', estMin: 20 },
  { title: '英语作文素材积累', category: '英语', estMin: 15 },
  { title: '政治时政热点浏览', category: '政治', estMin: 15 },
  { title: '数学公式 / 定理默写', category: '数学', estMin: 15 },
  { title: '复盘 + 今日总结', category: '复盘', estMin: 15 }
];

// 学习方法提示（每日轮换）
const TIPS = [
  '单词是英语的地基：每天背一点，比考前突击有效 10 倍。',
  '数学一定要动手算，光看课不动笔等于没学。',
  '真题是最宝贵的资源，留到冲刺阶段限时做。',
  '政治不用开始太早，强化阶段再发力，性价比更高。',
  '专业课的分值和数学一样重，别只抓公共课。',
  '每周末做一次复盘：这周学了什么、哪里卡住、下周怎么改。',
  '错题本不是抄题，是记录「我当时为什么错」。',
  '宁可每天 2 小时坚持，不要一天 8 小时然后摆烂一周。'
];

// 各阶段科目时长权重（按实际启用科目归一化，打破固定 60/40/60 锚点）
const SUBJECT_WEIGHTS = {
  基础: { 数学: 0.42, 专业课: 0.36, 英语: 0.22, 政治: 0.12 },
  强化: { 数学: 0.36, 专业课: 0.30, 英语: 0.18, 政治: 0.16 },
  冲刺: { 数学: 0.32, 专业课: 0.28, 英语: 0.18, 政治: 0.22 }
};

// 黄金时段排序：上午/早段优先放高烧脑科目，晚上/尾段放英语与复盘
const SLOT_PRIORITY = { 数学: 0, 专业课: 1, 政治: 2, 英语: 3, 复盘: 4, 其他: 5 };

WB.engine.tasks = {
  // 距考试月数 → 备考阶段
  phaseFor(dateStr) {
    const ex = WB.state.profile && WB.state.profile.examDate;
    if (!ex) return PHASES.FOUNDATION;
    const [ey, em, ed] = ex.split('-').map(Number);
    const [ty, tm, td] = dateStr.split('-').map(Number);
    const months = (new Date(ey, em - 1, ed) - new Date(ty, tm - 1, td)) / (30 * 24 * 3600 * 1000);
    if (months > 10) return PHASES.FOUNDATION;
    if (months >= 4) return PHASES.STRENGTHEN;
    return PHASES.SPRINT;
  },

  // 当前要学哪些科目（政治从强化阶段才开始）
  activeSubjects(phase, date = WB.today()) {
    const sub = (WB.state.profile && WB.state.profile.subjects) || {};
    const list = [];
    if (sub.math && sub.math !== '不考') list.push('数学');
    list.push('英语'); // 英语必考
    if (sub.major) list.push('专业课');
    const politicsStart = WB.engine.study.settings().politicsStart;
    if (sub.politics && !WB.engine.study.isLight(date)
      && (politicsStart ? date >= politicsStart : phase !== PHASES.FOUNDATION)) list.push('政治');
    return list;
  },

  // 首次运行：标记已初始化（profile 由引导页填好）
  ensureSeeded() {
    const st = WB.state;
    if (st.meta.seededAt) return;
    st.meta.seededAt = WB.now();
  },

  // 按阶段权重（或用户自定义权重）与每日预算动态分配各科时长（按 5 分钟取整，保证总和贴合预算）
  allocateMinutes(date, subs = this.activeSubjects(this.phaseFor(date), date)) {
    const phase = this.phaseFor(date);
    const budget = WB.availableMinutes(date);
    const weights = SUBJECT_WEIGHTS[phase] || SUBJECT_WEIGHTS.基础;
    const custom = WB.engine.study.settings().subjectWeights || {};
    const raw = subs.map(s => {
      const c = Number(custom[s]);
      return Number.isFinite(c) && c > 0 ? c : (weights[s] || 0.2);
    });
    const sumW = raw.reduce((a, b) => a + b, 0) || 1;
    const alloc = {};
    let used = 0;
    subs.forEach((s, i) => {
      const exact = budget * raw[i] / sumW;
      const m = i === subs.length - 1
        ? Math.max(15, budget - used)
        : Math.max(15, Math.round(exact / 5) * 5);
      alloc[s] = m;
      used += m;
    });
    // 若取整导致微幅超出预算，从时长最长科目扣回
    const diff = used - budget;
    if (diff > 0 && subs.length) {
      const top = subs.reduce((a, b) => alloc[a] >= alloc[b] ? a : b);
      alloc[top] = Math.max(15, alloc[top] - diff);
    }
    return alloc;
  },

  // 生成某天的核心任务实例（按科目、权重时长与章节学习阶段）
  _buildTasksForDate(date, plannedTasks = []) {
    const phase = this.phaseFor(date);
    const subs = this.activeSubjects(phase, date);
    const study = WB.engine.study;
    const light = study.isLight(date);
    const alloc = this.allocateMinutes(date, subs);
    const majorName = (WB.state.profile && WB.state.profile.subjects && WB.state.profile.subjects.major) || '专业课';
    return subs.map((s, i) => {
      const tpl = CORE[s][phase];
      const estMin = alloc[s] || tpl.estMin;
      const label = s === '专业课' ? majorName : s;

      // 英语采用持续滚动轨道，不再使用一次性章节列表
      if (s === '英语') {
        return {
          id: WB.uid(), date, title: study.englishPlan(phase, date, estMin), category: s,
          chapterId: undefined, chapterStage: undefined,
          priority: 1, coreId: s, estMin,
          difficulty: 'normal', done: false, dropped: false, order: (i + 1) * 100, updatedAt: WB.now()
        };
      }

      const short = { 数学: '复习一个已学考点，做 1 道基础题', 专业课: '回顾一个已学概念，做 1 道基础题', 政治: '回顾一个考点' };
      const trackable = !light && (phase === PHASES.FOUNDATION || s === '政治')
        && (s !== '专业课' || /408/.test(majorName));
      // 跨天批量规划：按 (chapterId, stage) 逐阶段推进（learn → example → practice → finish），走完再进下一章
      const projectedHighest = new Map();
      for (const pt of plannedTasks) {
        if (pt.category !== s || pt.dropped || !pt.chapterId) continue;
        const idx = pt.chapterStage ? study.stages.indexOf(pt.chapterStage) : (study.stages.length - 1);
        const prev = projectedHighest.has(pt.chapterId) ? projectedHighest.get(pt.chapterId) : -1;
        projectedHighest.set(pt.chapterId, Math.max(prev, idx));
      }
      let chapter = null;
      let stage = undefined;
      if (trackable) {
        for (const unit of study.progress(s, date)) {
          if (unit.doneOn) continue;
          const baseIdx = Math.max(0, study.stages.indexOf(unit.stage || 'learn'));
          if (projectedHighest.has(unit.id)) {
            const projIdx = projectedHighest.get(unit.id);
            if (projIdx >= study.stages.length - 1) continue; // 本批计划已安排至收尾，视为即将完成
            stage = study.stages[Math.max(baseIdx, projIdx + 1)];
          } else {
            stage = study.stages[baseIdx];
          }
          chapter = unit;
          break;
        }
      }
      const title = chapter ? study.stageTaskTitle(s, label, chapter, stage, chapter.stageNote)
        : light ? label + '：' + short[s] : tpl.title.replace('专业课：', majorName + '：');
      return {
        id: WB.uid(), date, title, category: s, chapterId: chapter?.id, chapterStage: stage,
        priority: 1, coreId: s, estMin,
        difficulty: 'normal', done: false, dropped: false, order: (i + 1) * 100, updatedAt: WB.now()
      };
    });
  },

  // 生成某天的机动任务：仅取当前在学科目相关的，最多 1 项，受剩余时长约束
  _extraTasksForDate(date, budgetMin) {
    if (budgetMin < 15) return [];
    const phase = this.phaseFor(date);
    const active = new Set(this.activeSubjects(phase, date));
    const pool = EXTRA_POOL.filter(t => active.has(t.category));
    if (pool.length === 0) return [];
    const seed = parseInt(String(date).slice(-2), 10) || 1;
    const t = pool[seed % pool.length];
    if (t.estMin > budgetMin) return [];
    return [{
      id: WB.uid(), date, title: t.title, category: t.category,
      priority: 3, coreId: null, estMin: t.estMin, difficulty: 'easy',
      done: false, dropped: false, order: 500, updatedAt: WB.now()
    }];
  },

  // 生成某天完整任务：核心 + 机动（休息日不生成）
  _tasksForDate(date) {
    if (WB.isRestDay(date)) return [];
    const core = this._buildTasksForDate(date);
    const coreMin = core.reduce((s, t) => s + (t.estMin || 0), 0);
    const budget = Math.max(0, WB.availableMinutes(date) - coreMin);
    return core.concat(this._extraTasksForDate(date, budget));
  },

  // 根据课表生成当天时间表：课程 + 午休/晚饭占位，学习任务分散到空闲时段
  _buildDayEvents(date, tasks) {
    const nowMs = WB.now();
    const fixed = WB.getEvents(date).filter(e => e.done || ['emergency', 'other', 'class'].includes(e.type))
      .map(e => ({ ...e, id: e.id || WB.uid(), updatedAt: e.updatedAt || nowMs }));
    for (const c of WB.classesFor(date)) {
      if (!fixed.some(e => e.start === c.start && e.end === c.end && e.title === (c.name || '课程'))) {
        fixed.push({ id: WB.uid(), date, start: c.start, end: c.end, title: c.name || '课程', type: 'class', done: false, updatedAt: nowMs });
      }
    }
    if (WB.isRestDay(date) && !tasks.some(t => !t.done)) {
      return fixed;
    }

    const ss = WB.engine.study.settings();
    const MEALS = [
      { start: ss.lunchStart || '12:00', end: ss.lunchEnd || '13:30', title: '午饭 · 午休', type: 'break' },
      { start: ss.dinnerStart || '18:00', end: ss.dinnerEnd || '19:00', title: '晚饭 · 休息', type: 'break' }
    ].filter(m => m.start && m.end && m.start < m.end);
    const now = new Date();
    const roundedNow = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 15) * 15;
    const DAY_START = date === WB.today() ? Math.max(8 * 60, roundedNow) : 8 * 60;
    const dayEndSetting = WB.engine.study.settings().dayEnd || '21:00';
    const DAY_END = Math.max(8 * 60 + 60, Math.min(23 * 60 + 59, WB.toMin(dayEndSetting) || 21 * 60));

    const busy = fixed.map(c => [WB.toMin(c.start), WB.toMin(c.end)])
      .concat(MEALS.map(m => [WB.toMin(m.start), WB.toMin(m.end)]))
      .sort((a, b) => a[0] - b[0]);

    const freeSlots = [];
    let cursor = DAY_START;
    for (const [bs, be] of busy) {
      if (bs > cursor && cursor < DAY_END) freeSlots.push([cursor, Math.min(bs, DAY_END)]);
      if (be > cursor) cursor = be;
    }
    if (cursor < DAY_END) freeSlots.push([cursor, DAY_END]);

    // 黄金时段排序：高烧脑科目优先安排在上午/早段
    const ordered = tasks.filter(t => !t.done && !t.dropped).sort((a, b) => {
      const pa = SLOT_PRIORITY[a.category] ?? 5;
      const pb = SLOT_PRIORITY[b.category] ?? 5;
      return (a.coreId ? 0 : 1) - (b.coreId ? 0 : 1) || pa - pb || (a.order || 0) - (b.order || 0);
    });
    const MAX_BLOCK = 75;
    const BREAK_MIN = 10;
    const study = [];
    let continuous = 0;
    const totalPending = ordered.reduce((sum, t) => sum + (t.estMin || 60), 0);
    let scheduledSoFar = 0;

    for (const t of ordered) {
      let remaining = t.estMin || 60;
      while (remaining > 0) {
        const slot = freeSlots.find(s => s[1] - s[0] > 0);
        if (!slot) break;
        const avail = slot[1] - slot[0];
        const chunkCap = remaining > 90 ? MAX_BLOCK : remaining;
        const minutes = Math.min(chunkCap, avail);
        const endMin = slot[0] + minutes;
        study.push({ id: WB.uid(), date, start: WB.toHHMM(slot[0]), end: WB.toHHMM(endMin), title: t.title, type: 'task', taskId: t.id, done: false, updatedAt: nowMs });
        slot[0] = endMin;
        remaining -= minutes;
        scheduledSoFar += minutes;
        continuous += minutes;
        // 连续学习 ≥45 分钟且后续仍有任务时，自动插 10 分钟休息（若当前空闲槽足够）
        if (continuous >= 45 && scheduledSoFar < totalPending && slot[1] - slot[0] >= BREAK_MIN + 15) {
          study.push({ id: WB.uid(), date, start: WB.toHHMM(slot[0]), end: WB.toHHMM(slot[0] + BREAK_MIN), title: '休息', type: 'break', done: false, updatedAt: nowMs });
          slot[0] += BREAK_MIN;
          continuous = 0;
        } else if (slot[1] - slot[0] === 0) {
          // 跨午休/晚饭/课程后重置连续计时
          continuous = 0;
        }
      }
    }

    const meals = MEALS.filter(m => WB.toMin(m.end) > DAY_START
      && !fixed.some(e => m.start < e.end && e.start < m.end))
      .map(m => ({ id: WB.uid(), date, start: WB.toHHMM(Math.max(DAY_START, WB.toMin(m.start))), end: m.end, title: m.title, type: 'break', done: false, updatedAt: nowMs }));
    return fixed.concat(meals, study).sort((a, b) => a.start.localeCompare(b.start));
  },

  // 每日启动：确保今天有任务/时间表
  ensureToday() {
    const st = WB.state;
    const today = WB.today();
    if (WB.isRestDay(today)) {
      if (WB.getEvents(today).length === 0) st.events = st.events.concat(this._buildDayEvents(today, []));
      return;
    }
    if (WB.getActiveTasks(today).length === 0 && !st.meta.plannedDates?.[today]) st.tasks = st.tasks.concat(this._tasksForDate(today));
    if (WB.getEvents(today).length === 0) st.events = st.events.concat(this._buildDayEvents(today, WB.getActiveTasks(today)));
  },

  // 规则化规划某天（无需 AI 即可工作）；休息日直接返回休息计划
  rulePlan(targetDate, options = {}) {
    if (WB.isRestDay(targetDate)) {
      return {
        date: targetDate, tasks: WB.getActiveTasks(targetDate).filter(t => t.done),
        events: this._buildDayEvents(targetDate, []),
        deletedTaskIds: [],
        rationale: '这一天是休息日，安排休息恢复。'
      };
    }
    const st = WB.state;
    const yesterday = WB.addDays(targetDate, -1);
    const yTasks = st.tasks.filter(t => t.date === yesterday && !t.dropped);

    const existing = WB.getActiveTasks(targetDate);
    const core = this._buildTasksForDate(targetDate, options.plannedTasks).map(task =>
      existing.find(t => t.coreId === task.coreId && t.done) || task);
    const retained = existing.filter(t => !t.coreId || (t.done && !core.some(c => c.id === t.id)));
    const coreMin = core.reduce((s, t) => s + (t.estMin || 0), 0);
    const avail = WB.availableMinutes(targetDate);
    const active = this.activeSubjects(this.phaseFor(targetDate), targetDate);

    // 昨日未完成机动任务：重要 → 顺延（受时长限制），否则放弃
    const deletedTaskIds = [];
    const carry = [];
    let used = coreMin + retained.reduce((sum, t) => sum + (t.estMin || 0), 0);
    for (const t of yTasks) {
      if (options.batch || retained.some(r => r.title === t.title && r.category === t.category)) continue;
      if (t.done || t.coreId || t.dropped) continue;
      const important = t.priority <= 2;
      if (important && active.includes(t.category) && used + (t.estMin || 0) <= avail) {
        carry.push({ ...t, id: WB.uid(), date: targetDate, done: false, dropped: false, updatedAt: WB.now() });
        used += t.estMin || 0;
      } else {
        deletedTaskIds.push(t.id);
      }
    }

    const extras = this._extraTasksForDate(targetDate, Math.max(0, avail - used))
      .filter(t => !retained.some(r => r.title === t.title && r.category === t.category));
    const tasks = core.concat(retained, carry, extras);

    const events = this._buildDayEvents(targetDate, tasks);
    const classN = WB.classesFor(targetDate).length;
    const phase = this.phaseFor(targetDate);
    const rationale = `${targetDate}${classN ? '有 ' + classN + ' 节课' : '无课'}（${phase}阶段），可学习约 ${avail} 分钟，共 ${tasks.length} 项任务${carry.length ? '（顺延 ' + carry.length + ' 项、放弃 ' + deletedTaskIds.length + ' 项）' : ''}。`;

    return { date: targetDate, tasks, events, deletedTaskIds, rationale };
  },

  // 应用规划结果到本地
  applyPlan(plan, commit = true) {
    const st = WB.state;
    const date = plan.date;
    const now = WB.now();

    if (plan.deletedTaskIds && plan.deletedTaskIds.length) {
      const set = new Set(plan.deletedTaskIds);
      st.tasks.forEach(t => { if (set.has(t.id) && !t.done) { t.dropped = true; t.updatedAt = now; } });
    }

    if (Array.isArray(plan.tasks)) {
      st.meta.plannedDates ||= {};
      st.meta.plannedDates[date] = now;
      WB.markSyncStamp('plannedDates');
      const done = WB.getActiveTasks(date).filter(t => t.done);
      const doneIds = new Set(done.map(t => t.id));
      const nextTasks = done.concat(plan.tasks.filter(t => !doneIds.has(t.id))).map(t => ({
        ...t,
        id: t.id || WB.uid(), date, title: t.title, category: t.category || '其他',
        priority: t.priority || 2, coreId: t.coreId || null, estMin: t.estMin || 60,
        actualMin: t.actualMin || 0,
        chapterId: t.chapterId, chapterStage: t.chapterStage, difficulty: t.difficulty || 'easy', done: !!t.done, dropped: false,
        order: t.order || 0, updatedAt: now
      }));
      const keepIds = new Set(nextTasks.map(t => t.id));
      // 用软删除（dropped: true）保留被替换的旧任务墓碑，防止云同步把旧任务重新拉回来造成重复
      const oldDayTasks = st.tasks.filter(t => t.date === date);
      const tombstones = oldDayTasks
        .filter(t => !keepIds.has(t.id))
        .map(t => t.dropped ? t : { ...t, dropped: true, updatedAt: now });
      st.tasks = st.tasks.filter(t => t.date !== date).concat(nextTasks, tombstones);
    }

    if (Array.isArray(plan.events)) {
      const activeTasks = WB.getActiveTasks(date);
      const prevEvents = WB.getEvents(date);
      const protectedEvents = prevEvents.filter(e => e.done || ['emergency', 'other', 'class'].includes(e.type));
      const nextEvents = protectedEvents.concat(plan.events.filter(e => !protectedEvents.some(p =>
        (p.id && p.id === e.id) || (p.start === e.start && p.end === e.end && p.title === e.title)))).map(e => {
        const matchedTask = !e.taskId && e.type === 'task'
          ? activeTasks.find(t => t.title === e.title)
          : null;
        return {
          id: e.id || WB.uid(), date, start: e.start || '09:00', end: e.end || '10:00',
          title: e.title || '', type: e.type || 'task', taskId: e.taskId || matchedTask?.id || undefined,
          color: e.color || null, done: !!e.done, updatedAt: now
        };
      });
      const keepEventIds = new Set(nextEvents.map(e => e.id));
      const removedEventIds = prevEvents.filter(e => e.id && !keepEventIds.has(e.id)).map(e => e.id);
      if (removedEventIds.length) WB.trackDeletedEvent(removedEventIds);
      st.events = st.events.filter(e => e.date !== date).concat(nextEvents);
    }

    if (commit) WB.commit();
  },

  // 今日学习方法提示（按日期轮换）
  tipFor(date) {
    const seed = parseInt(String(date).slice(-2), 10) || 1;
    return TIPS[seed % TIPS.length];
  }
};
