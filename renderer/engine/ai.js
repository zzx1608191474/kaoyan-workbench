// AI 规划：组装提示词、调用 DeepSeek、解析 JSON、生成「预览-确认」、应用
WB.engine.ai = {
  isConfigured() {
    const c = WB.state && WB.state.settings && WB.state.settings.ai;
    return !!(c && c.apiKey);
  },

  // 完整规划某天（任务 + 时间表），核心任务强制保留
  async planAndPreview(targetDate) {
    const baseline = WB.engine.tasks.rulePlan(targetDate);
    if (WB.isRestDay(targetDate)) {
      this._showPreview(baseline, '明天是休息日，不安排学习任务');
      return;
    }
    if (!this.isConfigured()) {
      this._showPreview(baseline, '规则引擎方案（配置 AI Key 后可智能规划）');
      return;
    }
    WB.openModal('<div class="loading"><div class="spinner"></div>AI 正在为你规划…</div>');
    try {
      const plan = await this._callFullPlan(targetDate, baseline);
      this._showPreview(plan, 'AI 智能规划（已核对核心任务）');
    } catch (err) {
      WB.toast('AI 规划失败，已回退规则方案：' + err.message, true);
      this._showPreview(baseline, '规则引擎方案（AI 调用失败，自动回退）');
    }
  },

  // 重新规划某天时间表（围绕突发事件，任务不变）
  async planTimetableAndPreview(date) {
    if (!this.isConfigured()) {
      this._showTimetablePreview({ date, events: this._fallbackEvents(date) }, '规则方案（未配置 AI）');
      return;
    }
    WB.openModal('<div class="loading"><div class="spinner"></div>AI 正在重排时间表…</div>');
    try {
      const plan = await this._callTimetablePlan(date);
      this._showTimetablePreview(plan, 'AI 时间表重排');
    } catch (err) {
      WB.toast('AI 重排失败：' + err.message, true);
      this._showTimetablePreview({ date, events: this._fallbackEvents(date) }, '规则方案（AI 失败回退）');
    }
  },

  // ---------- AI 调用 ----------
  _context() {
    const st = WB.state;
    const p = st.profile || {};
    return {
      targetSchool: p.targetSchool || '未定',
      targetMajor: p.targetMajor || '未定',
      targetScore: p.targetScore || 0,
      subjects: p.subjects || {},
      scores: p.scores || {},
      weakPoints: p.weakPoints || [],
      dailyMin: p.dailyMinutes || 180,
      examDate: p.examDate || ''
    };
  },

  _systemPrompt() {
    return '你是我的考研备考规划教练。我会告诉你我的目标院校、报考科目、备考阶段、每天可用时长、完成情况、课程和突发事件。\n'
      + '你的任务是合理地为我安排每天的学习任务和时间表，帮我按「基础→强化→冲刺」稳步推进、不贪多、能坚持。\n'
      + '规则：我报考的核心科目（数学/英语/政治/专业课）每天都必须有对应任务且不可删除；昨日未完成的机动任务要么顺延要么放弃；每日总学习时长尽量接近我的可用时长，任务总数控制在 4-5 项以内；政治在基础阶段不用安排，强化和冲刺阶段再安排。如果提供了各科当前分数或薄弱项，优先给薄弱科目多安排一点时间。\n'
      + '你必须只输出一个 JSON 对象，不要输出任何其他文字。';
  },

  async _callFullPlan(targetDate, baseline) {
    const st = WB.state;
    const ctx = this._context();
    const today = WB.today();
    const yesterday = WB.addDays(targetDate, -1);
    const candidates = st.tasks.filter(t => t.date === yesterday && !t.done && !t.coreId && !t.dropped);

    const sub = ctx.subjects || {};
    const subjectNames = [];
    if (sub.math && sub.math !== '不考') subjectNames.push('数学（' + sub.math + '）');
    subjectNames.push('英语（' + (sub.english || '英语一') + '）');
    if (sub.politics) subjectNames.push('政治');
    if (sub.major) subjectNames.push(sub.major + '（专业课）');
    const subjectsText = subjectNames.join('、') || '待定';

    const sc = ctx.scores || {};
    const scoresText = ['数学', '英语', '政治', '专业课']
      .map(k => k + '：' + (sc[k] != null && sc[k] !== '' ? sc[k] : '未填')).join('，');
    const weakText = (ctx.weakPoints && ctx.weakPoints.length) ? ctx.weakPoints.join('、') : '（未填）';

    const coreTasks = WB.engine.tasks._buildTasksForDate(targetDate);
    const todayDone = st.tasks.filter(t => t.date === today && t.done).map(t => t.title);
    const todayUndone = st.tasks.filter(t => t.date === today && !t.done && !t.dropped).map(t => t.title);
    const emergencies = st.events.filter(e => e.type === 'emergency').map(e => `${e.date} ${e.start}-${e.end} ${e.title}`);
    const classes = WB.classesFor(targetDate).map(c => `${c.start}-${c.end} ${c.name || '课程'}`);
    const avail = WB.availableMinutes(targetDate);

    const user =
      `【我的目标】\n目标院校：${ctx.targetSchool}\n目标专业：${ctx.targetMajor}\n目标分数：${ctx.targetScore || '未定'}\n报考科目：${subjectsText}\n当前各科分数（自测/模拟考，判断薄弱科）：${scoresText}\n已知薄弱项：${weakText}\n每天自习时长：${avail} 分钟（明天任务总时长尽量接近这个数，课程时间由课表单独安排）\n\n`
      + `【核心科目任务（明天必做，不可删除）】\n${coreTasks.map(t => `- ${t.title}（${t.category}，${t.estMin}分钟）`).join('\n')}\n\n`
      + `【明日课表（必须保留，学习安排要避开这些时间）】\n${classes.length ? classes.join('\n') : '（无课）'}\n\n`
      + `【今日（${today}）完成情况】\n已完成：${todayDone.length ? todayDone.join('、') : '（无）'}\n未完成：${todayUndone.length ? todayUndone.join('、') : '（无）'}\n\n`
      + `【昨日（${yesterday}）未完成的机动任务候选（可顺延或放弃）】\n${candidates.length ? candidates.map(t => `- [${t.id}] ${t.title}（${t.category}，优先级${t.priority}，${t.estMin}分钟）`).join('\n') : '（无）'}\n\n`
      + `【最近的突发事件】\n${emergencies.length ? emergencies.join('\n') : '（无）'}\n\n`
      + `请为明天（${targetDate} ${WB.weekdayCN(targetDate)}）制定计划。要求：\n`
      + `1. 从上述"候选"里决定每个任务是顺延还是放弃（放弃的填进 deletedTaskIds）；\n`
      + `2. 新增合适的机动任务（extraTasks），总时长尽量接近 ${avail} 分钟，但任务总数（核心+顺延+新增）控制在 5 个以内，别贪多；\n`
      + `3. 给出明天的时间表 events（先放课程，再把学习任务填入课程外的空闲时间，含休息，24 小时制 HH:MM）。\n\n`
      + `严格按此 JSON 结构输出：\n`
      + `{"deletedTaskIds":["候选任务的id..."],"extraTasks":[{"title":"...","category":"...","priority":1,"estMin":30}],"events":[{"start":"08:00","end":"09:00","title":"...","type":"task"}],"rationale":"简短中文说明（100字内）"}\n`
      + `type 取值：task / break / emergency。`;

    const content = await window.api.aiChat(st.settings.ai, [
      { role: 'system', content: this._systemPrompt() },
      { role: 'user', content: user }
    ]);
    const ai = this._parseJSON(content);
    return this._mergeFull(targetDate, baseline, ai);
  },

  async _callTimetablePlan(date) {
    const st = WB.state;
    const tasks = st.tasks.filter(t => t.date === date && !t.dropped);
    const emergencies = st.events.filter(e => e.date === date && e.type === 'emergency');
    const classes = WB.classesFor(date).map(c => `${c.start}-${c.end} ${c.name || '课程'}`);
    const avail = WB.availableMinutes(date);

    const user =
      `请为 ${date} ${WB.weekdayCN(date)} 重排时间表。\n`
      + `当天需要完成的任务：\n${tasks.map(t => `- ${t.title}（${t.estMin}分钟）`).join('\n')}\n\n`
      + `当天课表（时间不可改动，必须保留）：\n${classes.length ? classes.join('\n') : '（无课）'}\n\n`
      + `已加入的突发事件（时间不可改动，必须保留）：\n${emergencies.length ? emergencies.map(e => `- ${e.start}-${e.end} ${e.title}`).join('\n') : '（无）'}\n\n`
      + `请围绕课程和突发事件重新安排一整天的时间表（学习任务填入空闲时间，含休息），可用学习时长约 ${avail} 分钟。\n`
      + `严格按此 JSON 结构输出：\n`
      + `{"events":[{"start":"08:00","end":"09:00","title":"...","type":"task"}],"rationale":"简短说明"}\n`
      + `type 取值：task / break / emergency。突发事件原样保留。`;

    const content = await window.api.aiChat(st.settings.ai, [
      { role: 'system', content: this._systemPrompt() },
      { role: 'user', content: user }
    ]);
    const ai = this._parseJSON(content);
    const evs = (ai.events || []).concat(emergencies.map(e => ({ start: e.start, end: e.end, title: e.title, type: 'emergency' })));
    return { date, events: evs, rationale: ai.rationale || '' };
  },

  // AI 结果 + 规则基线合并：核心任务强制保留
  _mergeFull(targetDate, baseline, ai) {
    const coreTasks = WB.engine.tasks._buildTasksForDate(targetDate);
    const coreTitles = new Set(coreTasks.map(t => t.title));
    const yesterday = WB.addDays(targetDate, -1);
    const candidates = WB.state.tasks.filter(t => t.date === yesterday && !t.done && !t.coreId && !t.dropped);

    const delIds = (ai.deletedTaskIds || []).filter(id => candidates.some(c => c.id === id));
    const delSet = new Set(delIds);
    const carry = candidates.filter(c => !delSet.has(c.id)).map(c => ({
      ...c, id: WB.uid(), date: targetDate, done: false, dropped: false, updatedAt: WB.now()
    }));

    const extra = (ai.extraTasks || [])
      .filter(t => t && t.title && !coreTitles.has(t.title))
      .map(t => ({
        id: WB.uid(), date: targetDate, title: t.title, category: t.category || '其他',
        priority: t.priority || 2, coreId: null, estMin: t.estMin || 60,
        done: false, order: 500, updatedAt: WB.now()
      }));

    const tasks = coreTasks.concat(carry, extra);
    const events = (ai.events && ai.events.length) ? ai.events : baseline.events;
    return {
      date: targetDate, tasks, events,
      deletedTaskIds: delIds,
      rationale: ai.rationale || baseline.rationale
    };
  },

  _fallbackEvents(date) {
    const st = WB.state;
    const tasks = st.tasks.filter(t => t.date === date && !t.dropped);
    const emergencies = st.events.filter(e => e.date === date && e.type === 'emergency');
    const base = WB.engine.tasks._buildDayEvents(date, tasks);
    return base.concat(emergencies.map(e => ({ start: e.start, end: e.end, title: e.title, type: 'emergency', done: false })));
  },

  // ---------- 解析 ----------
  _parseJSON(text) {
    if (!text) throw new Error('AI 返回为空');
    let s = String(text).trim();
    s = s.replace(/```json/gi, '').replace(/```/g, '');
    const start = s.indexOf('{');
    const end = s.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) throw new Error('AI 未返回有效 JSON');
    return JSON.parse(s.slice(start, end + 1));
  },

  // ---------- 预览 ----------
  _showPreview(plan, subtitle) {
    const st = WB.state;
    const yesterday = WB.addDays(plan.date, -1);
    const yesterdayTitles = new Set(st.tasks.filter(t => t.date === yesterday && !t.coreId).map(t => t.title));

    const rows = (plan.tasks || []).map(t => {
      if (t.coreId) return { op: 'keep', label: '核心', text: t.title + ' · ' + (t.estMin || 60) + '分钟' };
      if (yesterdayTitles.has(t.title)) return { op: 'move', label: '顺延', text: t.title };
      return { op: 'add', label: '新增', text: t.title + ' · ' + (t.estMin || 60) + '分钟' };
    });

    const deleted = (plan.deletedTaskIds || []).map(id => {
      const t = st.tasks.find(x => x.id === id);
      return { op: 'del', label: '放弃', text: t ? t.title : id };
    });

    const evRows = (plan.events || []).map(e => ({
      op: e.type === 'emergency' ? 'move' : 'keep',
      label: e.type === 'emergency' ? '突发' : '安排',
      text: `${e.start}-${e.end} ${e.title}`
    }));

    const html =
      `<h2>${plan.date} ${WB.weekdayCN(plan.date)} 计划预览</h2>
       <div class="sub">${WB.escape(subtitle)}</div>
       <div class="card-title">任务调整</div>
       <div class="diff-list">${this._diffHTML(rows.concat(deleted))}</div>
       <div class="card-title" style="margin-top:16px">时间表</div>
       <div class="diff-list">${this._diffHTML(evRows)}</div>
       ${plan.rationale ? `<div class="sub" style="margin-top:14px">📝 ${WB.escape(plan.rationale)}</div>` : ''}
       <div class="modal-actions">
         <button class="btn" id="plan-cancel">取消</button>
         <button class="btn btn-primary" id="plan-apply">确认应用</button>
       </div>`;

    WB.openModal(html);
    document.getElementById('plan-cancel').onclick = WB.closeModal;
    document.getElementById('plan-apply').onclick = () => {
      WB.engine.tasks.applyPlan(plan);
      WB.closeModal();
      WB.toast('已应用到 ' + plan.date);
    };
  },

  _showTimetablePreview(plan, subtitle) {
    const evRows = (plan.events || []).map(e => ({
      op: e.type === 'emergency' ? 'move' : 'keep',
      label: e.type === 'emergency' ? '突发' : '安排',
      text: `${e.start}-${e.end} ${e.title}`
    }));
    const html =
      `<h2>${plan.date} 时间表预览</h2>
       <div class="sub">${WB.escape(subtitle)}</div>
       <div class="diff-list">${this._diffHTML(evRows)}</div>
       ${plan.rationale ? `<div class="sub" style="margin-top:14px">📝 ${WB.escape(plan.rationale)}</div>` : ''}
       <div class="modal-actions">
         <button class="btn" id="plan-cancel">取消</button>
         <button class="btn btn-primary" id="plan-apply">确认应用</button>
       </div>`;
    WB.openModal(html);
    document.getElementById('plan-cancel').onclick = WB.closeModal;
    document.getElementById('plan-apply').onclick = () => {
      WB.engine.tasks.applyPlan({ date: plan.date, tasks: [], events: plan.events, deletedTaskIds: [] });
      WB.closeModal();
      WB.toast('时间表已更新');
    };
  },

  // ---------- 拍照识别：教材页出题 + 试卷分析 ----------

  _detectSubject(text, subject) {
    if (subject && subject !== '专业课') return subject;
    const t = text || '';
    if (/数学|函数|导数|微分|积分|极限|矩阵|行列式|线性代数|概率|随机|方程/.test(t)) return '数学';
    if (/英语|单词|词汇|语法|从句|阅读|翻译|作文|长难句|passage|reading/i.test(t)) return '英语';
    if (/政治|马原|毛概|史纲|思修|时政|哲学|资本|唯物|辩证法/.test(t)) return '政治';
    return subject || '专业课';
  },

  _scoresText(ctx) {
    const sc = ctx.scores || {};
    return ['数学', '英语', '政治', '专业课']
      .map(k => k + '：' + (sc[k] != null && sc[k] !== '' ? sc[k] : '未填')).join('，');
  },

  _weakText(ctx) {
    return (ctx.weakPoints && ctx.weakPoints.length) ? ctx.weakPoints.join('、') : '（未填）';
  },

  // 教材某页 → 推荐题目（含题型）。返回 { source, subject, questions:[{title,qType,estMin,category}], rationale }
  async recommendQuestions(text, subject) {
    const ctx = this._context();
    const subjectName = this._detectSubject(text, subject);
    if (!this.isConfigured()) return this._ruleQuestions(subjectName, text);
    const sys = '你是考研辅导老师。我会给你教材某一页的 OCR 文字（可能有错字），请判断这段内容属于哪个考点，并出 3-5 道针对这一页内容的练习题。'
      + '每题给出：题目 title、题型 qType（选择题/填空题/计算题/简答题/证明题/翻译题 等）、预计用时 estMin（整数分钟）、类别 category（填科目名）。'
      + '结合我的当前分数和薄弱项控制难度，题目要具体、可直接做。只输出一个 JSON 对象，不要输出其他文字。';
    const user =
      `科目：${subjectName}\n当前各科分数：${this._scoresText(ctx)}\n已知薄弱项：${this._weakText(ctx)}\n\n`
      + `教材页内容（OCR）：\n${String(text || '').slice(0, 3000)}\n\n`
      + `严格按此 JSON 结构输出：{"questions":[{"title":"...","qType":"...","estMin":15,"category":"..."}],"rationale":"简短中文说明（80字内）"}`;
    const content = await window.api.aiChat(WB.state.settings.ai, [
      { role: 'system', content: sys },
      { role: 'user', content: user }
    ]);
    const ai = this._parseJSON(content);
    const questions = (ai.questions || [])
      .filter(q => q && q.title)
      .map(q => ({
        title: q.title, qType: q.qType || '练习题',
        estMin: Number(q.estMin) || 15, category: q.category || subjectName
      }));
    if (!questions.length) throw new Error('AI 未返回题目');
    return { source: 'ai', subject: subjectName, questions, rationale: ai.rationale || '' };
  },

  _ruleQuestions(subjectName, text) {
    const t = text || '';
    const has = (re) => re.test(t);
    const pool = [];
    if (subjectName === '数学') {
      if (has(/导数|微分|求导/)) pool.push({ title: '求下列函数的导数：y = x²·ln x', qType: '计算题', estMin: 15 });
      if (has(/极限/)) pool.push({ title: '求极限：lim(x→0) (sin x)/x', qType: '计算题', estMin: 10 });
      if (has(/积分|定积分/)) pool.push({ title: '计算定积分：∫₀¹ x·eˣ dx', qType: '计算题', estMin: 15 });
      if (has(/矩阵|行列式|线性代数/)) pool.push({ title: '计算三阶行列式并判断矩阵是否可逆', qType: '计算题', estMin: 15 });
      if (has(/概率|随机|分布/)) pool.push({ title: '已知 X~N(μ,σ²)，求 P(X>μ+σ)', qType: '计算题', estMin: 10 });
      if (has(/函数|单调|极值/)) pool.push({ title: '讨论函数 f(x)=x³-3x 的单调区间与极值', qType: '计算题', estMin: 15 });
    } else if (subjectName === '英语') {
      if (has(/单词|词汇/)) pool.push({ title: '整理本页出现的核心词汇并各造一个例句', qType: '翻译题', estMin: 15 });
      if (has(/阅读|passage|reading/i)) pool.push({ title: '给本段划分结构并概括段落大意', qType: '简答题', estMin: 15 });
      if (has(/语法|从句|时态/)) pool.push({ title: '找出本页所有定语从句并说明先行词', qType: '简答题', estMin: 15 });
      if (has(/翻译/)) pool.push({ title: '把本页划线句子翻译成中文', qType: '翻译题', estMin: 15 });
    } else if (subjectName === '政治') {
      pool.push({ title: '用自己的话复述本页核心观点，并各举一个例子', qType: '简答题', estMin: 15 });
      pool.push({ title: '整理本页 3 个关键概念的定义与易错点', qType: '简答题', estMin: 10 });
    } else {
      pool.push({ title: '梳理本页知识点，写出框架笔记', qType: '简答题', estMin: 15 });
      pool.push({ title: '就本页内容自编 2 道小题并作答', qType: '简答题', estMin: 15 });
    }
    if (!pool.length) {
      pool.push({ title: '精读本页，用一句话概括核心考点', qType: '简答题', estMin: 10 });
      pool.push({ title: '把本页例题重做一遍并核对步骤', qType: '计算题', estMin: 20 });
    }
    return {
      source: 'rule', subject: subjectName,
      questions: pool.slice(0, 4).map((q, i) => ({ ...q, category: subjectName, title: (i + 1) + '. ' + q.title })),
      rationale: '未配置 AI Key，已按本页关键词 + 科目给出规则题目（可手动修改）。'
    };
  },

  // 试卷 → 薄弱项 + 后续路线。返回 { source, subject, weakPoints:[], analysis, roadmap:[] }
  async analyzeExam(text, subject) {
    const ctx = this._context();
    const subjectName = this._detectSubject(text, subject);
    if (!this.isConfigured()) return this._ruleExam(subjectName, text);
    const sys = '你是考研阅卷与辅导老师。根据一份试卷的 OCR 文字帮我做试卷分析。'
      + '找出薄弱项 weakPoints（字符串数组，2-4 条，具体到考点或题型）、写一段分析 analysis（中文，150字内）、给出后续复习路线 roadmap（字符串数组，3-5 条按优先级从高到低）。'
      + '结合我的当前分数和已知薄弱项。只输出一个 JSON 对象，不要输出其他文字。';
    const user =
      `科目：${subjectName}\n当前各科分数：${this._scoresText(ctx)}\n已知薄弱项：${this._weakText(ctx)}\n\n`
      + `试卷内容（OCR）：\n${String(text || '').slice(0, 4000)}\n\n`
      + `严格按此 JSON 结构输出：{"weakPoints":["..."],"analysis":"...","roadmap":["..."]}`;
    const content = await window.api.aiChat(WB.state.settings.ai, [
      { role: 'system', content: sys },
      { role: 'user', content: user }
    ]);
    const ai = this._parseJSON(content);
    if (!ai.weakPoints || !ai.weakPoints.length) throw new Error('AI 未返回薄弱项');
    return { source: 'ai', subject: subjectName, weakPoints: ai.weakPoints, analysis: ai.analysis || '', roadmap: ai.roadmap || [] };
  },

  _ruleExam(subjectName, text) {
    const t = text || '';
    const weak = [];
    if (subjectName === '数学') {
      if (/导数|微分/.test(t)) weak.push('导数与微分计算不熟练');
      if (/积分/.test(t)) weak.push('积分运算易错');
      if (/极限/.test(t)) weak.push('极限求解方法掌握不牢');
      if (/矩阵|行列式/.test(t)) weak.push('线性代数计算错误率高');
      if (/概率/.test(t)) weak.push('概率统计题型不熟');
    } else if (subjectName === '英语') {
      if (/阅读|passage|reading/i.test(t)) weak.push('阅读理解定位能力弱');
      if (/翻译/.test(t)) weak.push('翻译长难句把握不准');
      if (/单词|词汇/.test(t)) weak.push('核心词汇量不足');
      if (/作文|写作/.test(t)) weak.push('作文结构与表达欠缺');
    } else if (subjectName === '政治') {
      weak.push('主观题背诵不牢');
      weak.push('选择题易错点未归纳');
    } else {
      weak.push('核心概念理解不深');
      weak.push('答题步骤不规范');
    }
    if (weak.length < 2) weak.push('基础计算/作答还需加强', '综合题熟练度不足');
    return {
      source: 'rule', subject: subjectName,
      weakPoints: weak.slice(0, 4),
      analysis: '未配置 AI Key，以上薄弱项是按试卷关键词做的规则判断，供参考。',
      roadmap: [
        '先把本卷错题逐题重做并归因',
        '针对上面薄弱项每天安排 30 分钟专项练习',
        '一周后再做一套同类型卷检验提升',
        '把反复出错的考点做成错题本并定期回看'
      ]
    };
  },

  _diffHTML(rows) {
    if (!rows.length) return '<div class="empty">无变化</div>';
    return rows.map(r =>
      `<div class="diff-row ${r.op}"><span class="op">${r.label}</span><span>${WB.escape(r.text)}</span></div>`
    ).join('');
  }
};
