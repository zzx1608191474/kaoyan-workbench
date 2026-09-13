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
  activeSubjects(phase) {
    const sub = (WB.state.profile && WB.state.profile.subjects) || {};
    const list = [];
    if (sub.math && sub.math !== '不考') list.push('数学');
    list.push('英语'); // 英语必考
    if (sub.major) list.push('专业课');
    if (sub.politics && phase !== PHASES.FOUNDATION) list.push('政治');
    return list;
  },

  // 首次运行：标记已初始化（profile 由引导页填好）
  ensureSeeded() {
    const st = WB.state;
    if (st.meta.seededAt) return;
    st.meta.seededAt = WB.now();
  },

  // 生成某天的核心任务实例（按科目）
  _buildTasksForDate(date) {
    const phase = this.phaseFor(date);
    const subs = this.activeSubjects(phase);
    const majorName = (WB.state.profile && WB.state.profile.subjects && WB.state.profile.subjects.major) || '专业课';
    return subs.map((s, i) => {
      const tpl = CORE[s] && CORE[s][phase];
      if (!tpl) return null;
      const title = (s === '专业课' && majorName !== '专业课')
        ? majorName + '：' + tpl.title.replace('专业课：', '')
        : tpl.title;
      return {
        id: WB.uid(), date, title, category: s,
        priority: 1, coreId: s, estMin: tpl.estMin, difficulty: 'normal',
        done: false, dropped: false, order: (i + 1) * 100, updatedAt: WB.now()
      };
    }).filter(Boolean);
  },

  // 生成某天的机动任务：仅取当前在学科目相关的，最多 1 项，受剩余时长约束
  _extraTasksForDate(date, budgetMin) {
    if (budgetMin < 15) return [];
    const phase = this.phaseFor(date);
    const active = new Set(this.activeSubjects(phase));
    const pool = EXTRA_POOL.filter(t => active.has(t.category));
    if (pool.length === 0) return [];
    const seed = parseInt(String(date).slice(-2), 10) || 1;
    const t = pool[seed % pool.length];
    if ((t.estMin || 0) > budgetMin + 5) return [];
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
    if (WB.isRestDay(date)) {
      return [{ date, start: '09:00', end: '21:00', title: '休息日 · 放松充电', type: 'break', done: false }];
    }
    const classes = WB.classesFor(date)
      .map(c => ({ date, start: c.start, end: c.end, title: c.name || '课程', type: 'class', done: false }))
      .sort((a, b) => a.start.localeCompare(b.start));

    const MEALS = [
      { start: '12:00', end: '13:30', title: '午饭 · 午休', type: 'break' },
      { start: '18:00', end: '19:00', title: '晚饭 · 休息', type: 'break' }
    ];
    const DAY_START = 8 * 60, DAY_END = 21 * 60;

    const busy = classes.map(c => [WB.toMin(c.start), WB.toMin(c.end)])
      .concat(MEALS.map(m => [WB.toMin(m.start), WB.toMin(m.end)]))
      .sort((a, b) => a[0] - b[0]);

    const freeSlots = [];
    let cursor = DAY_START;
    for (const [bs, be] of busy) {
      if (bs > cursor) freeSlots.push([cursor, bs]);
      if (be > cursor) cursor = be;
    }
    if (cursor < DAY_END) freeSlots.push([cursor, DAY_END]);

    const ordered = [...tasks].sort((a, b) => (a.coreId ? 0 : 1) - (b.coreId ? 0 : 1) || (a.order || 0) - (b.order || 0));
    const study = [];
    let slotIdx = 0;
    for (const t of ordered) {
      const need = Math.min(t.estMin || 60, 120);
      let placed = false;
      for (let k = 0; k < freeSlots.length; k++) {
        const idx = (slotIdx + k) % freeSlots.length;
        const s = freeSlots[idx];
        if (s[1] - s[0] >= 40) {
          const endMin = Math.min(s[0] + need, s[1]);
          study.push({ date, start: WB.toHHMM(s[0]), end: WB.toHHMM(endMin), title: t.title, type: 'task', done: false });
          s[0] = endMin;
          slotIdx = (idx + 1) % freeSlots.length;
          placed = true;
          break;
        }
      }
      if (!placed) break;
    }

    const meals = MEALS.map(m => ({ date, start: m.start, end: m.end, title: m.title, type: 'break', done: false }));
    return classes.concat(meals, study).sort((a, b) => a.start.localeCompare(b.start));
  },

  // 每日启动：确保今天有任务/时间表
  ensureToday() {
    const st = WB.state;
    const today = WB.today();
    if (WB.isRestDay(today)) {
      if (WB.getEvents(today).length === 0) st.events = st.events.concat(this._buildDayEvents(today, []));
      return;
    }
    if (WB.getActiveTasks(today).length === 0) st.tasks = st.tasks.concat(this._tasksForDate(today));
    if (WB.getEvents(today).length === 0) st.events = st.events.concat(this._buildDayEvents(today, WB.getActiveTasks(today)));
  },

  // 规则化规划某天（无需 AI 即可工作）；休息日直接返回休息计划
  rulePlan(targetDate) {
    if (WB.isRestDay(targetDate)) {
      return {
        date: targetDate, tasks: [],
        events: this._buildDayEvents(targetDate, []),
        deletedTaskIds: [],
        rationale: '明天是休息日，不安排学习任务，好好放松、恢复精力。'
      };
    }
    const st = WB.state;
    const yesterday = WB.addDays(targetDate, -1);
    const yTasks = st.tasks.filter(t => t.date === yesterday && !t.dropped);

    const core = this._buildTasksForDate(targetDate);
    const coreMin = core.reduce((s, t) => s + (t.estMin || 0), 0);
    const avail = WB.availableMinutes(targetDate);

    // 昨日未完成机动任务：重要 → 顺延（受时长限制），否则放弃
    const deletedTaskIds = [];
    const carry = [];
    let used = coreMin;
    for (const t of yTasks) {
      if (t.done || t.coreId || t.dropped) continue;
      const important = t.priority <= 2;
      if (important && used + (t.estMin || 0) <= avail + 10) {
        carry.push({ ...t, id: WB.uid(), date: targetDate, done: false, dropped: false, updatedAt: WB.now() });
        used += t.estMin || 0;
      } else {
        deletedTaskIds.push(t.id);
      }
    }

    const extras = this._extraTasksForDate(targetDate, Math.max(0, avail - used));
    const tasks = core.concat(carry, extras);

    const events = this._buildDayEvents(targetDate, tasks);
    const classN = WB.classesFor(targetDate).length;
    const phase = this.phaseFor(targetDate);
    const rationale = `明天${classN ? '有 ' + classN + ' 节课' : '无课'}（${phase}阶段），可学习约 ${avail} 分钟，共 ${tasks.length} 项任务${carry.length ? '（顺延 ' + carry.length + ' 项、放弃 ' + deletedTaskIds.length + ' 项）' : ''}。`;

    return { date: targetDate, tasks, events, deletedTaskIds, rationale };
  },

  // 应用规划结果到本地
  applyPlan(plan) {
    const st = WB.state;
    const date = plan.date;
    const now = WB.now();

    if (plan.deletedTaskIds && plan.deletedTaskIds.length) {
      const set = new Set(plan.deletedTaskIds);
      st.tasks.forEach(t => { if (set.has(t.id)) { t.dropped = true; t.updatedAt = now; } });
    }

    if (WB.isRestDay(date)) {
      st.tasks = st.tasks.filter(t => t.date !== date);
    } else if (plan.tasks && plan.tasks.length) {
      st.tasks = st.tasks.filter(t => t.date !== date);
      st.tasks = st.tasks.concat(plan.tasks.map(t => ({
        id: t.id || WB.uid(), date, title: t.title, category: t.category || '其他',
        priority: t.priority || 2, coreId: t.coreId || null, estMin: t.estMin || 60,
        difficulty: t.difficulty || 'easy', done: !!t.done, dropped: false,
        order: t.order || 0, updatedAt: now
      })));
    }

    if (plan.events && plan.events.length) {
      st.events = st.events.filter(e => e.date !== date);
      st.events = st.events.concat(plan.events.map(e => ({
        id: e.id || WB.uid(), date, start: e.start || '09:00', end: e.end || '10:00',
        title: e.title || '', type: e.type || 'task', color: e.color || null,
        done: !!e.done, updatedAt: now
      })));
    }

    WB.commit();
  },

  // 今日学习方法提示（按日期轮换）
  tipFor(date) {
    const seed = parseInt(String(date).slice(-2), 10) || 1;
    return TIPS[seed % TIPS.length];
  }
};
