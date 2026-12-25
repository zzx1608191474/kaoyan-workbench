// 按日期查看、编辑与批量规划任务。预览草案不写入学习进度。
WB.views.plans = {
  _start: null,
  _end: null,
  _generation: null,

  render() {
    this._start ||= WB.today();
    this._end ||= WB.addDays(this._start, 6);
    const dates = this._dates(this._start, this._end);
    const el = document.getElementById('view-plans');
    el.innerHTML = `
      <div class="page-head">
        <div><div class="page-title">每日计划</div>
          <div class="page-date">查看每天的任务，按实际情况调整安排</div></div>
        <button class="btn btn-primary" id="plans-generate">生成多天计划</button>
      </div>
      <form class="card plan-range" id="plans-range">
        <div class="field"><label for="plans-start">开始日期</label>
          <input type="date" class="input" id="plans-start" required value="${this._start}"></div>
        <div class="field"><label for="plans-end">结束日期</label>
          <input type="date" class="input" id="plans-end" required value="${this._end}"></div>
        <button class="btn" type="submit">查看</button>
        <button class="btn" type="button" id="plans-current">从今天看一周</button>
      </form>
      <div class="plan-days">${dates.map(date => this._dayHTML(date)).join('')}</div>`;
    document.getElementById('plans-range').onsubmit = event => {
      event.preventDefault();
      const start = document.getElementById('plans-start').value;
      const end = document.getElementById('plans-end').value;
      if (end < start) return WB.toast('结束日期需等于或晚于开始日期', true);
      this._start = start;
      this._end = end;
      this.render();
    };
    document.getElementById('plans-current').onclick = () => {
      this._start = WB.today();
      this._end = WB.addDays(this._start, 6);
      this.render();
    };
    document.getElementById('plans-generate').onclick = () => this._rangeForm();
    el.querySelectorAll('[data-day-edit]').forEach(button => {
      button.onclick = () => this.editDay(button.dataset.dayEdit);
    });
    el.querySelectorAll('[data-day-ai]').forEach(button => {
      button.onclick = () => WB.engine.ai.planAndPreview(button.dataset.dayAi);
    });
    el.querySelectorAll('[data-day-time]').forEach(button => {
      button.onclick = () => {
        WB.views.timetable._date = button.dataset.dayTime;
        WB.renderView('timetable');
      };
    });
  },

  _dates(start, end) {
    const dates = [];
    for (let date = start; date <= end; date = WB.addDays(date, 1)) dates.push(date);
    return dates;
  },

  _dayHTML(date, draft) {
    const tasks = draft ? draft.tasks : WB.getActiveTasks(date);
    const done = tasks.filter(t => t.done).length;
    const minutes = tasks.reduce((sum, t) => sum + (t.estMin || 0), 0);
    const rest = WB.isRestDay(date);
    const events = draft ? draft.events : WB.getEvents(date);
    const pendingMinutes = tasks.filter(t => !t.done).reduce((sum, t) => sum + (t.estMin || 0), 0);
    const scheduledMinutes = events.filter(e => e.type === 'task' && !e.done)
      .reduce((sum, e) => sum + Math.max(0, WB.toMin(e.end) - WB.toMin(e.start)), 0);
    const unscheduled = Math.max(0, pendingMinutes - scheduledMinutes);
    return `<article class="card plan-day ${date === WB.today() ? 'plan-day-today' : ''}">
      <div class="plan-day-head"><strong>${date} ${WB.weekdayCN(date)}${date === WB.today() ? ' · 今天' : ''}</strong>
        <span class="hint">${rest ? '休息日 · ' : ''}${tasks.length ? `${done}/${tasks.length} 已完成 · ${minutes} 分钟` : '暂无任务'}</span></div>
      <ul class="plan-task-list">${tasks.map(task => `<li class="${task.done ? 'plan-task-done' : ''}">
        <span class="plan-task-status">${task.done ? '✓' : '○'}</span>
        <div><span class="tag cat">${WB.escape(task.category)}</span>${task.chapterStage ? ` <span class="tag">${WB.escape(WB.engine.study.stageLabels[task.chapterStage] || task.chapterStage)}</span>` : ''} ${WB.escape(task.title)}</div>
        <span class="hint">${task.estMin || 0} 分钟</span></li>`).join('') || `<li class="hint">${rest ? '休息恢复' : '可以添加任务或生成这一天的计划'}</li>`}</ul>
      ${unscheduled ? `<p class="hint">还有 ${unscheduled} 分钟任务未排入时间表，可调整任务或时间块。</p>` : ''}
      ${draft ? `<div class="hint">${WB.escape(draft.rationale || '')}</div>` : `<div class="plan-day-actions">
        ${date >= WB.today() ? `<button class="btn btn-sm" data-day-edit="${date}">编辑任务</button>
          <button class="btn btn-sm" data-day-ai="${date}">${WB.engine.ai.isConfigured() ? 'AI 调整' : '生成计划'}</button>` : ''}
        <button class="btn btn-ghost btn-sm" data-day-time="${date}">查看时间表</button></div>`}
    </article>`;
  },

  editDay(date) {
    const tasks = WB.getActiveTasks(date);
    const categories = [...WB.engine.study.subjects, '其他'];
    const rowHTML = task => `<div class="plan-edit-row" data-task-id="${WB.escape(task.id || '')}">
      <input class="input" data-title aria-label="任务内容" required maxlength="1000" value="${WB.escape(task.title || '')}" ${task.done ? 'disabled' : ''}>
      <select class="select" data-category aria-label="科目" ${task.done ? 'disabled' : ''}>
        ${[...new Set([...categories, task.category || '其他'])].map(c => `<option ${c === (task.category || '其他') ? 'selected' : ''}>${WB.escape(c)}</option>`).join('')}</select>
      <input class="input" data-minutes aria-label="预计分钟" type="number" required min="1" max="600" value="${task.estMin || 30}" ${task.done ? 'disabled' : ''}>
      ${task.done ? '<span class="hint">已完成</span>' : '<button class="btn btn-ghost" data-remove type="button" aria-label="移除任务">×</button>'}
    </div>`;
    WB.openModal(`<h2>编辑 ${date} 的任务</h2>
      <form id="plan-edit-form"><div class="plan-edit-head"><span>任务内容</span><span>科目</span><span>分钟</span></div>
        <div id="plan-edit-rows">${tasks.map(rowHTML).join('')}</div>
        <button type="button" class="btn btn-sm" id="plan-edit-add">＋ 添加任务</button>
        <div class="modal-actions"><button class="btn" type="button" id="plan-edit-cancel">取消</button>
          <button class="btn btn-primary" type="submit">保存任务和时间表</button></div></form>`);
    const rows = document.getElementById('plan-edit-rows');
    rows.onclick = event => {
      if (event.target.closest('[data-remove]')) event.target.closest('.plan-edit-row').remove();
    };
    document.getElementById('plan-edit-add').onclick = () => {
      rows.insertAdjacentHTML('beforeend', rowHTML({ category: '数学', estMin: 30 }));
      rows.lastElementChild.querySelector('[data-title]').focus();
    };
    document.getElementById('plan-edit-cancel').onclick = WB.closeModal;
    document.getElementById('plan-edit-form').onsubmit = event => {
      event.preventDefault();
      const next = [...rows.children].map((row, index) => {
        const original = WB.getActiveTasks(date).find(t => t.id === row.dataset.taskId);
        if (original?.done) return original;
        const title = row.querySelector('[data-title]').value.trim();
        const category = row.querySelector('[data-category]').value;
        return { ...original, id: original?.id || WB.uid(), date, title, category,
          chapterId: title === original?.title && category === original?.category ? original.chapterId : undefined,
          coreId: original?.coreId === category ? original.coreId : null,
          estMin: row.querySelector('[data-minutes]').valueAsNumber,
          priority: original?.priority || 2, order: (index + 1) * 100, done: false };
      });
      if (next.some(t => !t.title)) return WB.toast('请填写任务内容', true);
      WB.engine.tasks.applyPlan({ date, tasks: next, events: WB.engine.tasks._buildDayEvents(date, next) });
      WB.closeModal();
      WB.toast('已更新 ' + date + ' 的任务安排');
    };
  },

  _rangeForm() {
    WB.openModal(`<h2>生成多天计划</h2>
      <form id="batch-plan-form">
        <div class="grid-2">
          <div class="field"><label for="batch-start">开始日期</label><input class="input" type="date" id="batch-start" min="${WB.today()}" value="${this._start < WB.today() ? WB.today() : this._start}" required></div>
          <div class="field"><label for="batch-end">结束日期</label><input class="input" type="date" id="batch-end" min="${WB.today()}" value="${this._end}" required></div>
        </div>
        <div class="form-row">${[7, 14, 30].map(n => `<button class="btn btn-sm" type="button" data-plan-days="${n}">${n} 天</button>`).join('')}</div>
        <div class="field"><label for="batch-mode">已有安排</label><select class="select" id="batch-mode">
          <option value="missing">只补充没有任务的日期</option><option value="replace">重新规划所选日期</option></select></div>
        <div class="field"><label for="batch-method">生成方式</label><select class="select" id="batch-method">
          <option value="rule">按备考设置生成</option>${WB.engine.ai.isConfigured() ? '<option value="ai">根据 AI 规划对话生成</option>' : ''}</select></div>
        <div class="field" id="batch-instructions-field" hidden><label for="batch-instructions">这段时间的要求</label>
          <textarea class="textarea" id="batch-instructions" maxlength="3000" placeholder="例如：周三只有 1 小时，这周优先复习极限和链表。"></textarea></div>
        <div class="modal-actions"><button class="btn" type="button" id="batch-cancel">取消</button>
          <button class="btn btn-primary" type="submit">生成并预览</button></div>
      </form>`);
    const start = document.getElementById('batch-start');
    const end = document.getElementById('batch-end');
    if (end.value < start.value) end.value = WB.addDays(start.value, 6);
    document.querySelectorAll('[data-plan-days]').forEach(button => {
      button.onclick = () => { if (start.value) end.value = WB.addDays(start.value, Number(button.dataset.planDays) - 1); };
    });
    const method = document.getElementById('batch-method');
    method.onchange = () => { document.getElementById('batch-instructions-field').hidden = method.value !== 'ai'; };
    document.getElementById('batch-cancel').onclick = WB.closeModal;
    document.getElementById('batch-plan-form').onsubmit = event => {
      event.preventDefault();
      if (end.value < start.value) return WB.toast('结束日期需等于或晚于开始日期', true);
      this._generate(start.value, end.value, document.getElementById('batch-mode').value,
        method.value, document.getElementById('batch-instructions').value.trim());
    };
  },

  async _generate(start, end, mode, method, instructions) {
    if (this._generation) return WB.toast('已有一批计划正在生成', true);
    const generation = {};
    this._generation = generation;
    const drafts = [];
    const dates = this._dates(start, end);
    const projected = WB.state.tasks.filter(t => t.date >= WB.today() && t.date < start && !t.dropped);
    const history = Array.isArray(WB.state.planningChat) ? WB.state.planningChat : [];
    const messages = instructions ? history.concat({ role: 'user', content: instructions, date: `${start} 至 ${end}` }) : history;
    let fallbacks = 0;
    WB.openModal('<h2>正在生成计划</h2><div class="sub" id="batch-progress" role="status"></div><button class="btn" id="batch-stop">取消生成</button>');
    const progress = document.getElementById('batch-progress');
    document.getElementById('batch-stop').onclick = () => { generation.cancelled = true; WB.closeModal(); };
    try {
      if (method === 'ai' && instructions) {
        WB.state.planningChat = messages;
        if (!await WB.save(true)) throw new Error('对话保存失败');
      }
      for (const date of dates) {
        if (generation.cancelled || !progress.isConnected) return;
        const existing = WB.getActiveTasks(date);
        if (mode === 'missing' && (existing.length || WB.state.meta.plannedDates?.[date])) {
          projected.push(...existing);
          continue;
        }
        progress.textContent = `正在安排 ${date} · ${dates.indexOf(date) + 1}/${dates.length} 天`;
        let plan = WB.engine.tasks.rulePlan(date, { plannedTasks: projected, batch: true });
        if (method === 'ai' && !WB.isRestDay(date)) {
          try { plan = await WB.engine.ai._callFullPlan(date, plan, messages, drafts); }
          catch (error) {
            fallbacks++;
            plan.rationale += ' AI 生成失败，已使用备考设置安排。原因：' + error.message;
          }
        }
        plan.deletedTaskIds = [];
        drafts.push(plan);
        projected.push(...plan.tasks);
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      if (generation.cancelled || !progress.isConnected) return;
      if (!drafts.length) {
        WB.closeModal();
        WB.toast('所选日期已有任务，可以选择重新规划');
        return;
      }
      this._showBatchPreview(start, end, drafts, fallbacks);
    } catch (error) {
      if (progress.isConnected) { WB.closeModal(); WB.toast('生成失败：' + error.message, true); }
    } finally {
      this._generation = null;
    }
  },

  _showBatchPreview(start, end, drafts, fallbacks) {
    WB.openModal(`<h2>${start} 至 ${end} · 计划预览</h2>
      <div class="sub">共生成 ${drafts.length} 天${fallbacks ? `，其中 ${fallbacks} 天采用备考设置方案` : ''}。后续章节为预计进度，可根据实际完成情况再次调整。</div>
      <div class="batch-plan-preview">${drafts.map(plan => this._dayHTML(plan.date, plan)).join('')}</div>
      <div class="modal-actions"><button class="btn" id="batch-preview-cancel">取消</button>
        <button class="btn btn-primary" id="batch-apply">保存全部计划</button></div>`);
    document.getElementById('batch-preview-cancel').onclick = WB.closeModal;
    document.getElementById('batch-apply').onclick = () => {
      for (const plan of drafts) WB.engine.tasks.applyPlan(plan, false);
      this._start = start;
      this._end = end;
      WB.closeModal();
      WB.renderView('plans');
      WB.commit();
      WB.toast(`已保存 ${drafts.length} 天的计划`);
    };
  }
};
