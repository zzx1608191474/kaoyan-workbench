// 今日视图：任务打勾、完成进度、今日总结、重新规划
WB.views.today = {
  _drafts: {},
  _stageHint: null,
  _timer: null,
  _timerInterval: null,

  _timerElapsedMs() {
    if (!this._timer) return 0;
    return this._timer.elapsedMs + (this._timer.running ? Math.max(0, Date.now() - this._timer.startedAt) : 0);
  },

  _formatClock(ms) {
    const totalSec = Math.floor(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    return h > 0 ? `${h}:${m}:${s}` : `${m}:${s}`;
  },

  _ensureTimerTick() {
    clearInterval(this._timerInterval);
    if (!this._timer || !this._timer.running) return;
    this._timerInterval = setInterval(() => {
      const clock = document.getElementById('focus-timer-clock');
      if (!clock || !this._timer) { clearInterval(this._timerInterval); return; }
      clock.textContent = this._formatClock(this._timerElapsedMs());
    }, 1000);
  },

  render() {
    const st = WB.state;
    const today = WB.today();
    const tasks = WB.getActiveTasks(today);
    tasks.sort((a, b) => (a.coreId ? 0 : 1) - (b.coreId ? 0 : 1) || (a.order || 0) - (b.order || 0) || (a.priority || 9) - (b.priority || 9));

    const rest = WB.isRestDay(today);
    const doneCount = tasks.filter(t => t.done).length;
    const rate = WB.completion(today);
    const log = WB.getLog(today);
    const minutes = tasks.reduce((s, t) => s + (t.estMin || 0), 0);
    const phase = WB.engine.tasks.phaseFor(today);
    const light = WB.engine.study.isLight(today);
    const weak = WB.state.study?.weakByDate?.[today] || [];
    const draft = this._drafts[today];
    const summaryVal = draft && draft.summary != null ? draft.summary : (log ? log.summary : '');
    const weakVal = draft && draft.weak != null ? draft.weak : weak.join('\n');
    const ratingVal = draft && draft.rating != null ? draft.rating : (log ? log.rating : 0);

    const taskHTML = rest && !tasks.length
      ? this._restDayHTML(today)
      : (tasks.length
        ? tasks.map(t => this._taskHTML(t)).join('')
        : '<div class="empty"><div class="big">📋</div>今天还没有任务<br>点击「调整今天」生成或编辑任务</div>');

    const el = document.getElementById('view-today');
    el.innerHTML = `
      <div class="page-head">
        <div>
          <div class="page-title">今日 · ${today} ${WB.weekdayCN(today)}${rest ? ' · 休息日' : ''}</div>
          <div class="page-date">${rest && !tasks.length ? '放松恢复，不安排学习任务' : (this._greeting() + '，当前「' + (light ? '轻量期' : phase + '阶段') + '」，今天安排了 ' + tasks.length + ' 项任务，共约 ' + (Math.round(minutes / 6) / 10) + ' 小时')}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${this._canAddExtra(today, tasks) ? '<button class="btn" id="btn-add-extra-task">＋ 追加任务</button>' : ''}
          <button class="btn" id="btn-edit-today">编辑今日任务</button>
          <button class="btn" id="btn-plan-today">✨ 调整今天</button>
          <button class="btn" id="btn-open-plans">查看多天计划</button>
          <button class="btn btn-primary" id="btn-plan-tomorrow">✨ 重新规划明日</button>
        </div>
      </div>

      <div class="tip-bar">💡 <span>${WB.escape(WB.engine.tasks.tipFor(today))}</span></div>

      ${this._timer ? `<div class="focus-timer-bar">
        <span class="focus-timer-label">⏱️ 正在专注：<b>${WB.escape(this._timer.title)}</b></span>
        <span class="focus-timer-clock" id="focus-timer-clock">${this._formatClock(this._timerElapsedMs())}</span>
        <div class="focus-timer-actions">
          <button class="btn btn-sm" type="button" id="timer-toggle">${this._timer.running ? '暂停' : '继续'}</button>
          <button class="btn btn-primary btn-sm" type="button" id="timer-finish">结束并记录</button>
          <button class="btn btn-ghost btn-sm" type="button" id="timer-cancel">取消</button>
        </div>
      </div>` : ''}

      ${this._stageHint ? `<div class="stage-next-banner">
        <span>✅ 已推进至「<b>${WB.escape(this._stageHint.nextLabel)}</b>」：${WB.escape(this._stageHint.unitTitle)}</span>
        <div class="stage-next-actions">
          <button class="btn btn-sm" type="button" id="stage-hint-edit">调阶段 / 补备注</button>
          <button class="btn btn-primary btn-sm" type="button" id="stage-hint-done">本章已掌握</button>
          <button class="btn btn-ghost btn-sm" type="button" id="stage-hint-close" aria-label="关闭提示">×</button>
        </div>
      </div>` : ''}

      <div class="card">
        <div class="progress-wrap">
          <div class="progress-meta"><span>${rest ? '今日安排' : '今日完成进度'}</span><span>${doneCount} / ${tasks.length} · ${rate}%</span></div>
          <div class="progress-bar"><div class="progress-fill" style="width:${rate}%"></div></div>
        </div>
        <div class="task-list">${taskHTML}</div>
      </div>

      <div class="card">
        <div class="card-title">✍️ 今日总结 <span class="hint">每天复盘，AI 据此调整明天计划</span></div>
        <textarea class="textarea" id="summary-input" placeholder="今天完成了什么？明天重点攻什么？">${WB.escape(summaryVal)}</textarea>
        <div class="field">
          <label for="today-weak">今日卡点（每行一条）</label>
          <textarea class="textarea" id="today-weak" maxlength="1500" placeholder="例如：专业课：循环队列边界">${WB.escape(weakVal)}</textarea>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:12px;align-items:center">
          <span style="color:var(--muted);font-size:12px">今日评分：</span>
          <select class="select" id="rating-input" style="width:120px">
            ${[0, 1, 2, 3, 4, 5].map(r => `<option value="${r}" ${ratingVal === r ? 'selected' : ''}>${r === 0 ? '未评分' : '★'.repeat(r)}</option>`).join('')}
          </select>
          <button class="btn btn-primary" id="btn-save-summary">保存总结</button>
        </div>
      </div>
    `;

    this._bind(today);
  },

  _taskHTML(t) {
    const guide = WB.engine.library && WB.engine.library.guideFor(t);
    const unit = t.chapterId ? WB.engine.study.unitFor(t.category, t.chapterId, t.date) : null;
    const guideHTML = this._guideHTML(guide, unit, t);
    return `
      <div class="task-item ${t.done ? 'done' : ''}" data-id="${t.id}">
        <div class="task-row">
          <div class="task-check ${t.done ? 'checked' : ''}" data-toggle="${t.id}" title="点击标记完成"></div>
          <div class="task-body">
            <div class="task-title">${WB.escape(t.title)}</div>
            <div class="task-tags">
              ${t.coreId ? '<span class="tag core">核心 · 必做</span>' : '<span class="tag">机动 · 可选</span>'}
              <span class="tag cat">${WB.escape(t.category || '其他')}</span>
              ${t.chapterId ? `<span class="tag">${WB.escape(t.chapterStage ? (WB.engine.study.stageLabels[t.chapterStage] || '推进中') + ' · 未收尾不计整章完成' : '完成后更新章节进度')}</span>` : ''}
              ${t.qType ? '<span class="tag qtype">📝 ' + WB.escape(t.qType) + '</span>' : ''}
              <span class="tag">${t.estMin || 0} 分钟</span>
              ${t.actualMin > 0 ? `<span class="tag actual-min">实耗 ${t.actualMin} 分钟</span>` : ''}
            </div>
          </div>
          ${!t.done ? `<button class="btn btn-ghost btn-sm task-timer-btn" data-timer="${t.id}" title="开始专注计时并记录实际耗时">${this._timer && this._timer.taskId === t.id ? '计时中' : '计时'}</button>` : ''}
          ${t.chapterId ? `<button class="btn btn-ghost btn-sm task-stage-btn" data-stage="${t.id}" title="更新章节阶段和进度备注">进度</button>` : ''}
          <button class="btn btn-ghost btn-sm task-weak-btn" data-weak="${t.id}" title="记录这个任务的卡点">记卡点</button>
          ${t.coreId ? '' : `<button class="task-del" data-del="${t.id}" title="删除">✕</button>`}
        </div>
        ${guideHTML}
      </div>`;
  },

  // 学习指引区：优先展示当前任务关联章节的考纲范围与达标练习，其次通用名师指引
  _guideHTML(guide, unit, task) {
    const settings = WB.engine.study.settings();
    const book = task && task.category === '数学' ? settings.mathBook
      : (task && task.category === '专业课' ? settings.majorBook : '');
    const chapterSec = unit
      ? `<div class="guide-sec">
           <div class="guide-sec-title">🎯 本单元考纲与达标练习 · ${WB.escape(unit.title)}${book ? '（' + WB.escape(book) + '）' : ''}</div>
           <div class="do-what"><span class="hint">考纲范围：</span>${WB.escape(unit.scope)}</div>
           <div class="u-expect">✅ 达标练习：${WB.escape(unit.practice)}</div>
         </div>`
      : '';
    if (!chapterSec && (!guide || (!guide.steps.length && !guide.resources.length && !guide.books.length))) return '';
    const intro = !unit && guide && guide.intro
      ? `<div class="guide-sec"><div class="guide-sec-title">📖 ${WB.escape(guide.name)} · 学习指引</div><div class="u-expect">${WB.escape(guide.intro)}</div></div>`
      : '';
    const steps = !unit && guide && guide.steps.length
      ? `<div class="guide-sec"><div class="guide-sec-title">🧭 0 基础照着做（每一步都做完再打勾）</div><ol class="step-list">${guide.steps.map(s => `<li>${WB.escape(s)}</li>`).join('')}</ol></div>`
      : '';
    const res = guide && guide.resources.length
      ? `<div class="guide-sec"><div class="guide-sec-title">📺 名师资源（点击在浏览器打开）</div><div class="video-list">${guide.resources.map(v => `
           <a class="video-link" href="${WB.escape(v.url)}" target="_blank" rel="noopener noreferrer">
             <span class="video-ico">▶</span>
             <span class="video-main"><span class="video-title">${WB.escape(v.title)}</span></span>
           </a>`).join('')}</div></div>`
      : '';
    const books = !unit && guide && guide.books.length
      ? `<div class="guide-sec"><div class="guide-sec-title">📚 推荐教材 / 习题</div><ul class="step-list">${guide.books.map(b => `<li>${WB.escape(b)}</li>`).join('')}</ul></div>`
      : '';
    const summaryLabel = unit ? '🎯 本单元考纲与达标练习 · 点开查看' : '📖 学习指引 · 点开即学';
    return `
      <details class="task-guide">
        <summary>${summaryLabel}</summary>
        <div class="guide-body">${chapterSec}${intro}${steps}${res}${books}</div>
      </details>`;
  },

  // 休息日：明确说明 + 预览明天的任务，避免「空荡荡像卡住」的误解
  _restDayHTML(today) {
    const tomorrow = WB.addDays(today, 1);
    const plan = WB.engine.tasks.rulePlan(tomorrow);
    const tasks = plan.tasks || [];
    const totalMin = tasks.reduce((s, t) => s + (t.estMin || 0), 0);
    const rows = tasks.length
      ? tasks.map(t => `
          <div class="task-item">
            <div class="task-row">
              <div class="task-check"></div>
              <div class="task-body">
                <div class="task-title">${WB.escape(t.title)}</div>
                <div class="task-tags">
                  ${t.coreId ? '<span class="tag core">核心 · 必做</span>' : '<span class="tag">机动 · 可选</span>'}
                  <span class="tag cat">${WB.escape(t.category || '其他')}</span>
                  <span class="tag">${t.estMin || 0} 分钟</span>
                </div>
              </div>
            </div>
          </div>`).join('')
      : '<div class="hint">（明天暂时没有安排）</div>';
    return `
      <div class="empty" style="padding:16px 10px">
        <div class="big">🎉</div>
        <div>今天是休息日，好好放松充电</div>
        <div class="hint" style="margin-top:6px">明天（${tomorrow} ${WB.weekdayCN(tomorrow)}）会自动排出 ${tasks.length} 项任务，共约 ${Math.round(totalMin / 6) / 10} 小时</div>
      </div>
      <div class="card-title" style="margin-top:4px">👀 明天（${WB.weekdayCN(tomorrow)}）的预计任务</div>
      <div class="task-list">${rows}</div>
      <div class="hint" style="margin-top:10px">想换个休息日？去「🎯 目标」页调整「每周休息日」即可。</div>`;
  },

  _greeting() {
    const h = new Date().getHours();
    if (h < 6) return '夜深了';
    if (h < 12) return '早上好';
    if (h < 14) return '中午好';
    if (h < 18) return '下午好';
    return '晚上好';
  },

  _bind(today) {
    const el = document.getElementById('view-today');

    el.querySelectorAll('[data-toggle]').forEach(chk => {
      chk.onclick = () => {
        const t = WB.state.tasks.find(x => x.id === chk.dataset.toggle);
        if (!t) return;
        t.done = !t.done;
        t.updatedAt = WB.now();
        WB.syncTaskEventDone('task', t);
        if (t.done && t.chapterId && t.chapterStage && t.chapterStage !== 'finish') {
          const study = WB.engine.study;
          const info = study.stageFor(t.category, t.chapterId, today);
          const unit = study.unitFor(t.category, t.chapterId, today);
          this._stageHint = {
            taskId: t.id, chapterId: t.chapterId,
            unitTitle: unit ? unit.title : t.title,
            nextLabel: info.label
          };
        } else if (this._stageHint && this._stageHint.taskId === t.id) {
          this._stageHint = null;
        }
        WB.commit();
      };
    });

    el.querySelectorAll('[data-timer]').forEach(btn => {
      btn.onclick = () => {
        const t = WB.state.tasks.find(x => x.id === btn.dataset.timer);
        if (!t) return;
        if (this._timer && this._timer.taskId === t.id) return;
        this._timer = { taskId: t.id, title: t.title, startedAt: Date.now(), elapsedMs: 0, running: true };
        this._ensureTimerTick();
        this.render();
      };
    });

    const tToggle = document.getElementById('timer-toggle');
    if (tToggle) tToggle.onclick = () => {
      if (!this._timer) return;
      if (this._timer.running) {
        this._timer.elapsedMs += Math.max(0, Date.now() - this._timer.startedAt);
        this._timer.running = false;
      } else {
        this._timer.startedAt = Date.now();
        this._timer.running = true;
      }
      this._ensureTimerTick();
      this.render();
    };
    const tFinish = document.getElementById('timer-finish');
    if (tFinish) tFinish.onclick = () => {
      if (!this._timer) return;
      const mins = Math.max(1, Math.round(this._timerElapsedMs() / 60000));
      const t = WB.state.tasks.find(x => x.id === this._timer.taskId);
      if (t) {
        t.actualMin = (t.actualMin || 0) + mins;
        t.updatedAt = WB.now();
      }
      this._timer = null;
      clearInterval(this._timerInterval);
      WB.commit();
      WB.toast(`已记录专注 ${mins} 分钟`);
    };
    const tCancel = document.getElementById('timer-cancel');
    if (tCancel) tCancel.onclick = () => {
      this._timer = null;
      clearInterval(this._timerInterval);
      this.render();
    };
    this._ensureTimerTick();

    const shEdit = document.getElementById('stage-hint-edit');
    if (shEdit) shEdit.onclick = () => {
      const t = WB.state.tasks.find(x => x.id === this._stageHint?.taskId);
      this._stageHint = null;
      if (t) this._stageForm(today, t);
      else this.render();
    };
    const shDone = document.getElementById('stage-hint-done');
    if (shDone) shDone.onclick = () => {
      if (!this._stageHint) return;
      const study = WB.engine.study;
      const checks = study.data().chapterChecks || (study.data().chapterChecks = {});
      checks[this._stageHint.chapterId] = { done: true, date: today, updatedAt: WB.now() };
      study.setChapterStage(this._stageHint.chapterId, 'finish', '');
      this._stageHint = null;
      WB.commit();
      WB.toast('已标记本章全部掌握');
    };
    const shClose = document.getElementById('stage-hint-close');
    if (shClose) shClose.onclick = () => { this._stageHint = null; this.render(); };

    el.querySelectorAll('[data-stage]').forEach(btn => {
      btn.onclick = () => {
        const t = WB.state.tasks.find(x => x.id === btn.dataset.stage);
        if (t) this._stageForm(today, t);
      };
    });

    el.querySelectorAll('[data-weak]').forEach(btn => {
      btn.onclick = () => {
        const t = WB.state.tasks.find(x => x.id === btn.dataset.weak);
        if (t) this._quickWeakForm(today, t);
      };
    });

    el.querySelectorAll('[data-del]').forEach(btn => {
      btn.onclick = () => {
        const t = WB.state.tasks.find(x => x.id === btn.dataset.del);
        if (t) {
          t.dropped = true;
          t.updatedAt = WB.now();
          WB.commit();
        }
      };
    });

    const summaryEl = document.getElementById('summary-input');
    const weakEl = document.getElementById('today-weak');
    const ratingEl = document.getElementById('rating-input');
    const keepDraft = () => {
      this._drafts[today] = {
        summary: summaryEl ? summaryEl.value : '',
        weak: weakEl ? weakEl.value : '',
        rating: ratingEl ? parseInt(ratingEl.value, 10) : 0
      };
    };
    if (summaryEl) summaryEl.oninput = keepDraft;
    if (weakEl) weakEl.oninput = keepDraft;
    if (ratingEl) ratingEl.onchange = keepDraft;

    const planTomorrow = document.getElementById('btn-plan-tomorrow');
    if (planTomorrow) planTomorrow.onclick = () => WB.engine.ai.planAndPreview(WB.addDays(WB.today(), 1));
    document.getElementById('btn-edit-today').onclick = () => WB.views.plans.editDay(today);
    document.getElementById('btn-plan-today').onclick = () => WB.engine.ai.planAndPreview(today);
    document.getElementById('btn-open-plans').onclick = () => WB.renderView('plans');

    const addExtra = document.getElementById('btn-add-extra-task');
    if (addExtra) addExtra.onclick = () => this._extraTaskForm(today);

    const saveBtn = document.getElementById('btn-save-summary');
    if (saveBtn) saveBtn.onclick = () => this._saveSummary(today);
  },

  _stageForm(today, task) {
    const study = WB.engine.study;
    const unit = study.unitFor(task.category, task.chapterId, today);
    const info = study.stageFor(task.category, task.chapterId, today);
    WB.openModal(`
      <h2>更新本章学习阶段</h2>
      <div class="sub">${WB.escape(unit ? unit.title : task.title)}</div>
      <form id="stage-form">
        <div class="field">
          <label for="stage-select">下一阶段</label>
          <select class="select" id="stage-select" style="width:100%">
            ${study.stages.map(s => `<option value="${s}" ${s === info.stage ? 'selected' : ''}>${study.stageLabels[s]}</option>`).join('')}
            <option value="__done__">本章已全部掌握（标记完成）</option>
          </select>
        </div>
        <div class="field">
          <label for="stage-note">进度备注（可选，AI 规划会直接读取）</label>
          <input class="input" id="stage-note" maxlength="120" value="${WB.escape(info.note || '')}" placeholder="例如：听完了课，常考题型和习题还没写">
        </div>
        <div class="modal-actions">
          <button class="btn" type="button" id="stage-cancel">取消</button>
          <button class="btn btn-primary" type="submit">保存进度</button>
        </div>
      </form>`);
    document.getElementById('stage-cancel').onclick = WB.closeModal;
    document.getElementById('stage-form').onsubmit = event => {
      event.preventDefault();
      const val = document.getElementById('stage-select').value;
      const note = document.getElementById('stage-note').value.trim();
      if (val === '__done__') {
        const checks = study.data().chapterChecks || (study.data().chapterChecks = {});
        checks[task.chapterId] = { done: true, date: today, updatedAt: WB.now() };
        study.setChapterStage(task.chapterId, 'finish', note);
      } else {
        const checks = study.data().chapterChecks || (study.data().chapterChecks = {});
        if (checks[task.chapterId]?.done) {
          checks[task.chapterId] = { done: false, date: today, updatedAt: WB.now() };
        }
        study.setChapterStage(task.chapterId, val, note);
      }
      WB.closeModal();
      WB.commit();
      WB.toast('章节进度已更新');
    };
  },

  _quickWeakForm(today, task) {
    const unit = task.chapterId ? WB.engine.study.unitFor(task.category, task.chapterId, today) : null;
    const prefix = WB.engine.study.subjects.includes(task.category) ? task.category + '：' : '';
    const defaultVal = prefix + (unit ? unit.title + ' - ' : '');
    WB.openModal(`
      <h2>记录今日卡点</h2>
      <div class="sub">${WB.escape(task.title)}</div>
      <form id="quick-weak-form">
        <div class="field">
          <label for="quick-weak-input">卡住的考点 / 易错点</label>
          <input class="input" id="quick-weak-input" required maxlength="160" value="${WB.escape(defaultVal)}" placeholder="例如：${WB.escape(prefix)}循环队列判满条件">
        </div>
        <div class="hint">会加入「今日卡点」并参与每周复盘与加练推荐。</div>
        <div class="modal-actions">
          <button class="btn" type="button" id="quick-weak-cancel">取消</button>
          <button class="btn btn-primary" type="submit">记下来</button>
        </div>
      </form>`);
    const input = document.getElementById('quick-weak-input');
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    document.getElementById('quick-weak-cancel').onclick = WB.closeModal;
    document.getElementById('quick-weak-form').onsubmit = event => {
      event.preventDefault();
      const raw = input.value.trim().replace(/^(数学|英语|政治|专业课)\s*[:：]\s*/, '$1：');
      if (!raw) return;
      const study = WB.engine.study.data();
      const weakByDate = study.weakByDate || (study.weakByDate = {});
      weakByDate[today] = [...new Set((weakByDate[today] || []).concat(raw))];
      if (this._drafts[today] && this._drafts[today].weak != null) {
        const lines = this._drafts[today].weak.split('\n').map(s => s.trim()).filter(Boolean);
        this._drafts[today].weak = [...new Set(lines.concat(raw))].join('\n');
      }
      WB.markSyncStamp('study');
      WB.closeModal();
      WB.commit();
      WB.toast('已记录卡点');
    };
  },

  _canAddExtra(date, tasks = WB.getActiveTasks(date)) {
    return date === WB.today() && !WB.isRestDay(date) && tasks.length > 0 && tasks.every(task => task.done);
  },

  _extraTaskForm(date) {
    const phase = WB.engine.tasks.phaseFor(date);
    const subjects = [...WB.engine.tasks.activeSubjects(phase), '其他'];
    WB.openModal(`
      <h2>追加今日任务</h2>
      <form id="extra-task-form">
        <div class="form-row">
          <button class="btn btn-sm" type="button" data-extra-recommend="15">推荐 15 分钟</button>
          <button class="btn btn-sm" type="button" data-extra-recommend="30">推荐 30 分钟</button>
        </div>
        <div class="field">
          <label for="extra-task-title">加练内容</label>
          <input class="input" id="extra-task-title" required maxlength="160" placeholder="例如：重做 3 道链表错题">
        </div>
        <div class="grid-2">
          <div class="field">
            <label for="extra-task-subject">科目</label>
            <select class="select" id="extra-task-subject">
              ${subjects.map(subject => `<option value="${WB.escape(subject)}">${WB.escape(subject)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="extra-task-minutes">预计用时（分钟）</label>
            <input class="input" id="extra-task-minutes" type="number" required min="1" max="600" value="20">
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn" id="extra-task-cancel" type="button">取消</button>
          <button class="btn btn-primary" type="submit">加入今日任务</button>
        </div>
      </form>`);

    const titleInput = document.getElementById('extra-task-title');
    titleInput.focus();
    document.querySelectorAll('[data-extra-recommend]').forEach(button => {
      button.onclick = () => {
        const minutes = Number(button.dataset.extraRecommend);
        const suggestion = WB.engine.study.extra(date, minutes);
        titleInput.value = suggestion.title;
        document.getElementById('extra-task-subject').value = suggestion.category;
        document.getElementById('extra-task-minutes').value = minutes;
      };
    });
    document.getElementById('extra-task-cancel').onclick = WB.closeModal;
    document.getElementById('extra-task-form').onsubmit = event => {
      event.preventDefault();
      const title = titleInput.value.trim();
      if (!title) {
        WB.toast('请填写加练内容', true);
        titleInput.focus();
        return;
      }
      if (!this._canAddExtra(date)) {
        WB.closeModal();
        WB.refresh();
        WB.toast('完成今天的任务后可追加', true);
        return;
      }

      WB.state.tasks.push({
        id: WB.uid(), date, title,
        category: document.getElementById('extra-task-subject').value,
        estMin: document.getElementById('extra-task-minutes').valueAsNumber,
        priority: 3, coreId: null, done: false, dropped: false, order: 700, updatedAt: WB.now()
      });
      WB.closeModal();
      WB.commit();
      WB.toast('已追加到今日任务');
    };
  },

  _saveSummary(today) {
    const summary = document.getElementById('summary-input').value;
    const rating = parseInt(document.getElementById('rating-input').value, 10);
    const weak = document.getElementById('today-weak').value.split('\n')
      .map(line => line.trim().replace(/^(数学|英语|政治|专业课)\s*[:：]\s*/, '$1：')).filter(Boolean);
    const study = WB.engine.study.data();
    const weakByDate = study.weakByDate || (study.weakByDate = {});
    weakByDate[today] = [...new Set(weak)];
    delete this._drafts[today];
    WB.markSyncStamp('study');
    const now = WB.now();
    let log = WB.state.dayLogs.find(l => l.date === today);
    const stats = { done: WB.getActiveTasks(today).filter(t => t.done).length, total: WB.getActiveTasks(today).length, rate: WB.completion(today) };
    if (!log) {
      log = { id: WB.uid(), date: today, summary: '', rating: 0, stats: {}, updatedAt: now };
      WB.state.dayLogs.push(log);
    }
    log.summary = summary;
    log.rating = rating;
    log.stats = stats;
    log.updatedAt = now;
    WB.commit();
    WB.toast('今日总结已保存');
  }
};
