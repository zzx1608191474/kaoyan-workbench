// 今日视图：任务打勾、完成进度、今日总结、重新规划
WB.views.today = {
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

    const taskHTML = rest
      ? this._restDayHTML(today)
      : (tasks.length
        ? tasks.map(t => this._taskHTML(t)).join('')
        : '<div class="empty"><div class="big">📋</div>今天还没有任务<br>点右上角「✨ 重新规划明日」生成</div>');

    const el = document.getElementById('view-today');
    el.innerHTML = `
      <div class="page-head">
        <div>
          <div class="page-title">今日 · ${today} ${WB.weekdayCN(today)}${rest ? ' · 休息日' : ''}</div>
          <div class="page-date">${rest ? '放松恢复，不安排学习任务' : (this._greeting() + '，当前「' + phase + '阶段」，今天安排了 ' + tasks.length + ' 项任务，共约 ' + (Math.round(minutes / 6) / 10) + ' 小时')}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary" id="btn-plan-tomorrow">✨ 重新规划明日</button>
        </div>
      </div>

      <div class="tip-bar">💡 <span>${WB.escape(WB.engine.tasks.tipFor(today))}</span></div>

      <div class="card">
        <div class="progress-wrap">
          <div class="progress-meta"><span>${rest ? '今日安排' : '今日完成进度'}</span><span>${doneCount} / ${tasks.length} · ${rate}%</span></div>
          <div class="progress-bar"><div class="progress-fill" style="width:${rate}%"></div></div>
        </div>
        <div class="task-list">${taskHTML}</div>
      </div>

      <div class="card">
        <div class="card-title">✍️ 今日总结 <span class="hint">每天复盘，AI 据此调整明天计划</span></div>
        <textarea class="textarea" id="summary-input" placeholder="今天完成了什么？哪里卡住了？明天重点攻什么？">${WB.escape(log ? log.summary : '')}</textarea>
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:12px;align-items:center">
          <span style="color:var(--muted);font-size:12px">今日评分：</span>
          <select class="select" id="rating-input" style="width:120px">
            ${[0, 1, 2, 3, 4, 5].map(r => `<option value="${r}" ${log && log.rating === r ? 'selected' : ''}>${r === 0 ? '未评分' : '★'.repeat(r)}</option>`).join('')}
          </select>
          <button class="btn btn-primary" id="btn-save-summary">保存总结</button>
        </div>
      </div>
    `;

    this._bind(today);
  },

  _taskHTML(t) {
    const guide = WB.engine.library && WB.engine.library.guideFor(t);
    const guideHTML = this._guideHTML(guide);
    return `
      <div class="task-item ${t.done ? 'done' : ''}" data-id="${t.id}">
        <div class="task-row">
          <div class="task-check ${t.done ? 'checked' : ''}" data-toggle="${t.id}" title="点击标记完成"></div>
          <div class="task-body">
            <div class="task-title">${WB.escape(t.title)}</div>
            <div class="task-tags">
              ${t.coreId ? '<span class="tag core">核心 · 必做</span>' : '<span class="tag">机动 · 可选</span>'}
              <span class="tag cat">${WB.escape(t.category || '其他')}</span>
              ${t.qType ? '<span class="tag qtype">📝 ' + WB.escape(t.qType) + '</span>' : ''}
              <span class="tag">${t.estMin || 0} 分钟</span>
            </div>
          </div>
          ${t.coreId ? '' : `<button class="task-del" data-del="${t.id}" title="删除">✕</button>`}
        </div>
        ${guideHTML}
      </div>`;
  },

  // 学习指引区：0 基础步骤优先，再给名师资源 + 教材
  _guideHTML(guide) {
    if (!guide || (!guide.steps.length && !guide.resources.length && !guide.books.length)) return '';
    const intro = guide.intro
      ? `<div class="guide-sec"><div class="guide-sec-title">📖 ${WB.escape(guide.name)} · 学习指引</div><div class="u-expect">${WB.escape(guide.intro)}</div></div>`
      : '';
    const steps = guide.steps.length
      ? `<div class="guide-sec"><div class="guide-sec-title">🧭 0 基础照着做（每一步都做完再打勾）</div><ol class="step-list">${guide.steps.map(s => `<li>${WB.escape(s)}</li>`).join('')}</ol></div>`
      : '';
    const res = guide.resources.length
      ? `<div class="guide-sec"><div class="guide-sec-title">📺 名师资源（点击在浏览器打开）</div><div class="video-list">${guide.resources.map(v => `
           <a class="video-link" href="${WB.escape(v.url)}" target="_blank" rel="noopener noreferrer">
             <span class="video-ico">▶</span>
             <span class="video-main"><span class="video-title">${WB.escape(v.title)}</span></span>
           </a>`).join('')}</div></div>`
      : '';
    const books = guide.books.length
      ? `<div class="guide-sec"><div class="guide-sec-title">📚 推荐教材 / 习题</div><ul class="step-list">${guide.books.map(b => `<li>${WB.escape(b)}</li>`).join('')}</ul></div>`
      : '';
    return `
      <details class="task-guide">
        <summary>📖 学习指引 · 点开即学</summary>
        <div class="guide-body">${intro}${steps}${res}${books}</div>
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
        WB.commit();
      };
    });

    el.querySelectorAll('[data-del]').forEach(btn => {
      btn.onclick = () => {
        WB.state.tasks = WB.state.tasks.filter(x => x.id !== btn.dataset.del);
        WB.commit();
      };
    });

    const planTomorrow = document.getElementById('btn-plan-tomorrow');
    if (planTomorrow) planTomorrow.onclick = () => WB.engine.ai.planAndPreview(WB.addDays(today, 1));

    const saveBtn = document.getElementById('btn-save-summary');
    if (saveBtn) saveBtn.onclick = () => this._saveSummary(today);
  },

  _saveSummary(today) {
    const summary = document.getElementById('summary-input').value;
    const rating = parseInt(document.getElementById('rating-input').value, 10);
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
