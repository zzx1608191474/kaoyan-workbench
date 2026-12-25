// AI 规划：组装提示词、调用 DeepSeek、解析 JSON、生成「预览-确认」、应用
WB.engine.ai = {
  isConfigured() {
    const c = WB.state && WB.state.settings && WB.state.settings.ai;
    return !!(c && c.apiKey);
  },

  // 完整规划某天（任务 + 时间表），核心任务强制保留
  async planAndPreview(targetDate) {
    const baseline = WB.engine.tasks.rulePlan(targetDate);
    if (!this.isConfigured()) {
      this._showPreview(baseline, WB.isRestDay(targetDate)
        ? '所选日期为休息日'
        : '规则引擎方案（配置 AI Key 后可智能规划）');
      return;
    }
    this._showPlanningChat(targetDate, baseline);
  },

  async _showPlanningChat(targetDate, baseline) {
    const state = WB.state;
    const readHistory = () => Array.isArray(state.planningChat) ? state.planningChat.filter(message =>
      message && ['user', 'assistant'].includes(message.role)
      && typeof message.content === 'string' && typeof message.date === 'string'
    ) : [];
    let history = readHistory();
    const append = async (role, content) => {
      const last = history.at(-1);
      // 防止连续重复提交同一条消息污染上下文
      if (role === 'user' && last && last.role === 'user' && last.date === targetDate && last.content === content) {
        return;
      }
      history.push({ role, content, date: targetDate });
      state.planningChat = history;
      WB.markSyncStamp('planningChat');
      if (WB.state === state && !await WB.save(true)) throw new Error('对话保存失败');
    };

    const avail = WB.availableMinutes(targetDate);
    const activeSubs = WB.engine.tasks.activeSubjects(WB.engine.tasks.phaseFor(targetDate), targetDate);

    WB.openModal(`
      <h2>AI 规划对话</h2>
      <div class="sub">规划 ${targetDate} ${WB.weekdayCN(targetDate)} 的任务和时间表</div>
      <div class="plan-chat-tools">
        <button class="btn btn-ghost btn-sm" type="button" id="plan-chat-prefs">长期偏好摘要</button>
        <button class="btn btn-ghost btn-sm" type="button" id="plan-chat-archive">归档旧对话</button>
      </div>
      <div class="plan-constraints" aria-label="本次规划约束">
        <label class="constraint-item"><span>可用时长</span>
          <input type="number" class="input" id="plan-c-min" min="30" max="600" step="15" placeholder="${avail}m">
        </label>
        <label class="constraint-item"><span>侧重</span>
          <select class="select" id="plan-c-focus">
            <option value="">默认均衡</option>
            <option value="推进新课">推进新课</option>
            <option value="补收尾">补收尾</option>
            <option value="刷错题">刷错题</option>
          </select>
        </label>
        <div class="constraint-item constraint-skip"><span>临时跳过</span>
          ${activeSubs.map(s => `<label class="skip-chip"><input type="checkbox" data-plan-skip="${WB.escape(s)}">${WB.escape(s)}</label>`).join('')}
        </div>
      </div>
      <div class="plan-chat-log" id="plan-chat-log" role="log" aria-label="规划对话"></div>
      <form id="plan-chat-form">
        <label for="plan-chat-input">给 AI 的消息</label>
        <textarea class="textarea" id="plan-chat-input" maxlength="3000" placeholder="例如：这一天只有 2 小时，408 优先做链表错题。"></textarea>
        <div class="hint" id="plan-chat-status" role="status"></div>
        <div class="modal-actions">
          <button class="btn" type="button" id="plan-chat-close">关闭</button>
          <button class="btn" type="button" id="plan-chat-rule" hidden>查看规则方案</button>
          <button class="btn" type="submit" id="plan-chat-send">发送</button>
          <button class="btn btn-primary" type="button" id="plan-chat-preview">生成计划预览</button>
        </div>
      </form>`);

    const log = document.getElementById('plan-chat-log');
    const form = document.getElementById('plan-chat-form');
    const input = document.getElementById('plan-chat-input');
    const status = document.getElementById('plan-chat-status');
    const send = document.getElementById('plan-chat-send');
    const preview = document.getElementById('plan-chat-preview');
    const rule = document.getElementById('plan-chat-rule');
    const renderMessages = () => {
      const greeting = { role: 'assistant', content: targetDate + ' 想重点学什么？可以告诉我可用时长、薄弱项或固定安排。' };
      log.innerHTML = [greeting, ...history].map(m => `
        <div class="plan-chat-message ${m.role === 'user' ? 'mine' : ''}">
          <strong>${m.role === 'user' ? '你' : 'AI'}${m.date ? ' · ' + WB.escape(m.date) : ''}</strong>
          <div>${WB.escape(m.content)}</div>
        </div>`).join('');
      log.scrollTop = log.scrollHeight;
    };
    renderMessages();

    const readConstraints = () => {
      const rawMin = document.getElementById('plan-c-min')?.value.trim();
      const parsedMin = rawMin ? parseInt(rawMin, 10) : null;
      const minutes = parsedMin && parsedMin >= 30 && parsedMin <= 600 ? parsedMin : null;
      const focus = document.getElementById('plan-c-focus')?.value || '';
      const skipSubjects = [...document.querySelectorAll('[data-plan-skip]:checked')].map(el => el.dataset.planSkip);
      return { minutes, focus, skipSubjects };
    };
    const setBusy = (busy) => {
      input.disabled = send.disabled = preview.disabled = busy;
    };
    const run = async (makePlan) => {
      const text = input.value.trim();
      const constraints = readConstraints();
      const hasConstraints = !!(constraints.minutes || constraints.focus || constraints.skipSubjects.length);
      if (this._planningRequest || (!makePlan && !text && !hasConstraints && history.at(-1)?.role !== 'user')) return;
      setBusy(true);
      rule.hidden = true;
      status.textContent = makePlan ? '正在生成计划…' : 'AI 正在回复…';

      const request = (async () => {
        if (text) {
          await append('user', text);
          input.value = '';
          renderMessages();
        }
        if (!makePlan) {
          await append('assistant', await this._callPlanningChat(targetDate, history, constraints));
          return;
        }
        if (WB.isRestDay(targetDate)) return baseline;

        const plan = await this._callFullPlan(targetDate, baseline, history, [], constraints);
        const draft = plan.tasks.map(t => `${t.title}（${t.estMin} 分钟）`).join('\n');
        const timetable = plan.events.map(e => `${e.start}–${e.end} ${e.title}`).join('\n');
        await append('assistant', [`${plan.date} 的计划草案`, plan.rationale, draft, timetable].filter(Boolean).join('\n\n'));
        return plan;
      })();

      this._planningRequest = request;
      try {
        const plan = await request;
        if (!form.isConnected) return;
        if (plan) {
          this._showPreview(plan, plan === baseline ? '所选日期为休息日' : '根据规划对话生成',
            () => this._showPlanningChat(targetDate, baseline));
        } else {
          renderMessages();
          status.textContent = '';
        }
      } catch (err) {
        if (!form.isConnected) return;
        renderMessages();
        status.textContent = '请求失败，请重试。' + err.message;
        rule.hidden = !makePlan;
      } finally {
        this._planningRequest = null;
        setBusy(false);
        if (form.isConnected) input.focus();
      }
    };

    form.onsubmit = (event) => {
      event.preventDefault();
      run(false);
    };
    preview.onclick = () => run(true);
    rule.onclick = () => this._showPreview(baseline, '规则引擎方案',
      () => this._showPlanningChat(targetDate, baseline));
    document.getElementById('plan-chat-close').onclick = WB.closeModal;
    document.getElementById('plan-chat-prefs').onclick = () => this._showPlanningPrefs(() => this._showPlanningChat(targetDate, baseline));
    document.getElementById('plan-chat-archive').onclick = async () => {
      if (history.length <= 10) { WB.toast('当前对话不超过 10 条，无需归档'); return; }
      const kept = history.slice(-10);
      const removed = history.length - kept.length;
      state.meta.archivedChatCount = (state.meta.archivedChatCount || 0) + removed;
      history = kept;
      state.planningChat = history;
      WB.markSyncStamp('planningChat');
      await WB.save(true);
      renderMessages();
      WB.toast(`已归档 ${removed} 条较早对话，保留最近 10 条`);
    };

    if (this._planningRequest) {
      setBusy(true);
      status.textContent = '上一次请求仍在处理…';
      try {
        await this._planningRequest;
        status.textContent = '';
      } catch (err) {
        status.textContent = '请求失败，请重试。' + err.message;
      }
      if (!form.isConnected) return;
      history = readHistory();
      renderMessages();
      setBusy(false);
    }
    input.focus();
  },

  _showPlanningPrefs(onBack) {
    const current = (WB.state.meta && WB.state.meta.planningSummary) || '';
    WB.openModal(`
      <h2>长期偏好摘要</h2>
      <div class="sub">记录跨日期持续生效的习惯与约束（每次规划都会发给 AI），避免旧对话过期或占满上下文。</div>
      <textarea class="textarea" id="plan-prefs-input" rows="5" maxlength="1000" placeholder="例如：早上 8:30-11:30 效率最高放数学；晚上只做单词和复盘；每晚 22:30 结束学习。">${WB.escape(current)}</textarea>
      <div class="modal-actions">
        <button class="btn" id="plan-prefs-back">返回对话</button>
        <button class="btn btn-primary" id="plan-prefs-save">保存摘要</button>
      </div>`);
    document.getElementById('plan-prefs-back').onclick = onBack;
    document.getElementById('plan-prefs-save').onclick = async () => {
      WB.state.meta.planningSummary = document.getElementById('plan-prefs-input').value.trim();
      WB.markSyncStamp('planningSummary');
      await WB.save(true);
      WB.toast('长期偏好摘要已保存');
      onBack();
    };
  },

  _planningHistory(messages) {
    // 对历史连续重复的相同消息做去重，避免浪费 30 条上下文窗口
    const deduped = [];
    for (const m of messages) {
      const prev = deduped.at(-1);
      if (prev && prev.role === m.role && prev.date === m.date && prev.content === m.content) continue;
      deduped.push(m);
    }
    return deduped.slice(-30).map(({ role, date, content }) => ({
      role, content: `[规划日期 ${date}]\n${content}`
    }));
  },

  _formatConstraints(constraints) {
    if (!constraints) return '';
    const parts = [];
    if (constraints.minutes) parts.push(`可用时长上限 ${constraints.minutes} 分钟`);
    if (constraints.focus) parts.push(`今日侧重：${constraints.focus}`);
    if (constraints.skipSubjects && constraints.skipSubjects.length) {
      parts.push(`临时跳过科目：${constraints.skipSubjects.join('、')}`);
    }
    return parts.length ? `【本次规划约束】${parts.join('；')}` : '';
  },

  async _callPlanningChat(targetDate, messages, constraints = null) {
    const context = this._fullPlanContext(targetDate);
    const constraintText = this._formatConstraints(constraints);
    const content = await window.api.aiChat(WB.state.settings.ai, [
      { role: 'system', content: '你是考研备考规划教练，和用户讨论指定日期的备考安排。结合目标、备考阶段、核心科目、任务进度和固定时间，给出简短、具体的建议。每条历史消息标有当时的规划日期，具体时段和可用时长默认只适用该日期。参考历史的学习进度和长期偏好，用当前的规划日期和已知进度回答。可以追问，会话还在讨论中，不要声称已经改动或保存计划。请用简短中文直接回复。' },
      { role: 'user', content: context + (constraintText ? '\n' + constraintText : '') },
      ...this._planningHistory(messages)
    ], 'text');
    if (typeof content !== 'string' || !content.trim()) throw new Error('AI 未返回对话内容');
    return content.trim();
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
      + '规则：我报考的核心科目（数学/英语/政治/专业课）每天都必须有对应任务且不可删除；昨日未完成的机动任务要么顺延要么放弃；每日总学习时长尽量接近我的可用时长，任务总数控制在 4-5 项以内；允许安排的科目和政治启动日以当前档案为准。如果提供了各科当前分数或薄弱项，优先给薄弱科目多安排一点时间。\n'
      + '你必须只输出一个 JSON 对象，不要输出任何其他文字。';
  },

  _fullPlanContext(targetDate) {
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

    const phase = WB.engine.tasks.phaseFor(targetDate);
    const summary = WB.getLog(today)?.summary;
    const planningSummary = (st.meta && st.meta.planningSummary) || '';
    const study = WB.engine.study;
    const settings = study.settings();
    const active = WB.engine.tasks.activeSubjects(phase, targetDate);
    const chapters = active.map(subject => {
      if (subject === '英语') return '英语：持续滚动轨道（按每日预算安排背词/长难句/精读，不按一次性章节推进）';
      const units = study.progress(subject, targetDate);
      const next = units.find(u => !u.doneOn);
      const latest = units.filter(u => u.doneOn).sort((a, b) => b.doneOn.localeCompare(a.doneOn))[0];
      if (!units.length) return '';
      const stageDesc = next ? `当前阶段「${study.stageLabels[next.stage] || next.stage}」${next.stageNote ? '，备注：' + next.stageNote : ''}` : '';
      return subject + '：最近完成 ' + (latest?.title || '暂无')
        + '；下一单元 ' + (next ? next.title + '（chapterId=' + next.id + '，' + stageDesc + '）' : '已完成本轮');
    }).filter(Boolean).join('\n');
    const recent = study.recentSummary(targetDate, 7);
    const recentText = recent.bySubject.map(r =>
      `${r.subject}：近7天完成 ${r.done}/${r.total}`
      + (r.stuckChapterId ? `（⚠️ 卡壳：${r.stuckTitle} 已连续 ${r.stuckDays} 次未完成，需拆小步骤并标注更细阶段）` : '')
    ).join('\n');
    const paceList = study.paceFor(targetDate);
    const paceText = paceList.map(p =>
      `${p.subject}：已完 ${p.done}/${p.total}，剩 ${p.remaining} 单元，建议每周 ${p.perWeek} 单元（近期 ${p.recentPace}/周，${p.status}）`
    ).join('\n');
    const week = study.weekly(study.weekStart(today));
    const weak = week.weak.slice(0, 5).map(point => point.topic + '（' + point.count + ' 天）').join('、');

    return `【我的目标】\n目标院校：${ctx.targetSchool}\n目标专业：${ctx.targetMajor}\n目标分数：${ctx.targetScore || '未定'}\n规划日期：${targetDate} ${WB.weekdayCN(targetDate)}（${phase}阶段）\n报考科目：${subjectsText}\n当前各科分数（自测/模拟考，判断薄弱科）：${scoresText}\n已知薄弱项：${weakText}\n默认每日自习时长：${avail} 分钟（若本次对话给出了不同的可用时长，以本次对话为准）\n\n`
      + (planningSummary ? `【长期偏好摘要】\n${planningSummary}\n\n` : '')
      + `【长期备考设置与进度】\n正式开始：${settings.startDate || '未设'}；每日最晚结束：${settings.dayEnd || '21:00'}；当前节奏：${study.isLight(targetDate) ? '轻量期，时长上限不可突破，只安排复习和基础练习，不推进章节' : '正式备考'}。\n教材：数学 ${settings.mathBook || '未填'}；专业课 ${settings.majorBook || '未填'}。\n政治启动：${settings.politicsStart || '从强化阶段开始'}。本次允许的科目：${active.join('、')}。\n各科目标：${Object.entries(settings.scoreTargets || {}).filter(([, value]) => value !== '').map(([key, value]) => key + ' ' + value).join('、') || '未填'}。\n章节进度：\n${chapters || '未跟踪'}\n章节学习阶段：learn（看课/教材）→ example（例题/手推）→ practice（刷题/课后题）→ finish（错题/收尾）。仅当 chapterStage 为 finish 时完成任务才会把整章标为完成。\n本周记录的卡点：${weak || '暂无'}\n\n`
      + `【近 7 天推进与卡壳信号】\n${recentText || '暂无记录'}\n\n`
      + `【目标倒推节奏】\n${paceText || '暂无'}\n\n`
      + `【所选日期的核心科目任务】\n${coreTasks.map(t => `- ${t.title}（${t.category}，${t.estMin}分钟）`).join('\n')}\n\n`
      + `【所选日期课表（必须保留，学习安排要避开这些时间）】\n${classes.length ? classes.join('\n') : '（无课）'}\n\n`
      + `【所选日期现有任务】\n${WB.getActiveTasks(targetDate).map(t => `${t.done ? '已完成，请保留' : '待完成'}：${t.title}（${t.estMin}分钟）`).join('\n') || '暂无'}\n\n`
      + (targetDate === today ? `当前时间：${WB.toHHMM(new Date().getHours() * 60 + new Date().getMinutes())}。新学习时段从当前时间之后安排，已完成任务不要重复安排。\n\n` : '')
      + `【今日（${today}）完成情况】\n已完成：${todayDone.length ? todayDone.join('、') : '（无）'}\n未完成：${todayUndone.length ? todayUndone.join('、') : '（无）'}\n今日复盘：${summary || '（未填）'}\n\n`
      + `【${yesterday} 未完成的机动任务候选（可顺延或放弃）】\n${candidates.length ? candidates.map(t => `- [${t.id}] ${t.title}（${t.category}，优先级${t.priority}，${t.estMin}分钟）`).join('\n') : '（无）'}\n\n`
      + `【最近的突发事件】\n${emergencies.length ? emergencies.join('\n') : '（无）'}\n\n`;
  },

  async _callFullPlan(targetDate, baseline, messages = [], precedingPlans = [], constraints = null) {
    const context = this._fullPlanContext(targetDate);
    const avail = constraints?.minutes || WB.availableMinutes(targetDate);
    const constraintText = this._formatConstraints(constraints);
    const user = (constraintText ? constraintText + '\n' : '')
      + `请为 ${targetDate} ${WB.weekdayCN(targetDate)} 制定计划。要求：\n`
      + `1. 从上述"候选"里决定每个任务是顺延还是放弃（放弃的填进 deletedTaskIds）；\n`
      + `2. 根据对话逐科调整核心任务的标题、时长和章节阶段（coreTasks，使用核心任务的原始 category，每科最多 1 条），给出可直接执行、在分配时长内真能做完的内容。对于推进章节的科目（英语除外），填写对应的 chapterId 和 chapterStage（取值：learn / example / practice / finish；若某单元已卡壳 ≥2 天，必须拆小步骤，不要原样复读整章达标练习）。可以新增机动任务（extraTasks）。以用户在对话中说明的可用时长为上限，未说明则按 ${avail} 分钟，确保各科时长贴合预算而不是死守 160 分钟。总任务数控制在 5 个以内；\n`
      + `3. 时间表 events 默认可返回空数组 []，由程序按固定作息（避开午休/晚饭、15 分钟取整、自动插 10 分钟休息、上午优先高烧脑科目）自动生成；仅当用户在对话里明确要求某个具体时段时才输出 events。\n\n`
      + `【本次任务基线】\n${baseline.tasks.map(t => `${t.category}：${t.title}（${t.estMin}分钟${t.chapterId ? '，chapterId=' + t.chapterId : ''}${t.chapterStage ? '，stage=' + t.chapterStage : ''}${t.done ? '，已完成' : ''}）`).join('\n')}\n`
      + `【本批较早日期的计划草案】\n${precedingPlans.map(p => `${p.date}：${p.tasks.map(t => t.title).join('、')}`).join('\n') || '暂无'}\n这些是预计安排，尚未实际完成。根据基线衔接章节，避免连续多天重复同一任务。\n\n`
      + `严格按此 JSON 结构输出：\n`
      + `{"budgetMinutes":null,"deletedTaskIds":[],"coreTasks":[{"category":"数学","chapterId":"...","chapterStage":"learn","title":"...","estMin":90}],"extraTasks":[{"title":"...","category":"...","priority":1,"estMin":30}],"events":[],"rationale":"简短中文说明（100字内）"}\n`
      + `如果用户在对话里指定了该日期的可用时长上限（分钟），把 budgetMinutes 填为该整数，否则填 null。type 取值：task / break。没有内容的数组仍需返回。以本次规划日期的最新约定为准。每条历史消息标有当时的规划日期，具体时段和可用时长默认只适用该日期。参考历史的学习进度和长期偏好，用当前的规划日期和已知进度回答。`;

    const prompt = [
      { role: 'system', content: this._systemPrompt() },
      { role: 'user', content: context },
      ...this._planningHistory(messages)
    ];
    const config = WB.state.settings.ai;
    const parsePlan = content => {
      const ai = this._parseJSON(content);
      if (!ai || !['deletedTaskIds', 'coreTasks', 'extraTasks', 'events'].every(key => Array.isArray(ai[key]))) {
        throw new Error('AI 返回的计划缺少必要字段');
      }
      return this._mergeFull(targetDate, baseline, ai, constraints);
    };

    const content = await window.api.aiChat(config, [...prompt, { role: 'user', content: user }]);
    try {
      return parsePlan(content);
    } catch (error) {
      const retry = user + '\n上一次输出未通过校验：' + error.message + '。请重新生成完整的 JSON 计划。';
      return parsePlan(await window.api.aiChat(config, [...prompt, { role: 'user', content: retry }]));
    }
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
    if (!ai || !Array.isArray(ai.events)) throw new Error('AI 未返回有效时间表');

    const protectedEvents = WB.getEvents(date).filter(e => e.done || ['emergency', 'other', 'class'].includes(e.type))
      .map(e => ({ ...e, id: e.id || WB.uid(), updatedAt: e.updatedAt || WB.now() }));
    for (const c of WB.classesFor(date)) {
      if (!protectedEvents.some(e => e.start === c.start && e.end === c.end && e.title === (c.name || '课程'))) {
        protectedEvents.push({ id: WB.uid(), date, start: c.start, end: c.end, title: c.name || '课程', type: 'class', done: false, updatedAt: WB.now() });
      }
    }
    const events = [...protectedEvents];
    const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    for (const ev of ai.events) {
      if (!ev || !time.test(ev.start) || !time.test(ev.end) || ev.start >= ev.end
        || typeof ev.title !== 'string' || !ev.title.trim()) {
        throw new Error('AI 返回了无效的时间段');
      }
      if (ev.type === 'emergency' || ev.type === 'class') continue;
      if (!['task', 'break', 'other'].includes(ev.type)) throw new Error('AI 返回了无效的时间块类型');
      // 跳过与课程/突发事件/已完成项重复或重叠的时段，保证固定安排不被覆盖
      if (protectedEvents.some(p => ev.start < p.end && p.start < ev.end)) continue;
      if (events.some(e => ev.start < e.end && e.start < ev.end)) {
        throw new Error('AI 排出的学习时段之间有冲突');
      }
      events.push({ start: ev.start, end: ev.end, title: ev.title.trim(), type: ev.type });
    }
    events.sort((a, b) => a.start.localeCompare(b.start));
    return { date, events, rationale: ai.rationale || '' };
  },

  // AI 结果 + 规则基线合并：核心任务强制保留（除非用户在约束条中明确临时跳过）
  _mergeFull(targetDate, baseline, ai, constraints = null) {
    const skipSet = new Set(Array.isArray(constraints?.skipSubjects) ? constraints.skipSubjects : []);
    const validTask = (task) => task && typeof task.title === 'string' && task.title.trim()
      && Number.isInteger(task.estMin) && task.estMin > 0 && task.estMin <= 600;
    const coreTasks = baseline.tasks.filter(t => t.coreId && (!skipSet.has(t.category) || t.done)).map(task => {
      const current = WB.getActiveTasks(targetDate).find(t => t.coreId === task.coreId && t.done);
      if (current) return current;
      const edit = ai.coreTasks.find(t => validTask(t) && t.category === task.category);
      if (!edit) return task;
      // 英语持续滚动，不绑定一次性章节
      if (task.category === '英语') {
        return { ...task, title: edit.title.trim(), estMin: edit.estMin, chapterId: undefined, chapterStage: undefined };
      }
      // 白名单校验 chapterId（不再因为少空格等标题差异静默丢弃）
      const allowedUnits = WB.engine.study.chapterUnits(task.category, targetDate);
      const matched = edit.chapterId && allowedUnits.find(([id, , , , aliases = []]) => id === edit.chapterId || aliases.includes(edit.chapterId));
      const fallback = !matched && task.chapterId ? allowedUnits.find(([id]) => id === task.chapterId) : null;
      const resolvedUnit = matched || fallback;
      const resolvedStage = resolvedUnit
        ? (WB.engine.study.stages.includes(edit.chapterStage) ? edit.chapterStage : (task.chapterStage || 'learn'))
        : undefined;
      return {
        ...task, title: edit.title.trim(), estMin: edit.estMin,
        chapterId: resolvedUnit ? resolvedUnit[0] : undefined,
        chapterStage: resolvedStage
      };
    });
    const coreTitles = new Set(coreTasks.map(t => t.title));
    const yesterday = WB.addDays(targetDate, -1);
    const candidates = WB.state.tasks.filter(t => t.date === yesterday && !t.done && !t.coreId && !t.dropped);

    const active = WB.engine.tasks.activeSubjects(WB.engine.tasks.phaseFor(targetDate), targetDate);
    const delSet = new Set(ai.deletedTaskIds.filter(id => candidates.some(c => c.id === id)));
    for (const task of candidates) {
      if (task.category === '政治' && !active.includes('政治')) delSet.add(task.id);
    }
    let usedMinutes = coreTasks.reduce((sum, task) => sum + task.estMin, 0);
    const defaultBudget = WB.availableMinutes(targetDate);
    const constraintBudget = Number.isInteger(constraints?.minutes) && constraints.minutes >= 30 && constraints.minutes <= 600
      ? constraints.minutes : null;
    const chatBudget = constraintBudget != null ? constraintBudget
      : (Number.isInteger(ai.budgetMinutes) && ai.budgetMinutes >= 15 && ai.budgetMinutes <= 600 ? ai.budgetMinutes : null);
    const budget = chatBudget == null
      ? defaultBudget
      : (WB.engine.study.isLight(targetDate) ? Math.min(defaultBudget, chatBudget) : chatBudget);
    const carry = [];
    for (const candidate of candidates) {
      if (delSet.has(candidate.id)) continue;
      if (!skipSet.has(candidate.category) && active.includes(candidate.category) && usedMinutes + candidate.estMin <= budget) {
        carry.push({ ...candidate, id: WB.uid(), date: targetDate, done: false, dropped: false, updatedAt: WB.now() });
        usedMinutes += candidate.estMin;
      } else {
        delSet.add(candidate.id);
      }
    }

    const extra = [];
    for (const task of ai.extraTasks || []) {
      if (validTask(task) && !coreTitles.has(task.title.trim()) && !skipSet.has(task.category)
        && active.includes(task.category) && usedMinutes + task.estMin <= budget) {
        extra.push({
          id: WB.uid(), date: targetDate, title: task.title.trim(),
          category: task.category, priority: [1, 2, 3].includes(task.priority) ? task.priority : 2,
          coreId: null, estMin: task.estMin, done: false, order: 500, updatedAt: WB.now()
        });
        usedMinutes += task.estMin;
      }
    }

    const completedExtra = WB.getActiveTasks(targetDate).filter(t => t.done && !coreTasks.some(c => c.id === t.id));
    const tasks = coreTasks.concat(completedExtra, carry, extra);
    let events;
    if (ai.events.length === 0) {
      // AI 未指定特定时段时，交给确定性排程器处理（避开午休/晚饭、15 分钟取整、自动短休、黄金时段）
      events = WB.engine.tasks._buildDayEvents(targetDate, tasks);
    } else {
      const fixedEvents = WB.getEvents(targetDate).filter(e => e.done || ['emergency', 'other', 'class'].includes(e.type))
        .map(e => ({ ...e, id: e.id || WB.uid(), updatedAt: e.updatedAt || WB.now() }));
      for (const c of WB.classesFor(targetDate)) {
        if (!fixedEvents.some(e => e.start === c.start && e.end === c.end && e.title === (c.name || '课程'))) {
          fixedEvents.push({ id: WB.uid(), start: c.start, end: c.end, title: c.name || '课程', type: 'class', done: false, updatedAt: WB.now() });
        }
      }
      events = [...fixedEvents];
      const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
      for (const event of ai.events) {
        if (!event || !time.test(event.start) || !time.test(event.end) || event.start >= event.end
          || typeof event.title !== 'string' || !event.title.trim() || !['task', 'break'].includes(event.type)) {
          throw new Error('AI 返回了无效的时间段');
        }
        if (events.some(e => event.start < e.end && e.start < event.end)) {
          throw new Error('AI 排出的时段有冲突，可补充可用时间后重新生成');
        }
        if (targetDate === WB.today() && WB.toMin(event.start) < new Date().getHours() * 60 + new Date().getMinutes()) {
          throw new Error('今天的新时段需要从当前时间之后安排');
        }
        events.push({ start: event.start, end: event.end, title: event.title.trim(), type: event.type });
      }
      if (tasks.some(t => !t.done) && !events.some(e => e.type === 'task' && !e.done)) throw new Error('AI 未安排学习时段');
      events.sort((a, b) => a.start.localeCompare(b.start));
    }
    return {
      date: targetDate, tasks, events,
      deletedTaskIds: [...delSet],
      rationale: typeof ai.rationale === 'string' && ai.rationale.trim() ? ai.rationale : baseline.rationale
    };
  },

  _fallbackEvents(date) {
    return WB.engine.tasks._buildDayEvents(date, WB.getActiveTasks(date));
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
  _showPreview(plan, subtitle, onBack) {
    const st = WB.state;
    const yesterday = WB.addDays(plan.date, -1);
    const yesterdayTitles = new Set(st.tasks.filter(t => t.date === yesterday && !t.coreId).map(t => t.title));

    const rows = (plan.tasks || []).map(t => {
      if (t.done) return { op: 'keep', label: '已完成', text: t.title + ' · ' + (t.estMin || 60) + '分钟' };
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
    const unscheduled = Math.max(0, plan.tasks.filter(t => !t.done).reduce((sum, t) => sum + (t.estMin || 0), 0)
      - plan.events.filter(e => e.type === 'task' && !e.done).reduce((sum, e) => sum + WB.toMin(e.end) - WB.toMin(e.start), 0));

    const canTweak = !WB.isRestDay(plan.date) && (plan.tasks || []).some(t => !t.done);
    const html =
      `<h2>${plan.date} ${WB.weekdayCN(plan.date)} 计划预览</h2>
       <div class="sub">${WB.escape(subtitle)}</div>
       ${canTweak ? `<div class="plan-tweak-bar">
         <span class="hint">快捷微调：</span>
         <button class="btn btn-sm" type="button" id="plan-tweak-lighter">减 20% 时长</button>
         <button class="btn btn-sm" type="button" id="plan-tweak-split">拆小一点</button>
         <button class="btn btn-sm" type="button" id="plan-tweak-stronger">加强度 +20%</button>
       </div>` : ''}
       <div class="card-title">任务调整</div>
       <div class="diff-list">${this._diffHTML(rows.concat(deleted))}</div>
       <div class="card-title" style="margin-top:16px">时间表</div>
       <div class="diff-list">${this._diffHTML(evRows)}</div>
       ${unscheduled ? `<p class="hint">还有 ${unscheduled} 分钟任务未排入时间表，可调整任务或时间块。</p>` : ''}
       ${plan.rationale ? `<div class="sub" style="margin-top:14px">📝 ${WB.escape(plan.rationale)}</div>` : ''}
       <div class="modal-actions">
         <button class="btn" id="plan-cancel">${onBack ? '返回对话' : '取消'}</button>
         <button class="btn btn-primary" id="plan-apply">确认应用</button>
       </div>`;

    WB.openModal(html);
    if (canTweak) {
      const applyTweak = (mode) => {
        const nextTasks = [];
        for (const t of plan.tasks || []) {
          if (t.done) { nextTasks.push(t); continue; }
          if (mode === 'lighter') {
            nextTasks.push({ ...t, estMin: Math.max(15, Math.round((t.estMin || 30) * 0.8 / 5) * 5) });
          } else if (mode === 'stronger') {
            nextTasks.push({ ...t, estMin: Math.min(240, Math.round((t.estMin || 30) * 1.2 / 5) * 5) });
          } else if (mode === 'split' && (t.estMin || 0) >= 60) {
            const first = Math.round(t.estMin / 2 / 5) * 5;
            const second = Math.max(15, t.estMin - first);
            nextTasks.push({ ...t, id: WB.uid(), title: t.title.replace(/（[上下]）$/, '') + '（上）', estMin: first, chapterStage: t.chapterStage && t.chapterStage === 'finish' ? 'practice' : t.chapterStage });
            nextTasks.push({ ...t, id: WB.uid(), title: t.title.replace(/（[上下]）$/, '') + '（下）', estMin: second, coreId: null, order: (t.order || 100) + 10 });
          } else {
            nextTasks.push(t);
          }
        }
        const label = mode === 'lighter' ? '已减 20% 时长' : mode === 'stronger' ? '已加强度 +20%' : '已拆分为更小任务块';
        const nextPlan = {
          ...plan,
          tasks: nextTasks,
          events: WB.engine.tasks._buildDayEvents(plan.date, nextTasks),
          rationale: (plan.rationale ? plan.rationale + '；' : '') + label
        };
        this._showPreview(nextPlan, subtitle + ' · ' + label, onBack);
      };
      document.getElementById('plan-tweak-lighter').onclick = () => applyTweak('lighter');
      document.getElementById('plan-tweak-split').onclick = () => applyTweak('split');
      document.getElementById('plan-tweak-stronger').onclick = () => applyTweak('stronger');
    }
    document.getElementById('plan-cancel').onclick = onBack || WB.closeModal;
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
      WB.engine.tasks.applyPlan({ date: plan.date, events: plan.events, deletedTaskIds: [] });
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
